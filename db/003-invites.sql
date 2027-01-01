begin;
create table sjt.admin_invitations(
 email text primary key check (email=lower(trim(email))),
 name text not null,
 origin text not null check (origin like 'https://%'),
 expires_at timestamptz not null default now()+interval '7 days'
);
revoke all on sjt.admin_invitations from public;
commit;
