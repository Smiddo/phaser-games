import { Card } from "../Card";
import { BoardSlot } from "../Board";
import { CardGameEvents, CardGameScene } from "./CardGame";
import { CardView } from "../CardView";
import { IDamageable } from "../combat/Damageable";
import { IHealable } from "../combat/Healable";
import { config } from "../config";
import { IEffectContext } from "../effects/effect";
import { animateMotivation } from "../effects/Motivation/animation";
import { Enemy } from "../Enemy";
import { GameMessage } from "../GameMessage";
import { Player } from "../Player/Player";
import { Shop } from "../Shop/Shop";
import { ShopBuffDebuff } from "../Shop/ShopBuffsDebuffs";
import { GameStatistics } from "./GameStatistics";

export type RunResult = "won" | "lost";
export type Phase = "shop" | "fight" | "ended";

export class Game {
  scene: CardGameScene;
  phase: Phase;
  shop: Shop;
  player: Player;
  enemy: Enemy;
  message!: GameMessage;
  endShopButton!: Phaser.GameObjects.Container;
  rerollButton!: Phaser.GameObjects.Container;
  sellZone: Phaser.GameObjects.Rectangle;
  private sellLabel: Phaser.GameObjects.Text;
  private rerollLabel!: Phaser.GameObjects.Text;
  private activeAttacker?: CardView;
  round: number;
  context: IEffectContext;
  shopBuffs: ShopBuffDebuff;
  statistics: GameStatistics;

  constructor(
    scene: CardGameScene,
    shop: Shop,
    shopBuffs: ShopBuffDebuff,
    player: Player,
    enemy: Enemy,
  ) {
    this.scene = scene;
    this.phase = "shop";
    this.shop = shop;
    this.player = player;
    this.enemy = enemy;
    this.message = new GameMessage(scene);
    this.round = 1;
    this.shopBuffs = shopBuffs;
    this.statistics = new GameStatistics();
    this.context = {
      board: this.player.getBoard(),
      enemyBoard: this.enemy,
      shopBoard: this.shop,
      player,
      shopBuffs: this.shopBuffs,
      statistics: this.statistics,
    };

    this.createEndShopButton(scene);
    this.createRerollButton();
    const sellX = config.boardPadding + 92;
    const sellY = scene.game.canvas.height / 2 - 60;
    this.sellZone = scene.add
      .rectangle(sellX, sellY, 184, 64, 0x342914)
      .setRounded(14)
      .setStrokeStyle(2, 0xcbac60)
      .setInteractive({ dropZone: true });
    this.sellLabel = scene.add
      .text(sellX, sellY, "Sell Card", { fontSize: 22, color: "#ffe092" })
      .setOrigin(0.5);
    this.registerListeners(this.context);
    this.startShop();
  }

  private changePhase(phase: Phase) {
    this.phase = phase;
    const shopping = phase === "shop";
    this.endShopButton.setVisible(shopping);
    this.rerollButton.setVisible(shopping);
    this.sellZone.setVisible(shopping);
    this.sellLabel.setVisible(shopping);
    if (shopping) this.sellZone.setInteractive();
    else this.sellZone.disableInteractive();
    CardGameEvents.emit("phaseChanged", phase);
  }

  private startShop() {
    this.changePhase("shop");
    this.shop.show();
    this.enemy.update(this.context);
    this.enemy.hide();
    this.shop.clearShop();
    this.shop.fillShop(this.player.getTier(), this.shopBuffs, this.context);
    this.player.addResource(this.player.getTier());
    this.updateRerollLabel();
  }
  startFight() {
    if (this.phase !== "shop") return;
    this.scene.cancelDrag();
    this.changePhase("fight");
    this.shop.hide();
    this.enemy.show();
    return this.playFight();
  }

  private finishRun(result: RunResult) {
    if (this.phase === "ended") return;
    this.scene.cancelDrag();
    this.changePhase("ended");
    this.activeAttacker?.stopAttack();
    this.message.hide();
    this.scene.showRunResult(result);
  }

  dispose() {
    this.phase = "ended";
    this.activeAttacker?.stopAttack();
  }

  highlightSellZone(active: boolean) {
    this.sellZone.setFillStyle(active ? 0x77551e : 0x342914);
    this.sellZone.setStrokeStyle(2, active ? 0xffe092 : 0xcbac60);
  }

  sellCard(view: CardView) {
    const source = view.getBoardSlot();
    const card = view.getCard();
    if (
      this.phase !== "shop" ||
      source.getBoard() !== this.player.getBoard() ||
      source.getCardView() !== view ||
      card.isDead()
    ) return false;

    source.setCardView(undefined);
    view.destroy(false);
    this.player.addResource(card.getValue());
    this.statistics.recordTransaction("sell", card.effects.map((effect) => effect.getKeyword()));
    this.updateRerollLabel();
    return true;
  }

  dropOnBoard(view: CardView, target: BoardSlot) {
    const source = view.getBoardSlot();
    const card = view.getCard();
    const playerBoard = this.player.getBoard();
    if (
      this.phase !== "shop" ||
      target.getBoard() !== playerBoard ||
      source.getCardView() !== view ||
      card.isDead()
    ) return false;

    if (source.getBoard() === playerBoard) {
      if (source === target) return true;
      const displaced = target.getCardView();
      source.setCardView(undefined);
      target.placeCard(view);
      if (displaced) source.placeCard(displaced);
      return true;
    }

    if (source.getBoard() !== this.shop) return false;
    if (target.isOccupied() || !this.player.canBuyCard(view)) {
      this.message.throwErrorText(
        target.isOccupied() ? "Use an empty slot to buy the card!" : "Not enough resource!",
      );
      return false;
    }

    source.setCardView(undefined);
    target.placeCard(view);
    this.player.addResource(-card.getCost());
    this.statistics.recordTransaction("buy", card.effects.map((effect) => effect.getKeyword()));
    view.update();
    this.updateRerollLabel();
    card.onBuy(this.context);
    return true;
  }

  createEndShopButton(scene: CardGameScene) {
    const endShopContainer = scene.add.container(0, 0);
    const rect = scene.add
      .rectangle(0, 0, 100, 50)
      .setStrokeStyle(2, 0xffffff)
      .setOrigin(0.5)
      .setRounded(35);
    rect.setInteractive(
      new Phaser.Geom.Rectangle(0, 0, rect.width, rect.height),
      Phaser.Geom.Rectangle.Contains,
    );

    const text = scene.add
      .text(0, 0, "Fight!", { fontSize: 18, fontStyle: "bold" })
      .setOrigin(0.5);
    rect.on("pointerover", () => {
      rect.setFillStyle(0xffffff, 0.5);
      text.setStyle({ ...text.style, color: "black" });
    });
    rect.on("pointerout", () => {
      rect.setFillStyle(0xffffff, 0);
      text.setStyle({ ...text.style, color: "white" });
    });
    rect.on("pointerdown", () => {
      void this.startFight();
    });

    endShopContainer
      .add([rect, text])
      .setPosition(
        scene.game.canvas.width - rect.width / 2 - config.boardPadding,
        scene.game.canvas.height / 2 - rect.height / 2,
      );
    this.endShopButton = endShopContainer;
  }

  createRerollButton() {
    const container = this.scene.add.container(0, 0);
    const rect = this.scene.add
      .rectangle(0, 0, 100, 50)
      .setStrokeStyle(2, 0xffffff)
      .setOrigin(0.5)
      .setRounded(35);
    rect.setInteractive(
      new Phaser.Geom.Rectangle(0, 0, rect.width, rect.height),
      Phaser.Geom.Rectangle.Contains,
    );
    rect.on("pointerover", () => {
      rect.setFillStyle(0xffffff, 0.5);
      text.setStyle({ ...text.style, color: "black" });
    });
    rect.on("pointerout", () => {
      rect.setFillStyle(0xffffff, 0);
      text.setStyle({ ...text.style, color: "white" });
    });
    rect.on("pointerdown", () => {
      this.rerollShop();
    });
    const text = this.scene.add
      .text(0, 0, "Reroll", { fontSize: 18, fontStyle: "bold" })
      .setOrigin(0.5);
    this.rerollLabel = text;

    container
      .add([rect, text])
      .setPosition(
        this.scene.game.canvas.width - rect.width / 2 - config.boardPadding,
        this.scene.game.canvas.height / 2 - rect.height / 2 - 150,
      );
    this.rerollButton = container;
  }

  private updateRerollLabel() {
    this.rerollLabel.setAlpha(this.player.getResource() < 1 ? 0.3 : 1);
  }

  rerollShop() {
    if (this.phase !== "shop" || this.player.getResource() < 1) return false;
    this.scene.cancelDrag();
    this.shop.clearShop();
    this.shop.fillShop(this.player.getTier(), this.shopBuffs, this.context);
    this.player.addResource(-1);
    this.updateRerollLabel();
    return true;
  }

  private async animateAttack(attacker: CardView, target: CardView | Player) {
    const card = attacker.getCard();
    const defender = target instanceof CardView ? target.getCard() : target;
    const position = target instanceof CardView
      ? target.getPosition()
      : {
          x: config.boardPadding,
          y: this.scene.game.canvas.height - config.player.hudBottom,
        };

    this.activeAttacker = attacker;
    await attacker.animateAttack(
      position,
      () => {
        if (this.phase !== "fight" || card.isDead()) return;
        card.attackStart(this.context);
        this.checkForVictory();
      },
      () => {
        if (this.phase !== "fight" || card.isDead() || defender.isDead()) return;
        card.attackTarget(defender, this.context);
        if (this.phase !== "fight") return;
        this.enemy.updateText();
        this.checkForVictory();
      },
    );
    this.activeAttacker = undefined;
  }

  private checkForVictory() {
    if (this.phase === "fight" && this.enemy.isDefeated()) {
      this.enemy.updateText();
      this.finishRun("won");
    }
  }

  async playFight() {
    if (this.phase !== "fight") return;
    for (const attacker of this.player.getCardViews()) {
      const enemy = this.enemy.getCardViews()[0];
      if (!enemy) break;
      if (attacker.getCard().isDead()) continue;
      await this.animateAttack(attacker, enemy);
      if (this.phase !== "fight") return;

      if (enemy.getCard().getType() === "Boss" && !enemy.getCard().isDead()) {
        const allies = this.player.getCardViews();
        if (allies.length) {
          const target = allies[Phaser.Math.Between(0, allies.length - 1)];
          await this.animateAttack(enemy, target);
          if (this.phase !== "fight") return;
        }
      }
    }

    const enemy = this.enemy.getCardViews()[0];
    if (enemy) await this.animateAttack(enemy, this.player);
    if (this.phase !== "fight") return;

    for (const view of [...this.enemy.getCardViews(), ...this.player.getCardViews()]) {
      const card = view.getCard();
      for (const effect of card.effects) {
        if (this.phase !== "fight") return;
        if (card.isDead()) break;
        effect.afterSurvive?.(card, this.context);
      }
    }
    this.checkForVictory();
    if (this.phase !== "fight") return;
    this.round++;
    this.startShop();
  }

  findCardView(card: IHealable | IDamageable | Card): CardView | undefined {
    return [...this.enemy.getCardViews(), ...this.player.getBoard().getCardViews()].find(
      (view) => view.getCard() === card,
    );
  }

  getRound(): number {
    return this.round;
  }

  registerListeners(context: IEffectContext) {
    CardGameEvents.on("phaseChanged", (phase) => {
      for (const view of [...this.shop.getCardViews(), ...this.player.getCardViews()]) {
        view.setDraggable(phase === "shop");
      }
    });
    CardGameEvents.on("healed", (event) => {
      const view = this.findCardView(event.target);
      view?.update();
      if (event.amount < 0) view?.animateDamage();
      if (event.amount <= 0) return;

      const source = event.keyword === "Motivation" && event.source
        ? this.findCardView(event.source)
        : undefined;
      if (this.phase === "fight" && source && (view || event.target === this.player)) {
        animateMotivation(this.scene, source.getCenter(), () => {
          if (this.phase !== "fight") return;
          if (view) return view.getCard().isDead() ? undefined : view.getCenter();
          if (!this.player.isDead()) return this.player.getHealthPosition();
        }, event.amount);
      } else {
        view?.animateHealed(event.amount);
      }
    });
    CardGameEvents.on("takeDamage", (event) => {
      const view = this.findCardView(event.target);
      if (!view) return;
      view.animateDamage();
      view.update();
    });
    CardGameEvents.on("cardBurned", (card) => {
      if (this.phase === "fight") this.findCardView(card)?.animateBurn();
    });
    CardGameEvents.on("gameMessage", (e) => {
      this.message.throwErrorText(e);
    });
    CardGameEvents.on("cardDied", (event) => {
      const view = this.findCardView(event.card);
      const slot = view?.getBoardSlot();
      if (slot?.getBoard() === this.enemy) {
        if (event.card.getType() === "Boss") this.player.increaseTier();
        this.player.addResource(event.card.getValue());
      }
      try {
        for (const effect of event.card.effects) {
          effect.afterDeath?.(event.card, context, event.source);
        }
      } finally {
        if (view && slot?.getCardView() === view) {
          slot.setCardView(undefined);
          view.destroy();
        }
      }
    });
    CardGameEvents.on("attackAdded", (event) => {
      const view = this.findCardView(event.target);
      view?.update();
    });

    CardGameEvents.on("cardHovered", (event) => {
      if (this.scene.isDragging()) return;
      this.message.showCard(event);
    });
    CardGameEvents.on("cardHoverOut", () => {
      this.message.hide();
    });
    CardGameEvents.on("buffShop", (event) => {
      this.shopBuffs.adjust(event.buff, event.value);
    });
    CardGameEvents.on("effectTriggered", (event) => {
      this.statistics.triggerKeyword(event.keyword, 1);
    });
    CardGameEvents.on("gameOver", () => {
      this.finishRun("lost");
    });
  }
}
