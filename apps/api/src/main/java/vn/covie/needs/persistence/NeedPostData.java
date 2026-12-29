package vn.covie.needs.persistence;

import java.util.List;
import java.time.Instant;
import java.sql.Timestamp;
import vn.covie.needs.api.dto.NeedSummaryResponse;
import vn.covie.needs.api.dto.NeedDetailResponse.RelatedNeedOrder;
import vn.covie.orders.model.OrderStatus;
import vn.covie.needs.model.NeedStatus;
import vn.covie.needs.model.NeedType;
import vn.covie.catalog.model.ListingKind;
import vn.covie.moderation.model.ContentModerationStatus;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

/** Private buyer-owned data. Never fetch image bytes while listing needs. */
@Repository
public class NeedPostData {
    private final JdbcTemplate db;
    public NeedPostData(JdbcTemplate db) { this.db = db; }

    public void attach(UUID need, List<byte[]> images) {
        for (int i = 0; i < images.size(); i++)
            db.update("insert into need_reference_images(need_id,ordinal,jpeg) values (?,?,?)", need, i, images.get(i));
    }
    public record Aggregate(long quotes, int images, String areaLabel) {}
    public Aggregate facts(UUID need) {
        return db.queryForObject("""
                select (select count(*) from need_responses r where r.need_request_id=n.id and r.response_status='ACTIVE'),
                       (select count(*) from need_reference_images img where img.need_id=n.id), a.name
                from need_requests n left join location_areas a on a.id=n.location_area_id where n.id=?
                """, (rs,i) -> new Aggregate(rs.getLong(1),rs.getInt(2),rs.getString(3)), need);
    }

    public List<NeedSummaryResponse> recent(UUID buyer, NeedStatus filter, Instant now, Instant after, UUID afterId, int limit) {
        String status="case when n.request_status='ACTIVE' and n.expires_at<=:now then 'EXPIRED' else n.request_status end";
        String sql="""
                select n.id,n.need_type,n.category_id,n.title,n.search_radius_meters,n.expires_at,n.created_at,n.description,
                       n.requested_quantity,a.name area_label,n.moderation_status,n.listing_kind,n.budget_min_vnd,n.budget_max_vnd,n.desired_on,
                       (select count(*) from need_responses r where r.need_request_id=n.id and r.response_status='ACTIVE') quotes,
                       (select count(*) from need_reference_images img where img.need_id=n.id) images,
                """ + status + " effective_status from need_requests n left join location_areas a on a.id=n.location_area_id where n.buyer_user_id=:buyer"
                + (filter==null ? "" : " and "+status+"=:filter")
                + (after==null ? "" : " and (n.created_at,n.id)<(:after,:afterId)")
                + " order by n.created_at desc,n.id desc limit :limit";
        var params=new MapSqlParameterSource().addValue("buyer",buyer).addValue("now",Timestamp.from(now)).addValue("limit",limit);
        if (filter!=null) params.addValue("filter",filter.name());
        if (after!=null) params.addValue("after",Timestamp.from(after)).addValue("afterId",afterId);
        return new NamedParameterJdbcTemplate(db).query(sql,params,(rs,i)->new NeedSummaryResponse(
                rs.getObject("id",UUID.class), NeedType.valueOf(rs.getString("need_type")), NeedStatus.valueOf(rs.getString("effective_status")),
                rs.getObject("category_id",UUID.class),rs.getString("title"),rs.getInt("search_radius_meters"),rs.getTimestamp("expires_at").toInstant(),
                rs.getLong("quotes"),rs.getTimestamp("created_at").toInstant(),rs.getString("description"),rs.getObject("requested_quantity",Long.class),
                rs.getString("area_label"),ContentModerationStatus.valueOf(rs.getString("moderation_status")),
                rs.getString("listing_kind")==null?null:ListingKind.valueOf(rs.getString("listing_kind")),
                rs.getObject("budget_min_vnd",Long.class),rs.getObject("budget_max_vnd",Long.class),rs.getObject("desired_on",java.time.LocalDate.class),rs.getInt("images")));
    }

    public record RelatedOrders(List<RelatedNeedOrder> items, boolean hasMore) {
        public static RelatedOrders empty() { return new RelatedOrders(List.of(), false); }
    }
    /** Only include orders from the same buyer AND need, and keep PENDING orders visible first. */
    public RelatedOrders relatedOrders(UUID buyer, UUID need) {
        List<RelatedNeedOrder> rows = db.query("""
                select id, order_code, status, created_at from orders
                where buyer_user_id=? and source_need_request_id=? and source_type='NEED_REQUEST'
                order by (status='PENDING_CONFIRMATION') desc, created_at desc, id desc
                limit 6
                """, (rs,i) -> new RelatedNeedOrder(rs.getObject("id",UUID.class),rs.getString("order_code"),
                        OrderStatus.valueOf(rs.getString("status")),rs.getTimestamp("created_at").toInstant()), buyer, need);
        return new RelatedOrders(List.copyOf(rows.subList(0, Math.min(rows.size(),5))),rows.size()>5);
    }

    public byte[] image(UUID need, int ordinal) {
        if (ordinal < 0 || ordinal > 2) return null;
        return db.query("select jpeg from need_reference_images where need_id=? and ordinal=?",
                (rs,i) -> rs.getBytes(1), need, ordinal).stream().findFirst().orElse(null);
    }
}
