package api.financas.persistence;

import api.financas.entity.TransactionEntity;
import api.financas.enums.TransactionType;
import api.financas.persistence.summary.SummaryProjections.AccountTotal;
import api.financas.persistence.summary.SummaryProjections.CategoryTotal;
import api.financas.persistence.summary.SummaryProjections.MonthNet;
import api.financas.persistence.summary.SummaryProjections.TypeTotal;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface TransactionRepository extends JpaRepository<TransactionEntity, UUID>, TransactionRepositoryCustom {
  /** Soma das receitas e das despesas do período, uma linha por tipo presente. */
  @Query("""
      select new api.financas.persistence.summary.SummaryProjections$TypeTotal(transaction.type, sum(transaction.amount))
      from TransactionEntity transaction
      where transaction.account.owner.id = :ownerId
        and transaction.paidAt >= :fromAt
        and transaction.paidAt < :toExclusive
      group by transaction.type
      """)
  List<TypeTotal> sumByType(
      @Param("ownerId") UUID ownerId,
      @Param("fromAt") LocalDateTime fromAt,
      @Param("toExclusive") LocalDateTime toExclusive
  );

  /** Soma por categoria das movimentações de um tipo no período, da maior para a menor. */
  @Query("""
      select new api.financas.persistence.summary.SummaryProjections$CategoryTotal(
          category.id, category.label, sum(transaction.amount))
      from TransactionEntity transaction
      join transaction.category category
      where transaction.account.owner.id = :ownerId
        and transaction.type = :type
        and transaction.paidAt >= :fromAt
        and transaction.paidAt < :toExclusive
      group by category.id, category.label
      order by sum(transaction.amount) desc, category.label
      """)
  List<CategoryTotal> sumByCategory(
      @Param("ownerId") UUID ownerId,
      @Param("type") TransactionType type,
      @Param("fromAt") LocalDateTime fromAt,
      @Param("toExclusive") LocalDateTime toExclusive
  );

  /** Receitas menos despesas de cada conta no período; contas sem movimentação não aparecem. */
  @Query("""
      select new api.financas.persistence.summary.SummaryProjections$AccountTotal(
          transaction.account.id,
          sum(case when transaction.type = api.financas.enums.TransactionType.ENTRADA
                   then transaction.amount else -transaction.amount end))
      from TransactionEntity transaction
      where transaction.account.owner.id = :ownerId
        and transaction.paidAt >= :fromAt
        and transaction.paidAt < :toExclusive
      group by transaction.account.id
      """)
  List<AccountTotal> sumNetByAccount(
      @Param("ownerId") UUID ownerId,
      @Param("fromAt") LocalDateTime fromAt,
      @Param("toExclusive") LocalDateTime toExclusive
  );

  /**
   * Receitas menos despesas de cada mês a partir de {@code fromAt}, pela data local de cada movimentação.
   * Só meses com movimentação aparecem.
   */
  @Query("""
      select new api.financas.persistence.summary.SummaryProjections$MonthNet(
          extract(year from transaction.paidAt),
          extract(month from transaction.paidAt),
          sum(case when transaction.type = api.financas.enums.TransactionType.ENTRADA
                   then transaction.amount else -transaction.amount end))
      from TransactionEntity transaction
      where transaction.account.owner.id = :ownerId
        and transaction.paidAt >= :fromAt
      group by extract(year from transaction.paidAt), extract(month from transaction.paidAt)
      """)
  List<MonthNet> sumNetByMonthSince(
      @Param("ownerId") UUID ownerId,
      @Param("fromAt") LocalDateTime fromAt
  );

  boolean existsByCategory_Id(UUID categoryId);

  boolean existsByAccount_Id(UUID accountId);

  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("""
      select transaction from TransactionEntity transaction
      where transaction.id = :transactionId and transaction.account.owner.id = :ownerId
      """)
  Optional<TransactionEntity> findOwnedByIdForUpdate(
      @Param("transactionId") UUID transactionId,
      @Param("ownerId") UUID ownerId
  );
}
