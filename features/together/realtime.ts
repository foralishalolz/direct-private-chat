import { useCallback, useRef, useState, useEffect } from "react";
import { db } from "@/lib/supabase";
import { request, feedback, type Action, type Room } from "./api";
import type { RealtimeChannel } from "@supabase/supabase-js";
export function useDuo(uid: string, notify: (s: string) => void) {
  const [room, set] = useState<Room>(),
    [error, fail] = useState(""),
    [draft, ghost] = useState(""),
    [live, online] = useState(false);
  const current = useRef<Room | undefined>(undefined),
    wire = useRef<RealtimeChannel | null>(null),
    generation = useRef(0);
  const act = useCallback<Action>(
    async (op, p = {}) => {
      const g = generation.current;
      try {
        const data = await request(op, p);
        if (g !== generation.current) return false;
        const old = current.current;
        if (old?.id === data.id && old && old.rev > data.rev) return true;
        if (old?.id !== data.id) {
          generation.current++;
          ghost("");
        }
        if (data.id && old?.id === data.id) {
          if (!data.code && data.members.length === 1) data.code = old.code;
          if (
            data.lastPulse &&
            data.lastPulse.id !== old.lastPulse?.id &&
            data.lastPulse.sender_id !== uid
          ) {
            feedback("pulse");
            notify("Your partner misses you ♥");
          }
          if (
            data.rev === old.rev &&
            data.typing === old.typing &&
            data.receipts === old.receipts &&
            data.today === old.today &&
            op === "state"
          ) {
            fail("");
            return true;
          }
        }
        current.current = data;
        set(data);
        fail("");
        return true;
      } catch (e) {
        const m = (e as Error).message || "Connection lost. Try again.";
        if (
          !current.current ||
          m === "Space unavailable." ||
          m.includes("Sign in to continue")
        )
          fail(m);
        else if (op !== "state") notify(m);
        return false;
      }
    },
    [notify, uid],
  );
  const id = room?.id;
  useEffect(() => {
    void act("state");
    const resume = () => {
      if (!document.hidden) void act("state");
    };
    window.addEventListener("online", resume);
    document.addEventListener("visibilitychange", resume);
    return () => {
      generation.current++;
      window.removeEventListener("online", resume);
      document.removeEventListener("visibilitychange", resume);
    };
  }, [act]);
  useEffect(() => {
    if (!id) return;
    let stale = false,
      timer: number,
      refresh: number;
    const client = db(),
      ch = client.channel("duo:" + id, {
        config: { private: true, broadcast: { self: false } },
      });
    wire.current = ch;
    ch.on("broadcast", { event: "sync" }, () => {
      clearTimeout(refresh);
      refresh = window.setTimeout(() => void act("state"), 45);
    })
      .on("broadcast", { event: "draft" }, ({ payload }) => {
        if (stale || document.hidden || typeof payload?.text !== "string")
          return;
        ghost(payload.text.slice(0, 2000));
        clearTimeout(timer);
        timer = window.setTimeout(() => ghost(""), 5500);
      })
      .subscribe((status) => {
        if (stale) return;
        online(status === "SUBSCRIBED");
        if (status === "SUBSCRIBED") void act("state");
      });
    return () => {
      stale = true;
      clearTimeout(timer);
      clearTimeout(refresh);
      wire.current = null;
      online(false);
      void client.removeChannel(ch);
    };
  }, [act, id]);
  useEffect(() => {
    if (!id) return;
    const t = setInterval(
      () => {
        if (!document.hidden) void act("state");
      },
      live ? 45000 : 3500,
    );
    return () => clearInterval(t);
  }, [live, act, id]);
  const broadcast = useCallback((text: string) => {
    if (wire.current?.state === "joined")
      void wire.current.send({
        type: "broadcast",
        event: "draft",
        payload: { text },
      });
  }, []);
  return { room, act, error, live, draft, broadcast };
}
