import { useEffect, useId, useRef } from "react";
import { createGame } from "./cardGame/createGame";
import { CardGameScene } from "./cardGame/Game/CardGame";
import { keywordDescriptions } from "./cardGame/effects/keywords";
import "./cardGame/KeywordJournal.css";

export function CardGame() {
  const containerRef = useRef<HTMLDivElement>(null);
  const gameRef = useRef<ReturnType<typeof createGame> | null>(null);
  const journalRef = useRef<HTMLDialogElement>(null);
  const pausedForJournal = useRef(false);
  const titleId = useId();

  useEffect(() => {
    if (!containerRef.current) return;

    const game = createGame(containerRef.current);

    gameRef.current = game;
    return () => {
      gameRef.current = null;
      pausedForJournal.current = false;
      game.destroy(true);
    };
  }, []);

  function openJournal() {
    const journal = journalRef.current;
    if (!journal || journal.open) return;
    journal.showModal();

    const game = gameRef.current;
    if (!game || game.isPaused) return;
    const scene = game.scene.getScenes(true).find((candidate) => candidate instanceof CardGameScene);
    if (scene?.gameState?.phase === "ended") return;
    scene?.cancelDrag();
    game.pause();
    pausedForJournal.current = true;
  }

  function closeJournal() {
    if (!pausedForJournal.current) return;
    pausedForJournal.current = false;
    gameRef.current?.resume();
  }

  return (
    <div>
      <button
        className="card-game-journal-button"
        type="button"
        aria-haspopup="dialog"
        onClick={openJournal}
      >
        Keyword Journal
      </button>
      <div ref={containerRef} className="card-game" />
      <dialog
        ref={journalRef}
        className="card-game-journal"
        aria-labelledby={titleId}
        onClose={closeJournal}
      >
        <header className="card-game-journal-header">
          <h2 id={titleId}>Keyword Journal</h2>
          <form method="dialog">
            <button type="submit" autoFocus>Close</button>
          </form>
        </header>
        <dl className="card-game-journal-entries">
          {Object.entries(keywordDescriptions).map(([keyword, description]) => (
            <div key={keyword}>
              <dt>{keyword}</dt>
              <dd>{description}</dd>
            </div>
          ))}
        </dl>
      </dialog>
    </div>
  );
}
