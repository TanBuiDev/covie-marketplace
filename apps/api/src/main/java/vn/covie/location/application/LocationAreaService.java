package vn.covie.location.application;

import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.covie.location.api.dto.LocationAreaResponse;
import vn.covie.location.model.LocationAreaStatus;
import vn.covie.location.persistence.LocationAreaRepository;

@Service
public class LocationAreaService {
    private final LocationAreaRepository areas;

    public LocationAreaService(LocationAreaRepository areas) {
        this.areas = areas;
    }

    @Transactional(readOnly = true)
    public List<LocationAreaResponse> activeAreas(UUID parentId) {
        if (parentId == null) {
            return areas.findAllByParentIdIsNullAndStatusOrderBySortOrderAscNameAsc(LocationAreaStatus.ACTIVE).stream()
                    .map(LocationAreaResponse::from)
                    .toList();
        }
        return areas.findAllByParentIdAndStatusOrderBySortOrderAscNameAsc(parentId, LocationAreaStatus.ACTIVE).stream()
                .map(LocationAreaResponse::from)
                .toList();
    }

    /** Flat roots, then active immediate children grouped by root, as the storefront used to fetch. */
    @Transactional(readOnly = true)
    public List<LocationAreaResponse> browse() {
        var rows=areas.findAllByStatusOrderBySortOrderAscNameAsc(LocationAreaStatus.ACTIVE);
        var roots=rows.stream().filter(a->a.getParentId()==null).toList();
        var children=rows.stream().filter(a->a.getParentId()!=null)
                .collect(java.util.stream.Collectors.groupingBy(vn.covie.location.model.LocationAreaEntity::getParentId));
        var result=new java.util.ArrayList<LocationAreaResponse>();
        roots.forEach(r->result.add(LocationAreaResponse.from(r)));
        roots.forEach(r->children.getOrDefault(r.getId(),List.of()).forEach(c->result.add(LocationAreaResponse.from(c))));
        return List.copyOf(result);
    }
}
