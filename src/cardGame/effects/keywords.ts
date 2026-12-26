export const keywordDescriptions = {
  Cleave: "Damages another eligible minion during an attack.",
  Empowered: "Gains a bonus based on keyword activations so far in the run when the card appears.",
  Endurance: "Activates at the end of a fight if the card survives.",
  Frenzy: "Activates after the card attacks and survives the exchange.",
  Inferno: "Caps incoming damage per hit. After surviving its own attack, the card burns the other opposing minions.",
  Inspire: "Activates when the card is bought.",
  Motivation: "Activates when the card starts an attack.",
  Vendetta: "Activates when the card dies.",
} as const;

export type Keyword = keyof typeof keywordDescriptions | "Any";
