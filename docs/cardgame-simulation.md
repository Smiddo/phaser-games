# CardGame-Balancing im Terminal

```sh
npm run simulate:cardgame
npm run simulate:cardgame -- --runs 2000 --seed 2026 --policy tempo
node Scripts/cardgame/simulate.mjs --runs 2000 --seed 2026 --json > balance.json
```

Standardmäßig laufen je 500 Runs mit `balanced`, `tempo` und `growth`.
`--policy` wählt ein Profil oder `all`. `--max-rounds` setzt das Limit pro Run
(Standard 120 Kämpfe). Runs am Limit erscheinen als eigene Kategorie. Dieselben
Optionen und dieselbe Spielversion liefern dieselben Ergebnisse. Die Profile
beginnen pro Run mit denselben Seeds. Shop und Kampf verwenden getrennte
Zufallsfolgen. Andere Entscheidungen können mehr Ziehungen verbrauchen.

## Bericht lesen

| Abschnitt | Aussage |
| --- | --- |
| Run outcomes | Siege, Niederlagen, Runs am Limit und Mittelwerte. Ein »opening pair« sind zwei Angebote, die zusammen mit dem Startgold bezahlbar sind. |
| Theoretical shop weights | Trefferchance einer konkreten Karte pro Slot und mindestens einmal pro fünf Slots. Die Spalte »Current tier per slot« zählt alle Karten des aktuellen Tiers zusammen. Die Rechnung setzt wie der aktuelle Shop gleichverteilte, unabhängige Ziehungen voraus. |
| Encounters | Wie viele Runs den Gegner erreicht und besiegt haben. Die Siegquote pro Gegner verwendet nur Runs, die ihn erreicht haben. Leben und Gold werden vor Einkäufen beim ersten Auftauchen gemessen. Der Board-Angriff wird nach dem Einkaufen vor dem ersten Kampf summiert. »HP lost« ist der Nettoverlust über die Kämpfe gegen den jeweiligen Gegner. |
| Keyword-scaled enemies | Gemessene Angriffswerte, Lebenspunkte und Keyword-Auslösungen beim Auftauchen. P90 ist der Wert, bei oder unter dem 90 % der erfassten Fälle liegen. Gegner, die kein Run erreicht, haben keine Stichprobe. |
| Card offers and buys | Beobachteter Anteil einer Karte an den Shop-Slots je Tier sowie Angebote und Käufe pro Run. »Buys / offers« zeigt, was das jeweilige Profil aus seinen Angeboten kauft. |

Die Simulation verwendet die Kartendefinitionen und die normalen Regeln für
Shop, Gold, Kampf, Todeseffekte und Gegnerfortschritt. Der Terminal-Adapter
überspringt Animationen. Die Profile sind nachvollziehbare Einkaufsheuristiken.
`tempo` gewichtet Angriff höher, `growth` Überleben und dauerhafte Effekte stärker,
und `balanced` liegt dazwischen. Die Gewichte stehen in
`Scripts/cardgame/policy.mjs` und im JSON-Bericht. Die Siegquoten beschreiben
diese Profile und dienen dem Vergleich von Änderungen.

Für einen Vorher-nachher-Vergleich dieselben Seeds und Profile verwenden.
Bei Barrel Boy zuerst Gegner-Siegquote, Board-Angriff und Lebensverlust
nebeneinanderlegen. Bei Änderungen am Kartenpool zusätzlich theoretische und
beobachtete Slot-Anteile vergleichen. Der direkte Node-Aufruf liefert für
Weiterverarbeitung reines JSON.
