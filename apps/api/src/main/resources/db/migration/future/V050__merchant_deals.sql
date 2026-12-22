create table merchant_deals (
 id uuid primary key,
 merchant_id uuid not null references merchant_profiles(id),
 code varchar(40) not null,
 title varchar(160) not null,
 kind varchar(20) not null check(kind in ('VOUCHER','SALE','COMBO','BULK','SHIPPING','RETURNING')),
 discount_type varchar(16) not null check(discount_type in ('PERCENT','FIXED_VND')),
 discount_value bigint not null check(discount_value>0 and (discount_type<>'PERCENT' or discount_value<=100)),
 minimum bigint not null check(minimum>=0),
 min_quantity integer not null check(min_quantity between 1 and 9999),
 item_ids uuid[] not null,
 starts_at timestamptz not null,
 ends_at timestamptz not null check(ends_at>starts_at),
 created_at timestamptz not null,
 created_by uuid not null references users(id),
 stopped_at timestamptz,
 stopped_by uuid references users(id),
 funding_source varchar(16) not null default 'MERCHANT_ONLY' check(funding_source='MERCHANT_ONLY'),
 platform_budget_vnd bigint not null default 0 check(platform_budget_vnd=0)
);
create unique index ux_deal_code on merchant_deals(merchant_id,code) where stopped_at is null;
create index ix_deal_window on merchant_deals(ends_at,starts_at) where stopped_at is null;
create table order_deals (
 order_id uuid primary key references orders(id),
 deal_id uuid not null references merchant_deals(id),
 original_subtotal bigint not null check(original_subtotal>=0),
 original_fee bigint check(original_fee>=0),
 item_discount bigint not null check(item_discount between 0 and original_subtotal),
 shipping_discount bigint not null check(shipping_discount between 0 and coalesce(original_fee,0)),
 check(item_discount>0 or shipping_discount>0)
);
create index ix_order_deal on order_deals(deal_id);
