import type { Card } from "../../Card";
import type { IDamageable } from "../../combat/Damageable";
import { CardGameEvents } from "../../Game/CardGame";
import type { IEffect, IEffectContext } from "../effect";

export class Inferno implements IEffect {
  constructor(
    private readonly damageCap: number,
    private readonly burnDamage: number,
  ) {}

  getKeyword() {
    return "Inferno" as const;
  }

  getDescription() {
    return `Takes at most ${this.damageCap} damage per hit. After attacking and surviving, deals ${this.burnDamage} damage to each other opposing minion.`;
  }

  modifyIncomingDamage(amount: number) {
    return Math.min(amount, this.damageCap);
  }

  afterAttack(owner: Card, target: IDamageable, context?: IEffectContext) {
    if (!context || context.player.isDead()) return;

    const opposingBoard = context.player.holdsCard(owner) ? context.enemyBoard : context.board;
    for (const view of opposingBoard.getCardViews()) {
      const card = view.getCard();
      if (card === target || card.isDead()) continue;
      // The card view can be removed synchronously by a lethal hit.
      CardGameEvents.emit("cardBurned", card);
      card.takeDamage(this.burnDamage, owner);
    }
  }
}
