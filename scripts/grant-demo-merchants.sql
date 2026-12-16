-- Transaction to grant official ADMIN promotional entitlements (90 days) to active demo merchants
-- Actor: Quản trị CoVie (d0ebf9ca-aa5a-5c32-9f6a-a81d7279f0b3)
-- Enforcement: billing.enforcement_enabled remains true

BEGIN;

CREATE TEMP TABLE demo_candidates AS
SELECT mp.id as merchant_id, mp.name as merchant_name
FROM merchant_profiles mp
WHERE mp.deleted_at IS NULL
  AND mp.merchant_status = 'ACTIVE'
  AND mp.moderation_status IN ('NOT_REQUIRED', 'APPROVED')
  AND mp.created_at < '2026-10-01'
  AND NOT EXISTS (
    SELECT 1 FROM billing_entitlement_grants beg
    WHERE beg.merchant_id = mp.id AND beg.revoked_at IS NULL AND beg.valid_until > now()
  );

-- Generate new grant IDs
CREATE TEMP TABLE new_grant_payloads AS
SELECT 
  gen_random_uuid() as grant_id,
  merchant_id,
  merchant_name,
  now() as valid_from,
  now() + interval '90 days' as valid_until,
  'CoVie local demo seller entitlement - 90 days approved by operator' as reason,
  'd0ebf9ca-aa5a-5c32-9f6a-a81d7279f0b3'::uuid as admin_user_id,
  now() as created_at
FROM demo_candidates;

-- 1. Insert into billing_entitlement_grants
INSERT INTO billing_entitlement_grants (
  id,
  merchant_id,
  source_type,
  source_id,
  valid_from,
  valid_until,
  reason,
  created_by_user_id,
  created_at
)
SELECT 
  grant_id,
  merchant_id,
  'ADMIN',
  grant_id,
  valid_from,
  valid_until,
  reason,
  admin_user_id,
  created_at
FROM new_grant_payloads;

-- 2. Insert into audit_logs (SECURITY / BILLING_ADMIN_GRANT_CREATED)
INSERT INTO audit_logs (
  id,
  actor_user_id,
  actor_type,
  event_category,
  action,
  entity_type,
  entity_id,
  request_id,
  after_snapshot,
  created_at
)
SELECT 
  gen_random_uuid(),
  admin_user_id,
  'USER',
  'SECURITY',
  'BILLING_ADMIN_GRANT_CREATED',
  'BILLING_ENTITLEMENT_GRANT',
  grant_id,
  'req_demo_admin_grant_' || grant_id::text,
  jsonb_build_object(
    'merchantId', merchant_id::text,
    'merchantName', merchant_name,
    'validUntil', to_char(valid_until at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
    'reason', reason
  ),
  created_at
FROM new_grant_payloads;

-- 3. Insert into outbox_events (BILLING_ADMIN_GRANT_CREATED)
INSERT INTO outbox_events (
  id,
  event_type,
  aggregate_type,
  aggregate_id,
  payload,
  occurred_at,
  status,
  attempts
)
SELECT 
  gen_random_uuid(),
  'BILLING_ADMIN_GRANT_CREATED',
  'BILLING_ENTITLEMENT_GRANT',
  grant_id,
  jsonb_build_object(
    'merchantId', merchant_id::text,
    'merchantName', merchant_name
  ),
  created_at,
  'PENDING',
  0
FROM new_grant_payloads;

COMMIT;
