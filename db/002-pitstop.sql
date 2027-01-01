-- Optional shared database integration. Installs only sjt objects, no public writes.
begin;
set local search_path=sjt,pg_catalog;
create table pitstop_links (
  vehicle uuid primary key references sjt.vehicles(id),
  source_id integer unique not null,
  linked_at timestamptz default now()
);
revoke all on pitstop_links from public;

-- The operator reviews candidates, then inserts explicit ID pairs.
create view link_candidates with (security_invoker=true) as
select s.id as vehicle,p.id as source_id,s.registration,p.registration_number
from sjt.vehicles s join public.vehicles p on
regexp_replace(upper(p.registration_number),'[^A-Z0-9]','','g')=regexp_replace(upper(s.registration),'[^A-Z0-9]','','g')
where upper(p.status) is distinct from 'ARCHIVED';

create function guard_link() returns trigger language plpgsql set search_path=sjt,pg_catalog as $$
begin
 if not exists(select from link_candidates where vehicle=new.vehicle and source_id=new.source_id)
    or exists(select from documents where vehicle=new.vehicle)
 then raise exception 'Review registration and reconcile local dates first'; end if;
 return new;
end $$;
create trigger check_link before insert or update on pitstop_links for each row execute function guard_link();

create view pitstop_fields(kind,field) as values
('Insurance','insurance_valid_until'),('PUCC','pucc_valid_until'),
('Fitness / RC','fitness_valid_until'),('MV tax','mv_tax_valid_until'),('Permit','permit_valid_until');

create view linked_documents with (security_invoker=true) as
select md5(l.vehicle::text||':'||f.field)::uuid as id,l.vehicle,f.kind,
 case f.field when 'insurance_valid_until' then p.insurance_valid_until
 when 'pucc_valid_until' then p.pucc_valid_until when 'fitness_valid_until' then p.fitness_valid_until
 when 'mv_tax_valid_until' then p.mv_tax_valid_until else p.permit_valid_until end as expiry,
 case when s.vehicle_id is null then null when s.snoozed_until is null then date '9999-12-31'
 else s.snoozed_until+1 end as until,l.source_id,f.field
from pitstop_links l join link_candidates c using(vehicle,source_id)
join public.vehicles p on p.id=l.source_id cross join pitstop_fields f
left join public.reminder_snooze s on s.vehicle_id=l.source_id and s.expiry_field=f.field;

create or replace view fleet_documents with (security_invoker=true) as
 select id,vehicle,kind,expiry,until from sjt.documents d where not exists(select from pitstop_links l where l.vehicle=d.vehicle)
 union all select id,vehicle,kind,expiry,until from linked_documents where expiry is not null;

create or replace view fleet_expenses with (security_invoker=true) as
 select id,vehicle,date,description,amount::bigint as amount from expenses
 union all select md5('cost:'||c.id::text)::uuid,l.vehicle,c.paid_on,
 'PitStop · '||c.expiry_field,round(c.amount*100)::bigint
 from public.vehicle_costs c join pitstop_links l on l.source_id=c.vehicle_id;

create or replace function renew_document(v uuid,k text,d date) returns uuid
language plpgsql set search_path=sjt,pg_catalog as $$
declare item record;
begin
 if not exists(select from pitstop_links where vehicle=v) then return local_renew(v,k,d); end if;
 select * into strict item from linked_documents where vehicle=v and kind=k;
 -- The identifier comes exclusively from the fixed five-row mapping.
 execute format('update public.vehicles set %I=$1,updated_at=now() where id=$2 and upper(status) is distinct from ''ARCHIVED'' returning id',item.field)
 into strict item.source_id using d,item.source_id;
 delete from public.reminder_snooze where vehicle_id=item.source_id and expiry_field=item.field;
 return item.id;
end $$;
create or replace function snooze_document(doc uuid,resume date) returns uuid
language plpgsql set search_path=sjt,pg_catalog as $$
declare item record;
begin
 select * into item from linked_documents where id=doc;
 if not found then return local_snooze(doc,resume); end if;
 insert into public.reminder_snooze(vehicle_id,expiry_field,snoozed_until)
 values(item.source_id,item.field,resume-1)
 on conflict(vehicle_id,expiry_field) do update set snoozed_until=excluded.snoozed_until;
 return doc;
end $$;
revoke execute on all functions in schema sjt from public;
commit;
