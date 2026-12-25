export const profiles = {
  balanced: { attack: 2.4, health: 0.55, growth: 1.0, rerolls: 2 },
  tempo: { attack: 3.2, health: 0.42, growth: 0.65, rerolls: 3 },
  growth: { attack: 1.9, health: 0.67, growth: 1.6, rerolls: 2 },
};

function bodyScore(view, enemy, definition, profile) {
  const card = view.getCard();
  const hp = card.getHealth();
  const danger = enemy.getAttack();
  const boss = enemy.getType() === "Boss";
  const canSurvive = hp > danger;
  let score = card.getAttack() * profile.attack
    + Math.min(hp, danger + 2) * profile.health
    + Math.sqrt(Math.max(0, hp - danger - 2)) * profile.health;

  if (canSurvive) score += boss ? 2 : 1;
  for (const effect of definition.effects) {
    if (effect.type === "frenzyGain" && canSurvive) {
      score += effect.value * profile.growth * (effect.buffType === "attack" ? 2 : 1);
    }
    if (effect.type === "healAlly") {
      score += Math.max(0, effect.healValue) * profile.growth * 0.65;
    }
    if (effect.type === "vendettaBuffAlly") {
      const buff = effect.buffType === "attack" ? profile.attack : profile.health;
      score += effect.attackValue * buff * profile.growth * (canSurvive ? 0.35 : 0.8);
    }
    if (effect.type === "vendettaBuffShop") {
      score += effect.value * profile.growth * (effect.buffType === "attack" ? 3 : 1.8);
    }
  }
  return score;
}

function purchaseBonus(definition, allies, life, profile) {
  let bonus = 0;
  for (const effect of definition.effects) {
    if (effect.type !== "inspire" || effect.board !== "player") continue;
    if (effect.targets === "player") {
      if (effect.buffType === "health") {
        bonus += effect.value * (life < 12 ? 2.4 : 0.9);
      }
      continue;
    }
    const count = effect.targets === "allAllies" ? allies.length : Math.min(1, allies.length);
    const statWeight = effect.buffType === "attack" ? profile.attack : profile.health;
    bonus += effect.value * count * statWeight * profile.growth * 0.8;
    if (effect.buffType === "health" && effect.value < 0 && allies.length) {
      const lethal = allies.filter((view) => view.getCard().getHealth() <= -effect.value).length;
      bonus -= 2 * lethal / allies.length;
    }
  }
  return bonus;
}

export function createPolicy(profile) {
  return (game, enemy, definitionOf, observer) => {
    const player = game.player;
    const slots = player.getBoard().getSlots();
    const rate = (view) => bodyScore(view, enemy, definitionOf(view.getCard()), profile);
    let rerolls = 0;
    // At most twice the board size in buys/replacements, plus the reroll budget.
    for (let action = 0; action < slots.length * 2 + profile.rerolls; action++) {
      const allies = player.getCardViews();
      const free = slots.find((slot) => !slot.isOccupied());
      const weakest = free ? undefined : [...allies].sort((a, b) => rate(a) - rate(b))[0];
      const retained = weakest ? allies.filter((view) => view !== weakest) : allies;
      const gold = player.getResource() + (weakest?.getCard().getValue() ?? 0);
      const replacementCost = weakest ? rate(weakest) + 1.25 : 0;
      let choice;
      for (const offer of game.shop.getCardViews()) {
        const card = offer.getCard();
        const cost = card.getCost();
        if (cost > gold) continue;
        const definition = definitionOf(card);
        const bonus = purchaseBonus(definition, retained, player.getLife(), profile);
        const upgrade = rate(offer) + bonus - replacementCost - Math.max(0, cost - 1) * 0.6;
        if (upgrade <= 0) continue;
        const priority = upgrade / Math.sqrt(Math.max(1, cost));
        if (!choice || priority > choice.priority) choice = { offer, definition, priority };
      }

      if (choice) {
        const slot = free ?? weakest.getBoardSlot();
        if (weakest && !game.sellCard(weakest)) throw new Error("Simulation sale was rejected.");
        if (!game.dropOnBoard(choice.offer, slot)) throw new Error("Simulation purchase was rejected.");
        observer.buy(choice.definition);
        continue;
      }

      const reserve = allies.length ? Math.min(3, player.getTier() + 1) : 1;
      if (rerolls >= profile.rerolls || player.getResource() <= reserve) break;
      if (!game.rerollShop()) throw new Error("Simulation reroll was rejected.");
      rerolls++;
      observer.reroll();
    }

    // Against bosses, act with the largest hits before the boss gets extra attacks.
    // Against regular enemies, put survivors and growth effects earlier in the attack order.
    const orderScore = enemy.getType() === "Boss"
      ? (view) => view.getCard().getAttack() * 10 + view.getCard().getHealth() / 100
      : rate;
    const ordered = player.getCardViews().sort((a, b) => orderScore(b) - orderScore(a));
    ordered.forEach((view, index) => {
      if (view.getBoardSlot() !== slots[index]) game.dropOnBoard(view, slots[index]);
    });
  };
}
