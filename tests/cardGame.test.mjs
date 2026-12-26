import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { EventEmitter } from "node:events";
import { after, beforeEach, test } from "node:test";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

globalThis.Phaser = {
  Scene: class {},
  Events: { EventEmitter },
  Math: { Between: (min) => min },
};

const vite = await createServer({
  configFile: false,
  server: { middlewareMode: true, watch: null, ws: false },
  appType: "custom",
});
after(() => vite.close());

const load = (file) => vite.ssrLoadModule("/src/cardGame/" + file);
const { Board } = await load("Board.ts");
const { Card } = await load("Card.ts");
const { CardView } = await load("CardView.ts");
const { createCard, createEnemy } = await load("Cards/minions.ts");
const { Enemy } = await load("Enemy.ts");
const { CardGameEvents } = await load("Game/CardGame.ts");
const { Game } = await load("Game/Game.ts");
const { GameStatistics } = await load("Game/GameStatistics.ts");
const { Player } = await load("Player/Player.ts");
const { FrenzyGain } = await load("effects/Frenzy/frenzyGain.ts");
const { Cleave } = await load("effects/Motivation/cleave.ts");
const { HealAlly } = await load("effects/Motivation/healAlly.ts");

beforeEach(() => CardGameEvents.removeAllListeners());

function unit(name, attack, health, effects = []) {
  return new Card(name, attack, health, undefined, name, effects, "Minion", 2, 1, 1);
}

function board(slotCount = 1) {
  const slots = Array.from({ length: slotCount }, () => ({
    getBoard: () => result,
    setCardView(view) { this.view = view; },
    getCardView() { return this.view; },
    getCard() { return this.view?.getCard(); },
    isOccupied() { return Boolean(this.view); },
    placeCard(view) {
      this.view = view;
      view.slot = this;
    },
  }));
  const result = Object.assign(Object.create(Board.prototype), {
    slots,
  });
  return result;
}

function place(slot, card) {
  const view = Object.assign(Object.create(CardView.prototype), {
    getCard: () => card,
    getBoardSlot() { return this.slot; },
    getPosition: () => ({ x: 0, y: 0 }),
    update() {},
    destroy() { this.destroyed = true; },
    setDraggable() {},
    animateDamage() {},
    animateBurn() {},
    animateHealed() {},
    stopAttack() {},
    async animateAttack(position, start, impact) {
      start();
      impact();
    },
  });
  slot.placeCard(view);
  return view;
}

function run({ life = 30, gold = 4, phase = "shop" } = {}) {
  const playerBoard = board(5);
  const shop = board(5);
  const enemyBoard = board();
  const enemy = Object.assign(Object.create(Enemy.prototype), {
    slots: enemyBoard.slots,
    updateText() {},
    show() {},
    hide() {},
    bosses: [],
  });
  const player = Object.assign(Object.create(Player.prototype), {
    health: life, resource: gold, tier: 1, board: playerBoard,
    view: { updateHealthDisplay() {}, updateResourceDisplay() {} },
  });
  const results = [];
  const scene = {
    cancelDrag() {},
    isDragging: () => false,
    showRunResult: (result) => results.push(result),
    game: { canvas: { height: 1024 } },
  };
  const statistics = new GameStatistics();
  const shopBuffs = { adjust() {} };
  const ui = { setVisible() {}, setInteractive() {}, disableInteractive() {} };
  const game = Object.assign(Object.create(Game.prototype), {
    phase, player, shop, enemy, scene, statistics, shopBuffs,
    round: 1,
    context: { board: playerBoard, enemyBoard: enemy, shopBoard: shop, player, statistics, shopBuffs },
    message: { hide() {}, throwErrorText() {} },
    endShopButton: ui, rerollButton: ui, sellZone: ui, sellLabel: ui,
    rerollLabel: { setAlpha() {} },
  });
  const shops = [];
  game.startShop = () => shops.push(game.round);
  game.registerListeners(game.context);
  return { game, player, playerBoard, shop, enemy, statistics, results, shops };
}

test("beforeDeath can rescue a card, but a completed death runs only once", () => {
  const { playerBoard } = run();
  const calls = [];
  const source = unit("Attacker", 1, 5);
  let rescue = true;
  const card = unit("Survivor", 1, 1, [{
    getKeyword: () => "Endurance",
    beforeDeath(owner, cause) {
      assert.equal(cause, source);
      calls.push("before");
      if (rescue) {
        owner.takeDamage(1, source);
        owner.heal(2);
      }
    },
    afterDeath(owner, context, cause) {
      calls.push("after");
      assert.equal(cause, source);
      assert.equal(owner.isDead(), true);
      assert.equal(context.player.holdsCard(owner), false);
      assert.equal(playerBoard.slots[0].getCardView()?.getCard(), owner);
    },
  }]);
  const slot = playerBoard.slots[0];
  const view = place(slot, card);
  card.takeDamage(1, source);
  assert.deepEqual(calls, ["before"]);
  assert.equal(card.getHealth(), 1);
  assert.equal(slot.getCardView(), view);

  rescue = false;
  card.takeDamage(1, source);
  card.takeDamage(1, source);
  card.heal(10);
  assert.deepEqual(calls, ["before", "before", "after"]);
  assert.equal(card.getHealth(), 0);
  assert.equal(slot.getCardView(), undefined);
  assert.equal(view.destroyed, true);
});

test("Boulder Beth's purchase kills a 1-life ally and resolves Vendetta", () => {
  const { game, playerBoard, shop, statistics } = run();
  const sleeper = place(playerBoard.slots[0], createCard("sleeper"));
  const beth = place(shop.slots[0], createCard("boulder_beth"));
  sleeper.getCard().takeDamage(1, beth.getCard());
  assert.equal(sleeper.getCard().getHealth(), 1);
  assert.equal(game.dropOnBoard(beth, playerBoard.slots[1]), true);
  assert.equal(sleeper.getCard().isDead(), true);
  assert.equal(playerBoard.slots[0].getCardView(), undefined);
  assert.equal(statistics.getKeywordTriggers("Vendetta"), 1);
  assert.equal(statistics.getTransactionCount("buy", "Inspire"), 1);
});

test("lethal retaliation still happens and Frenzy only resolves for a survivor", () => {
  const { game, statistics } = run();
  const doomed = unit("Doomed", 2, 1, [new FrenzyGain(5, "health")]);
  const defender = unit("Defender", 1, 2);
  doomed.attackTarget(defender, game.context);
  assert.equal(doomed.isDead(), true);
  assert.equal(defender.isDead(), true);
  assert.equal(statistics.getKeywordTriggers("Frenzy"), 0);

  const survivor = unit("Survivor", 2, 2, [new FrenzyGain(5, "health")]);
  survivor.attackTarget(unit("Defender", 1, 2), game.context);
  assert.equal(survivor.getHealth(), 6);
  assert.equal(statistics.getKeywordTriggers("Frenzy"), 1);
});

test("lethal player damage ends the fight before survival effects or a new shop", async () => {
  for (const life of [2, 1]) {
    CardGameEvents.removeAllListeners();
    let survivals = 0;
    const { game, player, enemy, results, shops } = run({ life, phase: "fight" });
    enemy.currentView = place(enemy.slots[0], unit("Enemy", 2, 3, [{
      getKeyword: () => "Endurance",
      afterSurvive() { survivals++; },
    }]));
    await game.playFight();
    player.takeDamage(100);
    assert.equal(game.phase, "ended");
    assert.deepEqual(results, ["lost"]);
    assert.equal(player.getLife(), life - 2);
    assert.equal(survivals, 0);
    assert.deepEqual(shops, []);
  }
});

test("a unit that dies during a nonterminal turn never gets its survival hook", async () => {
  const { game, playerBoard, enemy, shops } = run({ phase: "fight" });
  const survivors = [];
  const effect = {
    getKeyword: () => "Endurance",
    afterSurvive: (owner) => survivors.push(owner.getName()),
  };
  place(playerBoard.slots[0], unit("Dead ally", 1, 1, [effect]));
  place(playerBoard.slots[1], unit("Living ally", 1, 3, [effect]));
  enemy.currentView = place(enemy.slots[0], unit("Enemy", 1, 5));
  await game.playFight();
  assert.deepEqual(survivors, ["Living ally"]);
  assert.deepEqual(shops, [2]);
});

test("the final boss is alive after spawning and wins the run only when killed", async () => {
  const { game, playerBoard, enemy, results, shops } = run({ phase: "fight" });
  const chalkface = createEnemy("chalkface");
  chalkface.effects.push({
    afterDeath() { assert.deepEqual(results, []); },
  });
  enemy.currentView = place(enemy.slots[0], chalkface);
  enemy.update(game.context);
  assert.equal(enemy.isDefeated(), false);
  place(playerBoard.slots[0], unit("Attacker", 1, 20));
  await game.playFight();
  await game.playFight();
  assert.equal(enemy.isDefeated(), true);
  assert.equal(game.phase, "ended");
  assert.deepEqual(results, ["won"]);
  assert.deepEqual(shops, []);
});

test("selling frees a full board even when the shop is full, and transactions count once", () => {
  const { game, player, playerBoard, shop, statistics } = run();
  const doubles = ["Vendetta", "Motivation", "Vendetta"].map((keyword) => ({
    getKeyword: () => keyword,
    afterDeath: () => assert.fail("selling must not trigger death"),
  }));
  const sold = place(playerBoard.slots[0], unit("Sold", 1, 1, doubles));
  for (const slot of playerBoard.slots.slice(1)) place(slot, unit("Ally", 1, 1));
  let onBuyCount;
  const purchase = place(shop.slots[0], unit("Purchase", 1, 1, [{
    getKeyword: () => "Inspire",
    onBuy(owner, context) {
      onBuyCount = context.statistics.getTransactionCount("buy", "Inspire");
      assert.equal(player.getResource(), 3);
      assert.equal(context.player.holdsCard(owner), true);
    },
  }]));
  for (const slot of shop.slots.slice(1)) place(slot, unit("Offer", 1, 1));
  assert.equal(game.dropOnBoard(purchase, playerBoard.slots[0]), false);
  assert.equal(game.sellCard(purchase), false);
  assert.equal(statistics.getTransactionCount("buy"), 0);
  assert.equal(statistics.getTransactionCount("sell"), 0);
  assert.equal(game.sellCard(sold), true);
  assert.equal(game.sellCard(sold), false);
  assert.equal(shop.getCardViews().length, 5);
  assert.equal(statistics.getTransactionCount("sell"), 1);
  assert.equal(statistics.getTransactionCount("sell", "Vendetta"), 1);
  assert.equal(statistics.getTransactionCount("sell", "Motivation"), 1);
  assert.equal(game.dropOnBoard(purchase, playerBoard.slots[0]), true);
  assert.equal(onBuyCount, 1);
  assert.equal(statistics.getTransactionCount("buy"), 1);
  assert.equal(statistics.getKeywordTriggers("Inspire"), 0);
  assert.equal(game.sellCard(playerBoard.slots[1].getCardView()), true);
  assert.equal(statistics.getTransactionCount("sell"), 2);
  assert.equal(statistics.getTransactionCount("sell", "Vendetta"), 1);
  assert.equal(new GameStatistics().getTransactionCount("sell"), 0);
});

test("neighbour Cleave hits the next slot and never jumps across an empty slot", () => {
  const { game, playerBoard } = run();
  const primary = unit("A", 0, 5);
  const adjacent = unit("B", 0, 5);
  const distant = unit("C", 0, 5);
  place(playerBoard.slots[0], primary);
  place(playerBoard.slots[1], adjacent);
  place(playerBoard.slots[2], distant);

  const boss = unit("Boss", 1, 5, [new Cleave("randomNeighbour")]);
  boss.attackTarget(primary, game.context);
  assert.deepEqual([primary, adjacent, distant].map((card) => card.getHealth()), [4, 4, 5]);
  playerBoard.slots[1].setCardView(undefined);
  boss.attackTarget(primary, game.context);
  assert.deepEqual([primary, adjacent, distant].map((card) => card.getHealth()), [3, 4, 5]);
});

test("neighbour Cleave can pick either direct neighbour and random Cleave can span gaps", (t) => {
  const { game, playerBoard } = run();
  const cards = ["A", "B", "C", "D"].map((name) => unit(name, 0, 5));
  cards.forEach((card, index) => place(playerBoard.slots[index], card));
  const neighbourBoss = unit("Boss", 1, 5, [new Cleave("randomNeighbour")]);

  neighbourBoss.attackTarget(cards[1], game.context);
  assert.deepEqual(cards.map((card) => card.getHealth()), [4, 4, 5, 5]);
  t.mock.method(Phaser.Math, "Between", (_min, max) => max);
  neighbourBoss.attackTarget(cards[1], game.context);
  assert.deepEqual(cards.map((card) => card.getHealth()), [4, 3, 4, 5]);

  playerBoard.slots[1].setCardView(undefined);
  const randomBoss = unit("Boss", 1, 5, [new Cleave("random")]);
  randomBoss.attackTarget(cards[0], game.context);
  assert.deepEqual(cards.map((card) => card.getHealth()), [3, 3, 4, 4]);
});

test("Motivation resolves its health change immediately and reports the source, target and amount", () => {
  const { game, player, playerBoard, statistics } = run();
  const ally = unit("Ally", 1, 2);
  const owner = unit("Sorcerer", 1, 3);
  place(playerBoard.slots[0], ally);
  place(playerBoard.slots[1], owner);
  const heals = [];
  CardGameEvents.on("healed", (event) => heals.push(event));

  new HealAlly(2, "targetAlly").onAttackStart(owner, game.context);
  new HealAlly(1, "self").onAttackStart(owner, game.context);
  new HealAlly(3, "player").onAttackStart(owner, game.context);
  assert.deepEqual([ally.getHealth(), owner.getHealth(), player.getLife()], [4, 4, 33]);
  assert.deepEqual(heals, [
    { source: owner, target: ally, amount: 2, keyword: "Motivation" },
    { source: owner, target: owner, amount: 1, keyword: "Motivation" },
    { source: owner, target: player, amount: 3, keyword: "Motivation" },
  ]);
  assert.equal(statistics.getKeywordTriggers("Motivation"), 3);
});

test("the terminal simulation is reproducible and separates round limits from losses", () => {
  const cli = fileURLToPath(new URL("../Scripts/cardgame/simulate.mjs", import.meta.url));
  const args = [cli, "--runs", "4", "--seed", "2026", "--max-rounds", "1", "--json"];
  const simulate = () => execFileSync(process.execPath, args, { encoding: "utf8", timeout: 10000 });
  const output = simulate();
  assert.equal(simulate(), output);

  const report = JSON.parse(output);
  assert.equal(report.runs, 4);
  for (const profile of Object.values(report.profiles)) {
    assert.deepEqual(
      [profile.outcomes.won, profile.outcomes.lost, profile.outcomes.limit],
      [0, 0, 4],
    );
    assert.equal(profile.outcomes.meanFights, 1);
    assert.equal(profile.encounters[0].reached, 4);
    assert.equal(profile.encounters[1].reached, 0);
    assert.equal(profile.encounters[1].meanArrivalLife, null);
    for (const tier of profile.shop) {
      const observed = tier.cards.reduce((total, card) => total + card.observedSlotRate, 0);
      assert.ok(Math.abs(observed - 1) < 1e-10);
    }
    assert.ok(profile.cards.some((card) => card.bought > 0));
    assert.ok(profile.cards.every((card) => card.bought <= card.offered));
  }
});

test("Queen Cinder caps each hit and only burns other minions after her own attacks", () => {
  const { game, player, playerBoard, enemy, statistics } = run({ life: 25, phase: "fight" });
  const queen = createEnemy("queen_cinder");
  assert.equal(queen.getHealth(), 21);
  assert.equal(queen.getAttack(), 9);
  assert.equal(queen.getDescription(), "Inferno");
  place(enemy.slots[0], queen);
  const primary = unit("Primary", 9, 20);
  const ally = unit("Ally", 0, 10);
  const doomed = unit("Doomed", 0, 3);
  const visuals = [];
  for (const [index, card] of [[0, primary], [2, ally], [4, doomed]]) {
    const slot = playerBoard.slots[index];
    const view = place(slot, card);
    view.animateBurn = () => {
      assert.equal(slot.getCardView(), view);
      assert.equal(card.isDead(), false);
      visuals.push(card);
    };
  }
  const damage = [];
  CardGameEvents.on("takeDamage", (event) => damage.push([event.target, event.amount]));

  primary.attackTarget(queen, game.context);
  assert.deepEqual(damage, [[queen, 4], [primary, 9]]);
  assert.equal(queen.getHealth(), 17);
  assert.equal(ally.getHealth(), 10);
  assert.equal(doomed.getHealth(), 3);
  assert.deepEqual(visuals, []);

  damage.length = 0;
  queen.attackTarget(primary, game.context);
  assert.deepEqual(damage, [[primary, 9], [queen, 4], [ally, 3], [doomed, 3]]);
  assert.equal(primary.getHealth(), 2);
  assert.equal(queen.getHealth(), 13);
  assert.equal(playerBoard.slots[4].getCardView(), undefined);
  assert.deepEqual(visuals, [ally, doomed]);

  queen.attackTarget(player, game.context);
  assert.equal(player.getLife(), 16);
  assert.equal(primary.isDead(), true);
  assert.equal(ally.getHealth(), 4);
  assert.deepEqual(visuals, [ally, doomed, primary, ally]);
  assert.equal(statistics.getKeywordTriggers("Inferno"), 0);
});

test("Inferno stops with Queen Cinder's death or lethal damage to the player", () => {
  const { game, player, playerBoard } = run({ life: 9 });
  const ally = unit("Ally", 1, 10);
  place(playerBoard.slots[0], ally);
  const queen = createEnemy("queen_cinder");
  queen.heal(-17);
  queen.attackTarget(unit("Defender", 4, 20), game.context);
  assert.equal(queen.isDead(), true);
  assert.equal(ally.getHealth(), 10);

  createEnemy("queen_cinder").attackTarget(player, game.context);
  assert.equal(player.isDead(), true);
  assert.equal(ally.getHealth(), 10);
});
