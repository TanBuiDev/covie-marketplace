package vn.covie.catalog.api;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.time.Duration;
import java.util.*;
import java.util.stream.Stream;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import vn.covie.catalog.api.dto.publicview.PublicMerchantCatalogItemResponse;
import vn.covie.catalog.application.PublicMerchantCatalogService;
import vn.covie.catalog.application.PublicMerchantViewService;
import vn.covie.media.model.MediaPurpose;
import vn.covie.media.persistence.MediaAssetRepository;
import vn.covie.media.storage.ObjectStorage;
import vn.covie.merchants.api.dto.MerchantManagementResponse;
import vn.covie.merchants.api.dto.UpdateMerchantRequest;
import vn.covie.merchants.application.MerchantApplicationService;
import vn.covie.shared.time.AppClock;
import vn.covie.shared.web.ApiException;
import vn.covie.shared.web.ErrorCode;

@RestController
@RequestMapping("/api/v1")
public class ShowcaseController {
    private final JdbcTemplate db;
    private final ObjectMapper json;
    private final MerchantApplicationService profiles;
    private final PublicMerchantViewService merchants;
    private final PublicMerchantCatalogService catalog;
    private final MediaAssetRepository assets;
    private final ObjectStorage storage;
    private final AppClock clock;

    public ShowcaseController(JdbcTemplate db, ObjectMapper json, MerchantApplicationService profiles,
            PublicMerchantViewService merchants, PublicMerchantCatalogService catalog,
            MediaAssetRepository assets, ObjectStorage storage, AppClock clock) {
        this.db = db;
        this.json = json;
        this.profiles = profiles;
        this.merchants = merchants;
        this.catalog = catalog;
        this.assets = assets;
        this.storage = storage;
        this.clock = clock;
    }

    public record Shelf(String title, List<UUID> items) {}
    public record Design(String theme, List<UUID> featured, List<Shelf> collections) {}
    public record Edit(Design design, UUID logo, UUID cover) {}
    public record Editor(MerchantManagementResponse profile, Design design) {}
    public record Shift(UUID location, int weekday, String opens, String closes, boolean todayOverride) {}
    public record Replies(long conversations, long replied, Long averageMinutes) {}
    public record Showcase(Design design, List<PublicMerchantCatalogItemResponse> items,
            List<Shift> hours, Replies replies) {}

    private Design read(UUID merchantId) {
        return db.query("select design from merchant_showcases where merchant_id=?", (r, i) -> {
            try {
                return json.readValue(r.getString(1), Design.class);
            } catch (IOException ex) {
                throw new IllegalStateException("Invalid saved storefront", ex);
            }
        }, merchantId).stream().findFirst().orElseGet(() -> new Design("jade", List.of(), List.of()));
    }

    private static List<UUID> selected(Design design) {
        return Stream.concat(design.featured.stream(), design.collections.stream().flatMap(s -> s.items.stream()))
                .distinct().toList();
    }

    private static boolean invalid(List<UUID> ids, int max) {
        return ids == null || ids.size() > max || ids.stream().anyMatch(Objects::isNull)
                || new HashSet<>(ids).size() != ids.size();
    }

    private static ApiException invalidDesign() {
        return new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.UNPROCESSABLE_ENTITY,
                "Kiểm tra tên bộ sưu tập và các mặt hàng thuộc cửa hàng.");
    }

    @GetMapping("/merchants/{merchantId}/showcase")
    @Transactional(readOnly = true)
    public Editor editor(@PathVariable UUID merchantId) {
        return new Editor(profiles.get(merchantId), read(merchantId));
    }

    @PutMapping("/merchants/{merchantId}/showcase")
    @Transactional
    public Editor save(@PathVariable UUID merchantId, @RequestHeader("If-Match") String version,
            @RequestBody Edit edit) throws IOException {
        var current = profiles.get(merchantId);
        var d = edit.design;
        if (d == null || d.theme == null || !Set.of("jade","indigo","clay","plum").contains(d.theme)
                || invalid(d.featured, 8) || d.collections == null || d.collections.size() > 8) throw invalidDesign();
        Set<String> names = new HashSet<>();
        for (var s : d.collections) {
            if (s == null || s.title == null || s.title.isBlank() || s.title.length() > 60
                    || !names.add(s.title.strip().toLowerCase(Locale.ROOT))
                    || invalid(s.items, 24) || s.items.isEmpty()) throw invalidDesign();
        }
        var ids = selected(d);
        if (!ids.isEmpty()) {
            var params = new ArrayList<Object>(ids);
            params.add(merchantId);
            int count = db.queryForObject("select count(*) from catalog_items where id in ("
                    + String.join(",", Collections.nCopies(ids.size(), "?"))
                    + ") and merchant_profile_id=? and deleted_at is null", Integer.class, params.toArray());
            if (count != ids.size()) throw invalidDesign();
        }
        var patch = new UpdateMerchantRequest(null, null,
                Objects.equals(current.logoMediaId(), edit.logo) ? null : edit.logo,
                Objects.equals(current.coverMediaId(), edit.cover) ? null : edit.cover);
        var saved = profiles.updateProfile(merchantId, version, patch, edit.logo == null, edit.cover == null);
        db.update("""
                insert into merchant_showcases(merchant_id,design) values (?,?::jsonb)
                on conflict(merchant_id) do update set design=excluded.design
                """, merchantId, json.writeValueAsString(d));
        return new Editor(saved, d);
    }

    @GetMapping("/catalog/merchants/{merchantId}/showcase")
    @Transactional(readOnly = true)
    public Showcase showcase(@PathVariable UUID merchantId) {
        var d = read(merchantId);
        var items = catalog.selectedWithPromotions(merchantId, selected(d));
        var visible = items.stream().map(PublicMerchantCatalogItemResponse::id).toList();
        var filtered = new Design(d.theme, d.featured.stream().filter(visible::contains).toList(),
                d.collections.stream().map(s -> new Shelf(s.title, s.items.stream().filter(visible::contains).toList()))
                        .filter(s -> !s.items.isEmpty()).toList());
        var now = clock.now();
        var hours = db.query("""
                with branches as (
                    select id, (?::timestamptz at time zone timezone)::date as today from merchant_locations
                    where merchant_profile_id=? and location_status='ACTIVE' and deleted_at is null
                )
                select b.id,h.day_of_week,h.open_time,h.close_time,false
                from branches b join merchant_location_hours h on h.merchant_location_id=b.id
                where h.operation_type='SHOP'
                union all
                select b.id,extract(isodow from b.today)::integer,e.open_time,e.close_time,true
                from branches b join merchant_location_hour_exceptions e on e.merchant_location_id=b.id
                where e.operation_type='SHOP' and e.local_date=b.today
                order by 1,2,3
                """, (r,i) -> new Shift(r.getObject(1,UUID.class), r.getInt(2), r.getString(3), r.getString(4),
                r.getBoolean(5)), java.sql.Timestamp.from(now), merchantId);
        var replies = db.queryForObject("""
                with first_contact as (
                    select t.id,min(m.created_at) as started from chat_threads t
                    join chat_messages m on m.thread_id=t.id and not m.seller
                    where t.merchant_id=? group by t.id having min(m.created_at)>=?
                )
                select count(*),count(reply.at),round(avg(extract(epoch from (reply.at-f.started)) / 60))::bigint
                from first_contact f left join lateral (
                    select min(created_at) as at from chat_messages
                    where thread_id=f.id and seller and created_at>=f.started
                ) reply on true
                """, (r,i) -> new Replies(r.getLong(1),r.getLong(2),r.getObject(3,Long.class)),
                merchantId, java.sql.Timestamp.from(now.minus(Duration.ofDays(30))));
        return new Showcase(filtered, items, hours, replies);
    }

    @GetMapping("/catalog/merchants/{merchantId}/branding/{imageId}")
    public ResponseEntity<byte[]> branding(@PathVariable UUID merchantId, @PathVariable UUID imageId) throws IOException {
        var merchant = merchants.requireVisible(merchantId);
        return image(imageId, merchant.getLogoMediaId(), merchant.getCoverMediaId());
    }

    @GetMapping("/merchants/{merchantId}/branding/{imageId}")
    public ResponseEntity<byte[]> preview(@PathVariable UUID merchantId, @PathVariable UUID imageId) throws IOException {
        var merchant = profiles.get(merchantId);
        return image(imageId, merchant.logoMediaId(), merchant.coverMediaId());
    }

    private ResponseEntity<byte[]> image(UUID id, UUID logo, UUID cover) throws IOException {
        if (!id.equals(logo) && !id.equals(cover)) return ResponseEntity.notFound().build();
        return CatalogImageController.readImage(assets, storage, id,
                id.equals(logo) ? MediaPurpose.MERCHANT_LOGO : MediaPurpose.MERCHANT_COVER);
    }
}
