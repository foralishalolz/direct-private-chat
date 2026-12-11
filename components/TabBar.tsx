"use client";

import { Aperture, MessageCircle, Phone, UserRound } from "lucide-react";
import { haptic } from "@/lib/haptics";

export type Surface = "messages" | "moments" | "phone" | "profile";

const TABS = [
  { id: "messages", label: "Messages", Icon: MessageCircle },
  { id: "moments", label: "Moments", Icon: Aperture },
  { id: "phone", label: "Phone", Icon: Phone },
  { id: "profile", label: "Profile", Icon: UserRound },
] as const;

/** Floating Liquid Glass tab bar: four consumer surfaces, nothing else. */
export default function TabBar({ surface, unread, onChange }: {
  surface: Surface;
  unread: number;
  onChange: (surface: Surface) => void;
}) {
  return (
    <nav className="tabbar" aria-label="Primary navigation">
      {TABS.map(({ id, label, Icon }) => (
        <button
          key={id}
          type="button"
          aria-label={label}
          aria-current={surface === id ? "page" : undefined}
          onClick={() => { haptic("light"); onChange(id); }}
        >
          <Icon aria-hidden="true" />
          <span>{label}</span>
          {id === "messages" && unread > 0 && <span className="tab-badge" aria-hidden="true">{unread > 99 ? "99+" : unread}</span>}
        </button>
      ))}
    </nav>
  );
}
