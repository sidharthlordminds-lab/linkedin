/** Application module boundaries, shared by the UI, server and worker. */
export const MODULES = [
  {
    id: "linkedin",
    name: "LinkedIn workspace",
    group: "LinkedIn",
    description: "Connected accounts and all LinkedIn tools.",
  },
  {
    id: "content",
    name: "Studio & publishing",
    group: "LinkedIn",
    description:
      "Manual posts, articles, newsletters, drafts and scheduled publishing.",
  },
  {
    id: "ai",
    name: "AI creation tools",
    group: "LinkedIn",
    description: "AI writing, repurposing and image generation.",
  },
  {
    id: "carousel",
    name: "Carousel designer",
    group: "LinkedIn",
    description: "Design, save and export carousel slides.",
  },
  {
    id: "trending",
    name: "Trending & feed",
    group: "LinkedIn",
    description: "Discover topics and posts from the connected feed.",
  },
  {
    id: "analytics",
    name: "LinkedIn analytics",
    group: "LinkedIn",
    description: "Post performance, account analytics and manual sync.",
  },
  {
    id: "leads",
    name: "LinkedIn lead generation",
    group: "LinkedIn",
    description: "Agents, lead sourcing, replies and engagement.",
  },
  {
    id: "team",
    name: "Teams",
    group: "Collaboration",
    description: "Team membership and invitations.",
  },
  {
    id: "crm",
    name: "Business CRM",
    group: "Business",
    description:
      "Shared company and contact records. Off for Users until explicitly enabled.",
  },
  {
    id: "discovery",
    name: "Discovery & enrichment",
    group: "Business",
    description: "Business searches and contact research.",
  },
  {
    id: "outbound",
    name: "Outbound campaigns",
    group: "Business",
    description: "Campaigns, drafts and outbound communication.",
  },
  {
    id: "inbound",
    name: "Inbound conversations",
    group: "Business",
    description: "Replies, inbound leads and mentions.",
  },
  {
    id: "user_management",
    name: "User management",
    group: "Administration",
    description: "Allow Admins to create and manage regular Users.",
  },
] as const;
export type ModuleId = (typeof MODULES)[number]["id"];
export type ModuleAccess = Record<ModuleId, boolean>;
export const allModules = (): ModuleAccess =>
  Object.fromEntries(MODULES.map((m) => [m.id, true])) as ModuleAccess;
export function requiredModules(path: string): ModuleId[] {
  const p = path.replace(/\/$/, "");
  const at = (...prefixes: string[]) =>
    prefixes.some((x) => p === x || p.startsWith(x + "/"));
  if (at("/api/user/templates")) return ["linkedin", "content"];
  if (at("/dashboard/admin/users", "/api/admin/users"))
    return ["user_management"];
  if (
    at(
      "/dashboard/admin",
      "/api/admin",
      "/api/auth",
      "/api/user",
      "/dashboard/module-unavailable",
    )
  )
    return [];
  if (
    at("/dashboard/settings") &&
    !at("/dashboard/settings/linkedin-accounts", "/dashboard/settings/ai-api")
  )
    return [];
  const result: ModuleId[] = [];
  if(at("/dashboard/settings/ai-api"))result.push("ai");
  if (
    at(
      "/dashboard",
      "/api/linkedin",
      "/api/dashboard",
      "/api/agents",
      "/api/replies",
      "/api/ai",
      "/api/content",
      "/api/posts",
      "/api/media",
      "/api/carousels",
      "/api/ideas",
      "/api/analytics",
      "/api/team",
      "/api/ab-tests",
      "/api/network-notifications",
      "/api/reddit",
      "/api/v1",
      "/api/keys",
      "/api/mcp",
    )
  )
    result.push("linkedin");
  if (
    at(
      "/dashboard/studio",
      "/dashboard/generator",
      "/dashboard/editor",
      "/dashboard/repurpose",
      "/dashboard/posts",
      "/dashboard/calendar",
      "/dashboard/ideas",
      "/dashboard/hooks",
      "/api/posts",
      "/api/media",
      "/api/content",
      "/api/ideas",
      "/api/ab-tests",
      "/dashboard/ab-testing",
      "/api/v1/posts",
      "/api/linkedin/post",
      "/api/linkedin/newsletters",
    )
  )
    result.push("content");
  if (
    at(
      "/dashboard/generator",
      "/dashboard/repurpose",
      "/api/ai",
      "/api/content/generate",
      "/api/content/analyze",
      "/api/ideas/generate",
      "/api/agents/analyze-website",
      "/api/linkedin/discovery-ai",
    )
  )
    result.push("ai");
  if (at("/dashboard/carousel", "/api/carousels")) result.push("carousel");
  if (at("/dashboard/trending", "/api/linkedin/trending", "/api/linkedin/feed"))
    result.push("trending");
  if (at("/dashboard/analytics", "/api/analytics", "/api/linkedin/sync"))
    result.push("analytics");
  if (
    at(
      "/dashboard/agents",
      "/dashboard/overview",
      "/dashboard/replies",
      "/api/agents",
      "/api/dashboard/overview",
      "/api/linkedin/discovery-ai",
      "/api/replies",
      "/api/network-notifications",
      "/dashboard/network-notifications",
    )
  )
    result.push("leads");
  if (at("/dashboard/team", "/api/team")) result.push("team");
  return result;
}
export const missingModule = (access: ModuleAccess, path: string) =>
  requiredModules(path).find((id) => !access[id]);
