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
  paymentMethods,
  kinds,
  days,
  money,
  totals,
  csv,
  type Data,
  type Row,
} from "../shared.ts";
import {
  Alerts,
  Garage,
  VehiclePage,
  VehicleFields,
  dateLabel,
} from "./vehicles";
import "./style.css";
import "./glass.css";
import { DriverPortal } from "./driver";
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
  profile: "Edit vehicle details",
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
const review = mock && import.meta.env.VITE_REVIEW === "on";
const brand = (
  <div className="brand">
    <Car />
    <div>
      St Joseph’s<small>Tours & Travels</small>
      <span className="since">SINCE 1999</span>
    </div>
  </div>
);
function App() {
  const [d, set] = useState<Data>(),
    [err, error] = useState(""),
    [tab, go] = useState(0),
    [dialog, show] = useState(""),
    [r, pick] = useState<Row>({}),
    [selected, selectCar] = useState(""),
    [notice, notify] = useState(""),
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
    if (review) {
      void login({ role: "admin" });
      return;
    }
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
  useEffect(() => {
    if (!dialog) return;
    const prev = document.activeElement as HTMLElement;
    const panel = document.querySelector<HTMLElement>("[role=dialog]");
    const nodes = () =>
      Array.from(
        panel?.querySelectorAll<HTMLElement>(
          "button:not(:disabled),input:not(:disabled),select:not(:disabled)",
        ) || [],
      );
    (panel?.querySelector<HTMLElement>("input,select") || nodes()[0])?.focus();
    const keys = (e: KeyboardEvent) => {
      if (e.key === "Escape")
        panel?.querySelector<HTMLButtonElement>(".close")?.click();
      if (e.key !== "Tab") return;
      const all = nodes(),
        first = all[0],
        last = all.at(-1);
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last?.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener("keydown", keys);
    return () => {
      document.removeEventListener("keydown", keys);
      prev?.focus();
    };
  }, [dialog]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => notify(""), 4000);
    return () => clearTimeout(timer);
  }, [notice]);
  if (!d)
    return (
      <main className="login">
        <section>
          <div className="hero">{brand}</div>
          <h2>Sign in to your fleet</h2>
          {mock ? (
            <>
              <p>Preview with sample records</p>
              {["admin", "driver"].map((role) => (
                <button key={role} onClick={() => login({ role })}>
                  Preview as {role}
                </button>
              ))}
            </>
          ) : (
            <>
              <div id="google" />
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
                  <input required name="code" autoComplete="username" />
                </label>
                <label>
                  Password
                  <input
                    required
                    type="password"
                    name="password"
                    autoComplete="current-password"
                  />
                </label>
                <button disabled={busy}>Driver sign in</button>
              </form>
            </>
          )}
          <p role="alert">{err}</p>
        </section>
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
    selectCar("");
    notify("");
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
  const needsRate =
    v?.rate == null && !(dialog === "edit" && vid === r.vehicle && r.rate);
  const currentCar = selectV.find((c) => c.id === selected);
  const detail = (id: string) => {
    go(5);
    selectCar(id);
    window.scrollTo(0, 0);
    window.requestAnimationFrame?.(() =>
      document.querySelector<HTMLElement>("main h1")?.focus(),
    );
  };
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
      notify(
        op === "profile"
          ? "Vehicle details saved"
          : op === "renew"
            ? "Expiry date saved"
            : "Changes saved",
      );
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
        if (dialog === "profile") {
          const { nickname, ...details } = b;
          save(dialog, {
            id: r.id,
            nickname,
            ...(r.pitstop
              ? { details: { ...details, revision: r.pitstop.revision } }
              : {}),
          });
          return;
        }
        save(dialog, b);
      }}
    >
      {dialog === "profile" && <VehicleFields car={r} />}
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
          selectV.map((x) => [x.id, x.registration + " · " + x.model]),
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
              checked={flat || needsRate}
              disabled={needsRate}
              onChange={(e) => fixed(e.target.checked)}
            />{" "}
            Fixed package
          </label>
          {needsRate && (
            <small>
              Set a kilometre rate in Fleet to use distance billing.
            </small>
          )}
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
            "Payment method (record only)",
            paymentMethods.map((x) => [x, x]),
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
          {v?.pitstop && (
            <small>
              This date also updates PitStop and clears the current snooze.
            </small>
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
      {!items.length && (
        <p>
          {title === "Pending approvals"
            ? "All caught up. No bills need approval."
            : search
              ? "No matching bills. Try a customer, route or registration."
              : "No bills in this period."}
        </p>
      )}
      {!!items.length && (
        <div className="billGrid columnNames" aria-hidden="true">
          <span>Customer / route</span>
          <span>Vehicle / driver</span>
          <span>Total fare</span>
          <span>Status</span>
          <span>Actions</span>
        </div>
      )}
      {items.slice(0, limit).map((x) => (
        <div className="row billGrid" key={x.id}>
          <div>
            <span className="mobileLabel">Customer / route</span>
            <b>{x.customer}</b>
            <small>
              {x.route} · {dateLabel(x.date)}
            </small>
          </div>
          <div>
            <span className="mobileLabel">Vehicle / driver</span>
            {reg(x.vehicle)}
            <small>{name(x.driver)}</small>
          </div>
          <strong>
            <span className="mobileLabel">Total fare</span>
            {money(x.gross)}
          </strong>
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
          <button className="linkCar" onClick={() => detail(x.vehicle)}>
            {reg(x.vehicle)}
          </button>
          <span>
            {x.kind}
            <small>
              Valid until <time dateTime={x.expiry}>{x.expiry}</time>
            </small>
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
            <>
              <button onClick={() => open("renew", x)}>Renew</button>
              <button onClick={() => open("snooze", x)}>
                {x.until > today() ? "Paused to " + x.until : "Snooze"}
              </button>
            </>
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
      placeholder={
        tab === 5
          ? "Search by vehicle, registration or document"
          : "Search customer, registration, driver or route"
      }
      aria-label="Search records"
      value={search}
      onChange={(e) => filter(e.target.value)}
    />
  );
  if (!admin) return <DriverPortal data={d} busy={busy} error={err} notice={notice} dark={dark} toggleTheme={()=>theme(!dark)} submit={async(body, requestKey)=>{let saved=false; await run(async()=>{await api("action/bill",body,requestKey); saved=true; await refresh(); notify("Bill submitted for approval");}); return saved;}} logout={async()=>{try{if(!mock) await api("action/logout",{});}finally{location.replace("/");}}}/>;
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
                aria-current={i === tab ? "page" : undefined}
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
            <h1 tabIndex={-1}>
              {admin && tab === 0
                ? "Welcome back, " + actor.name
                : !admin && tab === 3
                  ? "My bills"
                  : tabs[tab]}
            </h1>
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
              <LogOut /> Sign out
            </button>
          </div>
        </header>
        {notice && (
          <div className="feedback" role="status">
            {notice}
          </div>
        )}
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
              aria-label="Report month"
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
                    <button onClick={() => detail(x.id)}>
                      {x.registration}
                    </button>
                    <span>Expenses {money(cost)}</span>
                    <strong>
                      Net after expenses ·{" "}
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
                  <button
                    className="linkCar"
                    disabled={!x.active}
                    onClick={() => detail(x.id)}
                  >
                    {x.model} · {x.registration}
                  </button>
                  <span>
                    {x.rate == null ? "Rate not set" : money(x.rate) + "/km"}
                  </span>
                  {badge(
                    x.active ? "Active" : "Archived",
                    x.active ? "green" : "",
                  )}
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
        {admin && tab === 5 && currentCar && (
          <VehiclePage
            car={currentCar}
            docs={docs}
            costs={expenses}
            history={d.history}
            open={open}
            back={() => detail("")}
          >
            <Alerts
              key={currentCar.id}
              car={currentCar}
              mail={d.mail}
              busy={busy}
              save={save}
            />
          </VehiclePage>
        )}
        {admin && tab === 5 && !currentCar && (
          <>
            {find}
            <Garage
              cars={selectV}
              docs={docs}
              search={search}
              select={detail}
            />
            <div className="actions">
              {selectV.length > 0 && (
                <button onClick={() => open("renew")}>Add document</button>
              )}
              <button onClick={() => open("expense")}>Add expense</button>
            </div>
            {docRows(
              docs.filter((x) =>
                (
                  reg(x.vehicle) +
                  x.kind +
                  (vehicles.find((car) => car.id === x.vehicle)?.model ?? "")
                )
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
              {!expenses.length && <p>No vehicle expenses recorded yet.</p>}
              {expenses.map((x) => (
                <p key={x.id}>
                  {x.date} · {reg(x.vehicle)} ·{" "}
                  {x.description.replaceAll("_", " ")} · {money(x.amount)}
                </p>
              ))}
            </section>
            <section>
              <h2>Renewal history</h2>
              {!d.history.length && <p>Saved renewals will appear here.</p>}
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
