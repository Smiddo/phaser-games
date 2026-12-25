## Projekt

Dieser workspace umfasst eine sammlung von games, die per github pages online laufen.

## Game

Wir bearbeiten vorerst ausschließlich das CardGame! Alle anderen games bleiben unangetastet.
Minions sind zu finden unter /src/cardGame/Cards/minions.ts
Sollten neue minions/cards nützlich sein, stehen unter /Scripts/Comfy/smiddo_battlegrounds_100_character_prompts.txt die textprompts für bisherige und weitere minions.
Der Comfy workflow existiert. Sofern der Agent oder Admin neue pngs damit erstellen möchte, wird der admin ausdrücklich darauf hingewiesen, ansonsten bleibt comfy geschlossen und nicht erreichbar

## Agent

- Der Agent erstellt und aktualisiert Dokumentationen in einem eigenen docs/ ordner. Diese dokumentationen sollten möglichst so angelegt und gepflegt werden, dass
  künftige Agents einen tokensparenden einblick bekommen ohne das gesamte projekt zu durchsuchen.
- Der Agent erstellt automatisierte test, wo immer sie als sinnvoll erachtet werden, oder auf anforderung des admin

## Tests

- Tests sollten niemals in ihren Assertions abgeschwächt werden, nur damit sie grün werden.
- Rote Tests werden dem admin genannt und lösungen vorgeschlagen.

## Externe libraries

- Libraries sollten nur eingebunden werden, wenn sie etabliert sind und es eine deutliche Aufwandsersparnis darstellen
