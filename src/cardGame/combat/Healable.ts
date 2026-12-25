import type { Card } from "../Card";
import type { Keyword } from "../effects/effect";

export interface IHealable {
  heal(amount: number, source?: Card, keyword?: Keyword): void;
}
