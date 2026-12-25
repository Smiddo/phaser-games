import { Keyword } from "../effects/effect";

type Transaction = "buy" | "sell";

export class GameStatistics {
  private keywordsTriggered: Partial<Record<Keyword, number>> = {};
  private transactions = {
    buy: { count: 0, keywords: new Map<Keyword, number>() },
    sell: { count: 0, keywords: new Map<Keyword, number>() },
  };

  recordTransaction(type: Transaction, keywords: Iterable<Keyword>) {
    const transaction = this.transactions[type];
    transaction.count++;
    for (const keyword of new Set(keywords)) {
      if (keyword !== "Any") {
        transaction.keywords.set(keyword, (transaction.keywords.get(keyword) ?? 0) + 1);
      }
    }
  }

  getTransactionCount(type: Transaction, keyword: Keyword = "Any") {
    const transaction = this.transactions[type];
    return keyword === "Any" ? transaction.count : (transaction.keywords.get(keyword) ?? 0);
  }

  triggerKeyword(keyword: Keyword, amount?: number) {
    this.keywordsTriggered[keyword] =
      (this.keywordsTriggered[keyword] ?? 0) + (amount ?? 1);
  }

  getKeywordTriggers(keyword: Keyword) {
    if (keyword === "Any") return this.getOverallKeywordsTriggeres();
    return this.keywordsTriggered[keyword] ?? 0;
  }

  private getOverallKeywordsTriggeres() {
    let total = 0;
    for (const [k, v] of Object.entries(this.keywordsTriggered)) {
      total += v;
    }
    return total;
  }
}
