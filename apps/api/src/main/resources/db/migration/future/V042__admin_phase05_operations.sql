-- Phase 05 Admin Operations, Fixed 4-Group RBAC (POL-05), Order Complaints/CSKH (POL-03),
-- Support FAQs & Canned Replies, Storefront CMS/SEO, Merchant-Funded Promotion Drafts (POL-04),
-- and Direct Order Payment Records (POL-02).
-- Shared across both canonical and Social migration lineages under db/migration/future.

-- 1. Fixed 4-Group Admin RBAC Assignments (POL-05)
create table admin_group_assignments (
    user_id uuid not null references users(id) on delete restrict,
    group_code varchar(32) not null,
    assigned_by_user_id uuid null references users(id) on delete restrict,
    assigned_at timestamptz not null,
    updated_at timestamptz not null,
    primary key (user_id, group_code),
    constraint ck_admin_group_code check (group_code in ('SYSTEM_ADMIN', 'MODERATION', 'FINANCE', 'SUPPORT'))
);

create index ix_admin_group_assignments_group
    on admin_group_assignments(group_code, user_id);

-- 2. Direct Order Payment Confirmation Records (POL-02: separate from order completion)
create table order_direct_payment_records (
    order_id uuid primary key references orders(id) on delete restrict,
    payment_status varchar(32) not null,
    confirmed_by_user_id uuid null references users(id) on delete restrict,
    confirmed_at timestamptz null,
    basis text null,
    updated_at timestamptz not null,
    constraint ck_order_direct_payment_status check (payment_status in ('UNCONFIRMED', 'CONFIRMED_DIRECT', 'DISPUTED'))
);

-- 3. Shared Order Complaints / Support Cases (POL-03, K01-K05, B08*, B09*, G06*, I07*)
create table support_cases (
    id uuid primary key,
    case_code varchar(32) not null unique,
    order_id uuid not null references orders(id) on delete restrict,
    order_code varchar(32) not null,
    buyer_user_id uuid not null references users(id) on delete restrict,
    merchant_profile_id uuid not null references merchant_profiles(id) on delete restrict,
    merchant_location_id uuid not null references merchant_locations(id) on delete restrict,
    policy_group varchar(24) not null,
    policy_window_hours integer not null,
    policy_anchor_type varchar(48) null,
    policy_anchor_at timestamptz null,
    policy_deadline_at timestamptz null,
    window_status varchar(24) not null,
    manual_review_required boolean not null default false,
    category varchar(32) not null,
    subject varchar(160) not null,
    description text not null,
    evidence_notes text null,
    requested_remedy varchar(24) not null,
    status varchar(32) not null,
    resolution_type varchar(24) null,
    resolution_summary text null,
    resolved_by_user_id uuid null references users(id) on delete restrict,
    resolved_at timestamptz null,
    refund_agreed_amount_vnd bigint null,
    refund_agreed_by_user_id uuid null references users(id) on delete restrict,
    refund_agreed_at timestamptz null,
    refund_agreed_basis text null,
    refund_confirmed_by_user_id uuid null references users(id) on delete restrict,
    refund_confirmed_at timestamptz null,
    refund_confirmed_basis text null,
    assigned_staff_user_id uuid null references users(id) on delete restrict,
    version bigint not null default 0,
    created_at timestamptz not null,
    updated_at timestamptz not null,
    constraint ck_support_case_policy_group check (policy_group in ('FRESH_FOOD', 'GROCERY_HOME', 'RESALE', 'SERVICE')),
    constraint ck_support_case_window_hours check (policy_window_hours in (2, 168, 48, 24)),
    constraint ck_support_case_window_status check (window_status in ('WITHIN_WINDOW', 'MISSING_TIMESTAMP')),
    constraint ck_support_case_category check (category in (
        'QUALITY_DEFECT',
        'WRONG_OR_MISSING_ITEM',
        'CONDITION_MISMATCH',
        'SERVICE_INCOMPLETE',
        'DELIVERY_ISSUE',
        'OTHER'
    )),
    constraint ck_support_case_remedy check (requested_remedy in ('EXCHANGE', 'REDO_SERVICE', 'DIRECT_REFUND', 'SUPPORT_REVIEW')),
    constraint ck_support_case_status check (status in ('OPEN', 'WAITING_SELLER', 'SELLER_RESPONDED', 'IN_REVIEW', 'RESOLVED', 'CLOSED')),
    constraint ck_support_case_resolution check (resolution_type is null or resolution_type in (
        'EXCHANGE',
        'REDO_SERVICE',
        'DIRECT_REFUND',
        'REJECTED',
        'CLOSED_NO_ACTION'
    )),
    constraint ck_support_case_refund_amount check (refund_agreed_amount_vnd is null or refund_agreed_amount_vnd >= 0)
);

create unique index ux_support_cases_one_active_per_order
    on support_cases(order_id)
    where status in ('OPEN', 'WAITING_SELLER', 'SELLER_RESPONDED', 'IN_REVIEW');

create index ix_support_cases_buyer_created
    on support_cases(buyer_user_id, created_at desc);

create index ix_support_cases_merchant_created
    on support_cases(merchant_profile_id, created_at desc);

create index ix_support_cases_status_updated
    on support_cases(status, updated_at desc);

create index ix_support_cases_order_created
    on support_cases(order_id, created_at desc);

create table support_case_messages (
    id uuid primary key,
    case_id uuid not null references support_cases(id) on delete restrict,
    sender_user_id uuid not null references users(id) on delete restrict,
    sender_role varchar(16) not null,
    visibility varchar(16) not null,
    body text not null,
    created_at timestamptz not null,
    constraint ck_support_msg_sender_role check (sender_role in ('BUYER', 'SELLER', 'SUPPORT', 'SYSTEM')),
    constraint ck_support_msg_visibility check (visibility in ('PUBLIC', 'INTERNAL'))
);

create index ix_support_case_messages_case_created
    on support_case_messages(case_id, created_at asc, id asc);

create table support_case_events (
    id uuid primary key,
    case_id uuid not null references support_cases(id) on delete restrict,
    event_type varchar(48) not null,
    actor_user_id uuid null references users(id) on delete restrict,
    actor_role varchar(16) not null,
    from_status varchar(32) null,
    to_status varchar(32) null,
    summary text not null,
    metadata jsonb null,
    created_at timestamptz not null,
    constraint ck_support_event_actor_role check (actor_role in ('BUYER', 'SELLER', 'SUPPORT', 'SYSTEM'))
);

create index ix_support_case_events_case_created
    on support_case_events(case_id, created_at asc, id asc);

-- 4. Support FAQs & Canned Replies (K06, K07)
create table support_faqs (
    id uuid primary key,
    category varchar(32) not null,
    question varchar(240) not null,
    answer text not null,
    published boolean not null default true,
    sort_order integer not null default 0,
    version bigint not null default 0,
    updated_by_user_id uuid null references users(id) on delete restrict,
    created_at timestamptz not null,
    updated_at timestamptz not null
);

create index ix_support_faqs_published_sort
    on support_faqs(published, sort_order asc, created_at asc);

create table support_canned_replies (
    id uuid primary key,
    code varchar(48) not null unique,
    title varchar(160) not null,
    category varchar(32) not null,
    body text not null,
    active boolean not null default true,
    version bigint not null default 0,
    updated_by_user_id uuid null references users(id) on delete restrict,
    created_at timestamptz not null,
    updated_at timestamptz not null
);

create index ix_support_canned_replies_active
    on support_canned_replies(active, category, title);

-- 5. Storefront CMS Blocks & SEO Configuration (H02, H05, L01-L02, L04-L07)
create table storefront_cms_blocks (
    slot_key varchar(48) primary key,
    title varchar(180) not null,
    subtitle text null,
    cta_label varchar(80) null,
    cta_href varchar(240) null,
    enabled boolean not null default false,
    config_json jsonb not null default '{}'::jsonb,
    version bigint not null default 0,
    updated_by_user_id uuid null references users(id) on delete restrict,
    updated_at timestamptz not null
);

create table storefront_seo_config (
    config_key varchar(32) primary key,
    site_title varchar(160) not null,
    meta_description varchar(320) not null,
    og_title varchar(160) not null,
    og_description varchar(320) not null,
    canonical_base_url varchar(240) not null,
    version bigint not null default 0,
    updated_by_user_id uuid null references users(id) on delete restrict,
    updated_at timestamptz not null
);

-- 6. Merchant-Funded Promotion Drafts (POL-04: merchant-funded only, 0 VND platform budget, draft-only)
create table merchant_promotion_drafts (
    id uuid primary key,
    merchant_profile_id uuid not null references merchant_profiles(id) on delete restrict,
    code varchar(40) not null,
    title varchar(160) not null,
    description text null,
    discount_type varchar(16) not null,
    discount_value bigint not null,
    min_order_vnd bigint not null default 0,
    starts_at timestamptz null,
    ends_at timestamptz null,
    funding_source varchar(24) not null default 'MERCHANT_ONLY',
    platform_budget_vnd bigint not null default 0,
    status varchar(16) not null default 'DRAFT',
    version bigint not null default 0,
    created_by_user_id uuid not null references users(id) on delete restrict,
    created_at timestamptz not null,
    updated_at timestamptz not null,
    constraint ck_promo_draft_discount_type check (discount_type in ('PERCENT', 'FIXED_VND')),
    constraint ck_promo_draft_discount_value check (discount_value > 0),
    constraint ck_promo_draft_percent_bound check (discount_type <> 'PERCENT' or discount_value <= 100),
    constraint ck_promo_draft_min_order check (min_order_vnd >= 0),
    constraint ck_promo_draft_funding_only check (funding_source = 'MERCHANT_ONLY'),
    constraint ck_promo_draft_zero_platform_budget check (platform_budget_vnd = 0),
    constraint ck_promo_draft_status check (status in ('DRAFT', 'ARCHIVED')),
    constraint ck_promo_draft_dates check (starts_at is null or ends_at is null or ends_at >= starts_at)
);

create unique index ux_promo_draft_merchant_code
    on merchant_promotion_drafts(merchant_profile_id, lower(code))
    where status = 'DRAFT';

create index ix_promo_draft_merchant_updated
    on merchant_promotion_drafts(merchant_profile_id, updated_at desc);

-- Seed safe Vietnamese CoVie defaults (idempotent on conflict)
insert into support_faqs (id, category, question, answer, published, sort_order, version, created_at, updated_at)
values
    ('01950000-0000-7000-8000-000000000001', 'RETURNS', 'Thời hạn gửi khiếu nại theo từng nhóm hàng trên CoVie là bao lâu?',
     'Thực phẩm tươi & đồ ăn: trong 2 giờ sau nhận; Tạp hóa & đồ gia dụng: trong 7 ngày sau nhận; Đồ thanh lý chọn lọc: trong 48 giờ sau nhận; Dịch vụ tận nơi: trong 24 giờ sau khi thực hiện.',
     true, 1, 0, now(), now()),
    ('01950000-0000-7000-8000-000000000002', 'PAYMENT', 'CoVie có giữ tiền hộ hay tạo lệnh chuyển khoản hoàn tiền tự động không?',
     'Không. Người mua thanh toán trực tiếp cho cửa hàng qua COD hoặc chuyển khoản thỏa thuận. Khi có thỏa thuận hoàn tiền, cửa hàng hoàn trực tiếp cho người mua và hệ thống ghi nhận riêng mốc Đã đồng ý hoàn và Đã xác nhận hoàn.',
     true, 2, 0, now(), now()),
    ('01950000-0000-7000-8000-000000000003', 'DELIVERY', 'Phí giao hàng đang thỏa thuận được hiển thị như thế nào?',
     'CoVie duy trì mô hình cửa hàng tự giao nội khu hoặc khách đến nhận. Với đơn có phí thỏa thuận, hệ thống hiển thị tiền hàng cùng thông báo Phí giao hàng đang thỏa thuận và không tự cộng thêm phí ước tính.',
     true, 3, 0, now(), now())
on conflict (id) do nothing;

insert into support_canned_replies (id, code, title, category, body, active, version, created_at, updated_at)
values
    ('01950000-0000-7000-8000-000000000101', 'ACK_RECEIVED', 'Xác nhận tiếp nhận khiếu nại', 'RETURNS',
     'CSKH CoVie đã tiếp nhận yêu cầu hỗ trợ của bạn và chuyển tới cửa hàng phụ trách để đối chiếu trong thời gian sớm nhất.',
     true, 0, now(), now()),
    ('01950000-0000-7000-8000-000000000102', 'MANUAL_WINDOW_REVIEW', 'Thông báo kiểm tra thủ công mốc thời gian', 'RETURNS',
     'Đơn hàng này chưa có đủ mốc thời gian nhận hàng/thực hiện dịch vụ trên hệ thống. Nhân viên CSKH đang kiểm tra thủ công cùng cửa hàng để bảo đảm quyền lợi hai bên.',
     true, 0, now(), now()),
    ('01950000-0000-7000-8000-000000000103', 'DIRECT_REFUND_GUIDE', 'Hướng dẫn ghi nhận hoàn tiền trực tiếp', 'PAYMENT',
     'Cửa hàng và người mua vui lòng xác nhận rõ số tiền và hình thức hoàn trực tiếp. Sau khi nhận đủ tiền hoàn, hệ thống sẽ ghi nhận mốc Đã xác nhận hoàn kèm căn cứ đối chiếu.',
     true, 0, now(), now())
on conflict (id) do nothing;

insert into storefront_cms_blocks (slot_key, title, subtitle, cta_label, cta_href, enabled, config_json, version, updated_at)
values
    ('HERO_TOP', 'Sản phẩm & dịch vụ tin cậy, đúng giá khu vực.',
     'Khám phá thực phẩm tươi sạch, đồ thanh lý chọn lọc và dịch vụ tận nơi từ các cửa hàng đã xác minh ngay gần bạn.',
     'Khám phá ngay', '/categories', true, '{"theme":"warm-ivory-v2"}'::jsonb, 0, now()),
    ('SITE_NOTICE', 'Thông báo vận hành chợ CoVie',
     'Thanh toán trực tiếp với cửa hàng qua COD hoặc chuyển khoản thỏa thuận · Hoa hồng sàn 0%.',
     'Xem chính sách đổi trả', '/policies/returns', false, '{"tone":"warm"}'::jsonb, 0, now()),
    ('HOME_COLLECTION', 'Nổi bật quanh khu vực của bạn',
     'Tổng hợp các mặt hàng tươi mới, đồ thanh lý chọn lọc và dịch vụ uy tín.',
     'Xem tất cả', '/categories', true, '{"maxItems":8}'::jsonb, 0, now()),
    ('POLICY_RETURNS_NOTE', 'Lưu ý chính sách đổi trả CoVie',
     'Thực phẩm tươi/đồ ăn: 2 giờ · Đồ thanh lý: 48 giờ · Dịch vụ: 24 giờ · Tạp hóa/gia dụng: 7 ngày.',
     'Xem chi tiết', '/policies/returns', true, '{}'::jsonb, 0, now())
on conflict (slot_key) do nothing;

insert into storefront_seo_config (config_key, site_title, meta_description, og_title, og_description, canonical_base_url, version, updated_at)
values
    ('DEFAULT',
     'CoVie — Chợ Việt quanh bạn | Thực phẩm tươi, đồ thanh lý & dịch vụ địa phương',
     'Khám phá thực phẩm tươi sạch, tạp hóa, đồ thanh lý chọn lọc và dịch vụ tận nơi từ các cửa hàng địa phương đã xác minh trên CoVie.',
     'CoVie — Chợ Việt quanh bạn',
     'Mua sắm trực tiếp từ cửa hàng gần bạn với giá minh bạch, tự giao nội khu và chính sách bảo vệ người mua rõ ràng.',
     'https://covie.vn',
     0, now())
on conflict (config_key) do nothing;
