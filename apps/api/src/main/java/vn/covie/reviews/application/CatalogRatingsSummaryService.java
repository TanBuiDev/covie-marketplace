package vn.covie.reviews.application;

import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.covie.reviews.api.dto.RatingSummary;
import vn.covie.settings.application.SystemSettingContext;
import vn.covie.settings.application.SystemSettingResolver;
import vn.covie.shared.time.AppClock;
import vn.covie.shared.web.ApiException;
import vn.covie.shared.web.ErrorCode;

/**
 * Public summary projection for catalog cards. One indexed query; never return
 * private review text, reviewer data, hidden items or non-visible merchants.
 */
@Service
public class CatalogRatingsSummaryService {
    private final NamedParameterJdbcTemplate jdbc;
    private final SystemSettingResolver settings;
    private final AppClock clock;
    public CatalogRatingsSummaryService(NamedParameterJdbcTemplate jdbc,SystemSettingResolver settings,AppClock clock) {
        this.jdbc=jdbc;this.settings=settings;this.clock=clock;
    }

    @Transactional(readOnly = true)
    public Map<UUID,RatingSummary> summaries(List<UUID> itemIds) {
        if(itemIds==null || itemIds.isEmpty() || itemIds.size()>50
                || itemIds.stream().anyMatch(java.util.Objects::isNull)
                || itemIds.stream().distinct().count()!=itemIds.size())
            throw new ApiException(ErrorCode.VALIDATION_FAILED,HttpStatus.UNPROCESSABLE_ENTITY,
                    "Provide 1 to 50 unique catalog item IDs.");
        var parameters=new MapSqlParameterSource().addValue("ids",itemIds)
                .addValue("billingEnforced",settings.bool("billing.enforcement_enabled",SystemSettingContext.globalOnly()))
                .addValue("now",clock.now().atOffset(java.time.ZoneOffset.UTC),java.sql.Types.TIMESTAMP_WITH_TIMEZONE);
        String sql="""
                select ci.id,coalesce(s.review_count,0) as review_count,
                       coalesce(s.average_rating,0.00) as average_rating
                from catalog_items ci
                join merchant_profiles mp on mp.id=ci.merchant_profile_id
                left join catalog_item_rating_stats s on s.catalog_item_id=ci.id
                where ci.id in (:ids)
                  and ci.listing_status='ACTIVE' and ci.moderation_status in ('APPROVED','NOT_REQUIRED')
                  and ci.deleted_at is null
                  and mp.merchant_status='ACTIVE' and mp.moderation_status in ('APPROVED','NOT_REQUIRED')
                  and mp.deleted_at is null
                  and exists (
                      select 1 from variants v
                      join location_variants lv on lv.variant_id=v.id
                      join merchant_locations ml on ml.id=lv.merchant_location_id
                      where v.catalog_item_id=ci.id and v.variant_status='ACTIVE' and v.deleted_at is null
                        and lv.is_available and lv.deleted_at is null and ml.location_status='ACTIVE'
                        and ml.deleted_at is null and ml.merchant_profile_id=ci.merchant_profile_id
                  )
                  and (:billingEnforced = false or exists (
                      select 1 from billing_entitlement_grants bge
                      where bge.merchant_id=ci.merchant_profile_id and bge.revoked_at is null
                        and bge.valid_from<=cast(:now as timestamptz) and bge.valid_until>cast(:now as timestamptz)
                  ))
                order by ci.id
                """;
        return jdbc.query(sql,parameters,rs->{
            var result=new LinkedHashMap<UUID,RatingSummary>();
            while(rs.next())result.put(rs.getObject("id",UUID.class),
                    new RatingSummary(rs.getLong("review_count"),rs.getBigDecimal("average_rating")));
            return Collections.unmodifiableMap(result);
        });
    }
}
