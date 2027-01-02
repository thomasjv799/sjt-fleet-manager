create table sjt.mail_config(singleton boolean primary key default true check(singleton),sender text not null,recipient text not null);
create table sjt.mail_preferences(vehicle uuid primary key references sjt.vehicles, enabled boolean not null default false, lead_days integer not null default 7 check(lead_days in (0,1,3,7,14,30)));
create table sjt.mail_receipts(document uuid not null,expiry date not null,advance boolean not null,created_at timestamptz not null default now(), primary key(document,expiry,advance));
revoke all on sjt.mail_config,sjt.mail_preferences,sjt.mail_receipts from public;
do $$ begin
 if exists(select from pg_roles where rolname='sjt_runtime') then
 grant select on sjt.mail_config to sjt_runtime;
 grant select,insert,update on sjt.mail_preferences to sjt_runtime;
 grant select,insert on sjt.mail_receipts to sjt_runtime;
 end if;
end $$;
