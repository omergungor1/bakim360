create table public.organizations(
 id uuid primary key default gen_random_uuid(), slug text unique not null check(slug ~ '^[a-z0-9-]{2,60}$'),
 name text not null, zone text not null default 'Europe/Istanbul', revision bigint not null default 0
);
create table public.staff(
 org uuid references public.organizations not null, id uuid default gen_random_uuid(), primary key(org,id),
 uid uuid unique references auth.users, name text not null, username text not null, alias text not null,
 role text not null check(role in ('Kurum Yöneticisi','Ustabaşı','Teknisyen','Operatör','Ambar Görevlisi')),
 active boolean not null default true, grants text[] default '{}' not null,
 unique(org,alias)
);
create table public.accounts(
 org uuid not null,id uuid not null,primary key(org,id),foreign key(org,id) references public.staff,
 email text unique not null, token_hash text unique, expires timestamptz
);
create table public.records(
 org uuid not null references public.organizations,id uuid not null default gen_random_uuid(),primary key(org,id),
 kind text not null check(kind in ('asset','order','plan','material','movement','action','notice','event','file','lookup','subscription','job','alert','target')),
 code text, asset uuid, parent uuid, owner uuid, reporter uuid,
 data jsonb not null default '{}', created timestamptz not null default now(),
 unique(org,kind,code),foreign key(org,asset) references public.records(org,id),
 foreign key(org,parent) references public.records(org,id),
 foreign key(org,owner) references public.staff(org,id),foreign key(org,reporter) references public.staff(org,id)
);
create index records_list on public.records(org,kind,created desc,id);
create index records_asset on public.records(org,asset,(data->>'alarm'));
create index records_parent on public.records(org,parent);
create index records_owner on public.records(org,owner,kind);
create index records_json on public.records using gin(data);
create table public.login_limits(bucket text primary key, attempts int not null default 1,until_at timestamptz not null);
alter table public.organizations enable row level security;
alter table public.staff enable row level security;
alter table public.accounts enable row level security;
alter table public.records enable row level security;
alter table public.login_limits enable row level security;
revoke all on public.organizations, public.staff, public.accounts, public.records, public.login_limits from anon,authenticated,public;
grant all on public.organizations, public.staff, public.accounts, public.records, public.login_limits to service_role;
grant select on public.organizations, public.staff to authenticated;
create policy self on public.staff for select to authenticated using(uid=(select auth.uid()) and active);
create policy company on public.organizations for select to authenticated using(exists(select 1 from public.staff s where s.org=organizations.id));
create function public.b360_limit(k text) returns int language sql set search_path='' as $$
 insert into public.login_limits values(k,1,now()+interval '10 minutes') on conflict(bucket) do update set
 attempts=case when login_limits.until_at<now() then 1 else login_limits.attempts+1 end,
 until_at=case when login_limits.until_at<now() then now()+interval '10 minutes' else login_limits.until_at end returning attempts;
$$;
create function public.b360_commit(company uuid, expected bigint,changes jsonb,person jsonb default null,account jsonb default null)
returns void language plpgsql set search_path='' as $$
declare r public.records; s public.staff; a public.accounts;
begin
 update public.organizations set revision=revision+1 where id=company and revision=expected;
 if not found then raise exception 'conflict';end if;
 if person is not null then
 s:=jsonb_populate_record(null::public.staff,person);
 insert into public.staff values(company,s.id,s.uid,s.name,s.username,s.alias,s.role,s.active,s.grants)
 on conflict(org,id) do update set name=s.name,username=s.username,alias=s.alias,role=s.role,active=s.active,grants=s.grants;
 if not exists(select from public.staff where org=company and active and role='Kurum Yöneticisi' and uid is not null) then raise exception 'last admin';end if;
 end if;
 if account is not null then
 a:=jsonb_populate_record(null::public.accounts,account);
 insert into public.accounts values(company,a.id,a.email,a.token_hash,a.expires)
 on conflict(org,id) do update set token_hash=a.token_hash,expires=a.expires;
 end if;
 for r in select * from jsonb_populate_recordset(null::public.records,changes) loop
 insert into public.records values(company,r.id,r.kind,r.code,r.asset,r.parent,r.owner,r.reporter,r.data,coalesce(r.created,now()))
 on conflict(org,id) do update set data=r.data,owner=r.owner,code=r.code
 where records.kind=r.kind and records.kind not in ('event','movement');
 if not found then raise exception 'immutable';end if;
 end loop;
end $$;
revoke all on function public.b360_limit(text),public.b360_commit(uuid,bigint,jsonb,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.b360_limit(text),public.b360_commit(uuid,bigint,jsonb,jsonb,jsonb) to service_role;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('bakim-private','bakim-private',false,8388608,array['application/pdf','image/jpeg','image/png','image/webp']);
