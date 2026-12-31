import {ModulePermissionBoundary} from "@/components/dashboard/module-permission-boundary";
import {SellbirdDock} from "@/components/dashboard/sellbird-dock";
import { auth } from "@/lib/auth";
import { Sidebar } from "@/components/dashboard/sidebar";
import { Topbar } from "@/components/dashboard/topbar";
import { SidebarProvider } from "@/components/dashboard/sidebar-context";
import { CrumbProvider } from "@/components/dashboard/crumb-context";
import { SessionProvider } from "@/components/providers/session-provider";
import { LiveTicker } from "@/components/dashboard/agents/live-ticker";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Resolved here rather than in the root layout on purpose: the root layout
  // also wraps the marketing pages, and awaiting auth() there would read
  // cookies and turn every statically generated page dynamic. Handing the
  // session to the provider means useSession() is populated on first render
  // instead of costing a /api/auth/session round trip on every page.
  const session = await auth();
  const integrated = process.env.NEXT_PUBLIC_LINKEDGROW_SELLBIRD === "1";

  return (
    <SessionProvider session={session}>
      {integrated && <SellbirdDock />}
      <SidebarProvider>
        {/* lg-v2 scopes the Host Grotesk headings to the v2 dashboard without
            touching the marketing pages, which still run on Sora.
            overflow-x-clip is the standing rule: nothing ever scrolls sideways. */}
        {/* Light: slate-50 page under white cards. Dark: the background token
            sits at 6% lightness and --color-card at 8%, so cards read as
            raised. bg-slate-900 was 11% and inverted that relationship. */}
        <div className="lg-v2 min-h-screen overflow-x-clip bg-slate-50 dark:bg-background">
          <CrumbProvider>
            {integrated && <Topbar integrated />}
            <div className="flex">
              <Sidebar integrated={integrated} />
              <div className="relative flex min-h-screen min-w-0 flex-1 flex-col">
                {!integrated && <Topbar />}
                <main className={integrated ? "sb-linkedin-content relative flex-1" : "relative flex-1"}><ModulePermissionBoundary>{children}</ModulePermissionBoundary></main>
                <LiveTicker />
              </div>
            </div>
          </CrumbProvider>
        </div>
      </SidebarProvider>
    </SessionProvider>
  );
}
