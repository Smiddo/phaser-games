import { EventEmitter } from "node:events";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

// The terminal drives the real game through a scene without a renderer or a clock.
class DisplayObject {
  constructor(x = 0, y = 0, width = 0, height = 0) {
    Object.assign(this, { x, y, width, height, radius: width });
  }

  setPosition(x, y) {
    Object.assign(this, { x, y });
    return this;
  }

  getWorldPoint() {
    return { x: this.x, y: this.y };
  }
}

for (const method of [
  "add", "beginPath", "createGeometryMask", "destroy", "disableInteractive",
  "fillPoints", "fillStyle", "lineStyle", "on", "once", "removeAll", "setAlpha",
  "setData", "setDepth", "setFillStyle", "setInteractive", "setMask", "setOrigin",
  "setRounded", "setScale", "setStrokeStyle", "setVisible", "setY", "startFollow",
]) {
  DisplayObject.prototype[method] = function () { return this; };
}

class Path {
  cubicBezierTo() {}
  draw() {}
  getPoints() { return []; }
}

function createScene(Scene) {
  const display = (x, y) => new DisplayObject(x, y);
  return Object.assign(new Scene(), {
    game: { canvas: { width: 1024, height: 1024 } },
    add: {
      container: display,
      rectangle: (...args) => new DisplayObject(...args),
      text: (x, y, text) => Object.assign(display(x, y), { text }),
      circle: (x, y, radius) => new DisplayObject(x, y, radius),
      graphics: () => display(),
      image: display,
      particles: display,
    },
    make: { graphics: () => display() },
    input: { setDraggable() {} },
    time: { delayedCall: () => ({ remove() {} }) },
    tweens: {
      add(options) {
        let stopped = false;
        const tween = {
          progress: 0.25,
          stop() {
            if (stopped) return;
            stopped = true;
            options.onStop?.();
          },
        };
        // Only attack animations sequence game actions. All visual tweens are skipped.
        if (options.onYoyo) {
          queueMicrotask(() => {
            if (stopped) return;
            options.onUpdate?.(tween);
            if (!stopped) options.onYoyo(tween, options.targets, "x");
            if (!stopped) options.onComplete?.();
          });
        }
        return tween;
      },
    },
    textures: { exists: () => true },
    showRunResult(result) {
      this.result = result;
    },
  });
}

function randomStream(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let bits = Math.imul(state ^ (state >>> 15), state | 1);
    bits ^= bits + Math.imul(bits ^ (bits >>> 7), bits | 61);
    return ((bits ^ (bits >>> 14)) >>> 0) / 4294967296;
  };
}

export async function createEngine() {
  const previousPhaser = globalThis.Phaser;
  let random = Math.random;
  const vite = await createServer({
    root: fileURLToPath(new URL("../../", import.meta.url)),
    configFile: false,
    logLevel: "silent",
    server: { middlewareMode: true, watch: null, ws: false },
    appType: "custom",
  });
  globalThis.Phaser = {
    Scene: class {},
    Events: { EventEmitter },
    Curves: { Path },
    Geom: { Rectangle: DisplayObject },
    Math: { Between: (min, max) => min + Math.floor(random() * (max - min + 1)) },
  };
  const close = async () => {
    try {
      await vite.close();
    } finally {
      if (previousPhaser === undefined) delete globalThis.Phaser;
      else globalThis.Phaser = previousPhaser;
    }
  };

  try {
    const load = (file) => vite.ssrLoadModule("/src/cardGame/" + file);
    const { CardGameScene, CardGameEvents } = await load("Game/CardGame.ts");
    const { Shop } = await load("Shop/Shop.ts");
    const { minions, enemies } = await load("Cards/minions.ts");
    const { config } = await load("config.ts");

    const cardKey = (name, image) => JSON.stringify([name, image]);
    const index = (definitions) => {
      const byCard = new Map(
        definitions.map((entry) => [cardKey(entry.name, entry.imageKey), entry]),
      );
      if (byCard.size !== definitions.length) {
        throw new Error("Card names and image keys must identify each card within its catalog.");
      }
      return (card) => {
        const definition = byCard.get(cardKey(card.getName(), card.getImageKey()));
        if (!definition) throw new Error("Unrecognized simulation card: " + card.getName());
        return definition;
      };
    };
    const minionDefinition = index(minions);
    const enemyDefinition = index(enemies);

    let shopRandom;
    let observeShop;
    const fillShop = Shop.prototype.fillShop;
    Shop.prototype.fillShop = function (tier, buffs, context) {
      const previous = random;
      random = shopRandom;
      try {
        fillShop.call(this, tier, buffs, context);
      } finally {
        random = previous;
      }
      observeShop(tier, this.getCardViews().map((view) => minionDefinition(view.getCard())));
    };

    return {
      close,
      minions,
      shopSlots: config.shopSlots,
      enemies: [...enemies].sort((a, b) => a.tier - b.tier),
      async run(seed, maxRounds, shopPolicy, observer) {
        const scene = createScene(CardGameScene);
        random = randomStream(seed ^ 0x4ca17f93);
        shopRandom = randomStream(seed ^ 0x742d305b);
        observeShop = observer.shop;
        try {
          scene.startNewGame();
          const game = scene.gameState;
          let previousEnemy;
          let rounds = 0;
          while (game.phase === "shop" && rounds < maxRounds) {
            const enemy = game.enemy.getCardViews()[0].getCard();
            const definition = enemyDefinition(enemy);
            const first = enemy !== previousEnemy;
            if (first) observer.arrive(definition, enemy, game);
            if (rounds === 0) observer.opening(game);

            shopPolicy(game, enemy, minionDefinition, observer);
            if (first) observer.firstBoard(game);
            const lifeBeforeFight = game.player.getLife();
            await game.startFight();
            rounds++;
            observer.fight(enemy, lifeBeforeFight - game.player.getLife());
            previousEnemy = enemy;
          }
          return {
            result: scene.result ?? "limit",
            rounds,
            life: Math.max(0, game.player.getLife()),
          };
        } finally {
          scene.gameState?.dispose();
          CardGameEvents.removeAllListeners();
        }
      },
    };
  } catch (error) {
    await close();
    throw error;
  }
}
