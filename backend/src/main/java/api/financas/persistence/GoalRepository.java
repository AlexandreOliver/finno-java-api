package api.financas.persistence;

import api.financas.entity.GoalEntity;
import api.financas.enums.GoalPeriod;
import api.financas.enums.TransactionType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface GoalRepository extends JpaRepository<GoalEntity, UUID> {

  /** As metas do usuário, com a categoria: gastos antes de receitas, mensais antes de anuais. */
  @Query("""
      select goal from GoalEntity goal
      left join fetch goal.category
      where goal.owner.id = :ownerId
      order by goal.kind desc, goal.period, goal.createdAt
      """)
  List<GoalEntity> findAllOwned(@Param("ownerId") UUID ownerId);

  @Query("""
      select goal from GoalEntity goal
      left join fetch goal.category
      where goal.id = :id and goal.owner.id = :ownerId
      """)
  Optional<GoalEntity> findOwned(@Param("id") UUID id, @Param("ownerId") UUID ownerId);

  /** Se já existe outra meta com o mesmo tipo, período e categoria (nula quando do total). */
  @Query("""
      select count(goal) > 0 from GoalEntity goal
      where goal.owner.id = :ownerId
        and goal.kind = :kind
        and goal.period = :period
        and ((:categoryId is null and goal.category is null) or goal.category.id = :categoryId)
        and (:exceptId is null or goal.id <> :exceptId)
      """)
  boolean existsSame(
      @Param("ownerId") UUID ownerId,
      @Param("kind") TransactionType kind,
      @Param("period") GoalPeriod period,
      @Param("categoryId") UUID categoryId,
      @Param("exceptId") UUID exceptId
  );

  boolean existsByCategory_Id(UUID categoryId);
}
