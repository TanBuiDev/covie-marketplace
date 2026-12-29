package vn.covie.engagement.api;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.web.bind.annotation.*;
import vn.covie.auth.security.CurrentActorProvider;
import vn.covie.settings.application.SystemSettingContext;
import vn.covie.settings.application.SystemSettingResolver;
import vn.covie.shared.money.Money;

@RestController
@RequestMapping("/api/v1")
public class ShoppingController {
    private final NamedParameterJdbcTemplate jdbc;
    private final CurrentActorProvider actors;
    private final SystemSettingResolver settings;
    private vn.covie.promotions.application.DealService deals;
    @org.springframework.beans.factory.annotation.Autowired public void setDealPricing(vn.covie.promotions.application.DealService deals){ this.deals=deals; }

    public ShoppingController(NamedParameterJdbcTemplate jdbc, CurrentActorProvider actors, SystemSettingResolver settings) {
        this.jdbc = jdbc;
        this.actors = actors;
        this.settings = settings;
    }

    public record ShopRef(UUID id, String name, String slug) {}
    public record ShoppingCard(UUID id, String name, String slug, String type, String listingKind,
            ShopRef merchant, Money priceFrom, UUID imageId, Instant createdAt, boolean inStock, String reason,
            UUID variantId, UUID locationId, vn.covie.promotions.application.DealService.ItemPromotion promotion) {
        public ShoppingCard(UUID id,String name,String slug,String type,String listingKind,
                ShopRef merchant,Money priceFrom,UUID imageId,Instant createdAt,boolean inStock,String reason) {
            this(id,name,slug,type,listingKind,merchant,priceFrom,imageId,createdAt,inStock,reason,null,null,null);
        }
    }
    public record Watch(UUID id, String name, long price, Long previousPrice, boolean inStock,
            Instant priceChangedAt, Instant restockedAt, boolean unread, UUID variantId, UUID locationId) {}

    private static final String VISIBLE = vn.covie.engagement.application.ShoppingOfferSql.CTE + """
            , visible as (
              select s.* from shopping_offers s where not :enforced or exists (
                select 1 from billing_entitlement_grants g where g.merchant_id=s.merchant_id
                and g.revoked_at is null and g.valid_from<=now() and g.valid_until>now()
              )
            )
            """;

    private MapSqlParameterSource params() {
        return new MapSqlParameterSource("enforced",
                settings.bool("billing.enforcement_enabled", SystemSettingContext.globalOnly()));
    }

    private List<ShoppingCard> cards(String query, MapSqlParameterSource params) {
        var cards = jdbc.query(VISIBLE + ", picks as (" + query + """
            )
            select p.*, (select ma.id from catalog_item_media cm join media_assets ma on ma.id=cm.media_asset_id
              where cm.catalog_item_id=p.id and ma.upload_purpose='CATALOG_IMAGE'
              and ma.media_status='READY' and ma.deleted_at is null
              order by cm.is_primary desc, cm.sort_order, ma.id limit 1) image_id
            from picks p order by p.rank_no, p.created_at desc, p.id
            """, params, (rs, i) -> new ShoppingCard(rs.getObject("id", UUID.class), rs.getString("name"),
                rs.getString("slug"), rs.getString("item_type"), rs.getString("listing_kind"),
                new ShopRef(rs.getObject("merchant_id", UUID.class), rs.getString("merchant_name"), rs.getString("merchant_slug")),
                new Money(rs.getLong("price"), "VND"), rs.getObject("image_id", UUID.class),
                rs.getTimestamp("created_at").toInstant(), rs.getBoolean("in_stock"), rs.getString("reason"),
                rs.getObject("variant_id", UUID.class), rs.getObject("location_id", UUID.class), null));
        if(deals==null || cards.isEmpty())return cards;
        var candidates=cards.stream().filter(ShoppingCard::inStock).map(c ->
            new vn.covie.promotions.application.DealService.SummaryCandidate(c.id,c.merchant.id,c.locationId,c.priceFrom)).toList();
        java.util.Map<UUID,vn.covie.promotions.application.DealService.ListingPromotion> promos=new java.util.HashMap<>();
        for(int i=0;i<candidates.size();i+=50)
            promos.putAll(deals.listingPromotions(candidates.subList(i,Math.min(i+50,candidates.size()))));
        return cards.stream().map(c->{
            var promo=promos.get(c.id);
            return promo==null?c:new ShoppingCard(c.id,c.name,c.slug,c.type,c.listingKind,c.merchant,c.priceFrom,c.imageId,
                c.createdAt,c.inStock,c.reason,promo.variantId(),promo.locationId(),promo.promotion());
        }).toList();
    }

    @GetMapping("/catalog/items/{id}/suggestions")
    public List<ShoppingCard> suggestions(@PathVariable UUID id) {
        return cards("""
            with pairs as (
                select b.catalog_item_id, count(distinct a.order_id) times
                from order_items a join orders o on o.id=a.order_id and o.status='COMPLETED'
                join order_items b on b.order_id=a.order_id and b.catalog_item_id<>a.catalog_item_id
                where a.catalog_item_id=:id group by b.catalog_item_id having count(distinct a.order_id)>=2
            ), candidates as (
                select v.*, coalesce(p.times,0) times, v.primary_category_id=src.primary_category_id related,
                  case when p.times is not null then 'PAIR'
                       when v.merchant_id=src.merchant_id then 'SHOP' else 'RELATED' end reason
                from visible src join visible v on v.id<>src.id and v.in_stock
                left join pairs p on p.catalog_item_id=v.id
                where src.id=:id and (p.times is not null or v.merchant_id=src.merchant_id
                  or v.primary_category_id=src.primary_category_id)
            ), ranked as (
                select *, row_number() over(partition by reason order by times desc, related desc, created_at desc, id) rank_no
                from candidates
            ) select * from ranked where rank_no<=4
            """, params().addValue("id", id));
    }

    @GetMapping("/catalog/recent-items")
    public List<ShoppingCard> recentItems(@RequestParam List<UUID> ids) {
        if (ids.isEmpty() || ids.size() > 24) return List.of();
        return cards("select v.*, 1 rank_no, 'RECENT' reason from visible v where v.id in (:ids)",
                params().addValue("ids", ids));
    }

    @GetMapping("/me/shopping/feed")
    public List<ShoppingCard> followedFeed(@RequestParam(defaultValue="0") int page) {
        return cards("""
            select v.*, 1 rank_no, 'FOLLOWING' reason from visible v
            join buyer_merchant_follows f on f.merchant_profile_id=v.merchant_id
            where f.user_id=:user order by v.created_at desc,v.id limit 13 offset :skip
            """, params().addValue("user", actors.currentActor().userId()).addValue("skip", Math.max(page,0)*12L));
    }

    // Compare the lowest buyable price across branches, retaining a listed-price fallback while sold out.
    @Scheduled(fixedDelay=30000, initialDelay=15000)
    public void observeFavorites() {
        jdbc.getJdbcTemplate().update(vn.covie.engagement.application.ShoppingOfferSql.CTE + """
            , observations as (
              select f.id, v.price, coalesce(v.in_stock,false) stock from buyer_product_favorites f
              left join shopping_offers v on v.id=f.catalog_item_id
            )
            update buyer_product_favorites f set
              previous_price=case when o.price<>f.observed_price then f.observed_price else f.previous_price end,
              price_changed_at=case when o.price<>f.observed_price then now() else f.price_changed_at end,
              restocked_at=case when o.stock and f.observed_stock=false then now() else f.restocked_at end,
              observed_price=coalesce(o.price,f.observed_price), observed_stock=o.stock
            from observations o where o.id=f.id and (o.stock is distinct from f.observed_stock
              or (o.price is not null and o.price is distinct from f.observed_price))
            """);
    }

    @GetMapping("/me/shopping/watches")
    public List<Watch> watches() {
        return jdbc.query(VISIBLE + """
            select v.id,v.name,v.price,f.previous_price,v.in_stock,f.price_changed_at,f.restocked_at,v.variant_id,v.location_id,
              greatest(f.price_changed_at,case when v.in_stock then f.restocked_at end)
                > coalesce(f.watch_read_at,'-infinity') unread
            from buyer_product_favorites f join visible v on f.catalog_item_id=v.id
            where f.user_id=:user order by greatest(f.price_changed_at,f.restocked_at) desc nulls last
            """, params().addValue("user", actors.currentActor().userId()), (rs,i) -> new Watch(
                rs.getObject("id", UUID.class), rs.getString("name"), rs.getLong("price"),
                rs.getObject("previous_price", Long.class), rs.getBoolean("in_stock"),
                rs.getTimestamp("price_changed_at")==null?null:rs.getTimestamp("price_changed_at").toInstant(),
                rs.getTimestamp("restocked_at")==null?null:rs.getTimestamp("restocked_at").toInstant(),
                rs.getBoolean("unread"),rs.getObject("variant_id",UUID.class),rs.getObject("location_id",UUID.class)));
    }

    @PostMapping("/me/shopping/watches/{id}/read")
    public void readWatch(@PathVariable UUID id) {
        jdbc.getJdbcTemplate().update("""
            update buyer_product_favorites set watch_read_at=now() where user_id=? and catalog_item_id=?
            """, actors.currentActor().userId(), id);
    }
}
