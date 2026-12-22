package vn.covie.appointments;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1")
public class AppointmentController {
    private static final String SELLER="/merchants/{merchant}/locations/{location}/appointments";
    private final ServiceCalendar calendar;
    private final AppointmentService bookings;

    public AppointmentController(ServiceCalendar calendar,AppointmentService bookings){
        this.calendar=calendar;
        this.bookings=bookings;
    }

    @GetMapping("/catalog/locations/{location}/slots")
    public ServiceCalendar.Availability slots(@PathVariable UUID location,@RequestParam LocalDate date){
        return calendar.availability(location,date);
    }

    @GetMapping(SELLER+"/rules")
    public ServiceCalendar.Rules rules(@PathVariable UUID merchant,@PathVariable UUID location){
        return calendar.rules(merchant,location);
    }

    @PutMapping(SELLER+"/rules")
    public ServiceCalendar.Rules saveRules(@PathVariable UUID merchant,@PathVariable UUID location,
            @RequestBody ServiceCalendar.Rules rules){
        return calendar.save(merchant,location,rules);
    }

    @GetMapping(SELLER+"/staff")
    public List<AppointmentService.Employee> employees(@PathVariable UUID merchant,@PathVariable UUID location){
        return bookings.staff(merchant,location);
    }

    @GetMapping(SELLER)
    public List<AppointmentService.Booking> calendar(@PathVariable UUID merchant,@PathVariable UUID location,
            @RequestParam LocalDate date,@RequestParam(defaultValue="1") int days){
        return bookings.list(merchant,location,date,days);
    }

    @GetMapping("/orders/{order}/appointment")
    public ResponseEntity<AppointmentService.Booking> appointment(@PathVariable UUID order){
        return bookings.get(order).map(ResponseEntity::ok).orElseGet(()->ResponseEntity.noContent().build());
    }

    @PatchMapping("/orders/{order}/appointment")
    public AppointmentService.Booking change(@PathVariable UUID order,@RequestBody AppointmentService.Change body){
        return bookings.change(order,body);
    }
}
