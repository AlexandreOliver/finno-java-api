package api.financas.persistence;

import api.financas.entity.PlannedItemEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface PlannedItemRepository extends JpaRepository<PlannedItemEntity, UUID> {

  /** Os planejados do usuário, com conta e categoria, em ordem de data e descrição. */
  @Query("""
      select item from PlannedItemEntity item
      join fetch item.account
      join fetch item.category
      where item.owner.id = :ownerId
      order by item.startsOn, item.description
      """)
  List<PlannedItemEntity> findAllOwned(@Param("ownerId") UUID ownerId);

  @Query("""
      select item from PlannedItemEntity item
      join fetch item.account
      join fetch item.category
      where item.id = :id and item.owner.id = :ownerId
      """)
  Optional<PlannedItemEntity> findOwned(@Param("id") UUID id, @Param("ownerId") UUID ownerId);

  boolean existsByAccount_Id(UUID accountId);

  boolean existsByCategory_Id(UUID categoryId);
}
