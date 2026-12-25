package api.financas.persistence;

import api.financas.entity.MovementEntity;
import api.financas.enums.MovementKind;
import api.financas.persistence.summary.SummaryProjections.CategoryTotal;
import api.financas.persistence.summary.SummaryProjections.KindTotal;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Cabeçalhos do livro-razão (ADR 0020). Somas de receitas e despesas saem daqui. */
public interface MovementRepository extends JpaRepository<MovementEntity, UUID>, MovementSearch {

  /** Soma das receitas e das despesas do período, uma linha por tipo presente. Transferências ficam de fora. */
  @Query("""
      select new api.financas.persistence.summary.SummaryProjections$KindTotal(movement.kind, sum(movement.amount))
      from MovementEntity movement
      where movement.owner.id = :ownerId
        and movement.kind in (api.financas.enums.MovementKind.ENTRADA, api.financas.enums.MovementKind.SAIDA)
        and movement.occurredAt >= :fromAt
        and movement.occurredAt < :toExclusive
      group by movement.kind
      """)
  List<KindTotal> sumRevenueAndExpense(
      @Param("ownerId") UUID ownerId,
      @Param("fromAt") LocalDateTime fromAt,
      @Param("toExclusive") LocalDateTime toExclusive
  );

  /** Soma por categoria das receitas ou despesas do período, da maior para a menor. */
  @Query("""
      select new api.financas.persistence.summary.SummaryProjections$CategoryTotal(
          category.id, category.label, sum(movement.amount))
      from MovementEntity movement
      join movement.category category
      where movement.owner.id = :ownerId
        and movement.kind = :kind
        and movement.occurredAt >= :fromAt
        and movement.occurredAt < :toExclusive
      group by category.id, category.label
      order by sum(movement.amount) desc, category.label
      """)
  List<CategoryTotal> sumByCategory(
      @Param("ownerId") UUID ownerId,
      @Param("kind") MovementKind kind,
      @Param("fromAt") LocalDateTime fromAt,
      @Param("toExclusive") LocalDateTime toExclusive
  );

  /** Transferências do período com as duas linhas e as contas, mais recentes primeiro. */
  @Query("""
      select movement from MovementEntity movement
      join fetch movement.entries entry
      join fetch entry.account
      where movement.owner.id = :ownerId
        and movement.kind = api.financas.enums.MovementKind.TRANSFERENCIA
        and movement.occurredAt >= :fromAt
        and movement.occurredAt < :toExclusive
      order by movement.occurredAt desc, movement.createdAt desc
      """)
  List<MovementEntity> findTransfers(
      @Param("ownerId") UUID ownerId,
      @Param("fromAt") LocalDateTime fromAt,
      @Param("toExclusive") LocalDateTime toExclusive
  );

  boolean existsByCategory_Id(UUID categoryId);

  /** Trava uma movimentação do usuário, se for de um dos tipos aceitos; de outro tipo, não encontra. */
  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("""
      select movement from MovementEntity movement
      where movement.id = :movementId
        and movement.owner.id = :ownerId
        and movement.kind in :kinds
      """)
  Optional<MovementEntity> findOwnedByIdForUpdate(
      @Param("movementId") UUID movementId,
      @Param("ownerId") UUID ownerId,
      @Param("kinds") Collection<MovementKind> kinds
  );
}
