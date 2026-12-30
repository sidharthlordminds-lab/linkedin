import type { Metadata } from "next";
import { Suspense } from "react";
import { LinkedInStudio } from "@/components/dashboard/linkedin-studio";

export const metadata: Metadata = { title: "Create studio" };

export default function StudioPage() {
  return <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Opening Create studio…</div>}><LinkedInStudio /></Suspense>;
}
