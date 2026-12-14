import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
export const metadata: Metadata = {
  title: "Together · BitchAt",
  description:
    "A space for two, with live chat, shared notes, games and a kitten.",
  manifest: "/together.webmanifest",
  appleWebApp: {
    capable: true,
    title: "Together",
    statusBarStyle: "black-translucent",
  },
};
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
  themeColor: "#100f1b",
};
export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
