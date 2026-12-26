# CardGame – Run, Kartentod und Shop

## Run-Ende

Bei 0 Leben oder weniger verliert der Spieler. Der letzte Boss muss tatsächlich
sterben, damit der Spieler gewinnt. Der Kampf löst zunächst den Schlagabtausch
und die Todeseffekte auf. Danach beendet ein Sieg die Runde direkt.

Sobald das Ergebnis feststeht, verarbeitet die Szene keine Spielaktionen mehr.
Nach rund zwei Sekunden kehrt sie zu `START GAME` zurück. Ein neuer Run beginnt
mit frischem Board, Shop und neuen Statistiken.

## Kartentod

Kampfschaden und negative Lebenswerteffekte lösen bei 0 Kartenleben oder weniger
denselben Ablauf aus:

1. Die Karte führt ihre `beforeDeath`-Hooks in Kartenreihenfolge aus. Die Hooks
   können sie durch einen positiven Lebenswert retten. Weitere Lebensänderungen
   innerhalb dieses Ablaufs starten keinen verschachtelten Todesversuch für
   dieselbe Karte.
2. Bleibt die Karte bei 0 Leben oder weniger, wird ihr Tod endgültig. Sie kann ab
   diesem Zeitpunkt weder ausgewählt noch geheilt werden. Ihre `afterDeath`-Hooks
   laufen einmal, anschließend wird der Slot freigegeben und die Kartenansicht
   entfernt.

Beide Treffer im Schlagabtausch gelten auch dann, wenn der erste tödlich war.
Frenzy läuft anschließend für einen überlebenden Angreifer. Endurance läuft für
überlebende Karten am Ende einer Runde, wenn der Run weitergeht.

## Cleave und Motivation

Nachbar-Cleave trifft höchstens ein zusätzliches Minion. Zur Auswahl stehen nur
lebende Karten in den Slots direkt links und rechts vom Hauptziel. Ein leerer
Slot wird nicht übersprungen. Zufalls-Cleave kann jedes andere lebende Minion
auf dem Zielboard treffen.

Motivation gewährt die Lebenspunkte beim Angriffsstart. Der goldene Schweif
zeigt danach die Verbindung von der auslösenden Karte zum tatsächlichen Ziel.
Der Lichtimpuls und die Lebensanzeige am Ziel laufen parallel zum Kampf.

## Inferno und Keyword Journal

Queen Cinder hat 9 Angriff, 21 Leben und Inferno. Sie nimmt pro Treffer
höchstens 4 Schaden. Nach jedem eigenen Angriff, den sie überlebt, erhalten
alle anderen gegnerischen Minions 3 Schaden. Bei einem Angriff auf den Spieler
betrifft der Zusatzschaden alle seine Minions. Bei einem Gegentreffer allein
wird die Aura nicht ausgelöst. Die Aura und das Schadenslimit erhöhen die
Keyword-Auslösungszähler nicht. So bleibt ihre Wirkung auf später skalierende
Gegner wie in der getesteten Variante.
Auf jedem von der Aura getroffenen Minion steigen kurz Feuerpartikel auf, auch
wenn das Minion dabei stirbt.

Der Button `Keyword Journal` oberhalb des Spielfelds öffnet das Glossar und
pausiert die Partie bis zum Schließen. Die konkreten Zahlen und Ziele der
einzelnen Karte stehen weiterhin in ihrer Hover-Beschreibung.

## Handel und Statistik

Zum Kaufen wird eine Shop-Karte auf einen freien eigenen Slot gezogen. Zum
Verkaufen wird eine lebende eigene Karte auf `Sell Card` gezogen. Die Vorschau
zeigt vor dem Loslassen den Erlös. Der Verkauf gibt den Slot frei, funktioniert
auch bei vollem Shop und löst keine Todeseffekte aus.

`GameStatistics.getTransactionCount("buy" | "sell", keyword?)` liefert die Anzahl
der erfolgreichen Transaktionen für den Run. Ohne Keyword liefert die Methode
die Gesamtzahl. Je Karte zählt jedes unterschiedliche Keyword einmal, auch wenn
mehrere Effekte dieses Keyword haben. Beim Kauf steht der aktualisierte Zähler
bereits im `onBuy`-Hook bereit. Effekt-Auslösungen werden weiterhin separat
gezählt.

Die CardGame-Regressionstests laufen mit `npm run test:cardgame`.
