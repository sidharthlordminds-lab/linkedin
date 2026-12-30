import type { Metadata } from "next";
import { AgentsContent } from "./agents-content";

export const metadata: Metadata = {
  title: "Lead Generation",
};

export default function AgentsPage() {
  return <AgentsContent />;
}
