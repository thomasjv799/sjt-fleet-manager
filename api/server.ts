import { digest } from "./mail.ts";
import { Hono, type Context } from "hono";
import { getCookie, setCookie, deleteCookie } from "hono/cookie";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import {
  DatabaseUnavailable,
  database,
  snapshot,
  change,
  reminders,
  type Query,
} from "./store.ts";
import { totals, type Actor } from "../shared.ts";
type Env = {
  DATABASE_URL?: string;
  HYPERDRIVE?: { connectionString: string };
  FIREBASE_KEY: string;
  GOOGLE_CLIENT_ID: string;
  ORIGIN: string;
  MCP_CLIENT: string;
  MCP_REDIRECT: string;
  RESEND_API_KEY?: string;
  REMINDER_WEBHOOK: string;
};
export function databaseUrl(env: Pick<Env, "HYPERDRIVE" | "DATABASE_URL">) {
  // Hyperdrive credentials are request-scoped. Never persist or log them.
  const url = env.HYPERDRIVE
    ? env.HYPERDRIVE.connectionString
    : env.DATABASE_URL;
  if (!url) throw new DatabaseUnavailable();
  return url;
}
const app = new Hono<{ Bindings: Env }>();
const sessionCookie = "__Host-sjt_session";
const cookieOptions = { path: "/", secure: true, httpOnly: true, sameSite: "Strict" as const };
const random = () =>
  crypto.randomUUID().replaceAll("-", "") +
  crypto.randomUUID().replaceAll("-", "");
export const hash = async (s: string) =>
  Buffer.from(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)),
  ).toString("base64url");
async function session(q: Query, id: string, provider: string) {
  const token = random();
  await q(
    "insert into sessions values($1,$2,$3,now()+$4::interval)",
    await hash(token),
    id,
    provider,
    provider === "mcp" ? "30 minutes" : "8 hours",
  );
  await q(
    "insert into audit(actor,action) values($1,$2)",
    id,
    "login:" + provider,
  );
  return token;
}
export async function actor(q: Query, token: string, mcp = false) {
  const [a] = await q(
    "select p.id,p.name,p.role,s.provider from people p join sessions s on p.id=s.person where s.token=$1 and s.expires>now() and p.active for share of p",
    await hash(token),
  );
  if (
    !a ||
    mcp !== (a.provider === "mcp") ||
    (a.role === "admin" && !["google.com", "mcp"].includes(a.provider)) ||
    (mcp && a.role !== "admin")
  )
    throw Error("auth");
  return a as Actor;
}
const tools = [
  ["monthly_trip_summary", "Approved amounts in paise for YYYY-MM"],
  ["pending_bills", "Pending bill references and gross in paise"],
  ["vehicle_rates", "Active registrations and rates in paise"],
  ["active_assignments", "Scheduled trips without passenger information"],
  ["document_expiries", "Document expiry dates by registration"],
].map(([name, description]) => ({
  name,
  description,
  annotations: { readOnlyHint: true },
  inputSchema: {
    type: "object",
    additionalProperties: false,
    properties:
      name === "monthly_trip_summary" ? { month: { type: "string" } } : {},
    required: name === "monthly_trip_summary" ? ["month"] : [],
  },
}));
export async function mcp(q: Query, a: Actor, msg: any) {
  if (a.provider !== "mcp" || a.role !== "admin") throw Error("auth");
  const { id, method, params } = msg;
  const reply = (result: any) => ({ jsonrpc: "2.0", id, result });
  if (method === "initialize")
    return reply({
      protocolVersion: ["2025-11-25", "2025-06-18", "2025-03-26"].includes(
        params?.protocolVersion,
      )
        ? params.protocolVersion
        : "2025-06-18",
      capabilities: { tools: {} },
      serverInfo: { name: "sjt-fleet", version: "1.0.0" },
    });
  if (method === "ping") return reply({});
  if (method === "tools/list") return reply({ tools });
  if (method !== "tools/call")
    return {
      jsonrpc: "2.0",
      id,
      error: { code: -32601, message: "Unknown method" },
    };
  const name = params?.name,
    args = params?.arguments ?? {};
  let data;
  if (name === "monthly_trip_summary") {
    const { month } = z
      .strictObject({ month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/) })
      .parse(args);
    data = totals(
      await q(
        "select status,gross,fare,batta,toll,diesel from bills where date >= $1::date and date < $1::date + interval '1 month'",
        month + "-01",
      ),
    );
  } else {
    z.strictObject({}).parse(args);
    const queries: Record<string, string> = {
      pending_bills: "select id,date::text as date,gross from bills where status='Pending'",
      vehicle_rates:
        "select registration,rate,batta from vehicles where active",
      active_assignments:
        "select j.id,j.date::text as date,j.time,v.registration from jobs j join vehicles v on j.vehicle=v.id where j.status<>'Completed'",
      document_expiries:
        "select registration,kind,expiry::text as expiry from fleet_documents join vehicles on vehicle=vehicles.id where active order by expiry",
    };
    if (!Object.hasOwn(queries, name)) throw Error("invalid");
    data = await q(queries[name] + " limit 201");
    if (data.length > 200) throw Error("limit");
  }
  await q("insert into audit(actor,action) values($1,$2)", a.id, "mcp:" + name);
  return reply({ content: [{ type: "text", text: JSON.stringify(data) }] });
}
app.use("*", bodyLimit({ maxSize: 16384 }));
app.use("*", async (c, next) => {
  c.header("Cache-Control", "no-store");
  c.header("X-Content-Type-Options", "nosniff");
  if (c.req.header("origin") && c.req.header("origin") !== c.env.ORIGIN)
    return c.json({ error: "Origin denied" }, 403);
  await next();
});
app.onError((err, c) => {
  if (err instanceof DatabaseUnavailable)
    return c.json(
      {
        error:
          "The fleet database is temporarily unavailable. Please try again later.",
      },
      503,
    );
  if (err.message === "auth") {
    if (c.req.path.startsWith("/api/") && c.req.path !== "/api/login") deleteCookie(c, sessionCookie, cookieOptions);
    if (c.req.path === "/mcp")
      c.header(
        "WWW-Authenticate",
        'Bearer resource_metadata="' +
          c.env.ORIGIN +
          '/.well-known/oauth-protected-resource"',
      );
    return c.json({ error: "Please sign in again." }, 401);
  }
  if (err.message === "conflict")
    return c.json(
      {
        error:
          "This record changed. Close the form and refresh before editing again.",
      },
      409,
    );
  if (err.message === "forbidden")
    return c.json({ error: "Access denied." }, 403);
  return c.json(
    {
      error:
        err.message === "limit"
          ? "Report limit exceeded."
          : err instanceof z.ZodError
            ? "Check the form values."
            : "Request failed. Refresh and check the record.",
    },
    400,
  );
});
app.get("/api/config", (c) => c.json({ client: c.env.GOOGLE_CLIENT_ID }));
app.post("/api/login", async (c) => {
  const b = await c.req.json();
  let uid = "",
    verifiedEmail = "";
  if (b.credential) {
    const res = await fetch(
      "https://identitytoolkit.googleapis.com/v1/accounts:signInWithIdp?key=" +
        encodeURIComponent(c.env.FIREBASE_KEY),
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          requestUri: c.env.ORIGIN,
          postBody: new URLSearchParams({
            id_token: b.credential,
            providerId: "google.com",
          }).toString(),
          returnSecureToken: true,
          autoCreate: true,
        }),
      },
    );
    const u: any = await res.json();
    if (
      !res.ok ||
      u.providerId !== "google.com" ||
      u.emailVerified !== true ||
      typeof u.email !== "string" ||
      !u.localId ||
      !u.idToken ||
      u.needConfirmation
    )
      throw Error("auth");
    uid = u.localId;
    verifiedEmail = u.email.trim().toLowerCase();
  } else
    z.strictObject({
      code: z.string().regex(/^[A-Z0-9_-]{2,40}$/),
      password: z.string().min(1).max(64),
    }).parse(b);
  const token = await database(databaseUrl(c.env), async (q) => {
    if (!uid) {
      const [rate] = await q(
        "insert into attempts as r values($1,1,now()+interval '15 minutes') on conflict(bucket) do update set count=case when r.expires<now() then 1 else r.count+1 end,expires=case when r.expires<now() then excluded.expires else r.expires end returning count",
        b.code,
      );
      if (rate.count > 8) return null;
    }
    let [p] = uid
      ? await q(
          "select id from people where active and google_uid=$1 and role='admin' for share",
          uid,
        )
      : await q(
          "select id from people where active and code=$1 and role='driver' and password_hash=crypt($2,password_hash) for share",
          b.code,
          b.password,
        );
    if (!p && uid) {
      [p] = await q(
        `with approved as (
           delete from admin_invitations where email=$1 and origin=$2 and expires_at>now()
             and not exists (select 1 from people where google_uid=$3)
           returning name
         )
         insert into people(name,role,google_uid)
           select name,'admin',$3 from approved returning id`,
        verifiedEmail,
        c.env.ORIGIN,
        uid,
      );
      if (p)
        await q(
          "insert into audit(actor,action) values($1,'accept-invitation')",
          p.id,
        );
    }
    if (!p) return null;
    if (!uid) await q("delete from attempts where bucket=$1", b.code);
    return session(q, p.id, uid ? "google.com" : "password");
  });
  if (!token) throw Error("auth");
  setCookie(c, sessionCookie, token, { ...cookieOptions, maxAge: 8 * 60 * 60 });
  return c.json({ token });
});
const bearer = (h?: string) => (h?.startsWith("Bearer ") ? h.slice(7) : "");
const browserToken = (c: Context<{ Bindings: Env }>) => bearer(c.req.header("Authorization")) || getCookie(c, sessionCookie) || "";
app.get("/api/data", async (c) =>
  c.json(
    await database(databaseUrl(c.env), async (q) => {
      const a = await actor(q, browserToken(c));
      const data = await snapshot(q, a);
      if (
        c.env.RESEND_API_KEY &&
        a.role === "admin" &&
        a.provider === "google.com"
      ) {
        const [config] = await q("select recipient from mail_config");
        if (config)
          return {
            ...data,
            mail: {
              recipient: config.recipient,
              preferences: await q(
                "select vehicle as id,enabled,lead_days as lead from mail_preferences",
              ),
            },
          };
      }
      return data;
    }),
  ),
);
app.post("/api/action/:op", async (c) => {
  const token = browserToken(c),
    op = c.req.param("op");
  const response = await database(databaseUrl(c.env), async (q) => {
    const a = await actor(q, token);
    if (op === "email" && !c.env.RESEND_API_KEY) throw Error("conflict");
    if (op === "logout")
      await q("delete from sessions where token=$1", await hash(token));
    else
      await change(
        q,
        a,
        op,
        await c.req.json(),
        z.uuid().parse(c.req.header("Idempotency-Key")),
      );
    return true;
  });
  if (op === "logout") deleteCookie(c, sessionCookie, cookieOptions);
  return c.json({ ok: response });
});
app.get("/.well-known/oauth-protected-resource", (c) =>
  c.json({
    resource: c.env.ORIGIN + "/mcp",
    authorization_servers: [c.env.ORIGIN],
    scopes_supported: ["fleet.read"],
  }),
);
app.get("/.well-known/oauth-authorization-server", (c) =>
  c.json({
    issuer: c.env.ORIGIN,
    authorization_endpoint: c.env.ORIGIN + "/authorize",
    token_endpoint: c.env.ORIGIN + "/token",
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code"],
    code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: ["none"],
    scopes_supported: ["fleet.read"],
  }),
);
app.get("/authorize", (c) =>
  c.redirect("/?" + new URLSearchParams({ ...c.req.query(), consent: "1" })),
);
app.post("/api/consent", async (c) => {
  const b = await c.req.json();
  if (
    !c.env.MCP_CLIENT ||
    b.client_id !== c.env.MCP_CLIENT ||
    b.redirect_uri !== c.env.MCP_REDIRECT ||
    !b.redirect_uri.startsWith("https://") ||
    b.code_challenge_method !== "S256" ||
    !/^[-_a-zA-Z0-9]{43}$/.test(b.code_challenge) ||
    b.response_type !== "code" ||
    (b.scope && b.scope !== "fleet.read") ||
    (b.resource && b.resource !== c.env.ORIGIN + "/mcp")
  )
    throw Error("forbidden");
  return database(databaseUrl(c.env), async (q) => {
    const user = await actor(q, browserToken(c));
    if (user.role !== "admin" || user.provider !== "google.com")
      throw Error("forbidden");
    const code = random(),
      redirect = new URL(b.redirect_uri);
    await q(
      "insert into oauth values($1,$2,$3,$4,$5,now()+interval '2 minutes')",
      await hash(code),
      user.id,
      b.code_challenge,
      b.client_id,
      b.redirect_uri,
    );
    redirect.searchParams.set("code", code);
    if (b.state) redirect.searchParams.set("state", b.state);
    return c.json({ redirect: redirect.href });
  });
});
app.post("/token", async (c) => {
  const b = new URLSearchParams(await c.req.text());
  if (
    b.get("grant_type") !== "authorization_code" ||
    !/^[-._~a-zA-Z0-9]{43,128}$/.test(b.get("code_verifier") || "") ||
    (b.has("resource") && b.get("resource") !== c.env.ORIGIN + "/mcp")
  )
    throw Error("auth");
  return database(databaseUrl(c.env), async (q) => {
    const [grant] = await q(
      "delete from oauth where code=$1 and challenge=$2 and client=$3 and redirect=$4 and expires>now() returning person",
      await hash(b.get("code") || ""),
      await hash(b.get("code_verifier")!),
      b.get("client_id"),
      b.get("redirect_uri"),
    );
    if (!grant) return c.json({ error: "invalid_grant" }, 400);
    return c.json({
      access_token: await session(q, grant.person, "mcp"),
      token_type: "Bearer",
      expires_in: 1800,
      scope: "fleet.read",
    });
  });
});
app.get("/mcp", (c) => c.body(null, 405));
app.post("/mcp", async (c) =>
  database(databaseUrl(c.env), async (q) => {
    const a = await actor(q, bearer(c.req.header("Authorization")), true);
    const msg = await c.req.json();
    if (msg.id === undefined) return c.body(null, 202);
    return c.json(await mcp(q, a, msg));
  }),
);
export default {
  fetch: app.fetch,
  scheduled: async (_: unknown, env: Env) => {
    if (env.RESEND_API_KEY)
      await database(databaseUrl(env), (q) => digest(q, env.RESEND_API_KEY!));
    if (!env.REMINDER_WEBHOOK) return;
    return database(databaseUrl(env), (q) =>
      reminders(q, env.REMINDER_WEBHOOK),
    );
  },
};
