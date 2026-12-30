package vn.covie.cart.application;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.*;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import vn.covie.billing.application.BillingEntitlementService;
import vn.covie.cart.api.dto.CartItemResponse;
import vn.covie.cart.api.dto.CartResponse;
import vn.covie.cart.model.CartType;
import vn.covie.catalog.api.dto.publicview.PublicMediaResponse;
import vn.covie.catalog.model.ListingKind;
import vn.covie.media.application.MediaUrlResolver;
import vn.covie.shared.money.Money;

/** One owner-bound projection, not a request per item. Snapshot price/name remain
 * for historical comparison. Show live price and media only for publicly visible
 * offers; an unavailable line remains removable, never silently disappears. */
@Service
public class CartReadService {
    private final NamedParameterJdbcTemplate jdbc;
    private final BillingEntitlementService billing;
    private final MediaUrlResolver mediaUrls;

    public CartReadService(NamedParameterJdbcTemplate jdbc,BillingEntitlementService billing,MediaUrlResolver mediaUrls) {
        this.jdbc=jdbc; this.billing=billing; this.mediaUrls=mediaUrls;
    }

    public List<CartResponse> read(UUID user,UUID cartId) {
        var parameters=new HashMap<String,Object>();
        parameters.put("user",user); parameters.put("cartId",cartId);
        var rows=jdbc.query("""
            select c.id cart_id,c.version,c.cart_type,c.merchant_location_id,
                   ml.name location_name,ml.merchant_profile_id merchant_id,mp.name merchant_name,
                   ml.pickup_enabled,
                   (ml.seller_delivery_enabled and exists (
                       select 1 from shipping_policies sp
                       where sp.merchant_location_id=ml.id and sp.policy_status='ACTIVE'
                   ) and exists (
                       select 1 from delivery_coverages dc
                       where dc.merchant_location_id=ml.id and dc.coverage_type='PRODUCT_DELIVERY'
                         and dc.coverage_status='ACTIVE'
                   )) seller_delivery_enabled,
                   ml.service_enabled,ml.minimum_delivery_order,
                   (ml.deleted_at is null and ml.location_status='ACTIVE' and mp.deleted_at is null
                       and mp.merchant_status='ACTIVE' and mp.moderation_status in ('APPROVED','NOT_REQUIRED')) trading,
                   line.id line_id,line.location_variant_id,line.quantity,line.price_snapshot,line.item_name_snapshot,
                   line.currency_code snapshot_currency,
                   line.variant_snapshot ->> 'variantName' snapshot_variant_name,
                   ci.id catalog_id,v.id variant_id,v.variant_name,ci.listing_kind,lv.price live_price,lv.currency_code,
                   coalesce(ci.deleted_at is null and ci.listing_status='ACTIVE'
                       and ci.moderation_status in ('APPROVED','NOT_REQUIRED')
                       and v.deleted_at is null and v.variant_status='ACTIVE'
                       and lv.deleted_at is null and lv.merchant_location_id=c.merchant_location_id
                       and ci.merchant_profile_id=ml.merchant_profile_id
                       and ci.item_type=c.cart_type,false) visible,
                   lv.is_available,lv.inventory_mode,
                   case when lv.inventory_mode='TRACKED' then ib.stock_on_hand - ib.reserved_quantity end available_qty,
                   media.id media_id,media.mime_type,media.storage_key
            from carts c
            join merchant_locations ml on ml.id=c.merchant_location_id
            join merchant_profiles mp on mp.id=ml.merchant_profile_id
            left join cart_items line on line.cart_id=c.id
            left join location_variants lv on lv.id=line.location_variant_id
            left join variants v on v.id=lv.variant_id and v.id=line.variant_id
            left join catalog_items ci on ci.id=v.catalog_item_id
            left join inventory_balances ib on ib.location_variant_id=lv.id
            left join lateral (
                select ma.id,ma.mime_type,ma.storage_key
                from catalog_item_media cim join media_assets ma on ma.id=cim.media_asset_id
                where cim.catalog_item_id=ci.id and cim.is_primary and ma.upload_purpose='CATALOG_IMAGE'
                    and ma.media_status='READY' and ma.deleted_at is null
                order by cim.sort_order,ma.id limit 1
            ) media on true
            where c.user_id=:user and c.cart_status='ACTIVE'
              and (cast(:cartId as uuid) is null or c.id=:cartId)
            order by c.updated_at desc,c.id,line.added_at,line.id
            """,parameters,(r,i)->row(r));
        Set<UUID> merchantIds=new HashSet<>();
        rows.forEach(r->merchantIds.add(r.merchantId()));
        Set<UUID> entitled=billing.merchantsAllowedToSell(merchantIds);
        Map<UUID,List<CartItemResponse>> grouped=new LinkedHashMap<>();
        Map<UUID,Row> groups=new LinkedHashMap<>();
        for(var r:rows) {
            groups.putIfAbsent(r.cartId(),r);
            var lines=grouped.computeIfAbsent(r.cartId(),ignored->new ArrayList<>());
            if(r.lineId()==null)continue;
            boolean visible=r.trading()&&r.visible()&&entitled.contains(r.merchantId());
            boolean service=r.cartType()==CartType.SERVICE;
            // V005 allows services to omit physical-inventory mode. Missing mode on goods is not stock.
            boolean hasSupply=service ? r.inventoryMode()==null
                    : "UNTRACKED".equals(r.inventoryMode())
                    || ("TRACKED".equals(r.inventoryMode()) && r.availableQty()!=null && r.availableQty()>=r.quantity());
            boolean hasFulfillment=service?r.service():r.pickup()||r.delivery();
            boolean available=visible&&r.offerAvailable()&&hasSupply&&hasFulfillment;
            PublicMediaResponse media=null;
            if(visible&&r.mediaId()!=null) {
                media=new PublicMediaResponse(r.mediaId(),r.mimeType(),
                        mediaUrls.publicCatalogImage(r.catalogId(),r.mediaId(),r.storageKey()));
            }
            lines.add(new CartItemResponse(r.lineId(),r.locationVariantId(),r.quantity(),r.snapshotPrice(),r.itemName(),
                    visible?r.catalogId():null,visible?r.variantId():null,visible?r.variantName():r.snapshotVariantName(),
                    visible?ListingKind.valueOf(r.listingKind()):null,media,
                    visible?new Money(r.livePrice(),r.currency()):null,available,
                    visible?r.availableQty():null));
        }
        return groups.values().stream().map(r->{
            boolean trading=r.trading()&&entitled.contains(r.merchantId());
            return new CartResponse(r.cartId(),r.locationId(),r.cartType(),r.version(),
                    List.copyOf(grouped.get(r.cartId())),r.merchantId(),r.merchantName(),r.locationName(),
                    trading&&r.pickup(),trading&&r.delivery(),trading&&r.service(),r.minimum());
        }).toList();
    }

    private static Row row(ResultSet r) throws SQLException {
        return new Row(r.getObject("cart_id",UUID.class),r.getObject("merchant_location_id",UUID.class),
                CartType.valueOf(r.getString("cart_type")),r.getLong("version"),r.getObject("merchant_id",UUID.class),
                r.getString("merchant_name"),r.getString("location_name"),r.getBoolean("trading"),
                r.getBoolean("pickup_enabled"),r.getBoolean("seller_delivery_enabled"),r.getBoolean("service_enabled"),
                r.getObject("minimum_delivery_order",Long.class),r.getObject("line_id",UUID.class),
                r.getObject("location_variant_id",UUID.class),r.getLong("quantity"),r.getLong("price_snapshot"),
                r.getString("item_name_snapshot"),r.getString("snapshot_variant_name"),r.getObject("catalog_id",UUID.class),r.getObject("variant_id",UUID.class),
                r.getString("variant_name"),r.getString("listing_kind"),r.getBoolean("visible"),r.getLong("live_price"),
                r.getString("currency_code"),r.getBoolean("is_available"),r.getString("inventory_mode"),
                r.getObject("available_qty",Long.class),r.getObject("media_id",UUID.class),r.getString("mime_type"),
                r.getString("storage_key"));
    }
    private record Row(UUID cartId,UUID locationId,CartType cartType,long version,UUID merchantId,String merchantName,
            String locationName,boolean trading,boolean pickup,boolean delivery,boolean service,Long minimum,
            UUID lineId,UUID locationVariantId,long quantity,long snapshotPrice,String itemName,String snapshotVariantName,
            UUID catalogId,UUID variantId,String variantName,String listingKind,boolean visible,long livePrice,String currency,
            boolean offerAvailable,String inventoryMode,Long availableQty,UUID mediaId,String mimeType,String storageKey) {}
}
