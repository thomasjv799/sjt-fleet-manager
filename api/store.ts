import { Client } from "pg";
import {
  authorize,
  operations,
  price,
  today,
  days,
  type Actor,
  type Row,
} from "../shared.ts";
export type Query = (sql: string, ...params: any[]) => Promise<Row[]>;
export class DatabaseUnavailable extends Error {}

export async function database<T>(
  url: string,
  action: (q: Query) => Promise<T>,
) {
  if (!url || !URL.canParse(url)) throw new DatabaseUnavailable();
  const db = new Client({
    connectionString: url,
    connectionTimeoutMillis: 6000,
  });
  // Observe only lifecycle events. Never capture authentication payloads.
  const connection = (
    db as Client & { connection?: import("node:events").EventEmitter }
  ).connection;
  let phase = "initial";
  for (const event of [
    "connect",
    "sslconnect",
    "authenticationSASL",
    "authenticationSASLContinue",
    "authenticationSASLFinal",
    "backendKeyData",
    "readyForQuery",
  ]) {
    connection?.once(event, () => {
      phase = event;
    });
  }
  let started = false;
  try {
    await db.connect();
    const q: Query = async (sql, ...values) =>
      (await db.query(sql, values)).rows;
    await q("begin");
    started = true;
    await q("set local search_path=sjt,pg_catalog,extensions,public");
    await q("set local statement_timeout='8s'");
    const result = await action(q);
    await q("commit");
    return result;
  } catch (e) {
    if (started) await db.query("rollback").catch(() => {});
    else {
      // Never log PostgreSQL messages, URLs or authentication material.
      const code = (e as { code?: string })?.code ?? "";
      const reason = e instanceof Error ? e.message : "";
      console.error(
        "Database connection failed",
        /^[A-Z0-9_]{5,36}$/.test(code)
          ? code
          : /password|SASL|authentication/i.test(reason)
            ? "authentication"
            : /tenant|user not found/i.test(reason)
              ? "pooler role"
              : /SSL|TLS|certificate/i.test(reason)
                ? "TLS"
                : /timeout/i.test(reason)
                  ? "timeout"
                  : "connection",
        phase,
      );
      throw new DatabaseUnavailable("Database unavailable", { cause: e });
    }
    throw e;
  } finally {
    await db.end().catch(() => {});
  }
}
export async function snapshot(q: Query, actor: Actor) {
  const admin = actor.role === "admin";
  const bills = await q(
    "select *,date::text as date from bills " +
      (admin ? "" : "where creator=$1 and driver=$1 ") +
      "order by bills.date desc,created desc limit 5001",
    ...(admin ? [] : [actor.id]),
  );
  if (bills.length > 5000) throw Error("limit");
  const jobs = await q(
    "select *,date::text as date from jobs where status<>'Completed' " +
      (admin ? "" : "and driver=$1 ") +
      "order by jobs.date,time",
    ...(admin ? [] : [actor.id]),
  );
  return {
    actor,
    bills,
    jobs,
    vehicles: await q(
      admin
        ? "select * from fleet_vehicles order by registration"
        : "select * from vehicles where active order by registration",
    ),
    drivers: admin
      ? await q(
          "select id,name,code,active from people where role='driver' order by name",
        )
      : [],
    documents: admin
      ? await q(
          "select *,expiry::text as expiry,until::text as until from fleet_documents order by fleet_documents.expiry",
        )
      : [],
    audit: admin ? await q("select a.id,a.action,a.target,a.at::text as at,p.name as actor from audit a join people p on p.id=a.actor order by a.at desc,a.id desc limit 500") : [],
    history: admin
      ? await q(
          "select *,expiry::text as expiry from renewals order by recorded desc limit 500",
        )
      : [],
    expenses: admin
      ? await q(
          "select id,vehicle,date::text as date,description,amount::float8 as amount from fleet_expenses order by fleet_expenses.date desc",
        )
      : [],
  };
}
export async function change(
  q: Query,
  a: Actor,
  op: string,
  input: unknown,
  key: string,
) {
  authorize(a, op);
  const p: Row = operations[op as keyof typeof operations].parse(input);
  if (
    !(
      await q(
        "insert into requests values($1,$2) on conflict do nothing returning request",
        a.id,
        key,
      )
    ).length
  )
    return;
  let rows: Row[] = [];
  let auditTarget: string | undefined;
  switch (op) {
    case "email":
      rows = await q(
        "insert into mail_preferences(vehicle,enabled,lead_days) select id,$2,$3 from vehicles where id=$1 and active and exists(select from mail_config) on conflict(vehicle) do update set enabled=excluded.enabled,lead_days=excluded.lead_days returning vehicle as id",
        p.id,
        p.enabled,
        p.lead,
      );
      break;
    case "profile": {
      const d = p.details;
      const [car] = await q(
        "select * from fleet_vehicles where id=$1 and active",
        p.id,
      );
      if (!car || !!car.pitstop !== !!d) throw Error("conflict");
      if (d) {
        const updated = await q(
          `update public.vehicles as v set nickname=$2,model=$3,manufacturer=$4,vehicle_class=$5,
          fuel_type=$6,emission_norms=$7,owner_name=$8,registration_date=$9,rto=$10,state=$11,
          insurance_company=$12,insurance_policy_no=$13,permit_type=$14,permit_no=$15,updated_at=now()
          from sjt.pitstop_links l where l.vehicle=$1 and v.id=l.source_id
          and v.updated_at is not distinct from $16::timestamptz returning v.id`,
          p.id,
          p.nickname,
          ...[
            d.model,
            d.maker,
            d.class,
            d.fuel,
            d.emission,
            d.owner,
            d.registered,
            d.rto,
            d.state,
            d.insurer,
            d.policy,
            d.permit,
            d.permitNo,
          ].map((v) => v || null),
          d.revision,
        );
        if (!updated.length) throw Error("conflict");
      }
      rows = await q(
        "update vehicles set model=$2 where id=$1 and active returning id",
        p.id,
        p.nickname,
      );
      break;
    }
    case "temporary":
      rows = await q(
        "insert into people(name,code,role,password_hash) values($1,$2,'driver',crypt($3,gen_salt('bf',12))) returning id",
        p.name, p.code, p.password,
      );
      break;
    case "driver":
      rows = await q(
        "insert into people(name,code,role,password_hash) values($1,$2,'driver',crypt($3,gen_salt('bf',12))) returning id",
        p.name,
        p.code,
        p.password,
      );
      break;
    case "deleteDriver": {
      const [old] = await q("select id,name,code,active from people where id=$1 and role='driver' and code not like 'DELETED:%' for update",p.id);
      if (!old) throw Error("conflict");
      if ((await q("select id from jobs where driver=$1 and status<>'Completed' limit 1",p.id)).length) throw Error("activeTrips");
      rows = await q("update people set active=false,password_hash=null,code='DELETED:'||id::text where id=$1 returning id",p.id);
      await q("delete from sessions where person=$1",p.id);
      auditTarget=JSON.stringify({id:p.id,before:old,after:{active:false,deleted:true}});
      break;
    }
    case "deleteBill": {
      const [old] = await q("select * from bills where id=$1 for update",p.id);
      if (!old) throw Error("conflict");
      rows = await q("delete from bills where id=$1 returning id",p.id);
      auditTarget=JSON.stringify({id:p.id,before:old,after:null});
      break;
    }
    case "deleteTemporary":
      rows = await q("select id from people where id=$1 and role='driver' and (code like 'TEMP:%' or code like 'TEMP-%') for update", p.id);
      if (!rows.length) throw Error("conflict");
      await q("delete from sessions where person=$1", p.id);
      rows = await q("delete from people p where p.id=$1 and not exists(select 1 from jobs where driver=p.id) and not exists(select 1 from bills where driver=p.id or creator=p.id) and not exists(select 1 from audit where actor=p.id) and not exists(select 1 from requests where actor=p.id) and not exists(select 1 from oauth where person=p.id) returning id", p.id);
      break;
    case "reset":
    case "toggle":
      rows =
        op === "reset"
          ? await q(
              "update people set password_hash=crypt($2,gen_salt('bf',12)), code=case when code like 'TEMP:%' then 'TEMP-'||upper(replace(id::text,'-','')) else code end where id=$1 and role='driver' and code not like 'DELETED:%' returning id",
              p.id,
              p.password,
            )
          : await q(
              "update people set active=not active where id=$1 and role='driver' and code not like 'DELETED:%' returning id",
              p.id,
            );
      await q("delete from sessions where person=$1", p.id);
      break;
    case "vehicle":
      rows = await q(
        "insert into vehicles(registration,model,rate,batta) values($1,$2,$3,$4) returning id",
        p.registration,
        p.model,
        p.rate,
        p.batta,
      );
      break;
    case "rates":
      rows = await q(
        "update vehicles set rate=$2,batta=$3 where id=$1 returning id",
        p.id,
        p.rate,
        p.batta,
      );
      break;
    case "archive":
      rows = await q(
        "update vehicles set active=not active where id=$1 and not exists(select 1 from jobs where vehicle=$1 and status<>'Completed') returning id",
        p.id,
      );
      break;
    case "assign":
    case "bill":
    case "edit": {
      const driver = a.role === "driver" ? a.id : p.driver;
      if (!driver || (driver !== p.driver && p.driver))
        throw Error("forbidden");
      const [v] = await q(
        "select rate from vehicles where id=$1 and active for share",
        p.vehicle,
      );
      if (
        !v ||
        !(
          await q(
            "select id from people where id=$1 and active and role='driver' for share",
            driver,
          )
        ).length
      )
        throw Error("invalid");
      if (op === "assign") {
        rows = await q(
          "insert into jobs(driver,vehicle,date,time,customer,route) values($1,$2,$3,$4,$5,$6) returning id",
          driver,
          p.vehicle,
          p.date,
          p.time,
          p.customer,
          p.route,
        );
        break;
      }
      if (a.role === "driver" && op === "bill" && p.date !== today()) throw Error("date");
      if (
        p.job &&
        op === "bill" &&
        !(
          await q(
            "update jobs set status='Completed' where id=$1 and driver=$2 and vehicle=$3 and status in ('Assigned','Started') returning id",
            p.job,
            driver,
            p.vehicle,
          )
        ).length
      )
        throw Error("job");
      let rate = v.rate;
      let before: Row | undefined;
      if (op === "edit") {
        const [old] = await q(
          "select * from bills where id=$1 and status in ('Approved','Pending','Rejected') for update",
          p.id,
        );
        if (
          !old ||
          (old.job && (old.vehicle !== p.vehicle || old.driver !== driver))
        )
          throw Error("invalid");
        if (a.role === "driver" && (old.creator !== a.id || old.driver !== a.id || old.vehicle !== p.vehicle || String(old.date instanceof Date ? old.date.toISOString().slice(0,10) : old.date) !== p.date)) throw Error("forbidden");
        before = old;
        if (old.vehicle === p.vehicle && old.rate) rate = old.rate;
      }
      const cost = price(p as any, rate);
      const fields = [
        driver,
        p.vehicle,
        p.date,
        p.customer,
        p.route,
        p.km100,
        cost.rate,
        cost.fare,
        p.batta,
        p.toll,
        p.diesel,
        cost.gross,
        p.payment,
      ];
      rows =
        op === "edit"
          ? await q(
              "update bills set (driver,vehicle,date,customer,route,km100,rate,fare,batta,toll,diesel,gross,payment)=($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) where id=$14 returning id",
              ...fields,
              p.id,
            )
          : await q(
              "insert into bills(driver,vehicle,date,customer,route,km100,rate,fare,batta,toll,diesel,gross,payment,job,creator,status) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16) returning id",
              ...fields,
              p.job ?? null,
              a.id,
              a.role === "driver" ? "Pending" : "Approved",
            );
      if (op === "edit") {
        if (a.role === "driver") await q("update bills set status='Pending' where id=$1",p.id);
        const [after] = await q("select * from bills where id=$1",p.id);
        auditTarget=JSON.stringify({id:p.id,before,after});
      }
      break;
    }
    case "start":
      rows = await q(
        "update jobs set status='Started' where id=$1 and driver=$2 and status='Assigned' returning id",
        p.id,
        a.id,
      );
      break;
    case "approve":
    case "reject":
    case "void":
      rows = await q(
        "update bills set status=$2 where id=$1 and (status='Pending' or ($2='Void' and status='Approved')) returning id",
        p.id,
        op === "approve" ? "Approved" : op === "reject" ? "Rejected" : "Void",
      );
      break;
    case "renew":
      rows = await q(
        "select renew_document($1,$2,$3) as id",
        p.vehicle,
        p.kind,
        p.expiry,
      );
      await q(
        "insert into renewals(vehicle,kind,expiry) values($1,$2,$3)",
        p.vehicle,
        p.kind,
        p.expiry,
      );
      break;
    case "snooze":
      if (days(p.until) < 1 || days(p.until) > 30) throw Error("date");
      rows = await q(
        "select id from snooze_document($1,$2) as id where id is not null",
        p.id,
        p.until,
      );
      break;
    case "expense":
      rows = await q(
        "insert into expenses(vehicle,date,description,amount) values($1,$2,$3,$4) returning id",
        p.vehicle,
        p.date,
        p.description,
        p.amount,
      );
  }
  if (!rows.length) throw Error("conflict");
  await q(
    "insert into audit(actor,action,target) values($1,$2,$3)",
    a.id,
    op,
    auditTarget ?? rows[0].id,
  );
}
export async function reminders(q: Query, webhook: string) {
  if (!webhook?.startsWith("https://")) throw Error("webhook");
  const due = await q(
    "select d.id,d.kind,d.expiry::text as expiry,v.registration from documents d join vehicles v on v.id=d.vehicle where v.active and (d.until is null or d.until<=$1::date) and ($1::date-d.expiry) in (-7,-3,-1,0,1,3,7,15,30)",
    today(),
  );
  const lines = [];
  for (const d of due)
    if (
      (
        await q(
          "insert into reminders(document,expiry,offset_days) values($1,$2,$3) on conflict do nothing returning document",
          d.id,
          d.expiry,
          -days(d.expiry),
        )
      ).length
    )
      lines.push(d.registration + " · " + d.kind + " · " + d.expiry);
  if (
    lines.length &&
    !(
      await fetch(webhook, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          content: lines.join("\n"),
          allowed_mentions: { parse: [] },
        }),
        signal: AbortSignal.timeout(5000),
      })
    ).ok
  )
    throw Error("delivery");
  await q("delete from sessions where expires<now()");
  await q("delete from attempts where expires<now()");
  await q("delete from oauth where expires<now()");
}
