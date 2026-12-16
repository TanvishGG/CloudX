create table cloudx.users(
 id uuid primary key default gen_random_uuid(),
 email text unique not null check(email=lower(email)),
 name text not null, google_sub text unique, created_at timestamptz not null default now()
);
create table cloudx.sessions(
 digest text primary key, owner uuid not null references cloudx.users on delete cascade,
 expires timestamptz not null, created_at timestamptz not null default now()
);
create index session_owner on cloudx.sessions(owner);
create index session_expiry on cloudx.sessions(expires);
create table cloudx.challenges(
 email text primary key, digest text not null, attempts smallint not null default 0,
 issued timestamptz not null default now(), expires timestamptz not null
);
create table cloudx.vaults(
 owner uuid primary key references cloudx.users on delete cascade, id uuid not null unique,
 salt bytea not null, wrapped bytea not null, version smallint not null, params jsonb not null,
 unique(owner,id)
);
create table cloudx.credentials(
 owner uuid not null, vault uuid not null, id uuid not null, kind text not null check(kind in ('ssh','ai')),
 label text not null, data bytea not null, primary key(owner,id), unique(owner,kind,label),
 foreign key(owner,vault) references cloudx.vaults(owner,id) on delete cascade
);
create table cloudx.hosts(
 owner uuid not null references cloudx.users on delete cascade, host text not null,
 port int not null check(port between 1 and 65535), fingerprint text not null,
 primary key(owner,host,port)
);
create table cloudx.workspaces(
 owner uuid not null, id uuid not null default gen_random_uuid(), host text not null, port int not null,
 username text not null, root text not null, settings jsonb not null default '{}',
 primary key(owner,id), unique(owner,host,port,username,root),
 foreign key(owner,host,port) references cloudx.hosts on delete cascade
);
create table cloudx.runs(
 owner uuid not null, workspace uuid not null, id uuid not null,
 state text not null, model text not null, created_at timestamptz not null default now(),
 primary key(owner,id), foreign key(owner,workspace) references cloudx.workspaces on delete cascade
);
create table cloudx.steps(
 owner uuid not null, run uuid not null, seq int not null, action text not null,
 created_at timestamptz not null default now(), primary key(owner,run,seq),
 foreign key(owner,run) references cloudx.runs on delete cascade
);
create table cloudx.approvals(
 owner uuid not null, run uuid not null, digest text not null, accepted boolean not null,
 created_at timestamptz not null default now(), primary key(owner,run,digest),
 foreign key(owner,run) references cloudx.runs on delete cascade
);
create table cloudx.audit(
 id bigint generated always as identity primary key, owner uuid references cloudx.users on delete cascade,
 event text not null, created_at timestamptz not null default now()
);
create index audit_time on cloudx.audit(created_at);
