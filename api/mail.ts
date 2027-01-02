import type { Query } from "./store.ts";
import { today } from "../shared.ts";
export async function digest(q: Query, key: string, send = fetch) {
  const [config] = await q("select sender,recipient from mail_config");
  if (!config) return;
  const date = today();
  const rows = await q(
    `with due as (
 select d.id,d.expiry,d.kind,v.registration,d.expiry>$1::date as advance
 from fleet_documents d join vehicles v on d.vehicle=v.id join mail_preferences p on p.vehicle=v.id
 where p.enabled and v.active and (d.until is null or d.until <= $1::date)
 and d.expiry-$1::date in (0,p.lead_days)
 ), claimed as (
 insert into mail_receipts(document,expiry,advance) select id,expiry,advance from due order by id
 on conflict do nothing returning document)
 select registration,kind,expiry::text as expiry,advance from due join claimed on id=document order by id`,
    date,
  );
  if (!rows.length) return;
  const body = JSON.stringify({
    from: "SJT Fleet <" + config.sender + ">",
    to: [config.recipient],
    subject: "SJT Fleet · Document reminders · " + date,
    text: rows
      .map(
        (r) =>
          r.registration +
          " · " +
          r.kind +
          " · " +
          (r.advance ? "Expires " : "Due today ") +
          r.expiry,
      )
      .join("\n"),
  });
  const hash = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(body),
  );
  const result = await send("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + key,
      "Idempotency-Key":
        "sjt-" +
        Array.from(new Uint8Array(hash), (n) =>
          n.toString(16).padStart(2, "0"),
        ).join(""),
    },
    body,
    signal: AbortSignal.timeout(5000),
  });
  if (!result.ok) throw Error("Email delivery request failed");
}
