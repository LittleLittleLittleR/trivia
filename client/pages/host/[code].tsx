import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/router";
import { getSocket, keepJoined } from "../../lib/socket";
import { HostView } from "../../lib/types";

// Some questions accept several answers, e.g. ["70", "72"] is shown as "70 or 72".
function formatAnswer(answer: string | string[] | null): string {
  return Array.isArray(answer) ? answer.join(" or ") : answer ?? "";
}

export default function HostPage() {
  const router = useRouter();
  const { code, token } = router.query as { code?: string; token?: string };
  const [view, setView] = useState<HostView | null>(null);
  const [error, setError] = useState("");
  // False while the connection is down. Clicks are ignored then, because Socket.io would save them up
  // and replay them later, when the game may have moved on.
  const [joined, setJoined] = useState(false);
  const [answerNote, setAnswerNote] = useState("");

  useEffect(() => {
    if (!router.isReady || !code || !token) return;
    const socket = getSocket();

    function onState(v: HostView) {
      setView(v);
    }
    function onEnded() {
      router.push("/");
    }
    socket.on("state", onState);
    socket.on("game_ended", onEnded);
    function join() {
      socket.emit("host_join", { code, token }, (res: any) => {
        if (res?.ok) {
          setJoined(true);
          setError("");
        } else {
          setView(null);
          setError("Could not connect to this game. It may have ended.");
        }
      });
    }
    const stopRejoining = keepJoined(socket, join, () => setJoined(false));

    return () => {
      stopRejoining();
      socket.off("state", onState);
      socket.off("game_ended", onEnded);
    };
  }, [router.isReady, code, token]);

  function startGame() {
    if (!joined) return;
    const socket = getSocket();
    socket.emit("start_game", { code, token }, (res: any) => {
      if (!res?.ok) setError(res?.error || "Could not start game");
    });
  }

  function selectCell(category: string, points: number) {
    if (!joined) return;
    const socket = getSocket();
    socket.emit("select_cell", { code, token, category, points }, (res: any) => {
      if (!res?.ok) setError(res?.error || "Could not select cell");
    });
  }

  function submitGuess() {
    if (!joined || answerNote.trim().length === 0) return;
    const socket = getSocket();
    socket.emit("submit_guess", { code, token, guess: answerNote }, () => setAnswerNote(""));
  }

  function forceReveal() {
    if (!joined) return;
    const socket = getSocket();
    socket.emit("force_reveal", { code, token });
  }

  function continueToBoard() {
    if (!joined) return;
    const socket = getSocket();
    socket.emit("continue_to_board", { code, token });
  }

  function endGame() {
    if (!joined) return;
    if (!confirm("End the game for everyone? This can't be undone.")) return;
    const socket = getSocket();
    socket.emit("end_game", { code, token }, (res: any) => {
      if (res?.ok) router.push("/");
    });
  }

  if (!view) {
    return (
      <div className="center-page">
        <div className="subtitle">{error || "Connecting..."}</div>
      </div>
    );
  }

  const picker = view.players.find((p) => p.id === view.currentPickerId);
  const buzzedPlayer = view.players.find((p) => p.id === view.currentQuestion?.buzzedPlayerId);

  return (
    <div className={`host-page ${view.phase === "BOARD" ? "board-mode" : ""}`}>
      <div className="host-header">
        {!joined && <div className="connection-banner" role="status">Connection lost. Reconnecting...</div>}
        <div className="host-top-row">
          <div className="brand" style={{ fontSize: "1.3rem", marginBottom: 2 }}>🏆 TRIVIA SHOWDOWN — HOST</div>
          <button className="btn-danger btn-small" onClick={endGame}>
            End Game
          </button>
        </div>
        <div className="board-code">
          Players join at <b>{typeof window !== "undefined" ? window.location.origin : ""}</b> with code{" "}
          <b>{view.code}</b>
        </div>

        <div className="scoreboard">
          {view.players.map((p) => (
            <div
              key={p.id}
              className={`score-chip ${p.id === view.currentPickerId ? "picker" : ""} ${!p.connected ? "disconnected" : ""}`}
            >
              <span className="dot" />
              {p.name}
              <span className="pts">{p.score}</span>
            </div>
          ))}
        </div>

        {error && <div className="error-msg">{error}</div>}
      </div>

      {view.phase === "LOBBY" && (
        <div className="card">
          <p style={{ marginTop: 0 }}>
            Waiting for players to join... ({view.players.length} joined)
          </p>
          <button className="btn-primary" style={{ width: "100%" }} onClick={startGame}>
            Start Game
          </button>
        </div>
      )}

      {view.phase === "BOARD" && (
        <div className="board-wrap">
          {picker && <div className="turn-banner">🎯 {picker.name}, pick a category and point value!</div>}
          <div className="board-grid">
            {view.categories.map((cat) => (
              <div className="board-cat-header" key={cat}>
                {cat}
              </div>
            ))}
            {[100, 200, 300, 400, 500].map((pts) =>
              view.categories.map((cat) => {
                const cell = view.cells.find((c) => c.category === cat && c.points === pts)!;
                return (
                  <div
                    key={`${cat}-${pts}`}
                    className={`board-cell ${cell.used ? "used" : "clickable"}`}
                    onClick={() => !cell.used && selectCell(cat, pts)}
                  >
                    {cell.used ? "" : pts}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {view.phase === "COUNTDOWN" && view.currentQuestion && (
        <div className="question-card">
          <div className="question-topic">
            {view.currentQuestion.category} — {view.currentQuestion.points} pts
          </div>
          <div className="countdown-label">Get ready...</div>
          <div className="countdown-display">
            <div key={view.countdownValue} className="countdown-number">
              {view.countdownValue}
            </div>
          </div>
        </div>
      )}

      {(view.phase === "REVEALING" || view.phase === "BUZZED" || view.phase === "REVEAL_ANSWER") &&
        view.currentQuestion && (
          <div className="question-card">
            <div className="question-topic">
              {view.currentQuestion.category} — {view.currentQuestion.points} pts
            </div>
            <div className="question-text">
              {view.currentQuestion.revealedText}
              {view.phase === "REVEALING" && !view.currentQuestion.fullyRevealed && <span className="cursor-blink" />}
            </div>

            {view.phase === "REVEALING" && (
              <div className="answer-row">
                <button className="btn-secondary" onClick={forceReveal}>
                  No buzz — reveal answer
                </button>
              </div>
            )}

            {view.phase === "BUZZED" && buzzedPlayer && (
              <>
                <div className="buzzed-banner">🔔 {buzzedPlayer.name} buzzed in!</div>
                <div className="field" style={{ marginTop: 12, textAlign: "left" }}>
                  <label>What did they say?</label>
                  <input
                    type="text"
                    value={answerNote}
                    onChange={(e) => setAnswerNote(e.target.value)}
                    placeholder="Type their guess here..."
                    autoFocus
                    onKeyDown={(e) => e.key === "Enter" && submitGuess()}
                  />
                </div>
                <div className="answer-row">
                  <button className="btn-primary" onClick={submitGuess} disabled={answerNote.trim().length === 0}>
                    Submit Guess
                  </button>
                </div>
              </>
            )}

            {view.phase === "REVEAL_ANSWER" && (
              <>
                {view.currentQuestion.resultType === "correct" ? (
                  <div className="buzzed-banner">
                    ✅ {view.players.find((p) => p.id === view.currentQuestion?.winnerId)?.name || "Player"} got it right!
                  </div>
                ) : (
                  <div className="buzzed-banner" style={{ background: "rgba(230,57,70,0.15)", borderColor: "rgba(230,57,70,0.5)" }}>
                    ❌ Nobody got it
                  </div>
                )}
                <div className="answer-reveal">Answer: {formatAnswer(view.currentQuestion.answer)}</div>
                <div className="answer-row">
                  <button className="btn-primary" onClick={continueToBoard}>
                    Continue
                  </button>
                </div>
              </>
            )}
          </div>
        )}
    </div>
  );
}