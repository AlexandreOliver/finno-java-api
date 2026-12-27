package api.financas.persistence;

import api.financas.entity.CategoryEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.Set;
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

  /** As categorias que o usuário marcou como essenciais (ADR 0040). */
  @Query(value = "select category_id from essential_categories where owner_id = :ownerId", nativeQuery = true)
  Set<UUID> findEssentialIds(@Param("ownerId") UUID ownerId);

  /** Marca a categoria como essencial; repetir não muda nada. */
  @Modifying
  @Query(value = """
      insert into essential_categories (owner_id, category_id) values (:ownerId, :categoryId)
      on conflict do nothing
      """, nativeQuery = true)
  void markEssential(@Param("ownerId") UUID ownerId, @Param("categoryId") UUID categoryId);

  @Modifying
  @Query(value = "delete from essential_categories where owner_id = :ownerId and category_id = :categoryId", nativeQuery = true)
  void unmarkEssential(@Param("ownerId") UUID ownerId, @Param("categoryId") UUID categoryId);
}
