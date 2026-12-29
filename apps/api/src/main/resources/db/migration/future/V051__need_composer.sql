-- Additive: existing requests have no declared budget, desired date or listing preference.
alter table need_requests
    add column listing_kind varchar(20),
    add column budget_min_vnd bigint,
    add column budget_max_vnd bigint,
    add column desired_on date,
    add constraint ck_need_listing_kind check (listing_kind is null or
      (need_type='PRODUCT' and listing_kind in ('STANDARD','RESALE'))),
    add constraint ck_need_budget check ((budget_min_vnd is null or budget_min_vnd between 0 and 9007199254740991)
      and (budget_max_vnd is null or budget_max_vnd between 0 and 9007199254740991)
      and (budget_min_vnd is null or budget_max_vnd is null or budget_min_vnd <= budget_max_vnd));
-- Private sanitized references. Contents are never selected by discovery or summary queries.
create table need_reference_images (
    need_id uuid not null references need_requests(id) on delete cascade,
    ordinal smallint not null check (ordinal between 0 and 2),
    jpeg bytea not null check (octet_length(jpeg) between 1 and 262144),
    primary key (need_id, ordinal)
);
