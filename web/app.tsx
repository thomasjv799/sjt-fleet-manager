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
  Users,
  History,
  Moon,
  Sun,
  X,
  CalendarClock,
  Menu,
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
import {
  Alerts,
  Garage,
  VehiclePage,
  VehicleFields,
  dateLabel,
} from "./vehicles";
import { ActivityLog } from "./activity";
import "./style.css";
import "./glass.css";
import "./login.css";
const mock = import.meta.env.MODE === "demo";
let signedIn = false,
  demoRole = "admin";
async function api(path: string, body?: Row, key = crypto.randomUUID()) {
  if (mock) return (await import("./demo")).demo(path, body, demoRole);
  const res = await fetch("/api/" + path, {
    method: body ? "POST" : "GET",
    headers: {
      "Content-Type": "application/json",
      "Idempotency-Key": key,
    },
    credentials: "same-origin",
    body: body && JSON.stringify(body),
  });
  const result = await res.json();
  if (res.status === 401 && signedIn) { signedIn = false; location.reload(); }
  if (!res.ok) throw Object.assign(Error(result.error), { status: res.status });
  return result;
}
const isTemporary = (code: string) => /^TEMP[:-]/.test(code);
const tabs = ["Overview", "Monthly", "Add bill", "Ledger", "Fleet", "PitStop", "Drivers", "Trips", "Activity log"];
const icons = [Home, ChartColumn, PlusCircle, Receipt, Car, ShieldCheck, Users, CalendarClock, History];
const types: Record<string, string> = {
  temporary: "Temporary driver",
  bill: "Add bill",
  edit: "Edit bill",
  vehicle: "Add vehicle",
  assign: "Assign trip",
  driver: "Create driver account",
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
function FleetLogo(props: React.SVGProps<SVGSVGElement>) {
  return <svg viewBox="0 0 556 211" xmlns="http://www.w3.org/2000/svg" {...props}><path fill="#0645b5" fillRule="evenodd" d="M235,179 238,181 241,186 239,188 235,188 233,186 233,181ZM426,169 428,169 430,172 429,176 423,175 423,173ZM356,169 359,171 360,183 357,188 355,188 353,186 353,172ZM85,169 88,171 89,174 89,184 86,189 82,185 82,172ZM483,165 479,169 479,175 488,184 488,186 485,189 479,188 479,191 481,193 488,193 493,188 493,182 484,173 484,171 486,169 492,170 492,166 491,165ZM423,165 418,171 417,183 420,191 423,193 430,193 434,190 435,184 434,183 430,184 430,186 426,189 424,187 423,181 424,180 435,180 436,174 435,170 432,166ZM382,165 389,192 393,193 395,191 402,165 396,166 392,181 390,178 388,166ZM351,165 347,172 348,190 351,193 358,192 364,193 365,192 365,165 359,166ZM331,165 327,165 325,167 324,165 318,166 318,192 319,193 324,193 324,173 327,170 331,169ZM183,165 179,168 178,175 187,184 187,187 184,189 179,188 179,192 180,193 188,193 191,191 193,184 192,181 185,175 184,171 186,169 191,170 192,167 190,165ZM161,165 158,165 156,167 154,165 149,166 149,192 150,193 154,193 155,191 155,172 157,170 161,169ZM113,165 113,188 118,193 126,193 130,189 131,167 130,165 125,165 125,185 123,188 120,188 118,185 118,165ZM82,165 78,168 76,173 76,185 80,192 89,193 92,191 95,183 94,171 91,166ZM237,160 239,160 241,163 238,169 235,166 235,162ZM236,155 232,157 229,162 229,166 232,174 227,180 227,188 230,192 234,194 241,193 243,191 246,193 252,193 248,186 251,183 251,180 248,178 245,181 240,174 246,166 246,161 242,156ZM285,153 284,158 290,159 290,192 295,193 296,192 296,160 298,158 302,158 303,154 301,153 300,154 299,153ZM44,153 43,158 49,159 49,192 55,193 55,159 62,158 62,154 60,153 58,154ZM455,152 454,153 454,193 459,193 459,152ZM355,85 356,84 357,86 356,87ZM384,76 385,77 384,83 377,93 370,100 362,99 361,98 367,88 376,79 381,76ZM288,75 290,81 290,88 287,95 283,99 281,99 273,90ZM504,74 506,76 507,87 504,95 498,101 487,90ZM248,72 249,74 244,83 245,97 238,104 232,104 229,98 230,91 236,81ZM336,69 337,70 336,76 327,84 321,86 320,84 325,76 330,71ZM517,55 509,56 496,74 485,85 477,90 475,93 477,105 483,113 490,117 501,117 508,114 521,102 527,93 527,88 513,102 507,105 503,104 515,91 520,82 521,72 518,65 518,56ZM146,40 144,39 137,40 132,44 125,55 113,56 105,65 104,70 114,70 115,71 110,79 99,92 99,95 102,93 104,94 101,104 102,111 104,114 106,115 117,114 123,110 137,95 137,90 136,90 126,99 120,102 117,102 114,98 116,88 126,70 136,70 146,57 146,55 139,55 138,54 145,45ZM107,30 102,27 92,25 73,26 60,29 45,36 40,40 34,47 30,56 30,66 32,70 41,75 72,84 77,87 80,92 76,96 61,102 47,104 26,104 21,102 22,100 26,98 26,96 16,97 9,101 4,108 4,115 6,118 12,121 21,123 44,123 64,119 83,109 87,105 91,97 91,89 87,82 74,74 44,63 42,59 48,52 60,46 71,43 92,42 93,43 83,52 83,54 85,54 104,45 108,41 109,33ZM488,19 483,19 476,25 474,29 474,34 477,38 474,43 479,42 488,32 491,25 491,23ZM450,21 448,19 442,19 434,27 420,47 410,64 401,82 399,91 395,96 385,103 379,104 377,102 389,90 394,83 398,74 398,68 395,64 389,64 378,70 370,78 369,77 372,70 386,51 385,46 380,46 377,47 370,54 348,88 337,99 327,104 322,103 318,98 318,94 320,92 325,91 333,87 344,78 347,73 346,64 340,61 335,61 323,66 312,77 309,82 306,92 295,102 288,104 287,102 298,91 303,82 303,71 300,64 301,57 294,56 290,59 287,65 277,78 260,94 256,93 261,79 260,72 257,69 257,65 254,62 247,61 235,66 226,75 221,84 220,88 221,105 224,110 228,113 239,114 246,109 252,101 258,101 263,99 267,108 270,111 278,115 284,115 293,111 305,100 309,110 315,115 326,115 335,110 342,103 355,86 356,88 353,95 336,126 334,132 334,141 336,143 340,143 343,140 347,133 356,109 367,115 377,115 387,110 397,101 399,103 399,107 401,112 405,113 423,88 430,81 432,83 425,94 422,101 421,108 422,112 426,115 433,114 452,95 452,90 451,90 438,101 434,100 434,95 448,73 448,69 445,65 442,64 432,69 423,77 409,94 408,91 410,85 421,71 446,33 450,25Z"/><path fill="#e50914" d="M226,20 222,18 216,18 203,24 188,38 178,53 176,59 174,61 169,80 169,94 170,97 174,100 180,98 187,91 194,81 193,80 183,88 182,87 183,74 187,63 195,48 211,31 215,29 220,30 220,40 217,53 209,75 197,99 192,106 172,117 158,130 151,142 150,149 152,153 159,154 164,151 184,130 199,108 212,100 214,100 219,96 219,92 209,97 207,96 218,76 226,54 230,35 230,28Z"/></svg>;
}
function App() {
  const [d, set] = useState<Data>(),
    [err, error] = useState(""),
    [restoring, setRestoring] = useState(!mock),
    [tab, go] = useState(0),
    [mobileMenu, setMobileMenu] = useState(false),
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
    if (n === seq.current) { signedIn = !mock; set(result); }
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
      if (!mock) await api("login", b);
      else demoRole = b.role;
      await refresh();
    });
  }
  useEffect(() => {
    if (review) {
      void login({ role: "admin" });
      return;
    }
    if (mock) return;
    refresh().catch((e) => { if (e.status !== 401) error("Could not restore your session. Please retry."); }).finally(() => setRestoring(false));
  }, []);
  useEffect(() => {
    if (mock || restoring || d) return;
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
  }, [restoring]);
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
  if (restoring && !d) return <main className="login"><section role="status"><h2>Restoring your session…</h2><p>Checking your secure sign-in.</p></section></main>;
  if (!d)
    return (
      <main className="login fleet-login">
        <div className="fleet-story">
          <FleetLogo className="fleet-logo" role="img" aria-label="St Joseph’s Tours & Travels" />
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
              <rect x="65" y="53" width="150" height="42" rx="3" fill="#fff"/>
              <FleetLogo x="65" y="53" width="150" height="42" />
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
  const { actor, bills, vehicles, jobs, documents, expenses } = d,
    drivers = d.drivers.filter(x => !x.code.startsWith("DELETED:")),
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
    setMobileMenu(false);
    go(n);
    selectCar("");
    notify("");
    filter("");
    more(25);
    error("");
    window.scrollTo(0, 0);
  };
  const name = (id: string) =>
    d.drivers.find((x) => x.id === id)?.name || actor.name;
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
    fixed(op === "edit" && !x.km100 || op === "bill" && !(vehicles.find(c => c.id === (x.vehicle || selectV[0]?.id))?.rate));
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
        op === "deleteDriver" ? "Driver deleted; history retained" : op === "deleteBill" ? "Bill deleted; audit retained" : op === "deleteTemporary" ? "Temporary driver deleted" : op === "profile"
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
        maxLength={type === "password" ? 64 : undefined}
        autoComplete={type === "password" ? "new-password" : "off"}
        min={type === "number" ? 0 : undefined}
        step={type === "number" ? 0.01 : undefined}
      />
    </label>
  );
  const amt = (n: string, label: string, value = r[n] || 0) =>
    input(n, label + " (₹)", "number", value / 100);
  // Never let the browser substitute the first active record on a historical edit.
  const unavailable: Record<string, string> = {};
  if (dialog === "edit") {
    if (!selectV.some(x => x.id === r.vehicle))
      unavailable.vehicle = reg(r.vehicle) + " (archived)";
    if (admin && !drivers.some(x => x.active && x.id === r.driver))
      unavailable.driver = name(r.driver) + " (inactive)";
  }
  const choice = (n: string, label: string, values: string[][]) => (
    <label>
      {label}
      <select
        name={n}
        required
        defaultValue={unavailable[n] ? "" : n === "vehicle" ? vid : r[n]}
        onChange={(e) => {
          if (n === "vehicle") { vehicle(e.target.value); if (isBill) fixed(!(vehicles.find(c => c.id === e.target.value)?.rate) && !(dialog === "edit" && e.target.value === r.vehicle && r.rate)); }
        }}
      >
        {unavailable[n] && <option value="" disabled>{unavailable[n]}</option>}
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
                    : car?.rate || Number(f.get("tripRate")) * 100 || 0),
            ) +
              Math.round(Number(f.get("batta")) * 100) +
              Math.round(Number(f.get("toll")) * 100),
          );
        });
      }}
      onSubmit={(e) => {
        e.preventDefault();
        const b: Row = Object.fromEntries(new FormData(e.currentTarget));
        for (const k of ["rate", "tripRate", "batta", "flat", "toll", "diesel", "amount"])
          if (k in b) b[k] = Math.round(Number(b[k]) * 100);
        if (["reset", "snooze", "rates", "edit"].includes(dialog)) b.id = r.id;
        if (["driver", "temporary", "reset"].includes(dialog)) {
          if (b.password !== b.confirmPassword) { error("Passwords do not match."); return; }
          delete b.confirmPassword;
        }
        if (b.code) b.code = b.code.trim().toUpperCase();
        if (dialog === "temporary" && !b.code.startsWith("TEMP-")) b.code = "TEMP-" + b.code;
        if (b.registration)
          b.registration = b.registration.replace(/\s/g, "").toUpperCase();
        if (isBill) {
          b.km100 = Math.round(Number(b.km || 0) * 100);
          delete b.km;
          b.flat ??= 0;
          if (!admin) b.date = dialog === "edit" ? r.date : today();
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
      {Object.keys(unavailable).length > 0 && (
        <p role="status">{r.job || !admin
          ? "This trip requires its original active vehicle and driver. Contact an administrator to restore unavailable records."
          : "Select an active replacement for each unavailable record before saving."}</p>
      )}
      {dialog === "profile" && <VehicleFields car={r} />}
      {["driver", "temporary", "reset"].includes(dialog) && (
        <>
          {["driver", "temporary"].includes(dialog) && (
            <>
              {input("name", "Full name")}
              {input("code", dialog === "temporary" ? "Driver ID (TEMP- prefix added automatically)" : "Driver ID")}
            </>
          )}
          {dialog === "reset" && <p>Reset password for <b>{r.name}</b> ({r.code}). Existing sessions will be signed out.</p>}
          {input("password", "New password · 12–64 characters", "password", "")}
          <label>Confirm password<input required name="confirmPassword" type="password" minLength={12} maxLength={64} autoComplete="new-password" /></label>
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
          selectV.filter(x => admin || dialog !== "edit" || x.id === r.vehicle).map((x) => [x.id, x.registration + " · " + x.model]),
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
                    (isTemporary(x.code) ? "Temporary · " + x.code : x.code),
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
              checked={flat}
              onChange={(e) => fixed(e.target.checked)}
            />{" "}
            Fixed package
          </label>
          {!flat && needsRate && <label>Rate per kilometre (₹)<input name="tripRate" type="number" required min=".01" step=".01" placeholder="Enter trip rate"/><small>No default rate is set for this vehicle. This rate applies only to this bill.</small></label>}
          {flat ? (
            amt("flat", "Package fare", r.fare)
          ) : (
            <label>
              Distance (km) {!needsRate && <>· {money(dialog === "edit" && vid === r.vehicle && r.rate ? r.rate : v?.rate || 0)}/km</>}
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
            {admin && action("deleteBill",x,"Delete bill (audit retained)")}
            {admin && x.status === "Pending" && (
              <>
                {action("approve", x, "Approve")}
                {action("reject", x, "Reject")}
              </>
            )}
            {["Approved", "Pending", "Rejected"].includes(x.status) && (admin || x.creator === actor.id && x.driver === actor.id) && (
              <>
                <button onClick={() => open("edit", x)}>Edit</button>
                {admin && x.status !== "Rejected" && action("void", x, "Void")}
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
      {!!items.length && <div className="dataGrid documentGrid columnNames" aria-hidden="true"><span>Vehicle</span><span>Document / expiry</span><span>Status</span><span>Actions</span></div>}
      {items.map((x) => (
        <div className="row dataGrid documentGrid" key={x.id}>
          <div><span className="mobileLabel">Vehicle</span><button className="linkCar" onClick={() => detail(x.vehicle)}>{reg(x.vehicle)}</button></div>
          <span><span className="mobileLabel">Document / expiry</span>
            {x.kind}
            <small>
              Valid until <time dateTime={x.expiry}>{x.expiry}</time>
            </small>
          </span>
          <div><span className="mobileLabel">Status</span>{badge(
            days(x.expiry) < 0
              ? -days(x.expiry) + " days overdue"
              : days(x.expiry) === 0
                ? "Due today"
                : "In " + days(x.expiry) + " days",
            days(x.expiry) < 0 ? "red" : days(x.expiry) > 7 ? "green" : "",
          )}</div>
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
      {!!jobs.length && <div className="dataGrid tripGrid columnNames" aria-hidden="true"><span>Customer / route</span><span>Pickup / assignment</span><span>Status</span><span>Actions</span></div>}
      {jobs.map((j) => (
        <div key={j.id} className="row dataGrid tripGrid">
          <div>
            <span className="mobileLabel">Customer / route</span><b>{j.customer}</b>
            <small>{j.route}</small>
          </div>
          <span><span className="mobileLabel">Pickup / assignment</span>
            {j.date} · {j.time}
            <small>
              {name(j.driver)} · {reg(j.vehicle)}
            </small>
          </span>
          <div><span className="mobileLabel">Status</span>{badge(j.status)}</div>
          {admin ? <span className="fleetMuted">—</span> : (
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
  const navItems = admin ? [0, 6, 4, 7, 5, 2, 3, 1, 8] : [0, 2, 3, 7];
  return (
    <div className={dark ? "shell dark" : "shell"}>
      <aside>
        {brand}
        <nav className="desktopNavigation" aria-label="Main navigation">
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
        <div className="mobileNavigation">
          <nav aria-label="Mobile navigation" className="mobileDock">
            {(admin ? [0, 4, 2, 7] : [0, 2, 3, 7]).map(i => {
              const Icon = icons[i];
              return <button key={i} className={i === tab ? "current" : ""} aria-current={i === tab ? "page" : undefined} onClick={() => {setMobileMenu(false); i === 2 ? open("bill") : nav(i);}}><Icon size={21}/><span>{i===0?"Home":!admin&&i===3?"My bills":tabs[i]}</span></button>;
            })}
            {admin && <button aria-expanded={mobileMenu} aria-controls="mobileMore" className={mobileMenu || ![0,4,2,7].includes(tab) ? "current" : ""} onClick={()=>setMobileMenu(!mobileMenu)}><Menu size={21}/><span>More</span></button>}
          </nav>
          {admin && mobileMenu && <>
            <button className="mobileScrim" aria-label="Close navigation menu" onClick={()=>setMobileMenu(false)}/>
            <div className="mobileMore" id="mobileMore">
              <div className="split"><h2>More</h2><button aria-label="Close menu" onClick={()=>setMobileMenu(false)}><X size={20}/></button></div>
              <div className="mobileMoreGrid">{[6,5,3,1,8].map(i=>{const Icon=icons[i];return <button key={i} className={tab===i?"current":""} aria-current={tab===i?"page":undefined} onClick={()=>nav(i)}><Icon size={22}/><span>{tabs[i]}</span>{i===5&&urgent.length>0&&<small>{urgent.length} due</small>}</button>;})}</div>
            </div>
          </>}
        </div>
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
                  signedIn = false;
                  location.replace("/");
                } catch (e: any) { error(e.message || "Sign out failed. Please retry."); }
              }}
            >
              <LogOut size={18} /> Sign out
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
                    <div className="dailyActions"><button onClick={() => open("bill")}>+ Add bill</button><button onClick={() => nav(6)}>Manage drivers</button><button onClick={() => nav(8)}>Activity log</button></div>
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
              <h2>Driver totals</h2><div className="dataGrid totalsGrid columnNames" aria-hidden="true"><span>Driver</span><span>Approved trips</span><span>Batta</span><span>Gross</span></div>
              {d.drivers.filter(x => !x.code.startsWith("DELETED:") || rows.some(b => b.driver === x.id)).map((x) => {
                const t = totals(rows.filter((b) => b.driver === x.id));
                return (
                  <div className="row dataGrid totalsGrid" key={x.id}>
                    <div><span className="mobileLabel">Driver</span><b>{x.name}</b></div><div><span className="mobileLabel">Approved trips</span>{t.count}</div><div><span className="mobileLabel">Batta</span>{money(t.batta)}</div><div><span className="mobileLabel">Gross</span>{money(t.gross)}</div>
                  </div>
                );
              })}
            </section>
            <section>
              <h2>Vehicle contribution</h2><div className="dataGrid contributionGrid columnNames" aria-hidden="true"><span>Vehicle</span><span>Expenses</span><span>Net after expenses</span></div>
              {vehicles.map((x) => {
                const cost = expenses
                  .filter((e) => e.vehicle === x.id && e.date.startsWith(month))
                  .reduce((a, e) => a + e.amount, 0);
                return (
                  <div className="row dataGrid contributionGrid" key={x.id}>
                    <div><span className="mobileLabel">Vehicle</span><button disabled={!x.active} onClick={() => detail(x.id)}>
                      {x.registration}
                    </button></div>
                    <div><span className="mobileLabel">Expenses</span>{money(cost)}</div>
                    <strong><span className="mobileLabel">Net after expenses</span>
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
              {["vehicle", "assign"].map((k) => (
                <button key={k} onClick={() => open(k)}>
                  {types[k]}
                </button>
              ))}
              <button onClick={() => nav(5)}>PitStop</button>
            </div>
            <section>
              <h2>Vehicles <small>{vehicles.length}</small></h2>
              <div className="fleetTableScroll" role="region" aria-label="Fleet vehicle list" tabIndex={0}>
                <table className="fleetTable">
                  <thead>
                    <tr><th scope="col">Vehicle name</th><th scope="col">Registration number</th><th scope="col">Rate / km</th><th scope="col">Status</th><th scope="col">Actions</th></tr>
                  </thead>
                  <tbody>
                    {vehicles.map((x) => (
                      <tr key={x.id}>
                        <td><button className="linkCar" disabled={!x.active} onClick={() => detail(x.id)}>{x.model}</button></td>
                        <td className="fleetRegistration">{x.registration}</td>
                        <td className="fleetRate">{x.rate == null ? <span className="fleetMuted">Not set</span> : money(x.rate)}</td>
                        <td>{badge(x.active ? "Active" : "Archived", x.active ? "green" : "")}</td>
                        <td><div className="actions"><button onClick={() => open("rates", x)}>Edit rate</button>{action("archive", x, x.active ? "Archive" : "Restore")}</div></td>
                      </tr>
                    ))}
                    {!vehicles.length && <tr><td colSpan={5}>No vehicles yet. Select Add vehicle to get started.</td></tr>}
                  </tbody>
                </table>
              </div>
            </section>
            {assignments}
          </>
        )}
        {admin && tab === 6 && (
          <>
            <div className="actions">
              <button onClick={() => open("driver")}>+ Create driver account</button>
              <button onClick={() => open("temporary")}>+ Temporary driver</button>
            </div>
            <section>
              <h2>Driver accounts</h2>
              <p>{drivers.filter(x => x.active && !x.code.startsWith("TEMP:")).length} active login accounts · {drivers.length} driver records</p>
              <input type="search" aria-label="Search drivers" placeholder="Search name or driver ID" value={search} onChange={e => filter(e.target.value)} />
              {!drivers.filter(x => [x.name, isTemporary(x.code) ? "Temporary " + x.code : x.code].join(" ").toLowerCase().includes(search.toLowerCase())).length && <p>No matching drivers.</p>}
              <div className="dataGrid driverGrid columnNames" aria-hidden="true"><span>Driver / login ID</span><span>Account status</span><span>Open trips</span><span>Actions</span></div>
              {drivers.filter(x => [x.name, isTemporary(x.code) ? "Temporary · " + x.code : x.code].join(" ").toLowerCase().includes(search.toLowerCase())).map(x => (
                <div className="row dataGrid driverGrid" key={x.id}>
                  <div><span className="mobileLabel">Driver / login ID</span><b>{x.name}</b><small>{x.code.startsWith("TEMP:") ? "Temporary · reset password to activate login" : (isTemporary(x.code) ? "Temporary · " : "") + "Driver ID: " + x.code}</small></div>
                  <div><span className="mobileLabel">Account status</span>{badge(x.active ? "Active" : "Disabled", x.active ? "green" : "")}</div>
                  <div><span className="mobileLabel">Open trips</span>{jobs.filter(j => j.driver === x.id).length}</div>
                  <div className="actions">
                    <button disabled={busy} onClick={() => open("reset", x)}>Reset password</button>
                    {action("deleteDriver", x, "Delete driver (history retained)")}
                    {x.active && <button disabled={busy} onClick={() => open("assign", {driver: x.id})}>Assign trip</button>}
                    {action("toggle", x, x.active ? "Disable account" : "Enable account")}
                  </div>
                </div>
              ))}
            </section>
          </>
        )}
        {admin && tab === 8 && <ActivityLog events={d.audit || []} data={d} />}
        {tab === 7 && (
          <>
            {admin && <button onClick={() => open("assign")}>+ Assign trip</button>}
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
              {!!expenses.length && <div className="dataGrid expenseGrid columnNames" aria-hidden="true"><span>Date</span><span>Vehicle</span><span>Description</span><span>Amount</span></div>}
              {expenses.map(x => <div className="row dataGrid expenseGrid" key={x.id}><div><span className="mobileLabel">Date</span>{x.date}</div><div><span className="mobileLabel">Vehicle</span>{reg(x.vehicle)}</div><div><span className="mobileLabel">Description</span>{x.description.replaceAll("_"," ")}</div><strong><span className="mobileLabel">Amount</span>{money(x.amount)}</strong></div>)}
            </section>
            <section>
              <h2>Renewal history</h2>
              {!d.history.length && <p>Saved renewals will appear here.</p>}
              {!!d.history.length && <div className="dataGrid renewalGrid columnNames" aria-hidden="true"><span>Vehicle</span><span>Document</span><span>Valid until</span></div>}
              {d.history.map(x => <div className="row dataGrid renewalGrid" key={x.id}><div><span className="mobileLabel">Vehicle</span>{reg(x.vehicle)}</div><div><span className="mobileLabel">Document</span>{x.kind}</div><div><span className="mobileLabel">Valid until</span>{x.expiry}</div></div>)}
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
