import { Card } from "../../Card";
import { IDamageable } from "../../combat/Damageable";
import { IEffect, IEffectContext, Keyword } from "../effect";

export type CleaveTarget = "random" | "randomNeighbour";

export class Cleave implements IEffect {
  constructor(private readonly target: CleaveTarget) {}
  getKeyword(): Keyword {
    return "Cleave";
  }
  getDescription(): string {
    return this.target === "random"
      ? "Also damages a random other minion."
      : "Also damages a minion in a slot directly beside the target.";
  }

  beforeAttack(
    owner: Card,
    target: IDamageable,
    context?: IEffectContext,
  ): void {
    if (!(target instanceof Card) || !context?.player.holdsCard(target)) return;
    const candidates = this.target === "randomNeighbour"
      ? context.player.getBoard().getAdjacentCards(target)
      : context.player.getCardViews().map((view) => view.getCard()).filter((card) => card !== target);
    if (!candidates.length) return;

    const extraTarget = candidates[Phaser.Math.Between(0, candidates.length - 1)];
    extraTarget.takeDamage(owner.getAttack(), owner);
  }
}
