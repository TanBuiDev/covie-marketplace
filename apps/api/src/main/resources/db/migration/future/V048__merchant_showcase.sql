create table merchant_showcases (
    merchant_id uuid primary key references merchant_profiles(id),
    design jsonb not null check (jsonb_typeof(design) = 'object')
);
