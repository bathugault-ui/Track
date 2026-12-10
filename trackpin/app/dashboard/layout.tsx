import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Tableau de bord · TrackPin",
  robots: { index: false },
};

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return children;
}
