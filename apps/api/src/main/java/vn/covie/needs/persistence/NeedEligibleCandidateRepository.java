package vn.covie.needs.persistence;

import java.util.List;
import java.util.UUID;
import vn.covie.catalog.model.ListingKind;
import vn.covie.needs.model.NeedType;

public interface NeedEligibleCandidateRepository {
    List<NeedEligibleCandidateRow> findCandidates(UUID merchantId, UUID locationId,
            NeedType needType, ListingKind kind, NeedEligibleCandidateKey after, int limit);
}
