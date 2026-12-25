import { Card } from "../../Card";
import { CardGameEvents } from "../../Game/CardGame";
import { HealTarget, IEffect, IEffectContext, Keyword } from "../effect";
import type { IHealable } from "../../combat/Healable";

export class HealAlly implements IEffect {
  private keyword: Keyword = "Motivation";
  private healValue: number;
  constructor(
    value: number,
    private readonly healTarget: HealTarget,
  ) {
    this.healValue = value;
  }

  getKeyword(): Keyword {
    return this.keyword;
  }
  getDescription(): string {
    const value = Math.abs(this.healValue);
    const prefix = this.healValue >= 0 ? "+" : "-";
    const valueString = prefix + value;
    switch (this.healTarget) {
      case "targetAlly":
        return `Grants an allied minion ${valueString} health.`;
      case "self":
        return `Grants itself ${valueString} health`;
      case "player":
        return `Heals the player by ${valueString}`;
    }
  }

  onAttackStart(owner: Card, context: IEffectContext): void {
    let target: IHealable = this.healTarget === "player" ? context.player : owner;
    if (this.healTarget === "targetAlly") {
      const allies = context.player.getCardViews();
      if (!allies.length) return;
      target = allies[Phaser.Math.Between(0, allies.length - 1)].getCard();
    }

    target.heal(this.healValue, owner, this.keyword);
    CardGameEvents.emit("effectTriggered", {
      source: owner,
      keyword: this.keyword,
    });
  }
}
