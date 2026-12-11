"use client";

import Stories from "./Stories";
import type { Profile } from "@/lib/types";

/** Moments: the Instagram-shaped surface, backed by the story feed. */
export default function MomentsView({ profile }: { profile: Profile }) {
  return (
    <section className="surface" aria-label="Moments">
      <header className="surface-head">
        <h1>Moments</h1>
      </header>
      <div className="surface-scroll">
        <Stories profile={profile} variant="feed" />
      </div>
    </section>
  );
}
