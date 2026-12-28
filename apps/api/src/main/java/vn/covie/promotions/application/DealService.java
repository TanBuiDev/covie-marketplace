package vn.covie.promotions.application;

import java.math.BigInteger;
import java.sql.*;
import java.time.Instant;
import java.util.*;
import org.springframework.core.env.Environment;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.covie.catalog.application.PublicMerchantCatalogService;
import vn.covie.checkout.application.*;
import vn.covie.merchants.security.*;
import vn.covie.shared.time.AppClock;
import vn.covie.shared.money.Money;
import vn.covie.catalog.api.dto.publicview.PublicMediaResponse;
import vn.covie.catalog.model.CatalogItemType;
import vn.covie.catalog.model.ListingKind;
import vn.covie.shared.web.*;

@Service
public class DealService {
    @jakarta.persistence.PersistenceContext private jakarta.persistence.EntityManager em;
    private final JdbcTemplate db;
    private final MerchantAccessPolicy access;
    private final PublicMerchantCatalogService catalog;
    private final AppClock clock;
    private final boolean enabled;
    private final DealReleasePolicy policy;
    private vn.covie.audit.AuditLogWriter audit;
    private RequestIdAccessor requestIds;
    @org.springframework.beans.factory.annotation.Autowired
    public void setAudit(vn.covie.audit.AuditLogWriter audit,RequestIdAccessor requestIds) {
        this.audit=audit; this.requestIds=requestIds;
    }
    private static final String BASE = """
            select d.*,m.name as merchant_name from merchant_deals d
            join merchant_profiles m on m.id=d.merchant_id
            """;
    private static final String ACTIVE = " d.stopped_at is null and d.starts_at<=? and d.ends_at>? ";

    public DealService(JdbcTemplate db, MerchantAccessPolicy access, PublicMerchantCatalogService catalog,
            AppClock clock, Environment environment) {
        this.db=db;
        this.access=access;
        this.catalog=catalog;
        this.clock=clock;
        policy = new DealReleasePolicy(environment);
        enabled = policy.enabled();
    }

    public enum Kind { VOUCHER, SALE, COMBO, BULK, SHIPPING, RETURNING }
    public record Launch(UUID draftId, long version, Kind kind, Instant startsAt, Instant endsAt,
            int minQuantity, List<UUID> itemIds) {}
    public record Deal(UUID id,UUID merchantId,String merchantName,String code,String title,Kind kind,
            String discountType,long discountValue,long minimum,int minQuantity,List<UUID> itemIds,
            Instant startsAt,Instant endsAt,String state) {}
    public record Saving(UUID dealId,String code,String title,Kind kind,long originalSubtotal,Long originalFee,
            long itemDiscount,long shippingDiscount) {
        public long saved(){return itemDiscount+shippingDiscount;}
    }
    public record Report(UUID dealId,long orders,long completed,long revenue,long saved,long cancelled) {}
    public record Dashboard(boolean enabled,List<Deal> deals,List<Report> reports,
            boolean demoSaleOnly,List<UUID> allowedItemIds) {
        public Dashboard(boolean enabled,List<Deal> deals,List<Report> reports) {
            this(enabled,deals,reports,false,List.of());
        }
    }
    public record ItemPromotion(Money originalPrice, Money promotionalPrice, Instant startsAt, Instant endsAt,
            Instant evaluatedAt) {}
    public record ProductCard(UUID id, CatalogItemType type, ListingKind listingKind, String name, String slug,
            PublicMediaResponse primaryMedia, Money priceFrom, UUID variantId, String variantName, UUID locationId,
            ItemPromotion promotion) {}
    public record Offer(Deal deal,Map<UUID,String> products,List<ProductCard> productCards) {}
    public record Feed(boolean enabled,List<Offer> offers,Instant serverNow) {}

    private static ApiException invalid(String message) {
        return new ApiException(ErrorCode.VALIDATION_FAILED,HttpStatus.UNPROCESSABLE_ENTITY,message);
    }

    private Deal row(ResultSet r,int i)throws SQLException{
        var from=r.getTimestamp("starts_at").toInstant();
        var to=r.getTimestamp("ends_at").toInstant();
        var now=clock.now();
        String state=!now.isBefore(to)?"ENDED":r.getTimestamp("stopped_at")!=null?"STOPPED":
                now.isBefore(from)?"SCHEDULED":"ACTIVE";
        return new Deal(r.getObject("id",UUID.class),r.getObject("merchant_id",UUID.class),
                r.getString("merchant_name"),r.getString("code"),r.getString("title"),Kind.valueOf(r.getString("kind")),
                r.getString("discount_type"),r.getLong("discount_value"),r.getLong("minimum"),r.getInt("min_quantity"),
                List.of((UUID[])r.getArray("item_ids").getArray()),from,to,state);
    }

    public Dashboard dashboard(UUID merchant) {
        access.require(merchant,MerchantCapability.EDIT_PROFILE);
        if(!policy.merchantEnabled(merchant))return new Dashboard(false,List.of(),List.of());
        var deals=db.query(BASE+" where d.merchant_id=? order by d.created_at desc",this::row,merchant).stream().filter(policy::allowed).toList();
        var reports=db.query("""
                select d.id,count(*),count(*) filter(where o.status='COMPLETED'),
                    coalesce(sum(o.subtotal) filter(where o.status='COMPLETED'),0),
                    coalesce(sum(a.item_discount+a.shipping_discount) filter(where o.status='COMPLETED'),0),
                    count(*) filter(where o.status like 'CANCELLED%' or o.status in ('EXPIRED','REJECTED_BY_SELLER'))
                from merchant_deals d join order_deals a on a.deal_id=d.id join orders o on o.id=a.order_id
                where d.merchant_id=? group by d.id
                """,(r,i)->new Report(r.getObject(1,UUID.class),r.getLong(2),r.getLong(3),r.getLong(4),
                        r.getLong(5),r.getLong(6)),merchant);
        var visibleIds=deals.stream().map(Deal::id).collect(java.util.stream.Collectors.toSet());
        var scopedReports=reports.stream().filter(r->visibleIds.contains(r.dealId())).toList();
        return new Dashboard(true,deals,scopedReports,policy.demoPilot(),policy.demoPilot()
                ? catalog.promotable(merchant,null,policy.itemIds().stream().toList()).stream()
                    .filter(p->p.item().priceFrom().amount()>0)
                    .map(p->p.item().id()).toList() : List.of());
    }

    @Transactional
    public UUID launch(UUID merchant,Launch request) {
        var actor=access.requireForMutation(merchant,MerchantCapability.EDIT_PROFILE);
        if(!policy.merchantEnabled(merchant))throw invalid("Chưa bật phát hành khuyến mãi.");
        if(request==null)throw invalid("Thiếu nội dung chương trình.");
        Instant now=clock.now();
        Instant start=request.startsAt==null?now:request.startsAt;
        if(request.kind==null||request.endsAt==null||!request.endsAt.isAfter(start)||!request.endsAt.isAfter(now))
            throw invalid("Chọn loại ưu đãi và thời gian kết thúc sau giờ bắt đầu.");
        int quantity=request.kind==Kind.BULK?request.minQuantity:1;
        if(request.kind==Kind.BULK&&(quantity<2||quantity>9999))throw invalid("Số lượng từ 2 đến 9.999.");
        var items=request.itemIds==null?List.<UUID>of():request.itemIds;
        if(items.size()>12||items.stream().anyMatch(Objects::isNull)||new HashSet<>(items).size()!=items.size()
                ||(request.kind==Kind.COMBO&&items.size()<2)
                ||(!items.isEmpty()&&request.kind!=Kind.COMBO&&request.kind!=Kind.BULK&&request.kind!=Kind.SALE))
            throw invalid("Kiểm tra danh sách sản phẩm áp dụng.");
        if(request.draftId==null || !policy.launchScope(merchant,request.kind,items,start,request.endsAt,now))
            throw invalid("Chương trình vượt phạm vi được duyệt.");
        if(policy.demoPilot()){
            // Serialize competing starts for this merchant across different owner/manager memberships.
            if(db.query("select id from merchant_profiles where id=? and merchant_status='ACTIVE' and deleted_at is null for update",
                    (r,i)->r.getObject(1,UUID.class),merchant).isEmpty())throw invalid("Cửa hàng không hoạt động.");
            var available=catalog.promotable(merchant,null,items);
            if(available.size()!=items.size() || available.stream().anyMatch(p -> p.item().priceFrom().amount()<=0))
                throw invalid("Chỉ chọn sản phẩm còn mua được với giá hợp lệ.");
            if(!db.query(BASE+" where d.merchant_id=? and d.stopped_at is null and d.starts_at<? and d.ends_at>? order by d.id",
                    this::row,merchant,Timestamp.from(request.endsAt),Timestamp.from(start)).stream()
                    .filter(policy::allowed).filter(d->!Collections.disjoint(d.itemIds,items)).toList().isEmpty())
                throw invalid("Sản phẩm đã có ưu đãi cùng thời gian.");
        }
        if(!items.isEmpty()&&catalog.selected(merchant,items).size()!=items.size())
            throw invalid("Chỉ chọn mặt hàng đang bán công khai của cửa hàng.");
        UUID id=UUID.randomUUID();
        var ts=Timestamp.from(now);
        if(!policy.demoPilot()) db.update("update merchant_deals set stopped_at=? where merchant_id=? and stopped_at is null and ends_at<=?",ts,merchant,ts);
        try {
            int added=db.update("""
                    insert into merchant_deals(id,merchant_id,code,title,kind,discount_type,discount_value,minimum,
                        min_quantity,item_ids,starts_at,ends_at,created_at,created_by)
                    select ?,merchant_profile_id,code,title,?,discount_type,discount_value,min_order_vnd,?,
                        ?::uuid[],?,?,?,? from merchant_promotion_drafts
                    where id=? and merchant_profile_id=? and status='DRAFT' and version=?
                    """,id,request.kind.name(),quantity,"{"+String.join(",",items.stream().map(UUID::toString).toList())+"}",
                    Timestamp.from(start),Timestamp.from(request.endsAt),ts,actor.userId(),request.draftId,merchant,request.version);
            if(added!=1)throw invalid("Bản nháp không còn khả dụng. Hãy tải lại.");
        } catch(DuplicateKeyException ex) {
            throw invalid("Mã đang được sử dụng. Hãy dừng chương trình cũ trước.");
        }
        var launched=db.query(BASE+" where d.id=? and d.merchant_id=?",this::row,id,merchant).getFirst();
        if(!policy.allowed(launched))throw invalid("Bản nháp không đáp ứng giới hạn phát hành đã duyệt.");
        auditLaunch(actor.userId(),request,launched);
        return id;
    }

    private void auditLaunch(UUID actor,Launch request,Deal launched) {
        if(audit==null)return;
        var metadata=new LinkedHashMap<String,Object>();
        metadata.put("merchantId",launched.merchantId.toString());
        metadata.put("draftId",request.draftId.toString());
        metadata.put("draftVersion",request.version);
        metadata.put("kind",launched.kind.name()); metadata.put("discountType",launched.discountType);
        metadata.put("discountValue",launched.discountValue); metadata.put("minimum",launched.minimum);
        metadata.put("itemIds",launched.itemIds.stream().map(UUID::toString).toList());
        metadata.put("startsAt",launched.startsAt.toString()); metadata.put("endsAt",launched.endsAt.toString());
        metadata.put("demoPilot",policy.demoPilot()); metadata.put("fundingSource","MERCHANT_ONLY");
        metadata.put("platformBudgetVnd",0);
        audit.securityEvent(actor,"MERCHANT_DEAL_LAUNCHED","MERCHANT_DEAL",launched.id,requestIds.current(),metadata);
    }

    @Transactional
    public void stop(UUID merchant, UUID id) {
        var actor=access.requireForMutation(merchant,MerchantCapability.EDIT_PROFILE);
        if(!policy.merchantEnabled(merchant))throw invalid("Chương trình vượt phạm vi được duyệt.");
        if(policy.demoPilot() && db.query(BASE+" where d.id=? and d.merchant_id=? and d.stopped_at is null for update of d",
                this::row,id,merchant).stream().noneMatch(policy::allowed))
            throw invalid("Chương trình vượt phạm vi được duyệt.");
        if(db.update("update merchant_deals set stopped_at=?,stopped_by=? where id=? and merchant_id=? and stopped_at is null",
                Timestamp.from(clock.now()),actor.userId(),id,merchant)!=1)throw invalid("Chương trình không còn hoạt động.");
        if(audit!=null)audit.securityEvent(actor.userId(),"MERCHANT_DEAL_STOPPED","MERCHANT_DEAL",id,
                requestIds.current(),Map.of("merchantId",merchant.toString(),"demoPilot",policy.demoPilot()));
    }

    public Feed forLocation(UUID location) {
        if(!enabled)return new Feed(false,List.of(),clock.now());
        return db.query("select merchant_profile_id from merchant_locations where id=? and deleted_at is null and location_status='ACTIVE'",
                (r,i)->r.getObject(1,UUID.class),location).stream().findFirst().map(m -> feed(m, location))
                .orElseGet(()->new Feed(true,List.of(),clock.now()));
    }

    public Feed feed(UUID merchant) {
        return feed(merchant,null);
    }

    private Feed feed(UUID merchant, UUID location) {
        Instant at=clock.now();
        if(!enabled || merchant!=null && !policy.merchantEnabled(merchant))return new Feed(false,List.of(),at);
        var now=Timestamp.from(at);
        String query=BASE+" where "+ACTIVE+"""
                and m.deleted_at is null and m.merchant_status='ACTIVE'
                and m.moderation_status in ('APPROVED','NOT_REQUIRED')
                and (?::uuid is null or d.merchant_id=?)
                """;
        var args=new ArrayList<Object>(); args.add(now); args.add(now); args.add(merchant); args.add(merchant);
        if(policy.demoPilot()){
            query+=" and d.merchant_id in ("+String.join(",",Collections.nCopies(policy.merchantIds().size(),"?"))+")";
            args.addAll(policy.merchantIds());
        }
        var deals=db.query(query+" order by d.ends_at,d.id",this::row,args.toArray());
        var result=new ArrayList<Offer>();
        for(var d:deals) {
            if(!policy.allowed(d))continue;
            var products=new LinkedHashMap<UUID,String>();
            if(!d.itemIds.isEmpty()){
                for(var it:catalog.selected(d.merchantId,d.itemIds))products.put(it.id(),it.name());
                if(products.size()!=d.itemIds.size())continue;
            }
            var cards = (d.kind==Kind.SALE || !d.itemIds.isEmpty())
                    ? catalog.promotable(d.merchantId,location,d.itemIds).stream().map(p -> {
                        var item = p.item();
                        return new ProductCard(item.id(),item.type(),item.listingKind(),item.name(),item.slug(),
                                item.primaryMedia(),item.priceFrom(),p.variantId(),p.variantName(),p.locationId(),
                                salePrice(d,item.id(),item.priceFrom(),at));
                    }).toList()
                    : List.<ProductCard>of();
            if(policy.demoPilot() && cards.stream().anyMatch(c->c.priceFrom.amount()<=0))continue;
            if(policy.demoPilot() && cards.size()!=d.itemIds.size())continue;
            result.add(new Offer(d,products,cards));
        }
        return new Feed(true,result,at);
    }

    /** Read-only one-unit, one-order estimate. Checkout still revalidates price, deal and stock. */
    public Map<UUID,ItemPromotion> salePrices(UUID merchant, UUID itemId, Map<UUID,Money> variantPrices) {
        if (!policy.itemEnabled(merchant,itemId) || variantPrices.isEmpty()) return Map.of();
        Instant at=clock.now();
        var now=Timestamp.from(at);
        var sales=db.query(BASE+" where d.merchant_id=? and d.kind='SALE' and "+ACTIVE+
                " order by d.ends_at,d.id",this::row,merchant,now,now);
        Map<UUID,ItemPromotion> best=new HashMap<>();
        variantPrices.forEach((variant,price) -> {
            for (var sale : sales) {
                if(!policy.allowed(sale))continue;
                var match=salePrice(sale,itemId,price,at);
                if (match!=null && (!best.containsKey(variant) ||
                        match.promotionalPrice.amount()<best.get(variant).promotionalPrice.amount())) best.put(variant,match);
            }
        });
        return Map.copyOf(best);
    }

    public record SummaryCandidate(UUID itemId, UUID merchantId, UUID locationId, Money price) {}
    public record ListingPromotion(UUID variantId,UUID locationId,ItemPromotion promotion) {}
    private record MatchedVariant(UUID itemId,UUID merchantId,UUID variantId,UUID locationId,long amount) {}

    /** Annotate already-paged ordinary prices using two bounded, batched reads. */
    public Map<UUID,ListingPromotion> listingPromotions(List<SummaryCandidate> candidates) {
        if(!enabled || candidates.isEmpty()) return Map.of();
        var eligible=candidates.stream().filter(c -> policy.itemEnabled(c.merchantId,c.itemId)
                && c.price!=null && c.price.amount()>0 && "VND".equals(c.price.currency())).toList();
        if(eligible.isEmpty())return Map.of();
        String placeholders=String.join(",",Collections.nCopies(eligible.size(), "(?::uuid,?::uuid,?::uuid,?::bigint)"));
        List<Object> args=new ArrayList<>();
        for(var c:eligible){args.add(c.itemId);args.add(c.merchantId);args.add(c.locationId);args.add(c.price.amount());}
        var matches=db.query("""
                with requested(item_id,merchant_id,location_id,amount) as (values %s)
                select distinct on (r.item_id) r.item_id,r.merchant_id,v.id as variant_id,ml.id as location_id,r.amount
                from requested r
                join catalog_items ci on ci.id=r.item_id and ci.merchant_profile_id=r.merchant_id
                    and ci.item_type='PRODUCT' and ci.listing_status='ACTIVE' and ci.moderation_status in ('APPROVED','NOT_REQUIRED') and ci.deleted_at is null
                join merchant_profiles m on m.id=r.merchant_id and m.merchant_status='ACTIVE'
                    and m.moderation_status in ('APPROVED','NOT_REQUIRED') and m.deleted_at is null
                join variants v on v.catalog_item_id=ci.id and v.variant_status='ACTIVE' and v.deleted_at is null
                join location_variants lv on lv.variant_id=v.id and lv.price=r.amount and lv.currency_code='VND'
                    and lv.is_available and lv.deleted_at is null
                join merchant_locations ml on ml.id=lv.merchant_location_id and ml.merchant_profile_id=r.merchant_id
                    and ml.location_status='ACTIVE' and ml.deleted_at is null
                    and (r.location_id is null or ml.id=r.location_id)
                left join inventory_balances ib on ib.location_variant_id=lv.id
                where lv.inventory_mode='UNTRACKED' or (lv.inventory_mode='TRACKED' and coalesce(ib.stock_on_hand-ib.reserved_quantity,0)>0)
                order by r.item_id,lv.id
                """.formatted(placeholders),(r,i)->new MatchedVariant(r.getObject("item_id",UUID.class),
                r.getObject("merchant_id",UUID.class),r.getObject("variant_id",UUID.class),
                r.getObject("location_id",UUID.class),r.getLong("amount")),args.toArray());
        if(matches.isEmpty())return Map.of();
        Instant at=clock.now();
        var now=Timestamp.from(at);
        var merchantIds=matches.stream().map(MatchedVariant::merchantId).distinct().toList();
        var saleArgs=new ArrayList<Object>(); saleArgs.add(now); saleArgs.add(now); saleArgs.addAll(merchantIds);
        var allSales=db.query(BASE+" where "+ACTIVE+" and d.kind='SALE' and d.merchant_id in ("+
                String.join(",",Collections.nCopies(merchantIds.size(),"?"))+") order by d.ends_at,d.id",
                this::row,saleArgs.toArray());
        Map<UUID,List<Deal>> byMerchant=new HashMap<>();
        allSales.stream().filter(policy::allowed).forEach(d->byMerchant.computeIfAbsent(d.merchantId,ignored->new ArrayList<>()).add(d));
        Map<UUID,ListingPromotion> result=new HashMap<>();
        for(var m:matches){
            for(var d:byMerchant.getOrDefault(m.merchantId,List.of())){
                var promo=salePrice(d,m.itemId,new Money(m.amount,"VND"),at);
                if(promo!=null && (!result.containsKey(m.itemId) ||
                        promo.promotionalPrice.amount()<result.get(m.itemId).promotion.promotionalPrice.amount()))
                    result.put(m.itemId,new ListingPromotion(m.variantId,m.locationId,promo));
            }
        }
        return Map.copyOf(result);
    }

    private static ItemPromotion salePrice(Deal d,UUID itemId,Money price,Instant at) {
        if (d.kind!=Kind.SALE || !"ACTIVE".equals(d.state) || at.isBefore(d.startsAt) || !at.isBefore(d.endsAt)
                || d.minQuantity!=1 || (!d.itemIds.isEmpty() && !d.itemIds.contains(itemId))
                || !"VND".equals(price.currency()) || price.amount()<=0 || price.amount()<d.minimum) return null;
        long discount=discount(d,price.amount());
        // Free items are kept as campaign terms rather than advertising a zero checkout price.
        if (discount<=0 || discount>=price.amount()) return null;
        return new ItemPromotion(price,new Money(price.amount()-discount,price.currency()),d.startsAt,d.endsAt,at);
    }

    private static long discount(Deal d,long base) {
        return d.discountType.equals("PERCENT")?BigInteger.valueOf(base).multiply(BigInteger.valueOf(d.discountValue))
                .divide(BigInteger.valueOf(100)).longValueExact():Math.min(base,d.discountValue);
    }

    public Saving quote(CheckoutCandidate cart,List<RevalidatedCheckoutItem> lines,long gross,Long fee,String code) {
        String voucher=code==null?"":code.strip().toUpperCase(Locale.ROOT);
        if(!policy.merchantEnabled(cart.merchantProfileId()) || policy.demoPilot() && !voucher.isEmpty()
                || cart.sourceType()==vn.covie.checkout.model.CheckoutSourceType.NEED_REQUEST){
            if(!voucher.isEmpty())throw invalid("Đơn này không hỗ trợ mã khuyến mãi.");
            return null;
        }
        var now=Timestamp.from(clock.now());
        var deals=db.query(BASE+" where d.merchant_id=? and "+ACTIVE+" order by d.ends_at,d.id",this::row,cart.merchantProfileId(),now,now);
        Saving best=null;
        for(var d:deals){
            if(!policy.allowed(d))continue;
            if(gross<d.minimum || (voucher.isEmpty()?d.kind==Kind.VOUCHER:d.kind!=Kind.VOUCHER||!voucher.equals(d.code)))continue;
            if(d.kind==Kind.RETURNING && !Boolean.TRUE.equals(db.queryForObject("""
                    select exists(select from orders where merchant_profile_id=? and buyer_user_id=? and status='COMPLETED')
                    """,Boolean.class,cart.merchantProfileId(),cart.buyerUserId())))continue;
            var saving=calculate(d,lines,gross,fee);
            if(saving!=null&&(best==null||saving.saved()>best.saved()))best=saving;
        }
        if(!voucher.isEmpty()&&best==null)throw invalid("Mã không đúng cửa hàng, hết hạn hoặc đơn chưa đủ điều kiện.");
        return best;
    }

    static Saving calculate(Deal d,List<RevalidatedCheckoutItem> lines,long gross,Long fee) {
        long base=gross;
        long shipping=0;
        if(d.kind==Kind.SHIPPING){
            base=0;
            shipping=fee==null?0:fee;
        } else if(d.kind==Kind.COMBO){
            // One set per order, one lowest-priced unit of each distinct required product.
            base=0;
            for(var id:d.itemIds){
                long price=lines.stream().filter(l->id.equals(l.candidateItem().catalogItemId()))
                        .mapToLong(RevalidatedCheckoutItem::unitPrice).min().orElse(-1);
                if(price<0)return null;
                base+=price;
            }
        } else if(d.kind==Kind.BULK || !d.itemIds.isEmpty()){
            base=0;
            Map<UUID,Long> units=new HashMap<>();
            for(var line:lines)units.merge(line.candidateItem().catalogItemId(),line.candidateItem().quantity(),Long::sum);
            for(var line:lines){
                UUID id=line.candidateItem().catalogItemId();
                if((d.itemIds.isEmpty()||d.itemIds.contains(id))&&units.get(id)>=d.minQuantity)
                    base+=line.unitPrice()*line.candidateItem().quantity();
            }
        }
        long off=discount(d,base);
        return off+shipping==0?null:new Saving(d.id,d.code,d.title,d.kind,gross,fee,off,shipping);
    }

    @Transactional(propagation=org.springframework.transaction.annotation.Propagation.MANDATORY)
    public void record(UUID order, UUID merchant,Saving saving) {
        em.flush();
        var now=Timestamp.from(clock.now());
        if(!policy.merchantEnabled(merchant)||db.query(BASE+" where d.id=? and d.merchant_id=? and "+ACTIVE+"for share of d",
                this::row,saving.dealId,merchant,now,now).stream().noneMatch(policy::allowed))
            throw new ApiException(ErrorCode.CHECKOUT_CHANGED,HttpStatus.CONFLICT,"Ưu đãi vừa kết thúc. Hãy tính lại đơn.");
        db.update("""
                insert into order_deals(order_id,deal_id,original_subtotal,original_fee,item_discount,shipping_discount)
                values (?,?,?,?,?,?)
                """,order,saving.dealId,saving.originalSubtotal,saving.originalFee,saving.itemDiscount,saving.shippingDiscount);
    }

    public Saving receipt(UUID order){
        return db.query("""
                select d.id,d.code,d.title,d.kind,a.original_subtotal,a.original_fee,a.item_discount,a.shipping_discount
                from order_deals a join merchant_deals d on d.id=a.deal_id where a.order_id=?
                """,(r,i)->new Saving(r.getObject(1,UUID.class),r.getString(2),r.getString(3),Kind.valueOf(r.getString(4)),
                r.getLong(5),r.getObject(6,Long.class),r.getLong(7),r.getLong(8)),order).stream().findFirst().orElse(null);
    }
}
