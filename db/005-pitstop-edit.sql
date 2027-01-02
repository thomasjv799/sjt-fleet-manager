-- Shared installations only. No owner privileges or edits to the link key.
grant select(manufacturer,emission_norms,state,owner_name,insurance_policy_no,permit_no,updated_at)
 on public.vehicles to sjt_runtime;
grant update(nickname,model,fuel_type,vehicle_class,registration_date,rto,insurance_company,
 permit_type,manufacturer,emission_norms,state,owner_name,insurance_policy_no,permit_no,
 insurance_valid_until,pucc_valid_until,fitness_valid_until,mv_tax_valid_until,permit_valid_until,updated_at)
 on public.vehicles to sjt_runtime;
create policy sjt_linked_vehicle_update on public.vehicles for update to sjt_runtime
using (exists(select 1 from sjt.pitstop_links l join sjt.vehicles v on v.id=l.vehicle
 where l.source_id=vehicles.id and v.active and upper(vehicles.status) is distinct from 'ARCHIVED'
 and regexp_replace(upper(vehicles.registration_number),'[^A-Z0-9]','','g')
 =regexp_replace(upper(v.registration),'[^A-Z0-9]','','g')));
grant insert(vehicle_id,expiry_field,snoozed_until),update(snoozed_until),delete on public.reminder_snooze to sjt_runtime;
create policy sjt_linked_pause on public.reminder_snooze for all to sjt_runtime
using (exists(select 1 from public.vehicles p join sjt.pitstop_links l on l.source_id=p.id
 join sjt.vehicles v on v.id=l.vehicle where p.id=reminder_snooze.vehicle_id and v.active)
 and expiry_field in (select field from sjt.pitstop_fields));
create or replace view sjt.fleet_vehicles with (security_invoker=true) as
select v.*,case when l.vehicle is not null then jsonb_build_object(
 'nickname',p.nickname,'model',p.model,'fuel',p.fuel_type,'class',p.vehicle_class,
 'registered',p.registration_date,'rto',p.rto,'insurer',p.insurance_company,
 'permit',p.permit_type,'maker',p.manufacturer,'emission',p.emission_norms,
 'state',p.state,'owner',p.owner_name,'policy',p.insurance_policy_no,'permitNo',p.permit_no,
 'revision',p.updated_at) end as pitstop
from sjt.vehicles v left join sjt.pitstop_links l on v.id=l.vehicle
left join public.vehicles p on p.id=l.source_id;
