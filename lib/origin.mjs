export function isAllowedOrigin(request, env) {
  const origin = request.headers.get("origin");
  if (!origin || origin === "null") return false;

  // Vercel routes each production, preview and custom domain by Host.
  // A local APP_ORIGIN must never authorize a request to a hosted deployment.
  if (env.VERCEL === "1" && env.VERCEL_ENV !== "development") {
    const host = request.headers.get("host");
    return !!host && origin === "https://" + host.toLowerCase();
  }

  const expected = env.APP_ORIGIN?.trim() || new URL(request.url).origin;
  return origin === expected.replace(/\/$/, "");
}
