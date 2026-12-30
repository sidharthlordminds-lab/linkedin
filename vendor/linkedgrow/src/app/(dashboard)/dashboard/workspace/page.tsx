import type { Metadata } from "next";
import { LinkedInWorkspace } from "@/components/dashboard/linkedin-workspace";

export const metadata: Metadata = { title: "LinkedIn workspace" };

export default function WorkspacePage() {
  return <LinkedInWorkspace />;
}
