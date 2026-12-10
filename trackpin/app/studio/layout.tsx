import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Mon studio · TrackPin",
  robots: { index: false },
};

export default function StudioLayout({ children }: { children: React.ReactNode }) {
  return children;
}
