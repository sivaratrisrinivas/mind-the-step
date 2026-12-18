import { defineApp } from "convex/server";
import { v } from "convex/values";
import staticHosting from "@convex-dev/static-hosting/convex.config";
import rateLimiter from "@convex-dev/rate-limiter/convex.config.js";

// Your own HTTP endpoints (convex/http.ts) are served under /api so the
// static site can own the root.
const app = defineApp({
  httpPrefix: "/api",
  env: {
    // Optional so a deployment without it still deploys; the import checks it.
    FIRECRAWL_API_KEY: v.optional(v.string()),
  },
});
app.use(staticHosting, { httpPrefix: "/" });
app.use(rateLimiter);

export default app;
