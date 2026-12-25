import { Board } from "../Board";
import { CardGameEvents, CardGameScene } from "../Game/CardGame";
import { CardView } from "../CardView";
import { IDamageable } from "../combat/Damageable";
import { IHealable } from "../combat/Healable";
import { PlayerView } from "./PlayerView";
import { Card } from "../Card";
import { IHealEvent } from "../combat/events";
import type { Keyword } from "../effects/effect";

export class Player implements IDamageable, IHealable {
  private resource: number;
  private health: number;
  private name: string;
  private board: Board;
  private view: PlayerView;
  private tier: number;

  constructor({
    resource,
    life,
    name,
    board,
    scene,
  }: {
    resource: number;
    life: number;
    name: string;
    board: Board;
    scene: CardGameScene;
  }) {
    this.health = life;
    this.resource = resource;
    this.name = name;
    this.board = board;
    this.view = new PlayerView(this, scene);
    this.tier = 1;
  }

  getTier() {
    return this.tier;
  }
  increaseTier() {
    this.tier++;
  }

  getLife() {
    return this.health;
  }

  getHealthPosition() {
    return this.view.getHealthPosition();
  }
  addLife(value: number) {
    this.health += value;
  }

  canBuyCard(card: CardView) {
    return this.resource - card.getCard().getCost() >= 0;
  }

  holdsCard(card: Card): boolean {
    return this.getCardViews().some((view) => view.getCard() === card);
  }

  isDead() {
    return this.health <= 0;
  }
  getResource() {
    return this.resource;
  }
  addResource(value: number) {
    this.resource += value;
    this.view.updateResourceDisplay(this.resource);
  }
  getName() {
    return this.name;
  }

  getCardViews() {
    return this.board.getCardViews().filter((view) => !view.getCard().isDead());
  }
  getBoard() {
    return this.board;
  }
  takeDamage(value: number): void {
    if (this.isDead()) return;
    this.addLife(-value);
    this.view.updateHealthDisplay();
    if (this.getLife() <= 0) {
      CardGameEvents.emit("gameOver", true);
    }
  }
  heal(value: number, source?: Card, keyword?: Keyword): void {
    if (this.isDead()) return;
    if (value < 0) {
      this.takeDamage(-value);
      return;
    }
    this.addLife(value);
    CardGameEvents.emit("healed", {
      target: this,
      amount: value,
      source,
      keyword,
    } satisfies IHealEvent);
    this.view.updateHealthDisplay();
  }
}
