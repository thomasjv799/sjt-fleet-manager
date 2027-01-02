-- For an ephemeral CI database only.
create table public.vehicles(id integer primary key,registration_number text,status text,updated_at timestamptz,
 insurance_valid_until date,pucc_valid_until date,fitness_valid_until date,mv_tax_valid_until date,permit_valid_until date);
create table public.vehicle_costs(id integer primary key,vehicle_id integer,expiry_field text,amount numeric,paid_on date);
create table public.reminder_snooze(vehicle_id integer,expiry_field text,snoozed_until date,unique(vehicle_id,expiry_field));
insert into public.vehicles(id,registration_number,status,insurance_valid_until) values(7,'TEST 1','ACTIVE','2028-01-01');
insert into public.vehicle_costs values(1,7,'insurance_valid_until',102.50,'2027-01-01');
\ir ../db/002-pitstop.sql
set search_path=sjt,pg_catalog;
insert into pitstop_links(vehicle,source_id) select vehicle,source_id from link_candidates;
do $$
declare doc uuid; v uuid;
begin
 select vehicle,id into strict v,doc from fleet_documents where expiry='2028-01-01';
 if (select amount from fleet_expenses) is distinct from 10250 then raise exception 'expense mismatch'; end if;
 perform snooze_document(doc,'2027-05-02');
 if (select snoozed_until from public.reminder_snooze) is distinct from date '2027-05-01' then raise exception 'snooze mismatch'; end if;
 perform renew_document(v,'Insurance','2030-02-10');
 if exists(select from public.reminder_snooze) or (select insurance_valid_until from public.vehicles) is distinct from date '2030-02-10' then raise exception 'renew mismatch'; end if;
 update public.vehicles set pucc_valid_until='2031-02-10';
 if (select count(*) from fleet_documents)<>2 or exists(select from documents) then raise exception 'read-through mismatch'; end if;
 update public.vehicles set status='ARCHIVED';
 if exists(select from fleet_documents) then raise exception 'archive mismatch'; end if;
end $$;

-- Test the restricted runtime against linked and excluded PitStop records.
alter table public.vehicles add column nickname text, add column model text,
 add column fuel_type text, add column vehicle_class text, add column registration_date date,
 add column rto text, add column insurance_company text, add column permit_type text;
update public.vehicles set status='ACTIVE',nickname='Linked car';
insert into public.vehicles(id,registration_number,status,nickname) values(8,'OTHER','ACTIVE','Private');
insert into public.vehicle_costs values(2,8,'insurance_valid_until',10,'2027-01-01');
alter table public.vehicles enable row level security;
alter table public.vehicle_costs enable row level security;
alter table public.reminder_snooze enable row level security;
create role sjt_runtime nologin;
grant usage on schema sjt to sjt_runtime;
grant select on all tables in schema sjt to sjt_runtime;
grant select(id,registration_number,status,insurance_valid_until,pucc_valid_until,fitness_valid_until,mv_tax_valid_until,permit_valid_until) on public.vehicles to sjt_runtime;
grant select on public.vehicle_costs,public.reminder_snooze to sjt_runtime;
\ir ../db/004-fleet-read.sql
set role sjt_runtime;
do $$
begin
 if (select count(id) from public.vehicles)<>1 or (select count(*) from fleet_documents)<>2
 or (select count(*) from fleet_expenses)<>1
 or (select count(*) from fleet_vehicles where pitstop->>'nickname'='Linked car')<>1
 then raise exception 'linked-only access failed'; end if;
end $$;
reset role;
alter table public.vehicles add column manufacturer text, add column emission_norms text,
 add column state text, add column owner_name text, add column insurance_policy_no text, add column permit_no text;
\ir ../db/005-pitstop-edit.sql
grant execute on function sjt.snooze_document(uuid,date), sjt.renew_document(uuid,text,date) to sjt_runtime;
set role sjt_runtime;
do $$
declare linked uuid;
begin
 select id into strict linked from fleet_vehicles where pitstop->>'nickname'='Linked car';
 update public.vehicles set nickname='Edited' where id=7;
 if not found then raise exception 'linked edit blocked'; end if;
 update public.vehicles set nickname='Forbidden' where id=8;
 if found then raise exception 'unlinked edit allowed'; end if;
 perform snooze_document((select id from fleet_documents where kind='Insurance'),'2030-01-01');
 perform renew_document(linked,'Insurance','2032-01-01');
 if not exists(select 1 from fleet_documents where expiry='2032-01-01') then raise exception 'date edit failed'; end if;
end $$;
reset role;
\ir ../db/006-email.sql
set role sjt_runtime;
insert into mail_preferences(vehicle) select id from vehicles where active;
do $$ begin
 if exists(select from mail_preferences where enabled) then raise exception 'must opt in'; end if;
end $$;
reset role;
