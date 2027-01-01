import { serve } from "@hono/node-server";
import app from "./server.ts";
if (process.argv.includes("--remind"))
  await app.scheduled(null, process.env as any);
else serve({ fetch: (r) => app.fetch(r, process.env as any), port: 8787 });
