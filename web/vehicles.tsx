import React from "react";
import {
  Car,
  ChevronRight,
  CalendarDays,
  Pencil,
  ArrowLeft,
} from "lucide-react";
import { days, kinds, money, type Row } from "../shared.ts";

export const fields = {
  nickname: "Vehicle name",
  model: "Model",
  maker: "Manufacturer",
  class: "Vehicle class",
  fuel: "Fuel",
  emission: "Emission standard",
  owner: "Registered owner",
  registered: "Registration date",
  rto: "Registering office",
  state: "State",
  insurer: "Insurance company",
  policy: "Policy number",
  permit: "Permit type",
  permitNo: "Permit number",
};
export function dateLabel(s: string) {
  return s
    ? new Date(s.slice(0, 10) + "T12:00:00Z").toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "UTC",
      })
    : "Not recorded";
}
export function VehicleFields({ car }: { car: Row }) {
  return (
    <>
      <p>
        {car.registration} ·{" "}
        {car.pitstop
          ? "Changes also update the original PitStop record."
          : "Fleet vehicle"}
      </p>
      {Object.entries(fields)
        .filter(([key]) => car.pitstop || key === "nickname")
        .map(([key, label]) => (
          <label key={key}>
            {label}
            <input
              name={key}
              type={key === "registered" ? "date" : "text"}
              maxLength={160}
              required={key === "nickname"}
              defaultValue={
                car.pitstop?.[key] ?? (key === "nickname" ? car.model : "")
              }
            />
          </label>
        ))}
    </>
  );
}
type Props = {
  cars: Row[];
  docs: Row[];
  search: string;
  select: (id: string) => void;
};
export function Garage({ cars, docs, search, select }: Props) {
  const visible = cars.filter((c) =>
    [
      c.registration,
      c.model,
      c.pitstop?.model,
      c.pitstop?.nickname,
      ...docs.filter((d) => d.vehicle === c.id).map((d) => d.kind),
    ]
      .join(" ")
      .toLowerCase()
      .replaceAll(" ", "")
      .includes(search.toLowerCase().replaceAll(" ", "")),
  );
  return (
    <section>
      <h2>
        Vehicles{" "}
        <small>
          {visible.length} of {cars.length}
        </small>
      </h2>
      {!visible.length && (
        <p>
          {cars.length
            ? "No vehicles match. Try the registration number or model."
            : "Add a vehicle in Fleet to track documents."}
        </p>
      )}
      <div className="garage">
        {visible.map((c) => {
          const items = docs.filter((d) => d.vehicle === c.id),
            next = items[0],
            due = next ? days(next.expiry) : null;
          return (
            <button
              key={c.id}
              className="vehicleTile"
              onClick={() => select(c.id)}
            >
              <span className="carMark">
                <Car size={23} />
              </span>
              <span>
                <b>{c.pitstop?.nickname || c.model}</b>
                <small>{c.registration}</small>
              </span>
              <ChevronRight size={17} />
              <span className="nextDue">
                <CalendarDays size={16} />
                {next
                  ? next.kind + " · " + dateLabel(next.expiry)
                  : "No expiry dates"}
              </span>
              <span
                className={
                  "badge " +
                  (due === null
                    ? ""
                    : due < 0
                      ? "red"
                      : due > 30
                        ? "green"
                        : "")
                }
              >
                {due === null
                  ? "Add dates"
                  : due < 0
                    ? -due + " days overdue"
                    : due === 0
                      ? "Due today"
                      : "Due in " + due + " days"}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
export function VehiclePage({
  car,
  docs,
  costs,
  history,
  open,
  back,
  children,
}: {
  car: Row;
  docs: Row[];
  costs: Row[];
  history: Row[];
  open: (s: string, r: Row) => void;
  back: () => void;
  children?: React.ReactNode;
}) {
  const info = car.pitstop,
    own = (r: Row) => r.vehicle === car.id,
    expenses = costs.filter(own),
    past = history.filter(own);
  return (
    <>
      <div className="actions">
        <button onClick={back}>
          <ArrowLeft size={16} />
          All vehicles
        </button>
      </div>
      <section>
        <div className="split">
          <div>
            <small>
              {car.registration} · {info ? "Linked to PitStop" : "Fleet"}
            </small>
            <h2>{info?.nickname || car.model}</h2>
          </div>
          <div className="actions">
            <button onClick={() => open("profile", car)}>
              <Pencil size={15} />
              Edit details
            </button>
            <button onClick={() => open("rates", car)}>Edit rates</button>
          </div>
        </div>
        <dl className="specs">
          {info &&
            Object.entries(fields)
              .slice(1)
              .map(([k, label]) => (
                <div key={k}>
                  <dt>{label}</dt>
                  <dd>
                    {k === "registered"
                      ? dateLabel(info[k])
                      : info[k] || "Not recorded"}
                  </dd>
                </div>
              ))}
          <div>
            <dt>Per kilometre</dt>
            <dd>{car.rate ? money(car.rate) : "Not set"}</dd>
          </div>
          <div>
            <dt>Default batta</dt>
            <dd>{car.batta == null ? "Not set" : money(car.batta)}</dd>
          </div>
        </dl>
      </section>
      <section>
        <h2>Documents</h2>
        {info && <small>Renewals and snoozes also update PitStop.</small>}
        <div className="dataGrid vehicleDocGrid columnNames" aria-hidden="true"><span>Document</span><span>Valid until</span><span>Status</span><span>Actions</span></div>
        {kinds.map((kind) => {
          const doc = docs.find((d) => own(d) && d.kind === kind);
          return (
            <div className="row dataGrid vehicleDocGrid" key={kind}>
              <div><span className="mobileLabel">Document</span><b>{kind}</b></div>
              <div><span className="mobileLabel">Valid until</span>{doc ? dateLabel(doc.expiry) : "Not recorded"}</div>
              <div><span className="mobileLabel">Status</span>{doc ? (
                <span
                  className={
                    "badge " +
                    (days(doc.expiry) < 0
                      ? "red"
                      : days(doc.expiry) > 30
                        ? "green"
                        : "")
                  }
                >
                  {days(doc.expiry) < 0
                    ? "Expired"
                    : days(doc.expiry) <= 30
                      ? "Due soon"
                      : "Current"}
                </span>
              ) : <span className="fleetMuted">Missing</span>}</div>
              <div className="actions">
                <button
                  onClick={() =>
                    open("renew", doc || { vehicle: car.id, kind })
                  }
                >
                  {doc ? "Edit date" : "Add date"}
                </button>
                {doc && (
                  <button onClick={() => open("snooze", doc)}>
                    {days(doc.until) > 0
                      ? "Paused until " + dateLabel(doc.until)
                      : "Snooze"}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </section>
      {children}
      <section>
        <div className="split">
          <h2>
            Expenses · {money(expenses.reduce((s, x) => s + x.amount, 0))}
          </h2>
          <button onClick={() => open("expense", { vehicle: car.id })}>
            Add expense
          </button>
        </div>
        {!expenses.length && <p>No expenses recorded for this vehicle.</p>}
        {!!expenses.length && <div className="dataGrid vehicleExpenseGrid columnNames" aria-hidden="true"><span>Description</span><span>Date</span><span>Amount</span></div>}
        {expenses.map(x => <div className="row dataGrid vehicleExpenseGrid" key={x.id}><div><span className="mobileLabel">Description</span>{x.description.replaceAll("_"," ")}</div><div><span className="mobileLabel">Date</span>{dateLabel(x.date)}</div><b><span className="mobileLabel">Amount</span>{money(x.amount)}</b></div>)}
      </section>
      <section>
        <h2>Renewal history</h2>
        {!past.length && <p>No renewals recorded in Fleet yet.</p>}
        {!!past.length && <div className="dataGrid vehicleRenewalGrid columnNames" aria-hidden="true"><span>Document</span><span>Valid until</span></div>}
        {past.map(x => <div className="row dataGrid vehicleRenewalGrid" key={x.id}><div><span className="mobileLabel">Document</span>{x.kind}</div><div><span className="mobileLabel">Valid until</span>{dateLabel(x.expiry)}</div></div>)}
      </section>
    </>
  );
}
export function Alerts({
  car,
  mail,
  busy,
  save,
}: {
  car: Row;
  mail?: import("../shared.ts").Data["mail"];
  busy: boolean;
  save: (op: string, b: Row) => void;
}) {
  const pref = mail?.preferences.find((p) => p.id === car.id);
  const [enabled, toggle] = React.useState<boolean>(pref?.enabled ?? false);
  const [lead, setLead] = React.useState<number>(pref?.lead ?? 7);
  const dirty =
    enabled !== (pref?.enabled ?? false) || lead !== (pref?.lead ?? 7);
  return (
    <section style={{ overflowWrap: "anywhere" }}>
      <h3>Email reminders</h3>
      {mail ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            save("email", { id: car.id, enabled, lead });
          }}
        >
          <label>
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => toggle(e.target.checked)}
            />
            Email me about document expiries
          </label>
          <span>Recipient · {mail.recipient}</span>
          {enabled && (
            <>
              <label>
                When to send
                <select
                  value={lead}
                  onChange={(e) => setLead(Number(e.target.value))}
                >
                  {[0, 1, 3, 7, 14, 30].map((n) => (
                    <option key={n} value={n}>
                      {n
                        ? n +
                          " day" +
                          (n === 1 ? "" : "s") +
                          " before and on expiry"
                        : "On expiry only"}
                    </option>
                  ))}
                </select>
              </label>
              <small>
                8 AM IST · One daily summary for all selected vehicles. Snoozed
                documents are skipped.
              </small>
              <details>
                <summary>Preview email</summary>
                <p>SJT Fleet · Document reminders</p>
                <p>{car.registration} · Insurance · Due today (example)</p>
              </details>
            </>
          )}
          <button disabled={busy || !dirty}>Save reminders</button>
          <small role="status">
            {dirty
              ? "Unsaved changes"
              : enabled
                ? "Reminders on"
                : "Reminders off"}
          </small>
        </form>
      ) : (
        <p>Reminders are off. Resend setup is incomplete.</p>
      )}
    </section>
  );
}
