import React, { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  Car,
  Home,
  ChartColumn,
  PlusCircle,
  Receipt,
  ShieldCheck,
  LogOut,
  Moon,
  Sun,
  X,
  CalendarClock,
} from "lucide-react";
import {
  today,
  kinds,
  days,
  money,
  totals,
  csv,
  type Data,
  type Row,
} from "../shared.ts";
import "./style.css";
import "./glass.css";
import "./login.css";
const mock = import.meta.env.MODE === "demo";
let token = "",
  demoRole = "admin";
async function api(path: string, body?: Row, key = crypto.randomUUID()) {
  if (mock) return (await import("./demo")).demo(path, body, demoRole);
  const res = await fetch("/api/" + path, {
    method: body ? "POST" : "GET",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + token,
      "Idempotency-Key": key,
    },
    body: body && JSON.stringify(body),
  });
  const result = await res.json();
  if (res.status === 401 && token) location.reload();
  if (!res.ok) throw Error(result.error);
  return result;
}
const tabs = ["Overview", "Monthly", "Add bill", "Ledger", "Fleet", "PitStop"];
const icons = [Home, ChartColumn, PlusCircle, Receipt, Car, ShieldCheck];
const types: Record<string, string> = {
  temporary: "Temporary driver",
  bill: "Add bill",
  edit: "Edit bill",
  vehicle: "Add vehicle",
  assign: "Assign trip",
  driver: "Add driver",
  rates: "Vehicle rates",
  reset: "Reset password",
  renew: "Record renewal",
  snooze: "Snooze reminders",
  expense: "Record expense",
  receipt: "Trip receipt",
};
const badge = (s: string, cls = "") => (
  <span className={"badge " + cls}>{s}</span>
);
const review = mock && import.meta.env.VITE_REVIEW === 'on';
const brand = (
  <div className="brand">
    <Car />
    <div>
      St Joseph’s<small>Tours & Travels</small><span className="since">SINCE 1999</span>
    </div>
  </div>
);
function App() {
  const [d, set] = useState<Data>(),
    [err, error] = useState(""),
    [tab, go] = useState(0),
    [dialog, show] = useState(""),
    [r, pick] = useState<Row>({}),
    [search, filter] = useState(""),
    [month, period] = useState(today().slice(0, 7)),
    [limit, more] = useState(25),
    [dark, theme] = useState(false),
    [busy, wait] = useState(false),
    [vid, vehicle] = useState(""),
    [km, distance] = useState(""),
    [flat, fixed] = useState(false),
    [total, estimate] = useState(0);
  const key = useRef(crypto.randomUUID());
  const seq = useRef(0);
  const refresh = async () => {
    const n = ++seq.current;
    const result = await api("data");
    if (n === seq.current) set(result);
  };
  async function run(fn: () => Promise<void>) {
    if (busy) return;
    wait(true);
    error("");
    try {
      await fn();
    } catch (e: any) {
      error(e.message);
    } finally {
      wait(false);
    }
  }
  async function login(b: Row) {
    await run(async () => {
      if (!mock) token = (await api("login", b)).token;
      else demoRole = b.role;
      await refresh();
    });
  }
  useEffect(() => {
    if(review){void login({role:'admin'}); return}
    if (mock || d) return;
    api("config")
      .then(({ client }) => {
        const script = document.createElement("script");
        script.src = "https://accounts.google.com/gsi/client";
        script.onload = () => {
          const g = (window as any).google.accounts.id;
          g.initialize({
            client_id: client,
            callback: ({ credential }: Row) => login({ credential }),
          });
          g.renderButton(document.getElementById("google"), {
            theme: "outline",
            size: "large",
          });
        };
        document.head.append(script);
      })
      .catch(() => error("Cannot reach the sign-in service."));
  }, []);
  useEffect(() => {
    if (!d || dialog || mock) return;
    const timer = setInterval(() => {
      if (!document.hidden)
        refresh().catch(() => error("Refresh failed. Check your connection."));
    }, 60000);
    return () => clearInterval(timer);
  }, [d, dialog]);
  if (!d)
    return (
      <main className="login fleet-login">
        <div className="fleet-story">
          <img className="fleet-logo" src="/sjt-logo.svg" alt="St Joseph’s Tours & Travels" />
          <div className="fleet-rule" />
          <h1>Manage your fleet, effortlessly.</h1>
          <p>Operations, drivers, vehicles and compliance — all in one platform.</p>
          <div className="fleet-demo" aria-hidden="true">
            <span className="fleet-chip one">Fleet</span><span className="fleet-chip two">Drivers</span>
            <div className="fleet-demo-head"><ChartColumn /> Fleet overview</div>
            <div className="fleet-demo-body">
              <div className="fleet-bars">{[25,45,38,60,49,70,63,90].map((h,i)=><i key={i} style={{"--h":h+"%","--delay":i*75+"ms"} as React.CSSProperties}/>)}</div>
              <div className="fleet-metrics"><span>Vehicles <b>12</b></span><span>Drivers <b>08</b></span><span>Alerts <b>02</b></span></div>
            </div>
            <div className="fleet-demo-caption">Illustrative dashboard</div>
            <span className="fleet-chip three">Compliance</span><span className="fleet-chip four">Maintenance</span>
          </div>
          <div className="fleet-scene" aria-hidden="true">
            <div className="fleet-track" />
            <svg className="fleet-coach" viewBox="0 0 280 120" xmlns="http://www.w3.org/2000/svg">
              <defs><linearGradient id="coachBody" x1="0" x2="0" y1="0" y2="1"><stop stopColor="#fff"/><stop offset="1" stopColor="#cad9e7"/></linearGradient><linearGradient id="coachGlass"><stop stopColor="#142b42"/><stop offset="1" stopColor="#346985"/></linearGradient></defs>
              <path d="M8 82V27Q8 12 29 12H231Q255 12 264 35L271 74V96H8Z" fill="url(#coachBody)" stroke="#9fb4cb" strokeWidth="1.5"/>
              <path d="M18 22H229Q246 22 252 39L257 52H18Z" fill="url(#coachGlass)"/>
              {[52,89,126,163,200,234].map(x=><path key={x} d={`M${x} 22V52`} stroke="#a9bfcc" strokeWidth="2"/>)}
              <path d="M10 86Q53 66 91 85T179 85Q215 70 267 78" fill="none" stroke="#0645b5" strokeWidth="5"/>
              <path d="M10 92Q53 72 91 91T179 91Q215 76 267 84" fill="none" stroke="#e50914" strokeWidth="2.5"/>
              <rect x="105" y="55" width="81" height="29" rx="3" fill="#fff"/>
              <image href="/sjt-logo.svg" x="107" y="56" width="77" height="27"/>
              <rect x="258" y="68" width="12" height="7" rx="3" fill="#fff3bd"/><rect x="8" y="70" width="5" height="8" rx="2" fill="#e50914"/>
              {[49,222].map(x=><g key={x}><circle cx={x} cy="97" r="15" fill="#182739"/><circle cx={x} cy="97" r="7" fill="#a9bacb"/><circle cx={x} cy="97" r="3" fill="#62788c"/></g>)}
              <path d="M258 40h12v10" fill="none" stroke="#283e54" strokeWidth="3"/>
            </svg>
          </div>
        </div>
        <div className="fleet-auth-wrap">
        <section className="fleet-auth">
          <div className="fleet-auth-icon"><Car size={30} /></div>
          <h2>Login to Fleet Platform</h2>
          <p className="fleet-subtitle">Secure access for drivers and staff.</p>
          {mock ? (
            <div className="fleet-preview">
              <p>Preview with sample records</p>
              {["admin", "driver"].map((role) => (
                <button key={role} onClick={() => login({ role })}>
                  Preview as {role}
                </button>
              ))}
            </div>
          ) : (
            <>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
                  login({
                    code: String(f.get("code")).trim().toUpperCase(),
                    password: f.get("password"),
                  });
                }}
              >
                <label>
                  Driver ID
                  <input required name="code" autoComplete="username" placeholder="Enter your driver ID" />
                </label>
                <label>
                  Password
                  <input required type="password" name="password" autoComplete="current-password" placeholder="Enter your password" />
                </label>
                <button className="fleet-submit" disabled={busy}>{busy ? "Signing in…" : "Driver sign in"}</button>
              </form>
              <div className="fleet-divider">Staff / admin access</div>
              <div id="google" />
            </>
          )}
          <p role="alert">{err}</p>
          <p className="fleet-security"><ShieldCheck /> Authorised personnel only</p>
        </section>
        </div>
      </main>
    );
  const { actor, bills, drivers, vehicles, jobs, documents, expenses } = d,
    admin = actor.role === "admin";
  const params = new URLSearchParams(location.search);
  if (params.has("consent"))
    return (
      <main className="login">
        <section>
          {brand}
          <h2>Connect fleet assistant?</h2>
          <p>
            Allow {params.get("client_id")} to read fleet rates, documents,
            pending bills, assignments and monthly totals for 30 minutes.
          </p>
          <p>{params.get("redirect_uri")}</p>
          {admin && (
            <button
              onClick={() =>
                run(async () =>
                  location.assign(
                    (await api("consent", Object.fromEntries(params))).redirect,
                  ),
                )
              }
            >
              Allow read access
            </button>
          )}{" "}
          <a href="/">Cancel</a>
          <p>{err}</p>
        </section>
      </main>
    );
  const nav = (n: number) => {
    go(n);
    filter("");
    more(25);
    error("");
    window.scrollTo(0, 0);
  };
  const name = (id: string) =>
    drivers.find((x) => x.id === id)?.name || actor.name;
  const reg = (id: string) =>
    vehicles.find((x) => x.id === id)?.registration || "—";
  const selectV = vehicles.filter((x) => x.active);
  const v = vehicles.find((x) => x.id === vid);
  const needsRate = v?.rate == null && !(dialog === "edit" && vid === r.vehicle && r.rate);
  const localVehicles = selectV.filter(x => !x.pitstop);
  const docs = documents
    .filter((x) => selectV.some((v) => v.id === x.vehicle))
    .sort((a, b) => a.expiry.localeCompare(b.expiry));
  const urgent = docs.filter((x) => days(x.expiry) <= 7);
  const queue = bills.filter((x) => x.status === "Pending");
  const list = bills.filter((x) =>
    [x.customer, x.route, x.status, x.date, reg(x.vehicle), name(x.driver)]
      .join(" ")
      .toLowerCase()
      .includes(search.toLowerCase()),
  );
  const rows =
    tab === 1
      ? bills.filter((x) => x.date.startsWith(month))
      : tab === 3
        ? list
        : bills;
  const sum = totals(rows);
  const open = (op: string, x: Row = {}) => {
    pick(x);
    show(op);
    error("");
    key.current = crypto.randomUUID();
    vehicle(x.vehicle || selectV[0]?.id || "");
    fixed(op === "edit" && !x.km100);
    distance(x.km100 ? String(x.km100 / 100) : "");
    estimate(x.gross || 0);
  };
  const save = (op: string, b: Row) =>
    run(async () => {
      await api("action/" + op, b, key.current);
      key.current = crypto.randomUUID();
      show("");
      pick({});
      await refresh();
      if (op === "bill") nav(0);
    });
  const action = (op: string, x: Row, title: string) => (
    <button
      disabled={busy}
      onClick={() => {
        if (confirm(title + "?")) {
          key.current = crypto.randomUUID();
          save(op, { id: x.id });
        }
      }}
    >
      {title}
    </button>
  );
  const input = (
    n: string,
    label: string,
    type = "text",
    value: any = r[n] ?? "",
  ) => (
    <label>
      {label}
      <input
        required
        name={n}
        type={type}
        defaultValue={value}
        minLength={type === "password" ? 12 : undefined}
        autoComplete={type === "password" ? "new-password" : "off"}
        min={type === "number" ? 0 : undefined}
        step={type === "number" ? 0.01 : undefined}
      />
    </label>
  );
  const amt = (n: string, label: string, value = r[n] || 0) =>
    input(n, label + " (₹)", "number", value / 100);
  const choice = (n: string, label: string, values: string[][]) => (
    <label>
      {label}
      <select
        name={n}
        required
        defaultValue={r[n]}
        onChange={(e) => {
          if (n === "vehicle") vehicle(e.target.value);
        }}
      >
        {values.map(([k, s]) => (
          <option key={k} value={k}>
            {s}
          </option>
        ))}
      </select>
    </label>
  );
  const isBill = ["bill", "edit"].includes(dialog);
  const form = (
    <form
      key={key.current}
      autoComplete="off"
      onChange={(e) => {
        if (!isBill) return;
        const form = e.currentTarget;
        queueMicrotask(() => {
          const f = new FormData(form);
          const car = vehicles.find((x) => x.id === f.get("vehicle"));
          estimate(
            Math.round(
              Number(f.get("flat")) * 100 +
                Number(f.get("km")) *
                  (dialog === "edit" && car?.id === r.vehicle && r.rate
                    ? r.rate
                    : car?.rate || 0),
            ) +
              Math.round(Number(f.get("batta")) * 100) +
              Math.round(Number(f.get("toll")) * 100),
          );
        });
      }}
      onSubmit={(e) => {
        e.preventDefault();
        const b: Row = Object.fromEntries(new FormData(e.currentTarget));
        for (const k of ["rate", "batta", "flat", "toll", "diesel", "amount"])
          if (k in b) b[k] = Math.round(Number(b[k]) * 100);
        if (["reset", "snooze", "rates", "edit"].includes(dialog)) b.id = r.id;
        if (b.code) b.code = b.code.trim().toUpperCase();
        if (b.registration)
          b.registration = b.registration.replace(/\s/g, "").toUpperCase();
        if (isBill) {
          b.km100 = Math.round(Number(b.km || 0) * 100);
          delete b.km;
          b.flat ??= 0;
          if (!admin) b.date = today();
          if (r.link) b.job = r.id;
        }
        save(dialog, b);
      }}
    >
      {dialog === "temporary" && input("name", "Full name")}
      {["driver", "reset"].includes(dialog) && (
        <>
          {dialog === "driver" && (
            <>
              {input("name", "Full name")}
              {input("code", "Driver ID")}
            </>
          )}
          {input("password", "New password · 12–64 characters", "password")}
        </>
      )}
      {dialog === "vehicle" && (
        <>
          {input("registration", "Registration")}
          {input("model", "Make and model")}
        </>
      )}
      {["rates", "vehicle"].includes(dialog) && (
        <>
          {amt("rate", "Per kilometre")}
          {amt("batta", "Default batta")}
        </>
      )}
      {(isBill || ["assign", "renew", "expense"].includes(dialog)) &&
        choice(
          "vehicle",
          "Vehicle",
          (dialog === "renew" ? localVehicles : selectV).map((x) => [x.id, x.registration + " · " + x.model]),
        )}
      {(isBill || dialog === "assign") && (
        <>
          {admin &&
            choice(
              "driver",
              "Driver",
              drivers
                .filter((x) => x.active)
                .map((x) => [
                  x.id,
                  x.name +
                    " · " +
                    (x.code.startsWith("TEMP:") ? "Temporary" : x.code),
                ]),
            )}
          {input("customer", "Customer")}
          {input("route", "Pickup → destination")}
          {admin && input("date", "Trip date", "date", r.date || today())}
        </>
      )}
      {dialog === "assign" && input("time", "Pickup time", "time")}
      {isBill && (
        <>
          <label>
            <input
              type="checkbox"
              checked={flat || needsRate} disabled={needsRate}
              onChange={(e) => fixed(e.target.checked)}
            />{" "}
            Fixed package
          </label>
          {needsRate && <small>Set a kilometre rate in Fleet to use distance billing.</small>}
          {flat || needsRate ? (
            amt("flat", "Package fare", r.fare)
          ) : (
            <label>
              Distance (km) ·{" "}
              {money(
                dialog === "edit" && vid === r.vehicle && r.rate
                  ? r.rate
                  : v?.rate || 0,
              )}
              /km
              <input
                name="km"
                required
                type="number"
                min=".01"
                step=".01"
                value={km}
                onChange={(e) => distance(e.target.value)}
              />
            </label>
          )}
          <div key={vid}>
            {amt("batta", "Driver batta", r.batta ?? v?.batta ?? 0)}
          </div>
          {amt("toll", "Tolls and parking")}
          {amt("diesel", "Diesel")}
          {choice(
            "payment",
            "Payment",
            ["Direct to Owner", "Cash", "Google Pay"].map((x) => [x, x]),
          )}
          <h3>Customer total · {money(total)}</h3>
        </>
      )}
      {dialog === "renew" && (
        <>
          {choice(
            "kind",
            "Document",
            kinds.map((k) => [k, k]),
          )}
          {input("expiry", "Valid until", "date")}
        </>
      )}
      {dialog === "snooze" &&
        input("until", "Resume on (within 30 days)", "date")}
      {dialog === "expense" && (
        <>
          {input("description", "Expense")}
          {input("date", "Date", "date", today())}
          {amt("amount", "Cost")}
        </>
      )}
      <button disabled={busy}>
        {busy ? "Saving…" : isBill && !admin ? "Submit for approval" : "Save"}
      </button>
    </form>
  );
  const receipt = (
    <article>
      {brand}
      <p>
        {r.date} · {r.id}
      </p>
      <h3>{r.customer}</h3>
      <p>
        {r.route} · {reg(r.vehicle)}
      </p>
      {["fare", "batta", "toll", "gross"].map((k) => (
        <p key={k}>
          {k.toUpperCase()} · {money(r[k] || 0)}
        </p>
      ))}
      <p>
        {r.payment} · {r.status}
      </p>
      <button onClick={() => window.print()}>Print / Save PDF</button>{" "}
      <button
        onClick={() =>
          navigator
            .share?.({ text: [r.date, r.route, money(r.gross)].join(" · ") })
            ?.catch(() => {})
        }
        hidden={!navigator.share}
      >
        Share
      </button>
    </article>
  );
  const table = (title: string, items: Row[]) => (
    <section>
      <h2>
        {title} <small>{items.length}</small>
      </h2>
      {!items.length && <p>Nothing to show</p>}
      {items.slice(0, limit).map((x) => (
        <div className="row" key={x.id}>
          <div>
            <b>{x.customer}</b>
            <small>
              {x.route} · {x.date}
            </small>
          </div>
          <div>
            {reg(x.vehicle)}
            <small>{name(x.driver)}</small>
          </div>
          <strong>{money(x.gross)}</strong>
          {badge(x.status, x.status === "Approved" ? "green" : "")}
          <div className="actions">
            <button onClick={() => open("receipt", x)}>Receipt</button>
            {admin && x.status === "Pending" && (
              <>
                {action("approve", x, "Approve")}
                {action("reject", x, "Reject")}
              </>
            )}
            {admin && ["Approved", "Pending"].includes(x.status) && (
              <>
                <button onClick={() => open("edit", x)}>Edit</button>
                {action("void", x, "Void")}
              </>
            )}
          </div>
        </div>
      ))}
      {items.length > limit && (
        <button onClick={() => more(limit + 25)}>Show more</button>
      )}
    </section>
  );
  const wallet = (
    <div className="hero">
      <span>Net revenue</span>
      <h1>{money(sum.net)}</h1>
      {sum.count} approved trips ·{" "}
      {tab === 1 ? month : tab === 3 ? "Filtered" : "All time"}
      <footer>
        Distance / package fare <b>{money(sum.fare)}</b> Diesel{" "}
        <b>{money(sum.diesel)}</b>
      </footer>
    </div>
  );
  const docRows = (items: Row[]) => (
    <section>
      <h2>Fleet documents</h2>
      {!items.length && <p>No matching documents</p>}
      {items.map((x) => (
        <div className="row" key={x.id}>
          <b>{reg(x.vehicle)}</b>
          <span>
            {x.kind}
            <small>{x.expiry}</small>
          </span>
          {badge(
            days(x.expiry) < 0
              ? -days(x.expiry) + " days overdue"
              : days(x.expiry) === 0
                ? "Due today"
                : "In " + days(x.expiry) + " days",
            days(x.expiry) < 0 ? "red" : days(x.expiry) > 7 ? "green" : "",
          )}
          <div className="actions">
            {vehicles.find(car => car.id === x.vehicle)?.pitstop ? <small>Managed in PitStop</small> : <>
            <button onClick={() => open("renew", x)}>Renew</button>
            <button onClick={() => open("snooze", x)}>
              {x.until > today() ? "Paused to " + x.until : "Snooze"}
            </button></>}
          </div>
        </div>
      ))}
    </section>
  );
  const assignments = (
    <section>
      <h2>Upcoming trips</h2>
      {!jobs.length && <p>No open assignments</p>}
      {jobs.map((j) => (
        <div key={j.id} className="row">
          <div>
            <b>{j.customer}</b>
            <small>{j.route}</small>
          </div>
          <span>
            {j.date} · {j.time}
            <small>
              {name(j.driver)} · {reg(j.vehicle)}
            </small>
          </span>
          {badge(j.status)}
          {!admin && (
            <div className="actions">
              {j.status === "Assigned" && action("start", j, "Start")}
              <button onClick={() => open("bill", { ...j, link: true })}>
                Log trip
              </button>
            </div>
          )}
        </div>
      ))}
    </section>
  );
  const find = (
    <input
      type="search"
      placeholder="Search records"
      aria-label="Search records"
      value={search}
      onChange={(e) => filter(e.target.value)}
    />
  );
  const navItems = admin ? [0, 1, 2, 3, 4, 5] : [0, 2, 3];
  return (
    <div className={dark ? "shell dark" : "shell"}>
      <aside>
        {brand}
        <nav>
          {navItems.map((i) => {
            const Icon = icons[i];
            return (
              <button
                className={i === tab ? "current" : ""}
                key={i}
                onClick={() => (i === 2 ? open("bill") : nav(i))}
              >
                <Icon size={20} />
                {!admin && i === 3 ? "My bills" : tabs[i]}
                {i === 5 && urgent.length > 0 && <em>{urgent.length}</em>}
              </button>
            );
          })}
        </nav>
        <small>
          {actor.name} · {actor.role}
        </small>
      </aside>
      <main>
        <header>
          <div>
            <small>
              {mock ? "SAMPLE DATA" : actor.name + " · " + actor.role} ·{" "}
              {today()}
            </small>
            <h1>{admin && tab===0?'Welcome back, '+actor.name:!admin && tab === 3 ? "My bills" : tabs[tab]}</h1>
          </div>
          <div className="actions">
            {admin && tab === 0 && (
              <button onClick={() => open("assign")}>Assign trip</button>
            )}
            <button aria-label="Appearance" onClick={() => theme(!dark)}>
              {dark ? <Sun /> : <Moon />}
            </button>
            <button
              aria-label="Sign out"
              onClick={async () => {
                try {
                  if (!mock) await api("action/logout", {});
                } finally {
                  location.replace("/");
                }
              }}
            >
              <LogOut />
            </button>
          </div>
        </header>
        {err && !dialog && <p role="alert">{err}</p>}
        {tab === 0 && (
          <>
            {admin ? (
              <>
                <div className="top">
                  {wallet}
                  <section>
                    <h2>Daily activity</h2>
                    <p>{queue.length} bills awaiting approval</p>
                    <p>{jobs.length} upcoming trips</p>
                    <button onClick={() => open("bill")}>+ Add bill</button>
                  </section>
                </div>
                {table("Pending approvals", queue)}
              </>
            ) : (
              <button onClick={() => open("bill")}>Log trip</button>
            )}
            {table("Recent bills", bills.slice(0, 5))}
            {assignments}
            {admin && docRows(urgent)}
          </>
        )}
        {tab === 1 && (
          <>
            <input
              type="month"
              value={month}
              onChange={(e) => period(e.target.value)}
            />
            {wallet}
            <section>
              <h2>Driver totals</h2>
              {drivers.map((x) => {
                const t = totals(rows.filter((b) => b.driver === x.id));
                return (
                  <div className="row" key={x.id}>
                    <b>{x.name}</b>
                    {t.count} trips<span>Batta {money(t.batta)}</span>
                    <span>Gross {money(t.gross)}</span>
                  </div>
                );
              })}
            </section>
            <section>
              <h2>Vehicle contribution</h2>
              {vehicles.map((x) => {
                const cost = expenses
                  .filter((e) => e.vehicle === x.id && e.date.startsWith(month))
                  .reduce((a, e) => a + e.amount, 0);
                return (
                  <div className="row" key={x.id}>
                    <b>{x.registration}</b>Expenses {money(cost)}
                    <strong>
                      {money(
                        totals(rows.filter((b) => b.vehicle === x.id)).net -
                          cost,
                      )}
                    </strong>
                  </div>
                );
              })}
            </section>
          </>
        )}
        {(tab === 3 || tab === 1) && (
          <>
            {tab === 3 && find}
            {admin && (
              <button
                onClick={() => {
                  const a = document.createElement("a");
                  a.href = URL.createObjectURL(
                    new Blob([csv(rows)], { type: "text/csv" }),
                  );
                  a.download = "ledger.csv";
                  a.click();
                  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
                }}
              >
                Export CSV
              </button>
            )}
            {tab === 3 && admin && wallet}
            {table("Bills", rows)}
          </>
        )}
        {tab === 4 && (
          <>
            <div className="actions">
              {["vehicle", "driver", "temporary", "assign"].map((k) => (
                <button key={k} onClick={() => open(k)}>
                  {types[k]}
                </button>
              ))}
              <button onClick={() => nav(5)}>PitStop</button>
            </div>
            <section>
              <h2>Vehicles</h2>
              {vehicles.map((x) => (
                <div className="row" key={x.id}>
                  <b>{x.registration}</b>
                  {x.model}
                  <span>{x.rate == null ? "Rate not set" : money(x.rate) + "/km"}</span>
                  {x.pitstop && <details>
                    <summary>PitStop details</summary>
                    {Object.entries(x.pitstop).map(([key, value]) =>
                      value ? <p key={key}>{key[0].toUpperCase()+key.slice(1)} · {String(value)}</p> : null)}
                  </details>}
                  <div className="actions">
                    <button onClick={() => open("rates", x)}>Rates</button>
                    {action("archive", x, x.active ? "Archive" : "Restore")}
                  </div>
                </div>
              ))}
            </section>
            <section>
              <h2>Drivers</h2>
              {drivers.map((x) => (
                <div className="row" key={x.id}>
                  <b>{x.name}</b>
                  {x.code.startsWith("TEMP:") ? "Temporary" : x.code}
                  <div className="actions">
                    {!x.code.startsWith("TEMP:") && (
                      <button onClick={() => open("reset", x)}>
                        Reset password
                      </button>
                    )}
                    {action("toggle", x, x.active ? "Disable" : "Enable")}
                  </div>
                </div>
              ))}
            </section>
            {assignments}
          </>
        )}
        {tab === 5 && (
          <>
            {find}
            <div className="actions">
              {localVehicles.length > 0 && <button onClick={() => open("renew")}>Add document</button>}
              <button onClick={() => open("expense")}>Add expense</button>
            </div>
            {docRows(
              docs.filter((x) =>
                (reg(x.vehicle) + x.kind + (vehicles.find(car => car.id === x.vehicle)?.model ?? ""))
                  .toLowerCase()
                  .includes(search.toLowerCase()),
              ),
            )}
            <section>
              <h2>Missing dates</h2>
              {selectV.map((x) => {
                const missing = kinds.filter(
                  (k) =>
                    !docs.some((doc) => doc.vehicle === x.id && doc.kind === k),
                );
                return missing.length ? (
                  <p key={x.id}>
                    {x.registration} · {missing.join(", ")}
                  </p>
                ) : null;
              })}
            </section>
            <section>
              <h2>Expenses</h2>
              {expenses.map((x) => (
                <p key={x.id}>
                  {x.date} · {reg(x.vehicle)} · {x.description} ·{" "}
                  {money(x.amount)}
                </p>
              ))}
            </section>
            <section>
              <h2>Renewal history</h2>
              {d.history.map((x) => (
                <p key={x.id}>
                  {reg(x.vehicle)} · {x.kind} · {x.expiry}
                </p>
              ))}
            </section>
          </>
        )}
      </main>
      {dialog && (
        <div className="shade">
          <section role="dialog" aria-modal="true" aria-label={types[dialog]}>
            <button
              className="close"
              aria-label="Close"
              disabled={busy}
              onClick={() => {
                show("");
                pick({});
                error("");
              }}
            >
              <X />
            </button>
            <h2>{types[dialog]}</h2>
            {err && <p role="alert">{err}</p>}
            {dialog === "receipt" ? receipt : form}
          </section>
        </div>
      )}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
