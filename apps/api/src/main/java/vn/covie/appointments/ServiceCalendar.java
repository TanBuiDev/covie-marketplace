package vn.covie.appointments;

import java.time.*;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.covie.catalog.application.PublicMerchantViewService;
import vn.covie.merchants.api.dto.*;
import vn.covie.merchants.application.MerchantHoursService;
import vn.covie.merchants.model.OperationType;
import vn.covie.merchants.security.*;
import vn.covie.shared.time.AppClock;
import vn.covie.shared.web.*;

@Service
public class ServiceCalendar {
    private final JdbcTemplate db;
    private final MerchantAccessPolicy access;
    private final MerchantHoursService hours;
    private final PublicMerchantViewService merchants;
    private final AppClock clock;

    public ServiceCalendar(JdbcTemplate db, MerchantAccessPolicy access, MerchantHoursService hours,
            PublicMerchantViewService merchants, AppClock clock) {
        this.db=db; this.access=access; this.hours=hours; this.merchants=merchants; this.clock=clock;
    }

    public record Rules(int minutes, int capacity, long version, List<DayScheduleRequest> days) {}
    public record Slot(Instant start, Instant end, int remaining) {}
    public record Availability(String timezone, int minutes, int capacity, boolean configured, List<Slot> slots) {}
    record Branch(UUID merchant, ZoneId zone, int minutes, int capacity, long version) {}
    record Interval(LocalTime from, LocalTime to) {}
    record Occupancy(Instant start, Instant end) {}
    static final String ACTIVE = " o.status in ('PENDING_CONFIRMATION','CONFIRMED','CANCELLATION_REQUESTED') ";
    static ApiException conflict(String message) {
        return new ApiException(ErrorCode.CHECKOUT_CHANGED,HttpStatus.CONFLICT,message);
    }

    Branch branch(UUID id) {
        return db.query("""
            select l.merchant_profile_id,l.timezone,coalesce(r.slot_minutes,60),coalesce(r.capacity,1),coalesce(r.version,0)
            from merchant_locations l left join service_booking_rules r on r.location_id=l.id
            where l.id=? and l.deleted_at is null and l.location_status='ACTIVE' and l.service_enabled
            """,(r,i)->new Branch(r.getObject(1,UUID.class),ZoneId.of(r.getString(2)),r.getInt(3),r.getInt(4),r.getLong(5)),id)
            .stream().findFirst().orElseThrow(()->conflict("Chi nhánh chưa nhận dịch vụ."));
    }

    // Serialize bookings, schedule changes and assignments on the same branch.
    void lock(UUID id) {
        db.queryForObject("select id from merchant_locations where id=? for no key update",UUID.class,id);
    }

    public Rules rules(UUID merchant, UUID location) {
        access.requireLocation(merchant,location,MerchantCapability.VIEW_ORDERS);
        var b=branch(location);
        return new Rules(b.minutes,b.capacity,b.version,hours.get(merchant,location).days().stream()
                .filter(d->d.operationType()==OperationType.SHOP).toList());
    }

    @Transactional
    public Rules save(UUID merchant, UUID location, Rules next) {
        access.requireLocation(merchant,location,MerchantCapability.MANAGE_HOURS_CONTACTS);
        lock(location);
        if(branch(location).version!=next.version) throw conflict("Lịch đã thay đổi. Vui lòng tải lại.");
        if(next.minutes<15||next.minutes>480||next.capacity<1||next.capacity>100||next.days==null
                ||next.days.size()!=7||next.days.stream().anyMatch(d->d==null||d.operationType()!=OperationType.SHOP))
            throw conflict("Kiểm tra đủ bảy ngày, thời lượng và số khách.");
        var days=new ArrayList<>(next.days);
        hours.get(merchant,location).days().stream().filter(d->d.operationType()!=OperationType.SHOP).forEach(days::add);
        hours.replace(merchant,location,new ReplaceLocationHoursRequest(days));
        db.update("""
            insert into service_booking_rules(location_id,slot_minutes,capacity) values (?,?,?)
            on conflict(location_id) do update set slot_minutes=excluded.slot_minutes, capacity=excluded.capacity,
              version=service_booking_rules.version+1
            """,location,next.minutes,next.capacity);
        return rules(merchant,location);
    }

    public Availability availability(UUID id, LocalDate date) {
        var b=branch(id);
        merchants.requireVisible(b.merchant);
        var today=clock.now().atZone(b.zone).toLocalDate();
        if(date.isBefore(today)||date.isAfter(today.plusDays(90))) throw conflict("Chọn ngày trong 90 ngày tới.");
        var windows=db.query("""
            with exceptions as (
              select open_time,close_time,is_closed from merchant_location_hour_exceptions
              where merchant_location_id=? and operation_type='SHOP' and local_date=?
            )
            select open_time,close_time from exceptions where not is_closed and not exists(select 1 from exceptions where is_closed)
            union all
            select open_time,close_time from merchant_location_hours where merchant_location_id=? and day_of_week=?
              and operation_type='SHOP' and not is_closed and not exists(select 1 from exceptions)
            order by 1
            """,(r,i)->new Interval(r.getObject(1,LocalTime.class),r.getObject(2,LocalTime.class)),id,date,id,date.getDayOfWeek().getValue());
        var occupied=db.query("""
            select a.starts_at,a.ends_at from service_appointments a join orders o on o.id=a.order_id
            where o.merchant_location_id=? and a.starts_at<? and a.ends_at>? and
            """+ACTIVE,(r,i)->new Occupancy(r.getTimestamp(1).toInstant(),r.getTimestamp(2).toInstant()),
                id,date.plusDays(1).atStartOfDay(b.zone).toOffsetDateTime(),date.atStartOfDay(b.zone).toOffsetDateTime());
        var result=new ArrayList<Slot>();
        for(var window:windows) {
            var end=date.atTime(window.to).atZone(b.zone);
            for(var t=date.atTime(window.from).atZone(b.zone);!t.plusMinutes(b.minutes).isAfter(end);t=t.plusMinutes(b.minutes)) {
                Instant start=t.toInstant(), stop=t.plusMinutes(b.minutes).toInstant();
                if(!start.isAfter(clock.now())) continue;
                long taken=occupied.stream().filter(a->a.start.isBefore(stop)&&a.end.isAfter(start)).count();
                result.add(new Slot(start,stop,Math.max(0,b.capacity-(int)taken)));
            }
        }
        return new Availability(b.zone.toString(),b.minutes,b.capacity,b.version>0,result);
    }

    Slot requireSlot(UUID location, Instant start) {
        if(start==null)throw conflict("Vui lòng chọn giờ thực hiện dịch vụ.");
        LocalDate date=start.atZone(branch(location).zone).toLocalDate();
        return availability(location,date).slots.stream().filter(s->s.start.equals(start)&&s.remaining>0).findFirst()
                .orElseThrow(()->conflict("Khung giờ đã đầy hoặc ngoài giờ làm việc. Hãy chọn giờ khác."));
    }
}
