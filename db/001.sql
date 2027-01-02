begin;
create schema sjt;
revoke all on schema sjt from public;
create extension if not exists pgcrypto;
set local search_path=sjt,pg_catalog;
create table people(id uuid primary key default gen_random_uuid(),name text not null,role text not null check(role in ('admin','driver')),code text unique,google_uid text unique,password_hash text,active boolean not null default true,check((role='admin' and google_uid is not null and password_hash is null) or (role='driver' and code is not null)));
create table sessions(token text primary key,person uuid references people not null,provider text not null,expires timestamptz not null);
create index sessions_person on sessions(person);
create table attempts(bucket text primary key, count int not null,expires timestamptz not null);
create table vehicles(id uuid primary key default gen_random_uuid(),registration text unique not null,model text not null,rate int not null check(rate>0),batta int not null check(batta>=0),active boolean default true not null);
create table jobs(id uuid primary key default gen_random_uuid(),driver uuid references people not null,vehicle uuid references vehicles not null,customer text not null,route text not null,date date not null,time text not null,status text default 'Assigned' not null check(status in ('Assigned','Started','Completed')));
create index jobs_driver on jobs(driver,date);
create table bills(id uuid primary key default gen_random_uuid(),creator uuid references people not null,driver uuid references people not null,vehicle uuid references vehicles not null,job uuid unique references jobs,customer text not null,route text not null,date date not null,km100 int not null check(km100>=0),rate int not null check(rate>=0),fare int not null check(fare>=0),batta int not null check(batta>=0),toll int not null check(toll>=0),gross int not null check(gross=fare+batta+toll),diesel int not null check(diesel>=0),payment text not null,status text not null check(status in ('Pending','Approved','Rejected','Void')),created timestamptz not null default now());
alter table bills add column legacy_id text unique;
create index bill_creator on bills(creator,date desc);
create index bill_status on bills(status,date desc);
create table documents(id uuid primary key default gen_random_uuid(),vehicle uuid references vehicles not null,kind text not null check(kind in ('Insurance','PUCC','Fitness / RC','MV tax','Permit')),expiry date not null,until date,unique(vehicle,kind));
create index document_expiry on documents(expiry);
create table renewals(id uuid primary key default gen_random_uuid(),vehicle uuid references vehicles not null,kind text not null,expiry date not null,recorded timestamptz default now());
create table expenses(id uuid primary key default gen_random_uuid(),vehicle uuid references vehicles not null,date date not null,description text not null,amount int not null check(amount>0));
create table audit(id bigint generated always as identity primary key,actor uuid references people not null,action text not null,target text,at timestamptz default now());
create table requests(actor uuid references people,request uuid,primary key(actor,request));
create table reminders(document uuid references documents,expiry date,offset_days int,sent timestamptz default now(),primary key(document,expiry,offset_days));
create table oauth(code text primary key,person uuid references people not null,challenge text not null,client text not null,redirect text not null,expires timestamptz not null);
create view fleet_vehicles with (security_invoker=true) as select v.*,null::jsonb as pitstop from vehicles v;
create view fleet_documents with (security_invoker=true) as select id,vehicle,kind,expiry,until from documents;
create view fleet_expenses with (security_invoker=true) as select id,vehicle,date,description,amount::bigint as amount from expenses;
create function local_renew(v uuid,k text,d date) returns uuid language sql set search_path=sjt,pg_catalog as $$
 insert into documents(vehicle,kind,expiry) values(v,k,d) on conflict(vehicle,kind) do update set expiry=excluded.expiry,until=null returning id
$$;
create function local_snooze(doc uuid,resume date) returns uuid language sql set search_path=sjt,pg_catalog as $$
 update documents set until=resume where id=doc returning id
$$;
create function renew_document(v uuid,k text,d date) returns uuid language sql set search_path=sjt,pg_catalog as $$ select local_renew(v,k,d) $$;
create function snooze_document(doc uuid,resume date) returns uuid language sql set search_path=sjt,pg_catalog as $$ select local_snooze(doc,resume) $$;
revoke execute on all functions in schema sjt from public;
commit;
