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
import vn.covie.shared.web.*;

@Service
public class DealService {
    @jakarta.persistence.PersistenceContext private jakarta.persistence.EntityManager em;
    private final JdbcTemplate db;
    private final MerchantAccessPolicy access;
    private final PublicMerchantCatalogService catalog;
    private final AppClock clock;
    private final boolean enabled;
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
        enabled = environment.matchesProfiles("local", "test")
                && !environment.matchesProfiles("prod", "staging")
                && environment.getProperty("covie.growth.sandbox", Boolean.class, false);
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
    public record Dashboard(boolean enabled,List<Deal> deals,List<Report> reports) {}
    public record Offer(Deal deal,Map<UUID,String> products) {}
    public record Feed(boolean enabled,List<Offer> offers) {}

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
        if(!enabled)return new Dashboard(false,List.of(),List.of());
        var deals=db.query(BASE+" where d.merchant_id=? order by d.created_at desc",this::row,merchant);
        var reports=db.query("""
                select d.id,count(*),count(*) filter(where o.status='COMPLETED'),
                    coalesce(sum(o.subtotal) filter(where o.status='COMPLETED'),0),
                    coalesce(sum(a.item_discount+a.shipping_discount) filter(where o.status='COMPLETED'),0),
                    count(*) filter(where o.status like 'CANCELLED%' or o.status in ('EXPIRED','REJECTED_BY_SELLER'))
                from merchant_deals d join order_deals a on a.deal_id=d.id join orders o on o.id=a.order_id
                where d.merchant_id=? group by d.id
                """,(r,i)->new Report(r.getObject(1,UUID.class),r.getLong(2),r.getLong(3),r.getLong(4),
                        r.getLong(5),r.getLong(6)),merchant);
        return new Dashboard(true,deals,reports);
    }

    @Transactional
    public UUID launch(UUID merchant,Launch request) {
        var actor=access.require(merchant,MerchantCapability.EDIT_PROFILE);
        if(!enabled)throw invalid("Chưa bật phát hành khuyến mãi.");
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
        if(!items.isEmpty()&&catalog.selected(merchant,items).size()!=items.size())
            throw invalid("Chỉ chọn mặt hàng đang bán công khai của cửa hàng.");
        UUID id=UUID.randomUUID();
        var ts=Timestamp.from(now);
        db.update("update merchant_deals set stopped_at=? where merchant_id=? and stopped_at is null and ends_at<=?",ts,merchant,ts);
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
        return id;
    }

    public void stop(UUID merchant, UUID id) {
        var actor=access.require(merchant,MerchantCapability.EDIT_PROFILE);
        if(!enabled||db.update("update merchant_deals set stopped_at=?,stopped_by=? where id=? and merchant_id=? and stopped_at is null",
                Timestamp.from(clock.now()),actor.userId(),id,merchant)!=1)throw invalid("Chương trình không còn hoạt động.");
    }

    public Feed forLocation(UUID location) {
        if(!enabled)return new Feed(false,List.of());
        return db.query("select merchant_profile_id from merchant_locations where id=? and deleted_at is null and location_status='ACTIVE'",
                (r,i)->r.getObject(1,UUID.class),location).stream().findFirst().map(this::feed)
                .orElseGet(()->new Feed(true,List.of()));
    }

    public Feed feed(UUID merchant) {
        if(!enabled)return new Feed(false,List.of());
        var now=Timestamp.from(clock.now());
        var deals=db.query(BASE+" where "+ACTIVE+"""
                and m.deleted_at is null and m.merchant_status='ACTIVE'
                and m.moderation_status in ('APPROVED','NOT_REQUIRED')
                and (?::uuid is null or d.merchant_id=?) order by d.ends_at,d.id
                """,this::row,now,now,merchant,merchant);
        var result=new ArrayList<Offer>();
        for(var d:deals) {
            var products=new LinkedHashMap<UUID,String>();
            if(!d.itemIds.isEmpty()){
                for(var it:catalog.selected(d.merchantId,d.itemIds))products.put(it.id(),it.name());
                if(products.size()!=d.itemIds.size())continue;
            }
            result.add(new Offer(d,products));
        }
        return new Feed(true,result);
    }

    public Saving quote(CheckoutCandidate cart,List<RevalidatedCheckoutItem> lines,long gross,Long fee,String code) {
        String voucher=code==null?"":code.strip().toUpperCase(Locale.ROOT);
        if(!enabled||cart.sourceType()==vn.covie.checkout.model.CheckoutSourceType.NEED_REQUEST){
            if(!voucher.isEmpty())throw invalid("Đơn này không hỗ trợ mã khuyến mãi.");
            return null;
        }
        var now=Timestamp.from(clock.now());
        var deals=db.query(BASE+" where d.merchant_id=? and "+ACTIVE+" order by d.ends_at,d.id",this::row,cart.merchantProfileId(),now,now);
        Saving best=null;
        for(var d:deals){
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
        long off=d.discountType.equals("PERCENT")?BigInteger.valueOf(base).multiply(BigInteger.valueOf(d.discountValue))
                .divide(BigInteger.valueOf(100)).longValueExact():Math.min(base,d.discountValue);
        return off+shipping==0?null:new Saving(d.id,d.code,d.title,d.kind,gross,fee,off,shipping);
    }

    @Transactional(propagation=org.springframework.transaction.annotation.Propagation.MANDATORY)
    public void record(UUID order, UUID merchant,Saving saving) {
        em.flush();
        var now=Timestamp.from(clock.now());
        if(!enabled||db.query("select d.id from merchant_deals d where d.id=? and d.merchant_id=? and "+ACTIVE+"for share",
                (r,i)->r.getObject(1,UUID.class),saving.dealId,merchant,now,now).isEmpty())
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
