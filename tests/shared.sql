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
