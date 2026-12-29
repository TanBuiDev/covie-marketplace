package vn.covie.checkout.application;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Duration;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.UUID;
import org.springframework.dao.DataAccessException;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.DefaultRedisScript;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import vn.covie.auth.security.CurrentActorProvider;
import vn.covie.checkout.api.CheckoutDraftController.Draft;
import vn.covie.checkout.api.CheckoutDraftController.Group;
import vn.covie.checkout.api.CheckoutDraftController.Snapshot;
import vn.covie.shared.web.ApiException;
import vn.covie.shared.web.ErrorCode;

/** Short-lived, buyer-owned resume state. Only this typed DTO is serialized to Redis. */
@Service
public class CheckoutDraftService {
    static final Duration TTL = Duration.ofHours(12);
    static final int MAX_ACTIVE_DRAFTS = 12;
    // Compare exact old JSON atomically; random revisions prevent ABA after eviction/expiry.
    private static final DefaultRedisScript<Long> REPLACE = new DefaultRedisScript<>("""
            local current = redis.call('GET', KEYS[1]) or ''
            if current ~= ARGV[1] then return 0 end
            local now = tonumber(redis.call('TIME')[1])
            redis.call('ZREMRANGEBYSCORE', KEYS[2], '-inf', now)
            if not redis.call('ZSCORE', KEYS[2], KEYS[1]) and redis.call('ZCARD', KEYS[2]) >= tonumber(ARGV[4]) then
                return -1
            end
            redis.call('SET', KEYS[1], ARGV[2], 'EX', ARGV[3])
            redis.call('ZADD', KEYS[2], now + tonumber(ARGV[3]), KEYS[1])
            redis.call('EXPIRE', KEYS[2], ARGV[3])
            return 1
            """, Long.class);
    private static final DefaultRedisScript<Long> REMOVE = new DefaultRedisScript<>("""
            local current = redis.call('GET', KEYS[1]) or ''
            if current ~= ARGV[1] then return 0 end
            redis.call('DEL', KEYS[1])
            redis.call('ZREM', KEYS[2], KEYS[1])
            return 1
            """, Long.class);
    private final CurrentActorProvider actors;
    private final StringRedisTemplate redis;
    private final ObjectMapper mapper;

    public CheckoutDraftService(CurrentActorProvider actors, StringRedisTemplate redis, ObjectMapper mapper) {
        this.actors = actors;
        this.redis = redis;
        this.mapper = mapper;
    }

    public Snapshot get(UUID owner, UUID id) {
        return decode(read(key(owner, id)));
    }

    public Snapshot save(UUID owner, UUID id, UUID revision, Draft draft) {
        String key = key(owner, id);
        Draft safe = validate(draft);
        String previous = read(key);
        checkRevision(revision, decode(previous));
        Snapshot updated = new Snapshot(UUID.randomUUID(), safe);
        try {
            Long result = redis.execute(REPLACE, List.of(key, index(owner)), previous,
                    mapper.writeValueAsString(updated), Long.toString(TTL.toSeconds()), Integer.toString(MAX_ACTIVE_DRAFTS));
            if (Long.valueOf(-1L).equals(result))
                throw new ApiException(ErrorCode.RATE_LIMIT_EXCEEDED, HttpStatus.TOO_MANY_REQUESTS, "Too many active checkout drafts.");
            if (!Long.valueOf(1L).equals(result)) throw conflict();
            return updated;
        } catch (DataAccessException | JsonProcessingException ex) {
            throw unavailable();
        }
    }

    public void delete(UUID owner, UUID id, UUID revision) {
        String key = key(owner, id);
        String previous = read(key);
        checkRevision(revision, decode(previous));
        try {
            if (!Long.valueOf(1L).equals(redis.execute(REMOVE, List.of(key, index(owner)), previous))) throw conflict();
        } catch (DataAccessException ex) {
            throw unavailable();
        }
    }

    private String key(UUID expectedOwner, UUID id) {
        UUID actor = actors.currentActor().userId();
        // A stale browser request after switching accounts must not put old notes in a new buyer's draft.
        if (!actor.equals(expectedOwner)) throw new ApiException(ErrorCode.ACCESS_DENIED, HttpStatus.FORBIDDEN, "Buyer changed.");
        return prefix(actor) + ":" + id;
    }

    // Hash tag keeps the owner index/record in the same slot if Redis is clustered.
    private String prefix(UUID owner) { return "covie:checkout-draft:v1:{" + owner + "}"; }
    private String index(UUID owner) { return prefix(owner) + ":active"; }

    private String read(String key) {
        try {
            String current = redis.opsForValue().get(key);
            return current == null ? "" : current;
        } catch (DataAccessException ex) {
            throw unavailable();
        }
    }

    private Snapshot decode(String raw) {
        if (raw.isEmpty()) return new Snapshot(null, null);
        try {
            return mapper.readValue(raw, Snapshot.class);
        } catch (JsonProcessingException ex) {
            // No raw draft, note, or exception payload in logs/responses.
            throw unavailable();
        }
    }

    private void checkRevision(UUID revision, Snapshot current) {
        if (!java.util.Objects.equals(revision, current.revision())) throw conflict();
    }

    private Draft validate(Draft draft) {
        if (draft == null || draft.groups() == null || draft.groups().size() > 20
                || (draft.need() != null && !draft.groups().isEmpty())) throw invalid();
        var ids = new HashSet<UUID>();
        var lineIds = new HashSet<UUID>();
        var safeGroups = new ArrayList<Group>();
        int totalLines = 0;
        for (var group : draft.groups()) {
            if (group == null || group.cartId() == null || !ids.add(group.cartId())
                    || group.cartItemIds() == null || group.cartItemIds().isEmpty()
                    || group.cartItemIds().size() > 100
                    || (group.buyerNote() != null && group.buyerNote().length() > 500)
                    || (group.voucherCode() != null && group.voucherCode().length() > 100)) throw invalid();
            for (UUID line : group.cartItemIds()) if (line == null || !lineIds.add(line)) throw invalid();
            totalLines += group.cartItemIds().size();
            if (totalLines > 200) throw invalid();
            safeGroups.add(group);
        }
        return new Draft(draft.addressId(), List.copyOf(safeGroups), draft.need());
    }

    private static ApiException invalid() {
        return new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.UNPROCESSABLE_ENTITY, "Invalid checkout draft.");
    }
    private static ApiException conflict() {
        return new ApiException(ErrorCode.RESOURCE_VERSION_CONFLICT, HttpStatus.CONFLICT, "Checkout draft changed or expired.");
    }
    private static ApiException unavailable() {
        return new ApiException(ErrorCode.CHECKOUT_SESSION_INVALID, HttpStatus.SERVICE_UNAVAILABLE, "Checkout draft is temporarily unavailable.");
    }
}
