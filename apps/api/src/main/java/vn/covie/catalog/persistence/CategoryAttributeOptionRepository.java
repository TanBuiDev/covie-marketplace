package vn.covie.catalog.persistence;
import java.util.*;
import org.springframework.data.jpa.repository.JpaRepository;
import vn.covie.catalog.model.CategoryAttributeOptionEntity;
public interface CategoryAttributeOptionRepository extends JpaRepository<CategoryAttributeOptionEntity,UUID> {
    List<CategoryAttributeOptionEntity> findAllByCategoryAttributeIdInOrderBySortOrderAscOptionValueAscIdAsc(Collection<UUID> attributeIds);
    List<CategoryAttributeOptionEntity> findAllByCategoryAttributeIdOrderBySortOrderAscOptionValueAscIdAsc(UUID categoryAttributeId);
    boolean existsByCategoryAttributeIdAndOptionValue(UUID categoryAttributeId, String optionValue);
    void deleteAllByCategoryAttributeId(UUID categoryAttributeId);
    void deleteAllByCategoryAttributeIdIn(Collection<UUID> categoryAttributeIds);
}
