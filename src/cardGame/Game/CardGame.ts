import { Board, BoardSlot } from "../Board";
import { CardView } from "../CardView";
import { enemies, minions } from "../Cards/minions";
import { MyCardGameEvents } from "../combat/events";
import { config } from "../config";
import { Enemy } from "../Enemy";
import { Game, RunResult } from "./Game";
import { Player } from "../Player/Player";
import { Shop } from "../Shop/Shop";
import { ShopBuffDebuff } from "../Shop/ShopBuffsDebuffs";

export const CardGameEvents = new MyCardGameEvents();

type Drag = {
  pointer: Phaser.Input.Pointer;
  object: Phaser.GameObjects.Container;
  view: CardView;
  position: { x: number; y: number };
  previewSlot?: BoardSlot;
  displacedCard?: CardView;
};

export class CardGameScene extends Phaser.Scene {
  gameState?: Game;
  private drag?: Drag;

  preload() {
    [...minions, ...enemies].forEach((unit) =>
      this.load.image(unit.imageKey, unit.imagePath),
    );
    this.load.image("coins", "cardGame/Assets/coins.png");
  }

  create() {
    // The React menu can move the canvas while Phaser loads the card assets.
    this.scale.updateBounds();
    this.input.enabled = true;
    this.cameras.main.resetFX();
    this.events.once("shutdown", () => {
      this.gameState?.dispose();
      this.gameState = undefined;
      this.drag = undefined;
      CardGameEvents.removeAllListeners();
    });
    this.registerDragListeners();
    this.showGameMenu();
  }

  private showGameMenu() {
    const text = this.add
      .text(
        this.game.canvas.width / 2,
        this.game.canvas.height / 2,
        "START GAME",
        { fontSize: 48, color: "#990085" },
      )
      .setOrigin(0.5)
      .setInteractive();
    text.on("pointerover", () => text.setColor("#abbd08").setFontStyle("bold"));
    text.on("pointerout", () => text.setColor("#990085").setFontStyle(""));
    text.once("pointerdown", () => {
      text.destroy();
      this.startNewGame();
    });
  }

  showRunResult(result: RunResult) {
    this.input.enabled = false;
    const won = result === "won";
    const x = this.cameras.main.centerX;
    const y = this.cameras.main.centerY;
    const text = this.add
      .text(x, y, won ? "YOU WON" : "YOU DIED", {
        fontSize: 64,
        fontStyle: "bold",
        color: won ? "#ffe092" : "#f0efef",
      })
      .setOrigin(0.5)
      .setDepth(101);
    this.tweens.add({ targets: text, scale: { from: 0.8, to: 1 }, duration: 300 });

    if (won) {
      const sparkKey = "cardGameVictorySpark";
      if (!this.textures.exists(sparkKey)) {
        const spark = this.make.graphics({ x: 0, y: 0 }, false);
        spark.fillStyle(0xffda73).fillCircle(5, 5, 5);
        spark.generateTexture(sparkKey, 10, 10);
        spark.destroy();
      }
      this.add
        .particles(x, y, sparkKey, {
          emitting: false,
          lifespan: { min: 550, max: 1150 },
          speed: { min: 80, max: 340 },
          scale: { start: 0.8, end: 0.1 },
          alpha: { start: 1, end: 0 },
        })
        .setDepth(100)
        .explode(75);
    }

    this.time.delayedCall(500, () => {
      this.cameras.main.once("camerafadeoutcomplete", () => this.scene.restart());
      if (won) this.cameras.main.fadeOut(1500, 60, 42, 4);
      else this.cameras.main.fadeOut(1500, 125, 0, 0);
    });
  }

  private startNewGame() {
    const shop = new Shop(config.shopSlots, this);
    const enemy = new Enemy(1, this);
    enemy.hide();

    const player = new Player({
      resource: 3,
      life: config.player.life,
      name: "Smiddo",
      board: new Board(5, this),
      scene: this,
    });
    this.gameState = new Game(this, shop, new ShopBuffDebuff(), player, enemy);
  }

  isDragging() {
    return this.drag !== undefined;
  }

  private clearDropPreview(drag: Drag) {
    drag.previewSlot?.setDefaultBackground();
    const displaced = drag.displacedCard;
    if (displaced && drag.previewSlot?.getCardView() === displaced) {
      const position = drag.previewSlot.getGameObject().getWorldPoint();
      displaced.moveTo(position.x, position.y);
    }
    drag.previewSlot = undefined;
    drag.displacedCard = undefined;
    drag.view.showSellPreview(false);
    this.gameState?.highlightSellZone(false);
  }

  cancelDrag() {
    if (!this.drag) return;
    this.clearDropPreview(this.drag);
    const { view, position, object } = this.drag;
    view.moveTo(position.x, position.y);
    object.setDepth(config.DEPTH.CARD);
    this.drag = undefined;
  }

  private registerDragListeners() {
    type DragObject = Phaser.GameObjects.Container;
    type DropTarget = Phaser.GameObjects.Rectangle;

    this.input.on("dragstart", (pointer: Phaser.Input.Pointer, object: DragObject) => {
      const game = this.gameState;
      if (!game || game.phase !== "shop" || this.drag) return;
      const view: CardView | undefined = object.getData("cardView");
      if (!view || view.getCard().isDead()) return;

      if (view.getBoardSlot().getBoard() === game.shop && !game.player.canBuyCard(view)) {
        game.message.throwErrorText("Not enough resource!");
        return;
      }
      game.message.hide();
      this.drag = { pointer, object, view, position: view.getPosition() };
      object.setDepth(config.DEPTH.CARD + 1);
    });

    this.input.on("drag", (pointer: Phaser.Input.Pointer, object: DragObject, x: number, y: number) => {
      if (this.drag?.pointer === pointer && this.drag.object === object) {
        this.drag.view.moveTo(x, y);
      }
    });

    this.input.on("dragenter", (pointer: Phaser.Input.Pointer, object: DragObject, target: DropTarget) => {
      const drag = this.drag;
      const game = this.gameState;
      if (!game || drag?.pointer !== pointer || drag.object !== object) return;
      this.clearDropPreview(drag);

      const fromPlayer = drag.view.getBoardSlot().getBoard() === game.player.getBoard();
      if (target === game.sellZone && fromPlayer) {
        game.highlightSellZone(true);
        drag.view.showSellPreview(true);
        return;
      }

      const slot: BoardSlot | undefined = target.getData("boardSlot");
      if (!slot || (!fromPlayer && slot.isOccupied())) return;
      drag.previewSlot = slot;
      slot.highlightBackground();
      const other = slot.getCardView();
      if (fromPlayer && other && other !== drag.view) {
        drag.displacedCard = other;
        other.moveTo(drag.position.x, drag.position.y);
      }
    });

    this.input.on("dragleave", (pointer: Phaser.Input.Pointer, object: DragObject) => {
      if (this.drag?.pointer === pointer && this.drag.object === object) {
        this.clearDropPreview(this.drag);
      }
    });

    this.input.on("drop", (pointer: Phaser.Input.Pointer, object: DragObject, target: DropTarget) => {
      const drag = this.drag;
      const game = this.gameState;
      if (!game || drag?.pointer !== pointer || drag.object !== object) return;
      this.cancelDrag();
      const position = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
      if (!target.getBounds().contains(position.x, position.y)) return;

      if (target === game.sellZone) {
        game.sellCard(drag.view);
      } else {
        const slot: BoardSlot | undefined = target.getData("boardSlot");
        if (slot) game.dropOnBoard(drag.view, slot);
      }
    });

    this.input.on("dragend", (pointer: Phaser.Input.Pointer, object: DragObject) => {
      if (this.drag?.pointer === pointer && this.drag.object === object) this.cancelDrag();
    });
    this.input.on("pointerupoutside", (pointer: Phaser.Input.Pointer) => {
      if (this.drag?.pointer === pointer) this.cancelDrag();
    });
    this.input.on("gameout", () => this.cancelDrag());
  }
}
