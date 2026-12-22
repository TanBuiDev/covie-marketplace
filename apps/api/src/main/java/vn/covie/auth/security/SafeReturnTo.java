package vn.covie.auth.security;

import java.net.URI;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Pattern;

public final class SafeReturnTo {
    private static final Pattern ENCODED_BYPASS =
            Pattern.compile("%(?:2f|5c|0[0-9a-f]|1[0-9a-f]|7f)", Pattern.CASE_INSENSITIVE);
    private static final Pattern DISALLOWED_PREFIX =
            Pattern.compile("^/(?:api|login|register|reset-password|onboarding)(?:/|$)");

    private SafeReturnTo() {}

    public static String sanitize(String raw) {
        if (raw == null || raw.isBlank()) return "/";
        if (!raw.startsWith("/") || raw.startsWith("//")) return "/";
        for (int i = 0; i < raw.length(); i++) {
            char c = raw.charAt(i);
            if (c == '\\' || c <= 0x20 || c == 0x7f) return "/";
        }
        if (ENCODED_BYPASS.matcher(raw).find()) return "/";
        try {
            URI parsed = URI.create("https://covie.invalid" + raw);
            if (!"covie.invalid".equals(parsed.getHost())) return "/";
            String path = parsed.getRawPath();
            if (path == null || path.isEmpty() || DISALLOWED_PREFIX.matcher(path.toLowerCase(Locale.ROOT)).find()) {
                return "/";
            }
            StringBuilder out = new StringBuilder(path);
            if (parsed.getRawQuery() != null) out.append('?').append(parsed.getRawQuery());
            if (parsed.getRawFragment() != null) out.append('#').append(parsed.getRawFragment());
            String result = out.toString();
            return result.length() > 512 ? "/" : result;
        } catch (IllegalArgumentException ex) {
            return "/";
        }
    }
}
