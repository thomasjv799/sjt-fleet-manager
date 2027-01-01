# Data audit and migration

Review scope covers the supplied source, Firestore rules and PitStop SQL. No live database was read.

The original login grant carried a driver code and the trip query matched that code. That identifies who drove a trip but does not establish who entered the bill. The old owner view could enter it too. Client fare arithmetic, whole-collection subscriptions and a driver record with a device pairing value also need separate treatment.

## Target invariants

- One private sjt schema per business. Never expose sjt via PostgREST. API authorization and SQL predicates enforce ownership. There are no per-user Postgres RLS policies in this version.
- Stable people IDs survive credential changes. Driver login codes are unique. Temporary drivers have no login password.
- All prices use integer paise. Distance uses hundredths of a kilometre. A flat fare excludes batta and toll. The customer's total is fare plus batta plus toll. Approved net is fare less diesel. Vehicle contribution further subtracts recorded vehicle expenses. Do not double-count diesel in expenses.
- Each assigned job has at most one linked bill. Driver and vehicle must match. Ledger corrections keep the creator, and void replaces deletion. Rate changes do not reprice older bills. Authenticated drivers read only rows with matching creator and driver IDs.
- Driver submissions, job completion, request IDs and audit events share a transaction. Audit records store operation metadata, not full financial diffs. Create an immutable financial history before treating this as statutory accounting.
- Reminders run on Indian dates at 7, 3 and 1 days before expiry, the due day and 1, 3, 7, 15 and 30 days after. A document, expiry and offset uniquely identify a reminder. Snoozed dates skip scheduled sends. Delivery failures roll back the marker. A webhook success followed by a transaction failure can duplicate a message.

## Rehearse first

1. Back up both sources, record row counts and freeze a read-only export. Keep all exports outside version control.
2. Build private/input.json following db/example.json. Use the Travels JSON backup as fleet, plus a PitStop vehicles array and vehicle_costs array as pitstop and costs. Exclude archived vehicles only after reviewing financial references. No database credentials, pairing values or passwords are needed in the export.
3. Run `node db/import.mjs private/input.json`. Normalize duplicate registrations and resolve missing vehicles, drivers, dates, unmatched expenses and fare discrepancies. Inspect inactive vehicles manually. The importer assumes imported vehicles are active. Verify all dates in IST.
4. Set verifiedAuthors only for trip IDs with reliable proof of who submitted them. The value must be their original driver code. Unverified records default to the staging admin for access control. A legacy_id marks them as imported. Keep the source archive for provenance.
5. Bootstrap the staging admin, set adminUid in the input and provide STAGING_DATABASE_URL. Run `node db/import.mjs private/input.json --apply-staging` against an empty fleet. One transaction runs the import. Imported drivers are inactive. Set new passwords before enabling them. Keep historical temporary drivers disabled.
6. Compare counts and monthly totals by driver and vehicle, registrations, document dates, open assignments and expense totals. Legacy login bindings, original audit timestamps, job-to-bill associations, snoozes and previously sent reminder markers are not reconstructed. Keep outbound reminders off during reconciliation.
7. Move a verified staging snapshot only after explicit cutover approval. Preserve the source systems and avoid simultaneous writes. On rollback, stop new writes, capture the delta and switch traffic back before reconciling.
