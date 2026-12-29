package vn.covie.needs.persistence;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import vn.covie.needs.model.NeedRequestEntity;

public interface NeedRequestRepository extends JpaRepository<NeedRequestEntity, UUID>, JpaSpecificationExecutor<NeedRequestEntity> {
    @Query(value = "select * from need_requests where id = :id for update", nativeQuery = true)
    Optional<NeedRequestEntity> lockById(@Param("id") UUID id);

    Optional<NeedRequestEntity> findByIdAndBuyerUserId(UUID id, UUID buyerUserId);

    @Query(value = "select * from need_requests where id = :id and buyer_user_id = :buyerUserId for update", nativeQuery = true)
    Optional<NeedRequestEntity> lockByIdAndBuyerUserId(
            @Param("id") UUID id,
            @Param("buyerUserId") UUID buyerUserId);

    boolean existsByIdAndBuyerUserId(UUID id, UUID buyerUserId);

    List<NeedRequestEntity> findByBuyerUserIdOrderByCreatedAtDescIdDesc(UUID buyerUserId);

    @Query(value = """
            select *
            from need_requests
            where request_status = 'ACTIVE'
              and expires_at <= :now
            order by expires_at asc, id asc
            for update skip locked
            limit :limit
            """, nativeQuery = true)
    List<NeedRequestEntity> claimExpiredBatch(
            @Param("now") Instant now,
            @Param("limit") int limit);

    @Query("""
            select n from NeedRequestEntity n
            where (:status is null or n.requestStatus = :status)
              and (:needType is null or n.needType = :needType)
              and (:categoryId is null or n.categoryId = :categoryId)
              and (:locationAreaId is null or n.locationAreaId = :locationAreaId)
              and (:buyerUserId is null or n.buyerUserId = :buyerUserId)
              and (:createdFrom is null or n.createdAt >= :createdFrom)
              and (:createdTo is null or n.createdAt <= :createdTo)
              and (cast(:query as string) is null
                   or lower(n.title) like concat('%', lower(cast(:query as string)), '%')
                   or lower(n.queryText) like concat('%', lower(cast(:query as string)), '%'))
            """)
    org.springframework.data.domain.Page<NeedRequestEntity> searchAdmin(
            @Param("status") vn.covie.needs.model.NeedStatus status,
            @Param("needType") vn.covie.needs.model.NeedType needType,
            @Param("categoryId") UUID categoryId,
            @Param("locationAreaId") UUID locationAreaId,
            @Param("buyerUserId") UUID buyerUserId,
            @Param("createdFrom") Instant createdFrom,
            @Param("createdTo") Instant createdTo,
            @Param("query") String query,
            org.springframework.data.domain.Pageable pageable);
}
