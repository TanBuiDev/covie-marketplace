package vn.covie.appointments;

import static vn.covie.appointments.ServiceCalendar.conflict;

import jakarta.persistence.EntityManager;
import java.sql.*;
import java.time.*;
import java.time.format.DateTimeFormatter;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.covie.auth.security.CurrentActorProvider;
import vn.covie.merchants.security.*;
import vn.covie.notifications.application.*;
import vn.covie.notifications.model.NotificationType;
import vn.covie.shared.time.AppClock;
import vn.covie.shared.web.ApiException;
import vn.covie.shared.web.ErrorCode;

@Service
public class AppointmentService {
    private final JdbcTemplate db;
    private final ServiceCalendar calendar;
    private final MerchantAccessPolicy access;
    private final CurrentActorProvider actors;
    private final MerchantNotificationRecipientResolver recipients;
    private final NotificationService notifications;
    private final AppClock clock;
    private final EntityManager em;

    public AppointmentService(JdbcTemplate db, ServiceCalendar calendar, MerchantAccessPolicy access,
            CurrentActorProvider actors, MerchantNotificationRecipientResolver recipients, NotificationService notifications,
            AppClock clock, EntityManager em) {
        this.db=db; this.calendar=calendar; this.access=access; this.actors=actors;
        this.recipients=recipients; this.notifications=notifications; this.clock=clock; this.em=em;
    }

    public record Booking(UUID orderId,String code,String status,UUID locationId,String service,String customer,
            Instant start,Instant end,UUID staffId,String staff,Instant proposed,String proposedBy,long version) {}
    public record Employee(UUID id,String name) {}
    public record Change(String action,Instant start,UUID staffId,long version) {}
    record Context(UUID merchant,UUID location,UUID buyer,String status,String code) {}

    private static final String SELECT="""
        select a.*,o.order_code,o.status,o.merchant_location_id,u.display_name customer,s.display_name employee,
          (select string_agg(oi.item_snapshot->>'name',', ' order by oi.id) from order_items oi where oi.order_id=o.id) service
        from service_appointments a join orders o on o.id=a.order_id
        join users u on u.id=o.buyer_user_id left join users s on s.id=a.staff_id
        """;
    private static Booking row(ResultSet r,int i)throws SQLException {
        Timestamp proposed=r.getTimestamp("proposed_at");
        return new Booking(r.getObject("order_id",UUID.class),r.getString("order_code"),r.getString("status"),
                r.getObject("merchant_location_id",UUID.class),r.getString("service"),r.getString("customer"),
                r.getTimestamp("starts_at").toInstant(),r.getTimestamp("ends_at").toInstant(),r.getObject("staff_id",UUID.class),
                r.getString("employee"),proposed==null?null:proposed.toInstant(),r.getString("proposed_by"),r.getLong("version"));
    }
    private Context context(UUID id,boolean lock) {
        return db.query("""
            select merchant_profile_id,merchant_location_id,buyer_user_id,status,order_code from orders
            where id=? and order_type='SERVICE'
            """+(lock?" for update":""),(r,i)->new Context(r.getObject(1,UUID.class),r.getObject(2,UUID.class),
                r.getObject(3,UUID.class),r.getString(4),r.getString(5)),id).stream().findFirst().orElseThrow(AppointmentService::missing);
    }
    private static ApiException missing(){
        return new ApiException(ErrorCode.RESOURCE_NOT_FOUND,HttpStatus.NOT_FOUND,"Không tìm thấy lịch hẹn.");
    }
    private boolean buyer(Context c){
        if(c.buyer.equals(actors.currentActor().userId()))return true;
        access.requireLocation(c.merchant,c.location,MerchantCapability.PROCESS_ORDERS);
        return false;
    }
    public Optional<Booking> get(UUID order) {
        buyer(context(order,false));
        return load(order);
    }
    private Optional<Booking> load(UUID id) {
        return db.query(SELECT+" where a.order_id=?",AppointmentService::row,id).stream().findFirst();
    }
    public List<Booking> list(UUID merchant,UUID loc,LocalDate day,int days) {
        access.requireLocation(merchant,loc,MerchantCapability.VIEW_ORDERS);
        var zone=calendar.branch(loc).zone();
        var from=day.atStartOfDay(zone);
        return db.query(SELECT+" where o.merchant_location_id=? and a.starts_at>=? and a.starts_at<? order by a.starts_at,o.order_code",
                AppointmentService::row,loc,from.toOffsetDateTime(),from.plusDays(days==7?7:1).toOffsetDateTime());
    }
    public List<Employee> staff(UUID merchant,UUID loc){
        access.requireLocation(merchant,loc,MerchantCapability.PROCESS_ORDERS);
        return db.query("""
            select u.id,u.display_name from users u join merchant_memberships m on m.user_id=u.id
            where m.merchant_profile_id=? and m.membership_status='ACTIVE' and u.account_status='ACTIVE'
              and u.deleted_at is null and (m.role in ('OWNER','MANAGER') or exists
                (select 1 from merchant_member_locations l where l.membership_id=m.id and l.merchant_location_id=?))
            order by u.display_name,u.id
            """,(r,i)->new Employee(r.getObject(1,UUID.class),r.getString(2)),merchant,loc);
    }

    // Person locks also cover bookings made at different branches. Always take them in UUID order.
    private void checkPeople(UUID order,UUID customer,UUID staff,Instant start,Instant end){
        if(customer.equals(staff))throw conflict("Khách đặt lịch không thể tự nhận việc.");
        var people=new TreeSet<UUID>();
        people.add(customer);
        if(staff!=null)people.add(staff);
        for(UUID id:people)db.query("select pg_advisory_xact_lock(hashtextextended(?, 47))",r->{},id.toString());
        for(UUID id:people){
            boolean overlap=Boolean.TRUE.equals(db.queryForObject("""
                select exists(select 1 from service_appointments a join orders o on o.id=a.order_id
                  where a.order_id<>? and (o.buyer_user_id=? or a.staff_id=?)
                    and a.starts_at<? and a.ends_at>? and
                """+ServiceCalendar.ACTIVE+")",Boolean.class,order,id,id,Timestamp.from(end),Timestamp.from(start)));
            if(overlap)throw conflict(id.equals(customer)?"Khách đã có lịch trong thời gian này.":"Nhân viên đã có lịch trùng giờ.");
        }
    }

    @Transactional(propagation=org.springframework.transaction.annotation.Propagation.MANDATORY)
    public void reserve(UUID order,Instant start) {
        em.flush();
        Context c=context(order,true);
        calendar.lock(c.location);
        if(start==null&&calendar.branch(c.location).version()==0)return;
        var slot=calendar.requireSlot(c.location,start);
        checkPeople(order,c.buyer,null,start,slot.end());
        db.update("insert into service_appointments(order_id,starts_at,ends_at) values(?,?,?)",
                order,Timestamp.from(start),Timestamp.from(slot.end()));
    }

    @Transactional
    public Booking change(UUID order,Change request){
        var c=context(order,true);
        String role=buyer(c)?"BUYER":"SELLER";
        if(!Set.of("PENDING_CONFIRMATION","CONFIRMED").contains(c.status))throw conflict("Trạng thái đơn không cho phép sửa lịch.");
        calendar.lock(c.location);
        var b=load(order).orElseThrow(AppointmentService::missing);
        if(b.version!=request.version)throw conflict("Lịch vừa thay đổi. Vui lòng tải lại.");
        if(request.action==null)throw conflict("Thiếu thao tác.");
        switch(request.action){
            case "ASSIGN" -> {
                if(!role.equals("SELLER"))throw missing();
                if(request.staffId!=null&&staff(c.merchant,c.location).stream().noneMatch(s->s.id.equals(request.staffId)))
                    throw conflict("Nhân viên không thuộc chi nhánh này.");
                checkPeople(order,c.buyer,request.staffId,b.start,b.end);
                db.update("update service_appointments set staff_id=?,version=version+1 where order_id=?",request.staffId,order);
            }
            case "PROPOSE" -> {
                var slot=calendar.requireSlot(c.location,request.start);
                if(slot.start().equals(b.start))throw conflict("Chọn giờ khác lịch hiện tại.");
                checkPeople(order,c.buyer,b.staffId,slot.start(),slot.end());
                if(role.equals("BUYER")&&c.status.equals("PENDING_CONFIRMATION"))move(order,slot);
                else {
                    if(b.proposed!=null)throw conflict("Hãy xử lý đề xuất đang chờ trước.");
                    db.update("update service_appointments set proposed_at=?,proposed_by=?,version=version+1 where order_id=?",
                            Timestamp.from(slot.start()),role,order);
                }
            }
            case "ACCEPT" -> {
                if(b.proposed==null||role.equals(b.proposedBy))throw conflict("Chỉ bên nhận đề xuất được đồng ý.");
                var slot=calendar.requireSlot(c.location,b.proposed);
                checkPeople(order,c.buyer,b.staffId,slot.start(),slot.end());
                move(order,slot);
            }
            case "DECLINE" -> {
                if(b.proposed==null)throw conflict("Không có đề xuất đang chờ.");
                db.update("update service_appointments set proposed_at=null, proposed_by=null,version=version+1 where order_id=?",order);
            }
            default -> throw conflict("Thao tác lịch không hợp lệ.");
        }
        var next=load(order).orElseThrow(AppointmentService::missing);
        if(!request.action.equals("ASSIGN"))notifyParties(c,next,next.proposed==null?"Cập nhật lịch dịch vụ":"Đề xuất đổi lịch dịch vụ");
        return next;
    }
    private void move(UUID id,ServiceCalendar.Slot slot){
        db.update("""
            update service_appointments set starts_at=?,ends_at=?,proposed_at=null,proposed_by=null,
            reminded_at=null,version=version+1 where order_id=?
            """,Timestamp.from(slot.start()),Timestamp.from(slot.end()),id);
    }

    private void notifyParties(Context c,Booking b,String title){
        var users=new HashSet<>(recipients.processorsForLocation(c.merchant,c.location));
        users.add(c.buyer);
        var time=DateTimeFormatter.ofPattern("HH:mm dd/MM/yyyy").withZone(ZoneId.of("Asia/Ho_Chi_Minh"));
        String body=c.code+" · "+time.format(b.start)+(b.proposed==null?"":" · Đề xuất "+time.format(b.proposed));
        for(UUID id:users)notifications.createFromOutbox(null,id,NotificationType.ORDER_FULFILLMENT_UPDATED,
                title,body,"ORDER",b.orderId,Map.of("orderId",b.orderId,"appointment",true,"seller",!id.equals(c.buyer),
                        "start",b.start.toString(),"proposed",b.proposed==null?"":b.proposed.toString(),
                        "reminder",title.equals("Sắp đến giờ hẹn dịch vụ")));
    }

    @Scheduled(fixedDelay=60000,initialDelay=15000)
    @Transactional
    public void remind(){
        Instant now=clock.now();
        var ids=db.query("""
            select o.id from orders o join service_appointments a on a.order_id=o.id
            where o.status='CONFIRMED' and a.reminded_at is null and a.starts_at>? and a.starts_at<=?
            order by a.starts_at limit 100 for update of o skip locked
            """,(r,i)->r.getObject(1,UUID.class),Timestamp.from(now),Timestamp.from(now.plusSeconds(3600)));
        for(UUID id:ids){
            if(db.update("update service_appointments set reminded_at=? where order_id=? and reminded_at is null",Timestamp.from(now),id)==1)
                notifyParties(context(id,false),load(id).orElseThrow(),"Sắp đến giờ hẹn dịch vụ");
        }
    }
}
