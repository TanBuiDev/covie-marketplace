package vn.covie.chat;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.web.bind.annotation.*;
import vn.covie.admin.security.AdminAccessPolicy;
import vn.covie.admin.security.AdminGroup;
import vn.covie.auth.security.CurrentActorProvider;
import vn.covie.merchants.model.MerchantRole;
import vn.covie.merchants.security.MerchantAccessPolicy;
import vn.covie.merchants.security.MerchantCapability;
import vn.covie.notifications.application.MerchantNotificationRecipientResolver;
import vn.covie.notifications.application.NotificationService;
import vn.covie.notifications.model.NotificationType;
import vn.covie.realtime.SseConnectionRegistry;
import vn.covie.realtime.SseSignal;
import vn.covie.shared.web.ApiException;
import vn.covie.shared.web.ErrorCode;

@RestController
@RequestMapping("/api/v1/chat")
@Transactional
public class ChatController {
    private final JdbcTemplate db;
    private final CurrentActorProvider actors;
    private final MerchantAccessPolicy merchants;
    private final AdminAccessPolicy admins;
    private final MerchantNotificationRecipientResolver recipients;
    private final ApplicationEventPublisher events;
    private final SseConnectionRegistry streams;

    private final NotificationService notifications;

    public ChatController(JdbcTemplate db, CurrentActorProvider actors, MerchantAccessPolicy merchants,
            AdminAccessPolicy admins, MerchantNotificationRecipientResolver recipients,
            ApplicationEventPublisher events, SseConnectionRegistry streams, NotificationService notifications) {
        this.notifications = notifications;
        this.db = db;
        this.actors = actors;
        this.merchants = merchants;
        this.admins = admins;
        this.recipients = recipients;
        this.events = events;
        this.streams = streams;
    }

    public enum Topic { STORE, PRODUCT, ORDER, NEED }
    public enum Kind { TEXT, PRODUCT, IMAGE, FEE, TIME, ACCEPT, DECLINE }
    public enum Decision { FREEZE, DISMISS }
    public record Start(Topic topic, UUID subjectId) {}
    public record Room(UUID id, String name, String subject, UUID merchantId, long unread,
                       boolean blocked, boolean blockedByMe, boolean frozen, String preview, Instant updated) {}
    public record Send(UUID requestId, Kind kind, String content, UUID productId, Long proposal) {}
    public record Message(long seq, boolean seller, Kind kind, String content, UUID productId,
                          Long proposal, Instant createdAt) {}
    public record Review(Decision decision, String rationale) {}
    public record Report(UUID id, UUID room, String reason, String subject, String reporter,
                         Instant createdAt, String decision, String rationale, long throughSeq) {}
    public record Product(UUID id, String name) {}
    public record Reason(String reason) {}
    public record Receipt(long seq) {}
    public record Opened(UUID id) {}
    private record Target(UUID buyer, UUID shop, UUID location, String subject) {}
    private record Member(UUID actor, UUID buyer, UUID shop, UUID location, boolean seller, boolean blocked) {}
    private record Delivery(UUID user, UUID room) {}

    private static ApiException missing() {
        return new ApiException(ErrorCode.RESOURCE_NOT_FOUND, HttpStatus.NOT_FOUND, "Không tìm thấy cuộc trò chuyện.");
    }
    private static ApiException invalid(String message) {
        return new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.UNPROCESSABLE_ENTITY, message);
    }
    private static ApiException conflict() {
        return new ApiException(ErrorCode.RESOURCE_VERSION_CONFLICT, HttpStatus.CONFLICT,
                "Trạng thái đã thay đổi hoặc hội thoại đã bị chặn.");
    }
    private static String text(String value) {
        if (value == null || value.isBlank() || value.length() > 2000 || value.indexOf(0) >= 0)
            throw invalid("Nhập nội dung từ 1 đến 2.000 ký tự.");
        return value.strip();
    }

    @PostMapping("/rooms")
    public Opened start(@RequestBody Start start, @RequestParam(required = false) UUID merchantId) {
        var actor = actors.currentActor().userId();
        if (start.topic() == null || start.subjectId() == null) throw missing();
        if (merchantId != null && start.topic() != Topic.ORDER) throw missing();
        String sql = switch (start.topic()) {
            case STORE -> """
                    select null::uuid, id, null::uuid, 'Trao đổi với cửa hàng' from merchant_profiles
                    where id=? and merchant_status='ACTIVE' and deleted_at is null
                      and moderation_status in ('APPROVED','NOT_REQUIRED')
                    """;
            case PRODUCT -> """
                    select null::uuid, ci.merchant_profile_id, null::uuid, ci.name
                    from catalog_items ci join merchant_profiles mp on mp.id=ci.merchant_profile_id
                    where ci.id=? and ci.deleted_at is null and ci.listing_status='ACTIVE'
                      and ci.moderation_status in ('APPROVED','NOT_REQUIRED') and mp.deleted_at is null
                      and mp.merchant_status='ACTIVE' and mp.moderation_status in ('APPROVED','NOT_REQUIRED')
                    """;
            case ORDER -> """
                    select buyer_user_id, merchant_profile_id, merchant_location_id, 'Đơn ' || order_code
                    from orders where id=?
                    """;
            case NEED -> """
                    select n.buyer_user_id, r.merchant_profile_id, r.merchant_location_id, n.title
                    from need_responses r join need_requests n on n.id=r.need_request_id where r.id=?
                    """;
        };
        Target target = db.query(sql, (rs, i) -> new Target(rs.getObject(1, UUID.class),
                rs.getObject(2, UUID.class), rs.getObject(3, UUID.class), rs.getString(4)),
                start.subjectId()).stream().findFirst().orElseThrow(ChatController::missing);
        UUID buyer = target.buyer() == null ? actor : target.buyer();
        if (merchantId == null) {
            if (!actor.equals(buyer)) throw missing();
        } else {
            if (!merchantId.equals(target.shop())) throw missing();
            merchants.requireLocation(merchantId, target.location(), MerchantCapability.PROCESS_ORDERS);
        }
        if (recipients.processorsForLocation(target.shop(), target.location()).contains(buyer))
            throw invalid("Bạn đang sử dụng tài khoản của chính cửa hàng này.");
        UUID id = db.queryForObject("""
                insert into chat_threads(id,buyer_id,merchant_id,location_id,topic,subject_id,subject)
                values (?,?,?,?,?,?,?) on conflict(buyer_id,merchant_id,topic,subject_id)
                do update set subject=excluded.subject returning id
                """, UUID.class, UUID.randomUUID(), buyer, target.shop(), target.location(),
                start.topic().name(), start.subjectId(), target.subject());
        return new Opened(id);
    }

    private Member member(UUID id, boolean lock) {
        UUID actor = actors.currentActor().userId();
        var m = db.query("""
                select buyer_id,merchant_id,location_id,buyer_block or seller_block or frozen
                from chat_threads where id=?
                """ + (lock ? " for update" : ""), (rs, i) -> new Member(actor, rs.getObject(1, UUID.class),
                rs.getObject(2, UUID.class), rs.getObject(3, UUID.class), !actor.equals(rs.getObject(1)),
                rs.getBoolean(4)), id).stream().findFirst().orElseThrow(ChatController::missing);
        if (m.seller()) {
            if (m.location() != null) merchants.requireLocation(m.shop(), m.location(), MerchantCapability.PROCESS_ORDERS);
            else if (merchants.require(m.shop(), MerchantCapability.PROCESS_ORDERS).role() == MerchantRole.STAFF)
                throw missing();
        }
        return m;
    }

    @GetMapping("/rooms")
    public List<Room> inbox(@RequestParam(required = false) UUID merchantId) {
        UUID actor = actors.currentActor().userId();
        boolean seller = merchantId != null;
        String scope = "t.buyer_id=?";
        var args = new java.util.ArrayList<Object>(List.of(seller, seller));
        if (seller) args.add(merchantId);
        args.add(actor);
        if (seller) {
            var access = merchants.require(merchantId, MerchantCapability.PROCESS_ORDERS);
            scope = "t.merchant_id=? and t.buyer_id<>? and (last.seq is not null or t.topic='ORDER')";
            if (access.role() == MerchantRole.STAFF) {
                args.add(access.membershipId());
                scope += " and t.location_id in (select merchant_location_id from merchant_member_locations where membership_id=?)";
            }
        }
        String sql = """
                select t.*,u.display_name,mp.name,last.content,
                (select count(*) from chat_messages m where m.thread_id=t.id and m.seller<>?
                  and m.seq > case when ? then t.seller_seen else t.buyer_seen end) unread
                from chat_threads t join users u on u.id=t.buyer_id join merchant_profiles mp on mp.id=t.merchant_id
                left join lateral (select seq,content from chat_messages where thread_id=t.id order by seq desc limit 1) last on true
                where
                """ + scope + " order by t.updated_at desc";
        return db.query(sql, (rs, i) -> new Room(rs.getObject("id", UUID.class),
                rs.getString(seller ? "display_name" : "name"), rs.getString("subject"),
                rs.getObject("merchant_id", UUID.class), rs.getLong("unread"),
                rs.getBoolean("buyer_block") || rs.getBoolean("seller_block"),
                rs.getBoolean(seller ? "seller_block" : "buyer_block"), rs.getBoolean("frozen"),
                rs.getString("content"), rs.getTimestamp("updated_at").toInstant()), args.toArray());
    }

    @GetMapping("/rooms/{id}/products")
    public List<Product> products(@PathVariable UUID id) {
        var m = member(id, false);
        return db.query("""
                select id,name from catalog_items where merchant_profile_id=? and deleted_at is null
                and listing_status='ACTIVE' and moderation_status in ('APPROVED','NOT_REQUIRED') order by name
                """, (rs, i) -> new Product(rs.getObject(1, UUID.class), rs.getString(2)), m.shop());
    }

    private static Message message(ResultSet rs, int index) throws SQLException {
        return new Message(rs.getLong("seq"), rs.getBoolean("seller"), Kind.valueOf(rs.getString("kind")),
                rs.getString("content"), rs.getObject("product_id", UUID.class),
                rs.getObject("proposal", Long.class), rs.getTimestamp("created_at").toInstant());
    }

    @GetMapping("/rooms/{id}/messages")
    public List<Message> history(@PathVariable UUID id, @RequestParam(required = false) UUID reportId) {
        long through = through(id, reportId);
        return db.query("""
                select seq,seller,kind,content,product_id,proposal,created_at from chat_messages
                where thread_id=? and seq<=? order by seq
                """, ChatController::message, id, through);
    }

    private long through(UUID id, UUID reportId) {
        if (reportId == null) {
            member(id, false);
            return Long.MAX_VALUE;
        }
        admins.requireAnyGroup(AdminGroup.MODERATION);
        return db.query("select through_seq from chat_reports where id=? and thread_id=?",
                (rs, i) -> rs.getLong(1), reportId, id).stream().findFirst().orElseThrow(ChatController::missing);
    }

    @GetMapping(value="/rooms/{id}/images/{seq}", produces=MediaType.IMAGE_JPEG_VALUE)
    public ResponseEntity<byte[]> image(@PathVariable UUID id, @PathVariable long seq,
            @RequestParam(required = false) UUID reportId) {
        long through = through(id, reportId);
        if (seq > through) throw missing();
        byte[] bytes = db.query("select image from chat_messages where thread_id=? and seq=? and image is not null",
                (rs, i) -> rs.getBytes(1), id, seq).stream().findFirst().orElseThrow(ChatController::missing);
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(bytes);
    }

    @PostMapping("/rooms/{id}/read")
    public void read(@PathVariable UUID id, @RequestBody Receipt receipt) {
        var m = member(id, false);
        String column = m.seller() ? "seller_seen" : "buyer_seen";
        db.update("update chat_threads set " + column + "=greatest(" + column + ",?) where id=? "
                + "and exists(select 1 from chat_messages where thread_id=? and seq=?)",
                receipt.seq(), id, id, receipt.seq());
    }

    @PostMapping("/rooms/{id}/messages")
    public Receipt send(@PathVariable UUID id, @RequestBody Send request) {
        if (request.requestId() == null || request.kind() == null) throw invalid("Thiếu loại tin nhắn.");
        Member m = member(id, true);
        var previous = db.query("select seq from chat_messages where thread_id=? and sender=? and request_id=?",
                (rs, i) -> new Receipt(rs.getLong(1)), id, m.actor(), request.requestId());
        if (!previous.isEmpty()) return previous.getFirst();
        if (m.blocked()) throw conflict();
        String content = switch (request.kind()) {
            case TEXT -> text(request.content());
            case PRODUCT -> db.query("""
                    select name from catalog_items where id=? and merchant_profile_id=? and deleted_at is null
                    and listing_status='ACTIVE' and moderation_status in ('NOT_REQUIRED','APPROVED')
                    """, (rs,i) -> rs.getString(1), request.productId(), m.shop()).stream()
                    .findFirst().orElseThrow(ChatController::missing);
            case IMAGE -> "Hình ảnh";
            case FEE -> {
                String fee = text(request.content());
                if (!fee.matches("0|[1-9][0-9]{0,8}")) throw invalid("Phí giao hàng không hợp lệ.");
                yield fee;
            }
            case TIME -> {
                Instant time;
                try {
                    time = Instant.parse(text(request.content()));
                } catch (java.time.DateTimeException ex) {
                    throw invalid("Thời gian không hợp lệ.");
                }
                if (!time.isAfter(Instant.now())) throw invalid("Hãy chọn thời gian trong tương lai.");
                yield time.toString();
            }
            case ACCEPT, DECLINE -> {
                var proposal = db.query("""
                        select p.kind,p.content from chat_messages p where p.thread_id=? and p.seq=?
                        and p.seller<>? and p.kind in ('TIME','FEE')
                        and not exists(select 1 from chat_messages r where r.proposal=p.seq)
                        and not exists(select 1 from chat_messages n where n.thread_id=p.thread_id
                                       and n.kind=p.kind and n.seq>p.seq)
                        """, (rs,i) -> Map.entry(rs.getString(1),rs.getString(2)), id, request.proposal(),
                        m.seller()).stream().findFirst().orElseThrow(ChatController::conflict);
                if (request.kind() == Kind.ACCEPT && proposal.getKey().equals("TIME")
                        && !Instant.parse(proposal.getValue()).isAfter(Instant.now())) throw conflict();
                yield request.kind() == Kind.ACCEPT ? "Đã đồng ý" : "Đã từ chối";
            }
        };
        Long seq = db.queryForObject("""
                insert into chat_messages(thread_id,sender,seller,request_id,kind,content,product_id,image,proposal)
                values (?,?,?,?,?,?,?,?,?) returning seq
                """, Long.class, id, m.actor(), m.seller(), request.requestId(), request.kind().name(), content,
                request.kind() == Kind.PRODUCT ? request.productId() : null,
                request.kind() == Kind.IMAGE ? ChatImage.clean(request.content()) : null,
                request.kind() == Kind.ACCEPT || request.kind() == Kind.DECLINE ? request.proposal() : null);
        db.update("update chat_threads set updated_at=clock_timestamp() where id=?", id);
        var targets = m.seller() ? java.util.Set.of(m.buyer()) : recipients.processorsForLocation(m.shop(), m.location());
        for (UUID user : targets) {
            if (user.equals(m.actor())) continue;
            notifications.createFromOutbox(null,user,NotificationType.CHAT_MESSAGE,"Tin nhắn mới",
                    m.seller() ? "Cửa hàng đã nhắn cho bạn." : "Khách hàng đã nhắn cho cửa hàng.",
                    "CHAT", id, Map.of("room",id,"seller",!m.seller()));
            events.publishEvent(new Delivery(user, id));
        }
        return new Receipt(seq);
    }

    @TransactionalEventListener
    @Transactional(propagation = org.springframework.transaction.annotation.Propagation.NOT_SUPPORTED)
    public void notifyRecipient(Delivery delivery) {
        streams.publish(new SseSignal(delivery.user(), "chat.message", Map.of("room", delivery.room())));
    }

    @PutMapping("/rooms/{id}/block")
    public void block(@PathVariable UUID id, @RequestParam boolean blocked) {
        var m = member(id, true);
        db.update(m.seller() ? "update chat_threads set seller_block=? where id=?"
                : "update chat_threads set buyer_block=? where id=?", blocked, id);
    }

    @PostMapping("/rooms/{id}/reports")
    public void report(@PathVariable UUID id, @RequestBody Reason report) {
        var m = member(id, true);
        int rows = db.update("""
                insert into chat_reports(id,thread_id,reporter,reason,through_seq)
                select ?,?,?,?,max(seq) from chat_messages where thread_id=? having count(*)>0
                on conflict do nothing
                """, UUID.randomUUID(), id, m.actor(), text(report.reason()), id);
        if (rows == 0) throw invalid("Hội thoại trống hoặc đã có báo cáo đang xử lý.");
    }

    @GetMapping("/reports")
    public List<Report> reports() {
        admins.requireAnyGroup(AdminGroup.MODERATION);
        return db.query("""
                select r.*, t.subject, u.display_name from chat_reports r
                join chat_threads t on t.id=r.thread_id join users u on u.id=r.reporter
                order by (r.decision is null) desc, r.created_at desc
                """, (rs, i) -> new Report(rs.getObject("id", UUID.class),rs.getObject("thread_id", UUID.class),
                rs.getString("reason"),rs.getString("subject"),rs.getString("display_name"),
                rs.getTimestamp("created_at").toInstant(), rs.getString("decision"), rs.getString("rationale"),
                rs.getLong("through_seq")));
    }

    @PutMapping("/reports/{id}")
    public void decide(@PathVariable UUID id, @RequestBody Review review) {
        var admin = admins.requireAnyGroup(AdminGroup.MODERATION);
        if (review.decision() == null) throw invalid("Chọn quyết định xử lý.");
        UUID room = db.query("""
                update chat_reports set decision=?,rationale=?,reviewer=?,reviewed_at=now()
                where id=? and decision is null returning thread_id
                """, (rs,i) -> rs.getObject(1,UUID.class),review.decision().name(),text(review.rationale()),
                admin.userId(),id).stream().findFirst().orElseThrow(ChatController::conflict);
        if (review.decision() == Decision.FREEZE)
            db.update("update chat_threads set frozen=true where id=?", room);
    }
}
