"use client";

import {
  PageShell,
  PageHeader,
  Panel,
  PanelTitle,
} from "@/components/dashboard/ui/page";
import { LinkedInAccountsPanel } from "@/components/dashboard/linkedin/accounts-panel";
import { CompanyPagesPanel } from "@/components/dashboard/linkedin/company-pages-panel";
import { DiscoveryAiSettings } from "@/components/dashboard/linkedin/discovery-ai-settings";

/**
 * Connected LinkedIn accounts, in settings rather than under Agents.
 *
 * An account is not an agent thing. It is the identity the whole product sends
 * from: the agents reach out through it and posts publish through it, because
 * v2 drops the LinkedIn API. Filing it under Agents made people think posting
 * needed one too, which it does.
 *
 * The list, the connect dialog and the disconnect button all live in
 * `LinkedInAccountsPanel`, which the settings hub and the agent wizard mount
 * as well. This page is the full-width home for it, not a second
 * implementation of it.
 */

export function LinkedInAccountsContent() {
  return (
    <PageShell>
      <PageHeader
        title="LinkedIn accounts"
        description="Manage the LinkedIn profiles your agents and scheduled posts use."
      />

      <div className="sb-account-settings mt-6 grid gap-4">
        <Panel>
          <PanelTitle description="Connect a LinkedIn account to use it for outreach and publishing.">
            Connected accounts
          </PanelTitle>

          <LinkedInAccountsPanel emptyHint="No account connected yet. Connect the LinkedIn account you want to send from." />
        </Panel>
        <CompanyPagesPanel />
        <DiscoveryAiSettings />
      </div>
    </PageShell>
  );
}
