package api.financas.persistence;

import api.financas.entity.CategoryEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface CategoryRepository extends JpaRepository<CategoryEntity, UUID> {
  /** Categorias do sistema e as do usuário. */
  @Query("""
      select category from CategoryEntity category
      where category.owner is null or category.owner.id = :ownerId
      order by category.appliesTo, lower(category.label)
      """)
  List<CategoryEntity> findAllVisibleTo(@Param("ownerId") UUID ownerId);

  @Query("""
      select category from CategoryEntity category
      where category.id = :categoryId and (category.owner is null or category.owner.id = :ownerId)
      """)
  Optional<CategoryEntity> findVisibleById(
      @Param("categoryId") UUID categoryId,
      @Param("ownerId") UUID ownerId
  );

  /** Verifica o nome entre as categorias do sistema e as do usuário, sem diferenciar maiúsculas. */
  @Query("""
      select count(category) > 0 from CategoryEntity category
      where (category.owner is null or category.owner.id = :ownerId)
        and lower(category.label) = lower(:label)
      """)
  boolean existsVisibleWithLabel(@Param("ownerId") UUID ownerId, @Param("label") String label);

  @Query("select category from CategoryEntity category where category.owner is null and category.label = :label")
  Optional<CategoryEntity> findSystemByLabel(@Param("label") String label);
}
