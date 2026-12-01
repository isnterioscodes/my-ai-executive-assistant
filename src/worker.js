export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/health") {
      return Response.json({
        ok: true,
        app: "My AI Executive Assistant",
        version: "1.0.0",
        runtime: "Cloudflare Workers",
        mode: "demo"
      });
    }

    if (url.pathname.startsWith("/api/")) {
      return Response.json({ error: "API endpoint not implemented in demo mode" }, { status: 404 });
    }

    return env.ASSETS.fetch(request);
  }
};
