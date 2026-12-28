package vn.covie.promotions.application;

import java.time.Duration;
import java.time.Instant;
import java.util.Arrays;
import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import org.springframework.core.env.Environment;

/** Fail-closed, isolated public-demo pilot. This does not change POL-04 in prod or staging. */
final class DealReleasePolicy {
    static final int MAX_DEMO_PERCENT=30;
    static final Duration MAX_DEMO_WINDOW=Duration.ofDays(14);
    private final boolean enabled;
    private final boolean demoPilot;
    private final Set<UUID> merchants;
    private final Set<UUID> items;

    DealReleasePolicy(Environment env) {
        var profiles=Set.copyOf(Arrays.asList(env.getActiveProfiles()));
        boolean sandbox=env.getProperty("covie.growth.sandbox",Boolean.class,false);
        boolean forbidden=env.matchesProfiles("prod","staging");
        boolean anyDemo=env.matchesProfiles("demo");
        merchants=ids(env.getProperty("covie.growth.demo-merchant-ids",""));
        items=ids(env.getProperty("covie.growth.demo-item-ids",""));
        demoPilot=!forbidden && profiles.equals(Set.of("demo")) && sandbox
                && env.getProperty("covie.growth.demo-release-approved",Boolean.class,false)
                && !merchants.isEmpty() && !items.isEmpty();
        enabled=demoPilot || (!forbidden && !anyDemo && env.matchesProfiles("local","test") && sandbox);
    }

    private static Set<UUID> ids(String raw) {
        if (raw==null || raw.isBlank()) return Set.of();
        var result=new LinkedHashSet<UUID>();
        try {
            for(String part:raw.split(",",-1)) {
                String trimmed=part.strip();
                UUID id=UUID.fromString(trimmed);
                if(!id.toString().equalsIgnoreCase(trimmed) || !result.add(id)) return Set.of();
            }
        } catch (IllegalArgumentException invalid) {return Set.of();}
        // The pilot is deliberately small. Explicitly review larger scopes separately.
        return result.size()>24 ? Set.of() : Collections.unmodifiableSet(result);
    }

    boolean enabled(){return enabled;}
    boolean demoPilot(){return demoPilot;}
    boolean merchantEnabled(UUID merchant){return enabled && (!demoPilot || merchant!=null && merchants.contains(merchant));}
    boolean itemEnabled(UUID merchant,UUID item){return merchantEnabled(merchant) && (!demoPilot || items.contains(item));}
    Set<UUID> itemIds(){return items;}
    Set<UUID> merchantIds(){return merchants;}

    boolean launchScope(UUID merchant,DealService.Kind kind,List<UUID> ids,Instant starts,Instant ends,Instant now) {
        if (!merchantEnabled(merchant))return false;
        if(!demoPilot)return true;
        return kind==DealService.Kind.SALE && ids.size()==1 && items.containsAll(ids)
                && !starts.isBefore(now.minus(MAX_DEMO_WINDOW))
                && !ends.isAfter(now.plus(MAX_DEMO_WINDOW))
                && Duration.between(starts,ends).compareTo(MAX_DEMO_WINDOW)<=0;
    }

    boolean allowed(DealService.Deal d) {
        if (!merchantEnabled(d.merchantId()))return false;
        if(!demoPilot)return true;
        // Only explicitly identified DEMO sales, never generic coupons or old broad campaigns.
        return d.kind()==DealService.Kind.SALE && d.itemIds().size()==1 && items.containsAll(d.itemIds())
                && d.minQuantity()==1 && d.minimum()==0 && "PERCENT".equals(d.discountType())
                && d.discountValue()>=1 && d.discountValue()<=MAX_DEMO_PERCENT
                && d.code().toUpperCase(Locale.ROOT).startsWith("DEMO-")
                && d.title().toUpperCase(Locale.ROOT).startsWith("DEMO")
                && Duration.between(d.startsAt(),d.endsAt()).compareTo(MAX_DEMO_WINDOW)<=0;
    }
}
