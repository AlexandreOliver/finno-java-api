package api.financas.persistence;

import api.financas.entity.GoalEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface GoalRepository extends JpaRepository<GoalEntity, UUID> {

  /** Todas as metas do usuário, de qualquer vigência, com a categoria. */
  @Query("""
      select goal from GoalEntity goal
      left join fetch goal.category
      where goal.owner.id = :ownerId
      order by goal.kind desc, goal.period, goal.startsOn, goal.createdAt
      """)
  List<GoalEntity> findAllOwned(@Param("ownerId") UUID ownerId);

  @Query("""
      select goal from GoalEntity goal
      left join fetch goal.category
      where goal.id = :id and goal.owner.id = :ownerId
      """)
  Optional<GoalEntity> findOwned(@Param("id") UUID id, @Param("ownerId") UUID ownerId);

  boolean existsByCategory_Id(UUID categoryId);
}
