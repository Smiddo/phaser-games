import { parseArgs } from "node:util";
import { createEngine } from "./engine.mjs";
import { createPolicy, profiles } from "./policy.mjs";

const help = `CardGame balancing simulation
Usage: npm run simulate:cardgame -- [options]

  --runs N          Runs per profile (default: 500)
  --seed N          First unsigned 32-bit seed (default: 2026)
  --policy NAME     balanced, tempo, growth or all (default: all)
  --max-rounds N    Stop each run after N fights (default: 120)
  --json            Output a machine-readable report instead of terminal tables
  --help            Show this help
`;

function options() {
  const { values } = parseArgs({
    options: {
      runs: { type: "string", default: "500" },
      seed: { type: "string", default: "2026" },
      policy: { type: "string", default: "all" },
      "max-rounds": { type: "string", default: "120" },
      json: { type: "boolean" },
      help: { type: "boolean" },
    },
  });
  if (values.help) return null;

  const integer = (name, min, max) => {
    const raw = values[name];
    const value = Number(raw);
    if (!/^\d+$/.test(raw) || !Number.isSafeInteger(value) || value < min || value > max) {
      throw new Error("--" + name + " must be an integer between " + min + " and " + max);
    }
    return value;
  };
  const names = values.policy === "all" ? Object.keys(profiles) : [values.policy];
  if (names.some((name) => !Object.hasOwn(profiles, name))) {
    throw new Error("--policy must be balanced, tempo, growth or all");
  }
  return {
    runs: integer("runs", 1, 100000),
    seed: integer("seed", 0, 0xffffffff),
    maxRounds: integer("max-rounds", 1, 10000),
    names,
    json: values.json,
  };
}

const divide = (sum, samples) => samples ? sum / samples : null;
const sum = (values) => values.reduce((total, value) => total + value, 0);

function p90(values) {
  if (!values.length) return null;
  const ordered = [...values].sort((a, b) => a - b);
  return ordered[Math.ceil(ordered.length * 0.9) - 1];
}

function metrics(engine) {
  const encounters = new Map(engine.enemies.map((enemy) => [enemy.id, {
    enemy,
    reached: 0, cleared: 0, turns: 0, life: 0, gold: 0, boardAttack: 0, lifeLost: 0,
    attack: [], health: [], triggers: [],
    scaling: enemy.effects.find((effect) => effect.type === "EmpoweredGainPerKeywordTriggered"),
  }]));
  const shop = new Map();
  const cards = new Map(engine.minions.map((card) => [card.id, {
    id: card.id, name: card.name, tier: card.tier, offered: 0, bought: 0,
  }]));
  const totals = {
    won: 0, lost: 0, limit: 0, fights: 0, finalLife: 0, rerolls: 0, openingWithoutPair: 0,
  };

  let encounter;
  const observer = {
    shop(tier, offers) {
      if (!shop.has(tier)) shop.set(tier, { offers: 0, refreshes: 0, byCard: new Map() });
      const pool = shop.get(tier);
      pool.refreshes++;
      pool.offers += offers.length;
      for (const card of offers) {
        cards.get(card.id).offered++;
        pool.byCard.set(card.id, (pool.byCard.get(card.id) ?? 0) + 1);
      }
    },
    buy(card) {
      cards.get(card.id).bought++;
    },
    opening(game) {
      const costs = game.shop.getCardViews().map((view) => view.getCard().getCost()).sort((a, b) => a - b);
      if (costs.length < 2 || costs[0] + costs[1] > game.player.getResource()) {
        totals.openingWithoutPair++;
      }
    },
    arrive(definition, enemy, game) {
      encounter = encounters.get(definition.id);
      encounter.reached++;
      encounter.life += game.player.getLife();
      encounter.gold += game.player.getResource();
      encounter.attack.push(enemy.getAttack());
      encounter.health.push(enemy.getHealth());
      if (encounter.scaling) {
        encounter.triggers.push(game.statistics.getKeywordTriggers(encounter.scaling.keyword));
      }
    },
    firstBoard(game) {
      encounter.boardAttack += sum(game.player.getCardViews().map((view) => view.getCard().getAttack()));
    },
    fight(enemy, lifeLost) {
      encounter.turns++;
      encounter.lifeLost += lifeLost;
      if (enemy.isDead()) encounter.cleared++;
    },
    reroll() {
      totals.rerolls++;
    },
  };

  return {
    observer,
    finish(run) {
      totals[run.result]++;
      totals.fights += run.rounds;
      totals.finalLife += run.life;
    },
    report(runs) {
      return {
        outcomes: {
          won: totals.won,
          lost: totals.lost,
          limit: totals.limit,
          winRate: totals.won / runs,
          meanFights: totals.fights / runs,
          meanFinalLife: totals.finalLife / runs,
          meanRerolls: totals.rerolls / runs,
          openingWithoutPairRate: totals.openingWithoutPair / runs,
        },
        encounters: [...encounters.values()].map((row) => ({
          id: row.enemy.id,
          name: row.enemy.name,
          reached: row.reached,
          cleared: row.cleared,
          clearRate: divide(row.cleared, row.reached),
          meanFights: divide(row.turns, row.reached),
          meanLifeLost: divide(row.lifeLost, row.reached),
          meanArrivalLife: divide(row.life, row.reached),
          meanArrivalGold: divide(row.gold, row.reached),
          meanFirstBoardAttack: divide(row.boardAttack, row.reached),
          meanEnemyAttack: divide(sum(row.attack), row.reached),
          p90EnemyAttack: p90(row.attack),
          meanEnemyHealth: divide(sum(row.health), row.reached),
          p90EnemyHealth: p90(row.health),
          scalingKeyword: row.scaling?.keyword ?? null,
          meanTriggers: divide(sum(row.triggers), row.triggers.length),
          p90Triggers: p90(row.triggers),
        })),
        shop: [...shop].sort(([a], [b]) => a - b).map(([tier, pool]) => ({
          tier,
          refreshes: pool.refreshes,
          slots: pool.offers,
          cards: engine.minions.filter((card) => card.tier <= tier).map((card) => ({
            id: card.id,
            name: card.name,
            observedSlotRate: (pool.byCard.get(card.id) ?? 0) / pool.offers,
          })),
        })),
        cards: [...cards.values()].map((card) => ({
          ...card,
          meanOffersPerRun: card.offered / runs,
          meanBuysPerRun: card.bought / runs,
          boughtPerOffer: divide(card.bought, card.offered),
        })),
      };
    },
  };
}

function theoreticalWeights(minions, shopSlots) {
  const maxTier = Math.max(...minions.map((card) => card.tier));
  return Array.from({ length: maxTier }, (_, offset) => {
    const tier = offset + 1;
    const pool = minions.filter((card) => card.tier <= tier);
    return {
      tier,
      poolSize: pool.length,
      perCardSlotRate: 1 / pool.length,
      perCardShopRate: 1 - (1 - 1 / pool.length) ** shopSlots,
      currentTierSlotRate: pool.filter((card) => card.tier === tier).length / pool.length,
    };
  });
}

const number = (value) => value === null ? "-" : value.toFixed(1);
const percent = (value) => value === null ? "-" : (value * 100).toFixed(1) + "%";
const bar = (value) => value === null ? "-" : "#".repeat(Math.round(value * 16));

function printReport(report) {
  console.log("CardGame | " + report.runs + " runs/profile | seed " + report.seed + " | fight limit " + report.maxRounds);
  console.log("\nRun outcomes (heuristic policies)");
  console.table(Object.entries(report.profiles).map(([profile, { outcomes }]) => ({
    profile, won: outcomes.won, lost: outcomes.lost, limit: outcomes.limit,
    win: percent(outcomes.winRate), "Ø fights": number(outcomes.meanFights),
    "Ø rerolls": number(outcomes.meanRerolls), "No affordable opening pair": percent(outcomes.openingWithoutPairRate),
  })));
  console.log("\nTheoretical shop weights (independent slots, " + report.shopSlots + " per shop)");
  console.table(report.shopWeights.map((row) => ({
    tier: row.tier, pool: row.poolSize, "Card per slot": percent(row.perCardSlotRate),
    "Card ≥1 per shop": percent(row.perCardShopRate), "Current tier per slot": percent(row.currentTierSlotRate),
  })));
  for (const [profile, data] of Object.entries(report.profiles)) {
    console.log("\n" + profile + " | encounters reached | clear rate among runs that reached them");
    console.table(data.encounters.filter(({ reached }) => reached).map((row) => ({
      enemy: row.name, reached: row.reached, cleared: row.cleared, "clear rate": percent(row.clearRate),
      bar: bar(row.clearRate), "Ø fights": number(row.meanFights), "Ø in HP": number(row.meanArrivalLife),
      "Ø in gold": number(row.meanArrivalGold), "Ø board ATK": number(row.meanFirstBoardAttack),
      "Ø HP lost": number(row.meanLifeLost),
    })));

    console.log("\n" + profile + " | keyword-scaled enemy stats on arrival (unreached enemies have no sample)");
    console.table(data.encounters.filter((row) => row.scalingKeyword).map((row) => ({
      enemy: row.name, samples: row.reached, keyword: row.scalingKeyword,
      "Ø / P90 triggers": number(row.meanTriggers) + " / " + number(row.p90Triggers),
      "Ø / P90 ATK": number(row.meanEnemyAttack) + " / " + number(row.p90EnemyAttack),
      "Ø / P90 HP": number(row.meanEnemyHealth) + " / " + number(row.p90EnemyHealth),
    })));

    console.log("\n" + profile + " | observed card offers and buys (not a measure of card strength)");
    const observed = data.shop.map((tier) => ({
      tier: tier.tier,
      rates: new Map(tier.cards.map((card) => [card.id, card.observedSlotRate])),
    }));
    console.table(data.cards.map((card) => ({
      card: card.name, tier: card.tier, "Ø offers/run": number(card.meanOffersPerRun),
      ...Object.fromEntries(observed.map(({ tier, rates }) => [
        "T" + tier + " slot", percent(rates.get(card.id) ?? null),
      ])),
      "Ø buys/run": number(card.meanBuysPerRun), "Buys / offers": percent(card.boughtPerOffer),
    })));
  }
}

async function main() {
  const settings = options();
  if (!settings) {
    console.log(help);
    return;
  }
  const { runs, seed, maxRounds, names, json } = settings;
  const engine = await createEngine();
  const report = {
    runs, seed, maxRounds, shopSlots: engine.shopSlots,
    shopWeights: theoreticalWeights(engine.minions, engine.shopSlots),
    profiles: {},
  };
  try {
    for (const name of names) {
      const collect = metrics(engine);
      const policy = createPolicy(profiles[name]);
      for (let index = 0; index < runs; index++) {
        const run = await engine.run((seed + index) >>> 0, maxRounds, policy, collect.observer);
        collect.finish(run);
      }
      report.profiles[name] = { weights: profiles[name], ...collect.report(runs) };
    }
  } finally {
    await engine.close();
  }
  if (json) console.log(JSON.stringify(report, null, 2));
  else printReport(report);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
