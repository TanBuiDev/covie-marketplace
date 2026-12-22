create table push_devices (
    session_id uuid primary key references auth_sessions(id) on delete cascade,
    endpoint varchar(2048) not null unique
);
create table push_muted (
    user_id uuid not null references users(id) on delete cascade,
    category varchar(24) not null,
    primary key(user_id, category)
);
create table push_jobs (
    session_id uuid not null references push_devices(session_id) on delete cascade,
    notification_id uuid not null references notifications(id) on delete cascade,
    category varchar(24) not null,
    due timestamptz default now(),
    attempts integer not null default 0,
    expires timestamptz not null default now() + interval '1 hour',
    primary key(session_id,notification_id)
);
create index push_due on push_jobs(due) where due is not null;
create index push_expiry on push_jobs(expires);
