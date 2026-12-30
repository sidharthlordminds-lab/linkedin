type Env = Record<string, string | undefined>;

export function deploymentRole(env: Env): "local" | "frontend" | "backend" {
  const role = env.CIT_DEPLOYMENT_ROLE || "local";
  if (role !== "local" && role !== "frontend" && role !== "backend") throw new Error("Invalid CIT_DEPLOYMENT_ROLE");
  return role;
}

export function httpsOrigin(value: string | undefined, name: string): string {
  let url: URL;
  try { url = new URL(value || ""); } catch { throw new Error(`${name} must be an HTTPS origin`); }
  if (url.protocol !== "https:" || url.username || url.password || url.pathname !== "/" || url.search || url.hash) {
    throw new Error(`${name} must be an HTTPS origin without a path or credentials`);
  }
  return url.origin;
}

/** The browser keeps one origin. These routes always execute on the VM. */
export function backendRewrites(env: Env) {
  if (deploymentRole(env) !== "frontend") return [];
  const backend = httpsOrigin(env.CIT_BACKEND_ORIGIN, "CIT_BACKEND_ORIGIN");
  const frontend = httpsOrigin(env.APP_URL, "APP_URL");
  if (backend === frontend) throw new Error("Frontend and backend origins must differ");
  return ["/", "/api/:path*", "/static/:path*", "/uploads/:path*"].map(source => ({
    source, destination: `${backend}${source}`,
  }));
}

export function assertFrontendEnvironment(env: Env): void {
  if (deploymentRole(env) !== "frontend") return;
  backendRewrites(env);
  if (!env.AUTH_SECRET || env.AUTH_SECRET.length < 32) throw new Error("Frontend requires the existing AUTH_SECRET (server-only)");
  if (!env.TURSO_AUTH_TOKEN || env.TURSO_AUTH_TOKEN.length < 43) throw new Error("Frontend requires a server-only database bridge token");
  if (httpsOrigin(env.TURSO_DATABASE_URL, "TURSO_DATABASE_URL") !== httpsOrigin(env.CIT_BACKEND_ORIGIN, "CIT_BACKEND_ORIGIN")) {
    throw new Error("Frontend database reads must use the protected VM bridge");
  }
}
