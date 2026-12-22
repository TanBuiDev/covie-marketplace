CREATE TABLE service_booking_rules (
    location_id uuid PRIMARY KEY REFERENCES merchant_locations(id),
    slot_minutes integer NOT NULL CHECK (slot_minutes BETWEEN 15 AND 480),
    capacity integer NOT NULL CHECK (capacity BETWEEN 1 AND 100),
    version bigint NOT NULL DEFAULT 1
);

CREATE TABLE service_appointments (
    order_id uuid PRIMARY KEY REFERENCES orders(id),
    starts_at timestamptz NOT NULL,
    ends_at timestamptz NOT NULL CHECK (ends_at > starts_at),
    staff_id uuid REFERENCES users(id),
    proposed_at timestamptz,
    proposed_by varchar(8) CHECK (proposed_by IN ('BUYER','SELLER')),
    reminded_at timestamptz,
    version bigint NOT NULL DEFAULT 0,
    CHECK ((proposed_at IS NULL) = (proposed_by IS NULL))
);
CREATE INDEX ix_service_booking_time ON service_appointments(starts_at,ends_at);
CREATE INDEX ix_service_staff_time ON service_appointments(staff_id, starts_at);
CREATE INDEX ix_service_reminder ON service_appointments(starts_at) WHERE reminded_at IS NULL;
