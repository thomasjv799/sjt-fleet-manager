-- Shared database only, after 002 and the restricted sjt_runtime grants.
-- The operator creates links privately. Do not put registrations in this file.
alter table sjt.vehicles alter column rate drop not null, alter column batta drop not null;
grant select(nickname,model,fuel_type,vehicle_class,registration_date,rto,insurance_company,permit_type)
  on public.vehicles to sjt_runtime;

create policy sjt_linked_vehicle_read on public.vehicles for select to sjt_runtime
using (exists (select 1 from sjt.pitstop_links l join sjt.vehicles v on v.id=l.vehicle
  where l.source_id=vehicles.id and upper(vehicles.status) is distinct from 'ARCHIVED'
  and regexp_replace(upper(vehicles.registration_number),'[^A-Z0-9]','','g')
    =regexp_replace(upper(v.registration),'[^A-Z0-9]','','g')));
create policy sjt_linked_cost_read on public.vehicle_costs for select to sjt_runtime
using (exists (select 1 from sjt.link_candidates c join sjt.pitstop_links l using(vehicle,source_id)
  where l.source_id=vehicle_costs.vehicle_id));
create policy sjt_linked_snooze_read on public.reminder_snooze for select to sjt_runtime
using (exists (select 1 from sjt.link_candidates c join sjt.pitstop_links l using(vehicle,source_id)
  where l.source_id=reminder_snooze.vehicle_id));

create or replace view sjt.fleet_vehicles with (security_invoker=true) as
select v.*,case when l.vehicle is not null then jsonb_build_object(
  'nickname',p.nickname,'model',p.model,'fuel',p.fuel_type,'class',p.vehicle_class,
  'registered',p.registration_date,'rto',p.rto,'insurer',p.insurance_company,
  'permit',p.permit_type) end as pitstop
from sjt.vehicles v left join sjt.pitstop_links l on v.id=l.vehicle
left join public.vehicles p on p.id=l.source_id;
grant select on sjt.fleet_vehicles to sjt_runtime;
