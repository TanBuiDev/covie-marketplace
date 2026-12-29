package vn.covie.needs.application;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import vn.covie.auth.security.CurrentActorProvider;
import vn.covie.needs.api.dto.NeedCursorPage;
import vn.covie.needs.api.dto.NeedDetailResponse;
import vn.covie.needs.api.dto.NeedSummaryResponse;
import vn.covie.needs.model.NeedRequestEntity;
import vn.covie.needs.model.NeedStatus;
import vn.covie.needs.persistence.NeedRequestRepository;
import vn.covie.needs.persistence.NeedPostData;
import vn.covie.shared.time.AppClock;
import vn.covie.shared.web.ApiException;
import vn.covie.shared.web.ErrorCode;

@Service
public class NeedReadService {
    private static final int MAX_LIMIT = 100;
    private final CurrentActorProvider actors;
    private final NeedRequestRepository needs;
    private final NeedPostData posts;
    private final AppClock clock;
    private final NeedTimestampCursorCodec cursors;

    public NeedReadService(CurrentActorProvider actors, NeedRequestRepository needs, NeedPostData posts,
            AppClock clock, com.fasterxml.jackson.databind.ObjectMapper mapper) {
        this.actors = actors; this.needs = needs; this.posts = posts; this.clock = clock;
        this.cursors = new NeedTimestampCursorCodec(mapper);
    }

    public NeedCursorPage list(NeedStatus requestedStatus, Integer requestedLimit, String cursor) {
        UUID buyerId = actors.currentActor().userId();
        int limit = requestedLimit == null ? 20 : Math.min(Math.max(requestedLimit, 1), MAX_LIMIT);
        NeedTimestampCursor position = cursors.decode(cursor);
        List<NeedSummaryResponse> result = new ArrayList<>(posts.recent(buyerId, requestedStatus, clock.now(),
                position == null ? null : position.createdAt(), position == null ? null : position.id(), limit+1));
        boolean hasMore = result.size() > limit;
        if (hasMore) result.removeLast();
        String next = hasMore ? cursors.encode(new NeedTimestampCursor(result.getLast().createdAt(), result.getLast().id())) : null;
        return new NeedCursorPage(List.copyOf(result), hasMore, next);
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public NeedDetailResponse detail(UUID needId) {
        UUID buyerId = actors.currentActor().userId();
        NeedRequestEntity need = needs.findByIdAndBuyerUserId(needId, buyerId)
                .orElseThrow(() -> new ApiException(ErrorCode.RESOURCE_NOT_FOUND, HttpStatus.NOT_FOUND, "Resource not found."));
        var facts=posts.facts(needId);
        return NeedCommandService.detail(need, clock.now(), facts.quotes(), facts.images(), facts.areaLabel(), posts.relatedOrders(buyerId,needId));
    }

}
