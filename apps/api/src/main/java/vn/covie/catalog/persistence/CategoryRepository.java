package vn.covie.catalog.persistence;
import java.util.*;
import org.springframework.data.jpa.repository.JpaRepository;
import vn.covie.catalog.model.*;
public interface CategoryRepository extends JpaRepository<CategoryEntity, UUID> {
    List<CategoryEntity> findAllByParentIdIsNullAndStatusAndCatalogTypeInAndDeletedAtIsNullOrderBySortOrderAscNameAscIdAsc(CategoryStatus status, Collection<CategoryCatalogType> types);
    List<CategoryEntity> findAllByParentIdAndStatusAndCatalogTypeInAndDeletedAtIsNullOrderBySortOrderAscNameAscIdAsc(UUID parentId, CategoryStatus status, Collection<CategoryCatalogType> types);
    List<CategoryEntity> findAllByStatusAndCatalogTypeInAndDeletedAtIsNullOrderBySortOrderAscNameAscIdAsc(CategoryStatus status, Collection<CategoryCatalogType> types);
    Optional<CategoryEntity> findByIdAndStatusAndDeletedAtIsNull(UUID id, CategoryStatus status);
    Optional<CategoryEntity> findByIdAndDeletedAtIsNull(UUID id);
    List<CategoryEntity> findAllByDeletedAtIsNullOrderBySortOrderAscNameAscIdAsc();
    boolean existsByParentIdAndDeletedAtIsNull(UUID parentId);
    boolean existsByParentIdAndSlugAndDeletedAtIsNull(UUID parentId, String slug);
    boolean existsByParentIdIsNullAndSlugAndDeletedAtIsNull(String slug);
}
