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

/**
 * Cabeçalhos do livro-razão (ADR 0020). Somas de receitas e despesas saem daqui, pelas linhas:
 * uma compra parcelada conta cada parcela no mês dela (ADR 0025), e a parte reembolsada não conta (ADR 0042).
 */
public interface MovementRepository extends JpaRepository<MovementEntity, UUID>, MovementSearch {

  /**
   * Soma das receitas e das despesas do período, pela data de cada linha, uma linha por tipo
   * presente. Das transferências, só entram as recargas, que têm categoria e são despesa; o que se lança numa
   * conta fora do patrimônio não conta (ADR 0043).
   */
  @Query("""
      select new api.financas.persistence.summary.SummaryProjections$KindTotal(movement.kind, sum(abs(entry.amount) - entry.refunded))
      from LedgerEntryEntity entry
      join entry.movement movement
      where movement.owner.id = :ownerId
        and entry.account.wealthTreatment <> api.financas.enums.WealthTreatment.OUTSIDE
        and (movement.kind in (api.financas.enums.MovementKind.ENTRADA, api.financas.enums.MovementKind.SAIDA)
          or (movement.kind = api.financas.enums.MovementKind.TRANSFERENCIA and movement.category is not null))
        and entry.occurredAt >= :fromAt
        and entry.occurredAt < :toExclusive
      group by movement.kind
      """)
  List<KindTotal> sumRevenueAndExpense(
      @Param("ownerId") UUID ownerId,
      @Param("fromAt") LocalDateTime fromAt,
      @Param("toExclusive") LocalDateTime toExclusive
  );

  /** Soma por categoria das receitas ou despesas do período, pela data de cada linha, da maior para a menor. As recargas contam nas despesas (ADR 0043). */
  @Query("""
      select new api.financas.persistence.summary.SummaryProjections$CategoryTotal(
          category.id, category.label, sum(abs(entry.amount) - entry.refunded))
      from LedgerEntryEntity entry
      join entry.movement movement
      join movement.category category
      where movement.owner.id = :ownerId
        and entry.account.wealthTreatment <> api.financas.enums.WealthTreatment.OUTSIDE
        and (movement.kind = :kind
          or (:kind = api.financas.enums.MovementKind.SAIDA and movement.kind = api.financas.enums.MovementKind.TRANSFERENCIA))
        and entry.occurredAt >= :fromAt
        and entry.occurredAt < :toExclusive
      group by category.id, category.label
      having sum(abs(entry.amount) - entry.refunded) > 0
      order by sum(abs(entry.amount) - entry.refunded) desc, category.label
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

  boolean existsByLoan_Id(UUID loanId);

  /** Os reembolsos de uma compra, do mais antigo para o mais recente (ADR 0042). */
  List<MovementEntity> findAllByRefundOf_IdOrderByOccurredAt(UUID purchaseId);

  /** A compra de um reembolso do usuário. */
  @Query("""
      select movement.refundOf.id from MovementEntity movement
      where movement.id = :refundId and movement.owner.id = :ownerId and movement.refundOf is not null
      """)
  Optional<UUID> findRefundedPurchaseId(@Param("refundId") UUID refundId, @Param("ownerId") UUID ownerId);

  /** Os empréstimos do usuário (ADR 0041): as transferências para a conta "A receber", dos mais recentes para os mais antigos. */
  @Query("""
      select distinct movement from MovementEntity movement
      join fetch movement.entries entry
      join fetch entry.account
      where movement.owner.id = :ownerId
        and movement.kind = api.financas.enums.MovementKind.TRANSFERENCIA
        and exists (
          select 1 from LedgerEntryEntity target
          where target.movement = movement and target.amount > 0
            and target.account.type = api.financas.enums.AccountType.RECEIVABLE)
      order by movement.occurredAt desc, movement.createdAt desc
      """)
  List<MovementEntity> findLoans(@Param("ownerId") UUID ownerId);

  /** As devoluções e baixas de todos os empréstimos do usuário, das mais antigas para as mais recentes. */
  @Query("""
      select distinct movement from MovementEntity movement
      join fetch movement.entries entry
      join fetch entry.account
      left join fetch movement.category
      where movement.owner.id = :ownerId and movement.loan is not null
      order by movement.occurredAt, movement.createdAt
      """)
  List<MovementEntity> findLoanSettlements(@Param("ownerId") UUID ownerId);

  /** Quanto de um empréstimo já voltou ou foi dado como perdido. */
  @Query("select coalesce(sum(movement.amount), 0) from MovementEntity movement where movement.loan.id = :loanId")
  long sumSettled(@Param("loanId") UUID loanId);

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

  /** O mesmo para várias, sempre na mesma ordem, para duas trocas simultâneas não se travarem. */
  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("""
      select movement from MovementEntity movement
      where movement.id in :movementIds
        and movement.owner.id = :ownerId
        and movement.kind in :kinds
      order by movement.id
      """)
  List<MovementEntity> findAllOwnedByIdForUpdate(
      @Param("movementIds") Collection<UUID> movementIds,
      @Param("ownerId") UUID ownerId,
      @Param("kinds") Collection<MovementKind> kinds
  );
}
