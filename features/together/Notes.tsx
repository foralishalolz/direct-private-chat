import { useState } from "react";
import { Pin, Trash2, Plus } from "lucide-react";
import type { Room, Action } from "./api";
export default function Notes({ room: r, act }: { room: Room; act: Action }) {
  const [text, set] = useState(""),
    [color, pick] = useState(0),
    [saving, wait] = useState(false);
  return (
    <div className="du-scroll">
      <h1>Our notes</h1>
      <p>Little reminders, big plans and everything in between.</p>
      <form
        className="du-block"
        onSubmit={async (e) => {
          e.preventDefault();
          wait(true);
          if (await act("note", { body: text, n: color })) set("");
          wait(false);
        }}
      >
        <textarea
          rows={3}
          maxLength={600}
          placeholder="Leave a note…"
          aria-label="Write a note"
          value={text}
          onChange={(e) => set(e.target.value)}
        />
        <div className="du-row">
          {["Rose", "Lilac", "Honey", "Mint"].map((v, n) => (
            <button
              key={n}
              type="button"
              aria-label={v}
              className={"du-dot c" + n}
              aria-pressed={color === n}
              onClick={() => pick(n)}
            />
          ))}
          <button className="du-chip" disabled={!text.trim() || saving}>
            <Plus size={16} />
            Add note
          </button>
        </div>
      </form>
      <div className="du-cards">
        {r.notes.map((n) => (
          <article key={n.id} className={"c" + n.color}>
            <div>{n.body}</div>
            <footer>
              <b>{r.members.find((x) => x.id === n.author_id)?.name}</b>
              <button
                aria-label="Pin note"
                onClick={() => act("pin", { id: n.id })}
              >
                <Pin size={18} fill={n.pinned ? "currentColor" : "none"} />
              </button>
              <button
                aria-label="Delete note"
                onClick={() =>
                  confirm("Delete this note for both of you?") &&
                  act("remove", { id: n.id })
                }
              >
                <Trash2 size={17} />
              </button>
            </footer>
          </article>
        ))}
      </div>
    </div>
  );
}
