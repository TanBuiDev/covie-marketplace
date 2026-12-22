package vn.covie.promotions.api;

import java.util.UUID;
import org.springframework.web.bind.annotation.*;
import vn.covie.promotions.application.DealService;

@RestController
@RequestMapping("/api/v1")
public class DealController {
    private final DealService deals;
    public DealController(DealService deals){this.deals=deals;}

    @GetMapping("/catalog/deals")
    public DealService.Feed offers(@RequestParam(required=false) UUID merchantId,
            @RequestParam(required=false) UUID locationId){
        return locationId==null?deals.feed(merchantId):deals.forLocation(locationId);
    }

    @GetMapping("/merchants/{merchantId}/deals")
    public DealService.Dashboard campaigns(@PathVariable UUID merchantId){return deals.dashboard(merchantId);}

    @PostMapping("/merchants/{merchantId}/deals")
    public UUID launchDeal(@PathVariable UUID merchantId,@RequestBody DealService.Launch body){
        return deals.launch(merchantId,body);
    }

    @PostMapping("/merchants/{merchantId}/deals/{id}/stop")
    public void stopDeal(@PathVariable UUID merchantId,@PathVariable UUID id){deals.stop(merchantId,id);}
}
