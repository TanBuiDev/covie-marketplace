package vn.covie.shared.web;

import java.util.regex.Pattern;

/**
 * Only these controller-owned, identity-independent public reads must work
 * regardless of an incidental browser access cookie. Never use this matcher
 * for personalized catalog discovery or seller/admin/private media.
 */
public final class PublicCatalogReadRoutes {
    private static final String UUID_PATH =
            "[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}";
    private static final Pattern IMAGE = Pattern.compile(
            "^/api/v1/catalog/items/" + UUID_PATH + "/images/" + UUID_PATH + "$");
    private static final Pattern SLOTS = Pattern.compile(
            "^/api/v1/catalog/locations/" + UUID_PATH + "/slots$");

    private PublicCatalogReadRoutes() {}

    public static boolean imageRead(String method, String path) {
        return ("GET".equals(method) || "HEAD".equals(method)) && path != null && IMAGE.matcher(path).matches();
    }

    public static boolean cookieIndependentRead(String method, String path) {
        return imageRead(method,path) || ("GET".equals(method) && path != null && SLOTS.matcher(path).matches());
    }
}
