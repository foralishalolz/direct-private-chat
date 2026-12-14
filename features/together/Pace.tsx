import { useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import type { Action } from "./api";
export default function Pace({ pace, act }: { pace: number; act: Action }) {
  const [open, toggle] = useState(false),
    [n, set] = useState(0),
    labels = ["Chill", "Flirty", "Tease", "No limits"];
  return (
    <>
      <button
        className="du-chip"
        onClick={() => {
          set(pace);
          toggle(true);
        }}
      >
        <SlidersHorizontal size={17} />
        {labels[pace]}
      </button>
      {open && (
        <div className="du-overlay">
          <section className="du-sheet">
            <h2>Our pace</h2>
            <p>Share a mood. Always ask before going further.</p>
            <input
              type="range"
              aria-label="Pace"
              min={0}
              max={3}
              value={n}
              onChange={(e) => set(+e.target.value)}
            />
            <div className="du-row">
              {labels.map((s, i) => (
                <button key={s} aria-pressed={n === i} onClick={() => set(i)}>
                  {s}
                </button>
              ))}
            </div>
            <button
              className="du-main"
              onClick={async () => {
                if (await act("pace", { n })) toggle(false);
              }}
            >
              Share {labels[n]}
            </button>
            <button className="du-link" onClick={() => toggle(false)}>
              Cancel
            </button>
          </section>
        </div>
      )}
    </>
  );
}
