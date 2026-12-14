import { Heart } from "lucide-react";
import { useState } from "react";
import { feedback, type Room, type Action } from "./api";
export default function MissYou({ room, act }: { room: Room; act: Action }) {
  const [sent, set] = useState(false);
  return (
    <button
      className="du-chip du-pulse"
      title={room.total + " hearts in all"}
      disabled={sent}
      onClick={async () => {
        feedback("pulse");
        set(true);
        if (await act("pulse")) setTimeout(() => set(false), 2100);
        else set(false);
      }}
    >
      <Heart fill="currentColor" size={17} />
      {sent ? "Sent!" : "Miss you"} · {room.today}
    </button>
  );
}
