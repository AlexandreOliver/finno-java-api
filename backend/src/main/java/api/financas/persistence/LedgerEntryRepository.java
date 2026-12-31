package api.financas.persistence;

import api.financas.entity.LedgerEntryEntity;
import api.financas.persistence.summary.AccountMonthTotal;
import api.financas.persistence.summary.SummaryProjections.AccountChangeTotal;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

/**
 * Linhas do livro-razão (ADR 0020). Tudo que é por conta sai daqui: o saldo de uma conta muda
 * exatamente pela soma das suas linhas, sejam de receitas, despesas ou transferências.
 */
public interface LedgerEntryRepository extends JpaRepository<LedgerEntryEntity, UUID> {

  boolean existsByAccount_Id(UUID accountId);

  /**
   * Soma, por conta, das linhas de meses futuros: parcelas já lançadas que ainda não entraram no
   * saldo (ADR 0025). O mês de cada linha é o do fuso de quem lançou a movimentação. Contas sem
   * parcelas futuras não aparecem.
   */
  @Query(value = """
      select e.account_id as accountId, sum(e.amount) as totalCents
      from ledger_entries e
      join movements m on m.id = e.movement_id
      where m.owner_id = :ownerId
        and e.occurred_at >= date_trunc('month', now() at time zone m.time_zone) + interval '1 month'
      group by e.account_id
      """, nativeQuery = true)
  List<AccountUpcomingTotal> sumUpcomingByAccount(@Param("ownerId") UUID ownerId);

  /** Linha de {@link #sumUpcomingByAccount}. */
  interface AccountUpcomingTotal {
    UUID getAccountId();

    Long getTotalCents();
  }

  /** Linhas de uma conta com a movimentação e a categoria, da mais antiga para a mais nova. */
  @Query("""
      select entry from LedgerEntryEntity entry
      join fetch entry.movement movement
      left join fetch movement.category
      where entry.account.id = :accountId
      order by entry.occurredAt, movement.id
      """)
  List<LedgerEntryEntity> findAllByAccountWithMovement(@Param("accountId") UUID accountId);

  /** Mudança de saldo de cada conta no período e a parte que veio de transferências; contas sem linhas não aparecem. */
  @Query("""
      select new api.financas.persistence.summary.SummaryProjections$AccountChangeTotal(
          entry.account.id,
          sum(entry.amount),
          sum(case when movement.kind = api.financas.enums.MovementKind.TRANSFERENCIA and entry.amount > 0
                   then entry.amount else 0 end),
          sum(case when movement.kind = api.financas.enums.MovementKind.TRANSFERENCIA and entry.amount < 0
                   then -entry.amount else 0 end))
      from LedgerEntryEntity entry
      join entry.movement movement
      where movement.owner.id = :ownerId
        and entry.occurredAt >= :fromAt
        and entry.occurredAt < :toExclusive
      group by entry.account.id
      """)
  List<AccountChangeTotal> sumChangesByAccount(
      @Param("ownerId") UUID ownerId,
      @Param("fromAt") LocalDateTime fromAt,
      @Param("toExclusive") LocalDateTime toExclusive
  );

  /**
   * Somas de cada conta em cada mês a partir de {@code fromAt}, pela data local de cada linha,
   * separadas em receitas, despesas (sem o reembolsado, ADR 0042) e transferências. Só pares de conta e mês com linhas aparecem.
   */
  @Query("""
      select new api.financas.persistence.summary.AccountMonthTotal(
          entry.account.id,
          extract(year from entry.occurredAt),
          extract(month from entry.occurredAt),
          sum(entry.amount),
          sum(case when movement.kind = api.financas.enums.MovementKind.ENTRADA then entry.amount else 0 end),
          sum(case when movement.kind = api.financas.enums.MovementKind.SAIDA then -entry.amount - entry.refunded else 0 end),
          sum(case when movement.kind = api.financas.enums.MovementKind.TRANSFERENCIA and entry.amount > 0
                   then entry.amount else 0 end),
          sum(case when movement.kind = api.financas.enums.MovementKind.TRANSFERENCIA and entry.amount < 0
                   then -entry.amount else 0 end))
      from LedgerEntryEntity entry
      join entry.movement movement
      where movement.owner.id = :ownerId
        and entry.occurredAt >= :fromAt
      group by entry.account.id, extract(year from entry.occurredAt), extract(month from entry.occurredAt)
      """)
  List<AccountMonthTotal> sumByAccountAndMonthSince(
      @Param("ownerId") UUID ownerId,
      @Param("fromAt") LocalDateTime fromAt
  );

  /**
   * Somas de cada categoria em cada mês entre as datas, pela data local de cada linha, só das
   * movimentações do tipo indicado (receita ou despesa). Cada parcela conta no mês dela; as
   * despesas vêm negativas e incluem as recargas (ADR 0043). Só pares de categoria e mês com linhas aparecem (ADR 0031).
   */
  @Query("""
      select new api.financas.persistence.summary.SummaryProjections$CategoryMonthTotal(
          category.id,
          category.label,
          extract(year from entry.occurredAt),
          extract(month from entry.occurredAt),
          sum(entry.amount + entry.refunded))
      from LedgerEntryEntity entry
      join entry.movement movement
      join movement.category category
      where movement.owner.id = :ownerId
        and entry.account.wealthTreatment <> api.financas.enums.WealthTreatment.OUTSIDE
        and (movement.kind = :kind
          or (:kind = api.financas.enums.MovementKind.SAIDA and movement.kind = api.financas.enums.MovementKind.TRANSFERENCIA))
        and entry.occurredAt >= :fromAt
        and entry.occurredAt < :toAt
      group by category.id, category.label, extract(year from entry.occurredAt), extract(month from entry.occurredAt)
      having sum(entry.amount + entry.refunded) <> 0
      """)
  List<api.financas.persistence.summary.SummaryProjections.CategoryMonthTotal> sumByCategoryAndMonth(
      @Param("ownerId") UUID ownerId,
      @Param("kind") api.financas.enums.MovementKind kind,
      @Param("fromAt") LocalDateTime fromAt,
      @Param("toAt") LocalDateTime toAt
  );

  /** Linhas do usuário entre as datas, para a análise financeira (ADR 0028). */
  @Query("""
      select new api.financas.persistence.summary.AnalysisEntry(
          entry.occurredAt,
          entry.amount,
          entry.refunded,
          entry.account.id,
          movement.kind,
          category.id,
          (select count(other) from LedgerEntryEntity other where other.movement = movement),
          (select count(occurrence) from PlannedOccurrenceEntity occurrence
           where occurrence.movement = movement
             and occurrence.plannedItem.frequency <> api.financas.enums.PlannedFrequency.ONCE)
      )
      from LedgerEntryEntity entry
      join entry.movement movement
      left join movement.category category
      where movement.owner.id = :ownerId
        and entry.occurredAt >= :fromAt
        and entry.occurredAt < :toAt
      """)
  List<api.financas.persistence.summary.AnalysisEntry> findForAnalysis(
      @Param("ownerId") UUID ownerId,
      @Param("fromAt") LocalDateTime fromAt,
      @Param("toAt") LocalDateTime toAt
  );

  /**
   * Receitas e despesas entre as datas, linha a linha, para o calendário (ADR 0036): cada parcela na
   * data dela, com o total de parcelas da compra e se o lançamento veio de um planejado. O reembolsado já vem
   * descontado, e o que foi reembolsado por inteiro não aparece (ADR 0042). As recargas aparecem uma vez, pela
   * linha de origem (ADR 0043).
   */
  @Query("""
      select new api.financas.persistence.summary.CalendarEntry(
          entry.occurredAt,
          movement.occurredAt,
          entry.amount + entry.refunded,
          movement.kind,
          movement.description,
          category.label,
          entry.account.id,
          (select count(other) from LedgerEntryEntity other where other.movement = movement),
          (select count(occurrence) from PlannedOccurrenceEntity occurrence where occurrence.movement = movement)
      )
      from LedgerEntryEntity entry
      join entry.movement movement
      join movement.category category
      where movement.owner.id = :ownerId
        and (movement.kind in (api.financas.enums.MovementKind.ENTRADA, api.financas.enums.MovementKind.SAIDA)
          or (movement.kind = api.financas.enums.MovementKind.TRANSFERENCIA and entry.amount < 0))
        and entry.amount + entry.refunded <> 0
        and entry.occurredAt >= :fromAt
        and entry.occurredAt < :toAt
      order by entry.occurredAt, movement.createdAt
      """)
  List<api.financas.persistence.summary.CalendarEntry> findForCalendar(
      @Param("ownerId") UUID ownerId,
      @Param("fromAt") LocalDateTime fromAt,
      @Param("toAt") LocalDateTime toAt
  );

  /**
   * Saldo das transferências que entraram nas contas indicadas (menos as que saíram) entre as datas:
   * o que foi guardado na reserva de emergência (ADR 0030). Transferências entre duas contas da
   * reserva se anulam.
   */
  @Query("""
      select coalesce(sum(entry.amount), 0) from LedgerEntryEntity entry
      where entry.account.owner.id = :ownerId and entry.account.id in :accountIds
        and entry.movement.kind = api.financas.enums.MovementKind.TRANSFERENCIA
        and entry.occurredAt >= :fromAt and entry.occurredAt < :toAt
      """)
  long sumTransfersInAccounts(
      @Param("ownerId") UUID ownerId,
      @Param("accountIds") java.util.Collection<UUID> accountIds,
      @Param("fromAt") LocalDateTime fromAt,
      @Param("toAt") LocalDateTime toAt
  );

  /** Soma das linhas das contas indicadas a partir de uma data (a reserva de emergência, ADR 0030). */
  @Query("""
      select coalesce(sum(entry.amount), 0) from LedgerEntryEntity entry
      where entry.account.owner.id = :ownerId and entry.account.id in :accountIds and entry.occurredAt >= :fromAt
      """)
  long sumFromInAccounts(
      @Param("ownerId") UUID ownerId,
      @Param("accountIds") java.util.Collection<UUID> accountIds,
      @Param("fromAt") LocalDateTime fromAt
  );

  /**
   * Receitas lançadas nas contas indicadas entre as datas, por categoria: as que ficam fora da base da
   * poupança, porque já caíram na reserva ou num investimento (ADR 0037).
   */
  @Query("""
      select new api.financas.persistence.summary.SummaryProjections$CategoryTotal(
          category.id, category.label, sum(entry.amount))
      from LedgerEntryEntity entry
      join entry.movement movement
      join movement.category category
      where entry.account.owner.id = :ownerId and entry.account.id in :accountIds
        and movement.kind = api.financas.enums.MovementKind.ENTRADA
        and entry.occurredAt >= :fromAt and entry.occurredAt < :toAt
      group by category.id, category.label
      """)
  List<api.financas.persistence.summary.SummaryProjections.CategoryTotal> sumRevenueInAccounts(
      @Param("ownerId") UUID ownerId,
      @Param("accountIds") java.util.Collection<UUID> accountIds,
      @Param("fromAt") LocalDateTime fromAt,
      @Param("toAt") LocalDateTime toAt
  );
}
