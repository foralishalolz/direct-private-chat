import { useEffect, useState } from "react";
import {
  Star,
  Moon,
  Sun,
  Heart,
  Gamepad2,
  Cookie,
  Pencil,
  Sparkles,
} from "lucide-react";
import { type Action, type Room, feedback } from "./api";
import World from "./World";
type Props = { room: Room; act: Action };
export function Pet({ room: r, act }: Props) {
  const [now, time] = useState(Date.now()),
    [trick, animate] = useState("");
  useEffect(() => {
    const t = setInterval(() => time(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const care = [
    { key: "fed", label: "Feed", icon: Cookie, at: r.fed },
    { key: "played", label: "Play", icon: Gamepad2, at: r.played },
    { key: "hugged", label: "Hug", icon: Heart, at: r.hugged },
  ];
  const count = care.filter(
    (x) => x.at && now - Date.parse(x.at) < 86400000,
  ).length;
  return (
    <div className="du-scroll">
      <div className="du-row">
        <h1>{r.pet}</h1>
        <button
          className="du-circle"
          aria-label="Rename pet"
          onClick={() => {
            let name = prompt(
              "Name your kitten (up to 18 characters)",
              r.pet,
            )?.trim();
            if (name && name.length <= 18) void act("name", { body: name });
          }}
        >
          <Pencil size={17} />
        </button>
      </div>
      <div className={"du-pet " + (trick ? "trick" : "")}>
        <World pet wear={r.wear} />
        <span>
          Level {1 + Math.floor(r.xp / 50)} ·{" "}
          {count === 3 ? "Purring" : count ? "Curious" : "Sleepy"}
        </span>
      </div>
      <div className="du-row">
        <strong>{r.xp} XP</strong>
        <progress value={r.xp % 50} max="50" />
        <small>{50 - (r.xp % 50)} to level up</small>
      </div>
      <div className="du-trio">
        {care.map(({ label, key, icon: I, at }) => {
          const secs = at ? Math.ceil(60 - (now - Date.parse(at)) / 1000) : 0;
          return (
            <button
              key={key}
              disabled={secs > 0}
              onClick={async () => {
                feedback();
                if (await act("care", { item: key })) {
                  time(Date.now());
                  animate(key);
                  setTimeout(() => animate(""), 800);
                }
              }}
            >
              <I />
              {secs > 0 ? secs + "s" : label}
            </button>
          );
        })}
      </div>
      <p>Each care action earns 5 XP and 2 shared stars.</p>
      <h2>Pet wardrobe</h2>
      {["bow", "bloom", "crown"].map((item, i) => (
        <button
          key={item}
          className="du-block du-row"
          onClick={() => act("wear", { item: item === r.wear ? "" : item })}
        >
          <b>{["🎀 Ribbon", "🌸 Blossom", "👑 Crown"][i]}</b>
          {r.wear === item
            ? "Take off"
            : r.gear.includes(item)
              ? "Wear"
              : "Buy · " + [10, 20, 40][i] + " ★"}
        </button>
      ))}
    </div>
  );
}
export function Games({ room: r, act }: Props) {
  const [busy, wait] = useState(false);
  const mine = r.turn === r.seat,
    can = mine && !busy && !r.winner,
    who = (seat: number) => r.members.find((m) => m.seat === seat)?.name;
  async function move(n: number) {
    if (!can) return;
    wait(true);
    feedback();
    await act("move", { round: r.round_id, n, stars: r.stars, board: r.board });
    wait(false);
  }
  return (
    <div className="du-scroll">
      <h1>Play together</h1>
      <p>Finish a round to earn 10 stars for your kitten.</p>
      <div className="du-row du-score">
        {r.members.map((m) => (
          <span key={m.id}>
            {m.seat === 1 ? <Moon /> : <Sun />}
            {m.name} · {m.wins} wins
          </span>
        ))}
      </div>
      {r.game && (
        <section className="du-block du-play">
          <h2>{r.game === "line" ? "Starline" : "Last Light"}</h2>
          <p>
            {r.game === "line"
              ? "Connect three symbols in a row, column or diagonal."
              : "Take 1 to 3 stars. Whoever takes the last one loses."}
          </p>
          <strong>
            {r.winner
              ? (r.winner === 3 ? "Draw" : who(r.winner) + " won!") + " · +10 ★"
              : mine
                ? "Your turn"
                : who(r.turn) + "’s turn"}
          </strong>
          {r.game === "line" ? (
            <div className="du-grid">
              {[...r.board].map((s, i) => (
                <button
                  key={i}
                  aria-label={"Tile " + (i + 1)}
                  disabled={!can || s !== "."}
                  onClick={() => move(i)}
                >
                  {s === "1" ? <Moon /> : s === "2" ? <Sun /> : null}
                </button>
              ))}
            </div>
          ) : (
            <>
              <div className="du-stars">
                {Array.from({ length: r.stars }, (_, i) => (
                  <Star key={i} fill="currentColor" />
                ))}
              </div>
              {!r.winner && (
                <div className="du-trio">
                  {[1, 2, 3].map((n) => (
                    <button
                      key={n}
                      disabled={!can || r.stars < n}
                      onClick={() => move(n)}
                    >
                      Take {n}
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
        </section>
      )}
      {(!r.game || r.winner > 0) &&
        ["line", "lights"].map((item, i) => (
          <button
            className="du-block du-pick"
            onClick={() => act("start", { item })}
            key={item}
          >
            {i ? <Sparkles /> : <Moon />}
            <div>
              <h2>{i ? "Last Light" : "Starline"}</h2>
              <p>
                {i
                  ? "Leave the last star to your partner."
                  : "Race to align three on a 4×4 sky."}
              </p>
            </div>
            <b>Play</b>
          </button>
        ))}
    </div>
  );
}
