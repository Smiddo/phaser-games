import { CardGameEvents } from "./Game/CardGame";
import { IAttacker, IDamageable, isAttacker } from "./combat/Damageable";
import { IHealEvent } from "./combat/events";
import { IHealable } from "./combat/Healable";
import { IEffect, IEffectContext, Keyword } from "./effects/effect";
import { ShopBuffDebuff } from "./Shop/ShopBuffsDebuffs";

const cardTypes = ["Minion", "Spell", "Item", "Boss"] as const;
export type cardType = (typeof cardTypes)[number];

export class Card implements IDamageable, IAttacker, IHealable {
  private name: string;
  private attack: number;
  private health: number;
  private dead = false;
  private resolvingDeath = false;
  private description: string | undefined;
  private imageKey: string;
  readonly effects: IEffect[] = [];
  private cost: number;
  private tier: number;
  private type: cardType;
  private value: number;

  constructor(
    name: string,
    attack: number,
    health: number,
    description: string | undefined,
    imageKey: string,
    effects: IEffect[],
    type: cardType,
    cost: number,
    tier: number,
    value: number,
  ) {
    this.name = name;
    this.attack = attack;
    this.health = health;
    this.dead = health <= 0;
    this.description = description;
    this.imageKey = imageKey;
    this.type = type;
    this.effects = effects;
    this.cost = cost;
    this.tier = tier;
    this.value = value;
    if (this.effects.length) {
      const keywords: Keyword[] = this.effects.map((e) => e.getKeyword());
      this.description = `${keywords.join("\n")}`;
    }
  }

  attackTarget(target: IDamageable, context: IEffectContext) {
    if (this.dead) return;
    this.effects.forEach((effect) =>
      effect.beforeAttack?.(this, target, context),
    );
    if (this.dead) return;
    const defender = isAttacker(target) ? target : undefined;
    const retaliation = defender?.getAttack();
    target.takeDamage(this.attack, this);
    if (defender && retaliation !== undefined) {
      this.takeDamage(retaliation, defender);
    }
    for (const effect of this.effects) {
      if (this.dead) break;
      effect.afterAttack?.(this, target, context);
    }
  }
  takeDamage(amount: number, source: IAttacker) {
    if (this.dead) return;
    const damage = this.effects.reduce(
      (value, effect) => effect.modifyIncomingDamage?.(value) ?? value,
      amount,
    );
    this.changeHealth(-damage, source instanceof Card ? source : undefined);
    CardGameEvents.emit("takeDamage", {
      source: source,
      target: this,
      amount: damage,
      killingBlow: this.dead,
    });
  }

  private changeHealth(delta: number, source?: Card) {
    this.health += delta;
    if (this.health > 0 || this.resolvingDeath) return;

    this.resolvingDeath = true;
    try {
      for (const effect of this.effects) {
        effect.beforeDeath?.(this, source);
      }
      if (this.health > 0) return;

      this.dead = true;
      this.health = 0;
      CardGameEvents.emit("cardDied", { card: this, source });
    } finally {
      this.resolvingDeath = false;
    }
  }
  attackStart(context: IEffectContext) {
    this.effects.forEach((effect) => effect.onAttackStart?.(this, context));
  }
  onShopSpawn(context: IEffectContext) {
    this.effects.forEach((effect) => effect?.onShopSpawn?.(this, context));
  }
  onBuy(context: IEffectContext) {
    this.effects.forEach((effect) => effect?.onBuy?.(this, context));
  }

  getDescription() {
    return this.description;
  }
  getName() {
    return this.name;
  }
  getTier() {
    return this.tier;
  }
  getType() {
    return this.type;
  }

  getHealth() {
    return this.health <= 0 ? 0 : this.health;
  }
  heal(amount: number, source?: Card, keyword?: Keyword) {
    if (this.dead) return;
    this.changeHealth(amount, source);
    if (this.dead) return;
    CardGameEvents.emit("healed", {
      target: this,
      amount: amount,
      source,
      keyword,
    } satisfies IHealEvent);
  }
  getAttack() {
    return this.attack;
  }
  addAttack(value: number) {
    if (this.dead) return;
    this.attack += value;
    CardGameEvents.emit("attackAdded", {
      target: this,
    });
  }
  getImageKey() {
    return this.imageKey;
  }
  getCost() {
    return this.cost ?? 0;
  }
  isDead() {
    return this.dead;
  }
  getValue() {
    return this.value;
  }

  getEffect<T extends IEffect>(
    effectType: new (...args: any[]) => T,
  ): T | undefined {
    return this.effects.find((effect) => effect instanceof effectType) as
      | T
      | undefined;
  }
}
