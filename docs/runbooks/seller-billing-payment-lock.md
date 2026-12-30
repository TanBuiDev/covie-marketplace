# Seller billing: freeze new online payments

Scope: the switch in Admin > Billing controls creation of new hosted payOS payment links for seller subscriptions. It does **not** disable buyer checkout, cash on delivery, or a transfer negotiated directly between buyer and seller. It is not the billing enforcement setting.

## Meaning of the controls

| Admin lock | Provider deployment gates and required configuration | New seller payment links |
|---|---|---|
| Locked (default) | Any state | Blocked |
| Unlocked | Not ready | Blocked |
| Unlocked | Ready | Eligible, subject to normal authorization, quote and invoice checks |

An unlock is not permission to send money. Keep both deployment flags off in ordinary environments. Do not change credentials, enable billing enforcement, or turn on reconciliation to test this switch.

## Operator procedure

Only a system administrator can change the lock. If finance-role enforcement is enabled, the same operator also needs the billing APPROVER role. Read-only finance access never authorizes changes.

1. Open **Admin > Billing** and check both the lock and effective payment availability. Lack of permission, load failure or a missing capability is not an unlocked status.
2. For a freeze, choose the locked state, enter the operational reason (no customer data or secrets) and confirm. After the server accepts the change, reload to verify it persisted. If another operator changed it first, reload and review the new state before retrying.
   A previously admitted provider request can briefly delay confirmation of the freeze. Until the Admin save succeeds, do not report that the lock has taken effect.
3. Look up the change history for the operator and time. Existing invoices, payment status, authorized callbacks and configured reconciliation remain available. A link issued before the freeze, including an operation already admitted to the provider, is **not revoked**. Never infer PAID, cancel an invoice or refund money solely because the switch changed.
4. Reopen only after separately approved. Unlocking the runtime gate does not enable the deployment gates or guarantee provider reachability. Leave existing new-payment and release settings unchanged unless a separate pilot specifically authorizes them.

## Verification without moving money

Use a disposable database and loopback fake provider. Confirm the initial lock blocks writes and provider calls; check that unlocking with deployment gates off still blocks new links. Exercise an unlocked, explicitly simulated checkout; lock again and verify that creating a new link is rejected but an existing pending invoice can still settle exactly once. Confirm the buyer's direct payment methods have not changed. Never smoke-test a release by paying a real invoice.

For a release rollback, first keep the deployment-level payment/release gates off: an older binary will not understand this new runtime gate. Roll back API and web together using the existing release process; do not erase payment or setting history. See [the real-money pilot gate](../plans/seller-billing/real-money-pilot-gate.md).
