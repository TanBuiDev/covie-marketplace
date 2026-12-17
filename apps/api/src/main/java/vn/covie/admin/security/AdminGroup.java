package vn.covie.admin.security;

/**
 * Fixed 4-group Admin RBAC model locked by POL-05:
 * - SYSTEM_ADMIN: full system administration, settings, maintenance, group assignment
 * - MODERATION: catalog/comment/merchant moderation queue & decisions
 * - FINANCE: billing read/reconciliation & operational financial reporting
 * - SUPPORT: order complaints / CSKH queue, FAQs, canned replies
 */
public enum AdminGroup {
    SYSTEM_ADMIN,
    MODERATION,
    FINANCE,
    SUPPORT
}
