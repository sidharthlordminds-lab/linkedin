export const dynamic = "force-dynamic";
export function GET() {
  return Response.json({ role: process.env.CIT_DEPLOYMENT_ROLE || "local", release: process.env.CIT_RELEASE || process.env.VERCEL_GIT_COMMIT_SHA || "local", apiVersion: 1 }, { headers: { "Cache-Control": "no-store" } });
}
