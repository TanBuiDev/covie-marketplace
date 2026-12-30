package vn.covie.settings.persistence;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.domain.Page; import org.springframework.data.domain.Pageable;
import vn.covie.settings.model.SystemSettingHistoryEntity;

public interface SystemSettingHistoryRepository extends JpaRepository<SystemSettingHistoryEntity, UUID> {
    interface AuditReason {
        String getVersion();
        String getReason();
    }
    @org.springframework.data.jpa.repository.Query(value = """
        select after_snapshot->>'version' as version, after_snapshot->>'reason' as reason
        from audit_logs where entity_id=:settingId and entity_type='SYSTEM_SETTING'
          and action='SYSTEM_SETTING_CHANGED' and after_snapshot->>'version' in (:versions)
        """, nativeQuery=true)
    List<AuditReason> reasonsForVersions(UUID settingId, List<String> versions);

    List<SystemSettingHistoryEntity> findAllBySettingIdOrderByChangedAtDescIdDesc(UUID settingId);
    Page<SystemSettingHistoryEntity> findAllBySettingIdOrderByChangedAtDescIdDesc(UUID settingId, Pageable pageable);
}
