create table chat_threads (
    id uuid primary key,
    buyer_id uuid not null references users,
    merchant_id uuid not null references merchant_profiles,
    location_id uuid references merchant_locations,
    topic varchar(12) not null check (topic in ('STORE','PRODUCT','ORDER','NEED')),
    subject_id uuid not null,
    subject text not null,
    buyer_block boolean not null default false,
    seller_block boolean not null default false,
    frozen boolean not null default false,
    buyer_seen bigint not null default 0,
    seller_seen bigint not null default 0,
    updated_at timestamptz not null default now(),
    unique(buyer_id,merchant_id,topic,subject_id)
);
create index chat_inbox_seller on chat_threads(merchant_id, updated_at desc);
create index chat_inbox_buyer on chat_threads(buyer_id, updated_at desc);

create table chat_messages (
    seq bigint generated always as identity primary key,
    thread_id uuid not null references chat_threads on delete cascade,
    sender uuid not null references users,
    seller boolean not null,
    request_id uuid not null,
    kind varchar(12) not null check (kind in ('TEXT','IMAGE','PRODUCT','FEE','TIME','ACCEPT','DECLINE')),
    content text not null,
    product_id uuid references catalog_items,
    image bytea check (octet_length(image) <= 1048576),
    proposal bigint unique references chat_messages,
    created_at timestamptz not null default clock_timestamp(),
    unique(thread_id,sender,request_id)
);
create index chat_history on chat_messages(thread_id,seq desc);

create table chat_reports (
    id uuid primary key,
    thread_id uuid not null references chat_threads on delete cascade,
    reporter uuid not null references users,
    reason text not null,
    through_seq bigint not null references chat_messages,
    created_at timestamptz not null default now(),
    decision varchar(12) check (decision in ('DISMISS','FREEZE')),
    rationale text,
    reviewer uuid references users,
    reviewed_at timestamptz
);
create unique index chat_report_open on chat_reports(thread_id, reporter) where decision is null;
