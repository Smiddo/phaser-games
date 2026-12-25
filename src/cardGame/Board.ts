import type { CardGameScene } from "./Game/CardGame";
import type { Card } from "./Card";
import { CardView } from "./CardView";
import { config } from "./config";

export class BoardSlot {
  private backgroundStyle = {
    default: { color: 0x0a56ed, alpha: 0.1 },
    highlight: { color: 0xffffff, alpha: 0.5 },
  };
  private width: number = config.cardWidth;
  private height: number = config.cardHeight;
  private board!: Board;
  private cardView?: CardView;

  private background: Phaser.GameObjects.Rectangle;

  constructor(scene: Phaser.Scene) {
    this.background = scene.add
      .rectangle(0, 0, this.width, this.height, 0x0a56ed, 0.1)
      .setOrigin(0, 0)
      .setRounded(15)
      .setInteractive({ dropZone: true })
      .setData("boardSlot", this);
  }

  setBoard(board: Board) {
    this.board = board;
  }
  getBoard() {
    return this.board;
  }
  getGameObject() {
    return this.background;
  }
  placeCard(card: CardView) {
    this.cardView = card;
    card.setBoardSlot(this);
    const pos = this.background.getWorldPoint();
    card.moveTo(pos.x, pos.y);
  }

  getCard() {
    return this.cardView?.getCard();
  }
  setCardView(cardView: CardView | undefined) {
    this.cardView = cardView;
  }
  getCardView() {
    return this.cardView;
  }
  isOccupied() {
    return this.cardView?.getCard() !== undefined;
  }

  highlightBackground() {
    this.background.setFillStyle(
      this.backgroundStyle.highlight.color,
      this.backgroundStyle.highlight.alpha,
    );
  }
  setDefaultBackground() {
    this.background.setFillStyle(
      this.backgroundStyle.default.color,
      this.backgroundStyle.default.alpha,
    );
  }
}

export class Board {
  protected slots: BoardSlot[] = [];
  protected container: Phaser.GameObjects.Container;
  protected boardType: BoardType = "player";
  protected scene: CardGameScene;
  constructor(slotCount: number, scene: CardGameScene) {
    this.scene = scene;
    const canvas = {
      width: scene.game.canvas.width,
      height: scene.game.canvas.height,
    };
    const boardHeight = config.cardHeight + config.boardPadding * 2;

    const container = scene.add.container(0, 0);

    for (let i = 0; i < slotCount; i++) {
      const slot = new BoardSlot(scene);
      this.slots.push(slot);
      slot.setBoard(this);
      container.add(
        slot
          .getGameObject()
          .setPosition(
            i * config.cardWidth + i * config.boardPadding,
            config.boardPadding,
          ),
      );
    }
    container
      .setPosition(
        (scene.game.canvas.width -
          (config.cardWidth * this.slots.length +
            (this.slots.length - 1) * config.boardPadding)) /
          2,
        canvas.height - boardHeight - config.boardPadding,
      )
      .setDepth(config.DEPTH.BOARD);
    this.container = container;
  }
  setPosition({ x, y }: { x?: number; y?: number }) {
    this.container.setPosition(x ?? this.container.x, y ?? this.container.y);
  }
  setBoardType(type: BoardType) {
    this.boardType = type;
    for (const slot of this.slots) {
      if (type === "player") slot.getGameObject().setInteractive();
      else slot.getGameObject().disableInteractive();
    }
  }
  getBoardType() {
    return this.boardType;
  }

  hide() {
    this.container.setVisible(false);
    for (const slot of this.slots) {
      slot.getGameObject().disableInteractive();
      slot.getCardView()?.hide();
    }
  }
  show() {
    this.container.setVisible(true);
    for (const slot of this.slots) {
      if (this.boardType === "player") slot.getGameObject().setInteractive();
      slot.getCardView()?.show();
    }
  }

  getCardViews() {
    return this.slots.flatMap((slot) => {
      const view = slot.getCardView();
      return view ? [view] : [];
    });
  }

  getSlots(): readonly BoardSlot[] {
    return this.slots;
  }

  getAdjacentCards(target: Card) {
    const index = this.slots.findIndex((slot) => slot.getCard() === target);
    if (index < 0) return [];

    return [this.slots[index - 1], this.slots[index + 1]].flatMap((slot) => {
      const card = slot?.getCard();
      return card && !card.isDead() ? [card] : [];
    });
  }
}

type BoardType = "shop" | "player" | "enemy";
