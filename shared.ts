import { z } from "zod";
export const kinds = [
  "Insurance",
  "PUCC",
  "Fitness / RC",
  "MV tax",
  "Permit",
] as const;
export const today = () =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata" }).format(
    new Date(),
  );
export const days = (date: string, ref = today()) =>
  Math.round((Date.parse(date) - Date.parse(ref)) / 86400000);
export const money = (p: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
    minimumFractionDigits: 0,
  }).format(p / 100);
const text = z.string().trim().min(1).max(160),
  id = z.uuid(),
  date = z.iso.date(),
  amount = z.int().min(0).max(999999999);
export const bill = z.strictObject({
  vehicle: id,
  driver: id.optional(),
  job: id.optional(),
  customer: text,
  route: text,
  date,
  km100: amount,
  flat: amount,
  tripRate: amount.positive().optional(),
  batta: amount,
  toll: amount,
  diesel: amount,
  payment: z.enum(["Direct to Owner", "Google Pay", "Cash"]),
});
const optionalField = z.string().trim().max(160);
export const operations = {
  email: z.strictObject({
    id,
    enabled: z.boolean(),
    lead: z.literal([0, 1, 3, 7, 14, 30]),
  }),
  profile: z.strictObject({
    id,
    nickname: text,
    details: z
      .strictObject({
        revision: z.string().nullable(),
        model: optionalField,
        maker: optionalField,
        class: optionalField,
        fuel: optionalField,
        emission: optionalField,
        owner: optionalField,
        registered: z.union([date, z.literal("")]),
        rto: optionalField,
        state: optionalField,
        insurer: optionalField,
        policy: optionalField,
        permit: optionalField,
        permitNo: optionalField,
      })
      .optional(),
  }),
  temporary: z.strictObject({ name: text, code: z.string().regex(/^TEMP-[A-Z0-9_-]{1,35}$/), password: z.string().min(12).max(64).regex(/^[ -~]+$/) }),
  deleteTemporary: z.strictObject({ id }),
  deleteDriver: z.strictObject({ id }),
  deleteBill: z.strictObject({ id }),
  driver: z.strictObject({
    name: text,
    code: z.string().regex(/^[A-Z0-9_-]{2,40}$/).refine(s => !s.startsWith("TEMP-")),
    password: z
      .string()
      .min(12)
      .max(64)
      .regex(/^[ -~]+$/),
  }),
  reset: z.strictObject({
    id,
    password: z
      .string()
      .min(12)
      .max(64)
      .regex(/^[ -~]+$/),
  }),
  toggle: z.strictObject({ id }),
  vehicle: z.strictObject({
    registration: z.string().regex(/^[A-Z0-9]{4,18}$/),
    model: text,
    rate: amount.positive(),
    batta: amount,
  }),
  rates: z.strictObject({ id, rate: amount.positive(), batta: amount }),
  archive: z.strictObject({ id }),
  assign: z.strictObject({
    driver: id,
    vehicle: id,
    date,
    customer: text,
    route: text,
    time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  }),
  start: z.strictObject({ id }),
  bill,
  approve: z.strictObject({ id }),
  reject: z.strictObject({ id }),
  void: z.strictObject({ id }),
  edit: bill.extend({ id }),
  renew: z.strictObject({ vehicle: id, kind: z.enum(kinds), expiry: date }),
  // Linked PitStop IDs are digest-derived PostgreSQL UUIDs without version bits.
  snooze: z.strictObject({ id: z.guid(), until: date }),
  expense: z.strictObject({
    vehicle: id,
    date,
    description: text,
    amount: amount.positive(),
  }),
};
export type Actor = {
  id: string;
  name: string;
  role: "admin" | "driver";
  provider: string;
};
export type Row = Record<string, any>;
export type Data = {
  mail?: { recipient: string; preferences: Row[] };
  actor: Actor;
  vehicles: Row[];
  drivers: Row[];
  jobs: Row[];
  bills: Row[];
  documents: Row[];
  expenses: Row[];
  history: Row[];
  audit?: Row[];
};
export function price(b: z.infer<typeof bill>, rate: number | null) {
  if (b.tripRate !== undefined && (b.flat || (rate != null && rate > 0))) throw Error("fare");
  rate = rate || b.tripRate || 0;
  if (
    (!b.flat && (!Number.isSafeInteger(rate) || rate <= 0)) ||
    !!b.km100 === !!b.flat
  )
    throw Error("fare");
  const fare = b.flat || Math.round((b.km100 * rate) / 100);
  const gross = fare + b.batta + b.toll;
  if (!Number.isSafeInteger(gross) || gross > 999999999 || fare < 1)
    throw Error("amount");
  return { rate: b.flat ? 0 : rate, fare, gross };
}
export function totals(rows: Row[]) {
  const paid = rows.filter((b) => b.status === "Approved");
  const sum = (key: string) => paid.reduce((s, b) => s + Number(b[key]), 0);
  return {
    count: paid.length,
    gross: sum("gross"),
    fare: sum("fare"),
    diesel: sum("diesel"),
    batta: sum("batta"),
    toll: sum("toll"),
    net: sum("fare") - sum("diesel"),
  };
}
export function authorize(a: Actor, op: string) {
  if (
    !Object.hasOwn(operations, op) ||
    !(
      (a.role === "admin" && a.provider === "google.com") ||
      (a.role === "driver" && ["bill", "start", "edit"].includes(op))
    )
  )
    throw Error("forbidden");
}
export function csv(rows: Row[]) {
  const fields = [
    "id",
    "date",
    "customer",
    "route",
    "payment",
    "status",
    "fare",
    "batta",
    "toll",
    "diesel",
    "gross",
  ];
  return [
    fields.join(","),
    ...rows.map((r) =>
      fields
        .map((k) => {
          const v = String(
            ["fare", "batta", "toll", "diesel", "gross"].includes(k)
              ? r[k] / 100
              : (r[k] ?? ""),
          );
          return (
            '"' +
            (/^[\s\0]*[=+@-]/.test(v) ? "'" : "") +
            v.replaceAll('"', '""') +
            '"'
          );
        })
        .join(","),
    ),
  ].join("\r\n");
}
