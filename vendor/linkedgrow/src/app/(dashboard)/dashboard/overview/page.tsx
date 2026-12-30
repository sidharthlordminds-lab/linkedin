import type { Metadata } from "next";
import { HomeContent } from "../home-content";
export const metadata: Metadata = { title: "Overview" };
export default function OverviewPage() {
  return <HomeContent />;
}
