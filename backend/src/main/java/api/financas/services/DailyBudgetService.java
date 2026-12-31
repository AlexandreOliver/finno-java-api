package api.financas.services;

import api.financas.dtos.response.DailyBudgetResponse;
import api.financas.dtos.response.DailyBudgetResponse.Day;
import api.financas.dtos.response.DailyBudgetResponse.Entry;
import api.financas.entity.AccountEntity;
import api.financas.entity.UserEntity;
import api.financas.enums.CalendarEntryKind;
import api.financas.enums.MoneyBucket;
import api.financas.enums.MovementKind;
import api.financas.enums.TransactionType;
import api.financas.persistence.AccountRepository;
import api.financas.persistence.LedgerEntryRepository;
import api.financas.persistence.summary.CalendarEntry;
import api.financas.services.GoalService.SavingsTarget;
import api.financas.services.PlannedItemService.PendingAmount;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.YearMonth;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import java.util.stream.IntStream;

/**
 * O calendário de limite diário (ADR 0036): receitas menos a meta de poupança, menos as contas
 * planejadas e as parcelas, divididas pelos dias do mês. O que sobra ou falta num dia muda o limite
 * dos seguintes.
 */
@Service
@RequiredArgsConstructor
public class DailyBudgetService {
  private final LedgerEntryRepository ledgerEntryRepository;
  private final PlannedItemService plannedItemService;
  private final GoalService goalService;
  private final AccountRepository accountRepository;

  @Transactional(readOnly = true)
  public DailyBudgetResponse monthly(UserEntity owner, YearMonth month, String timeZone) {
    LocalDate today = LocalDate.now(OccurrenceTime.zone(timeZone));
    // Valida o mês, antes das consultas.
    Optional<SavingsTarget> savings = goalService.savingsTarget(owner, month, timeZone);
    int length = month.lengthOfMonth();
    int elapsed = (int) Math.clamp(ChronoUnit.DAYS.between(month.atDay(1), today) + 1, 0, length);

    // O que entra ou sai da reserva e dos investimentos aparece no dia, mas não muda o limite (ADR 0037).
    Set<UUID> outside = accountRepository.findAllByOwner_IdOrderByCreatedAtAsc(owner.getId()).stream()
        .filter(account -> account.bucket() != MoneyBucket.AVAILABLE)
        .map(AccountEntity::getId)
        .collect(Collectors.toSet());

    List<List<Entry>> entries = IntStream.range(0, length).mapToObj(day -> (List<Entry>) new ArrayList<Entry>()).toList();
    for (CalendarEntry row : ledgerEntryRepository.findForCalendar(
        owner.getId(), month.atDay(1).atStartOfDay(), month.plusMonths(1).atDay(1).atStartOfDay())) {
      entries.get(row.occurredAt().getDayOfMonth() - 1).add(toEntry(row, outside.contains(row.accountId())));
    }
    for (PendingAmount pending : plannedItemService.pendingAmounts(owner, month.atDay(1), month.atEndOfMonth(), timeZone)) {
      entries.get(pending.date().getDayOfMonth() - 1).add(new Entry(
          pendingKind(pending.type(), outside.contains(pending.accountId())),
          pending.description(), pending.categoryLabel(), pending.amountCents(), true,
          pending.installment(), pending.installments()));
    }

    long[] spent = entries.stream().mapToLong(day -> sum(day, CalendarEntryKind.DAILY)).toArray();
    long[] committed = entries.stream().mapToLong(day -> sum(day, CalendarEntryKind.COMMITTED)).toArray();
    long income = entries.stream().mapToLong(day -> sum(day, CalendarEntryKind.INCOME)).sum();
    long committedTotal = Arrays.stream(committed).sum();
    long spentTotal = Arrays.stream(spent).sum();
    long target = savings.map(SavingsTarget::amountCents).orElse(0L);
    long free = income - target - committedTotal;
    long[] limits = DailyLimits.of(free, spent, elapsed);

    List<Day> days = IntStream.range(0, length)
        .mapToObj(day -> new Day(month.atDay(day + 1), limits[day], spent[day], committed[day], entries.get(day)))
        .toList();
    return new DailyBudgetResponse(
        month.toString(),
        today,
        income,
        savings.isPresent(),
        target,
        savings.map(SavingsTarget::percent).orElse(null),
        committedTotal,
        free,
        Math.max(0, free) / length,
        income / length,
        elapsed == 0 ? null : spentTotal / elapsed,
        elapsed == 0 ? null : income - committedTotal - spentTotal * length / elapsed,
        days
    );
  }

  private static CalendarEntryKind pendingKind(TransactionType type, boolean outside) {
    if (outside) {
      return type == TransactionType.ENTRADA ? CalendarEntryKind.OUTSIDE_INCOME : CalendarEntryKind.OUTSIDE_EXPENSE;
    }
    return type == TransactionType.ENTRADA ? CalendarEntryKind.INCOME : CalendarEntryKind.COMMITTED;
  }

  private static Entry toEntry(CalendarEntry row, boolean outside) {
    // Uma recarga tem duas linhas, mas não é parcelada (ADR 0043).
    boolean topUp = row.kind() == MovementKind.TRANSFERENCIA;
    int installments = topUp ? 1 : row.installments().intValue();
    String description = row.description() == null ? "Recarga" : row.description();
    CalendarEntryKind kind;
    if (outside) {
      kind = row.kind() == MovementKind.ENTRADA ? CalendarEntryKind.OUTSIDE_INCOME : CalendarEntryKind.OUTSIDE_EXPENSE;
    } else if (row.kind() == MovementKind.ENTRADA) {
      kind = CalendarEntryKind.INCOME;
    } else {
      kind = installments > 1 || row.planned() > 0 ? CalendarEntryKind.COMMITTED : CalendarEntryKind.DAILY;
    }
    // A parcela k fica k meses depois da compra (ADR 0025).
    int installment = installments == 1 ? 1
        : (int) ChronoUnit.MONTHS.between(YearMonth.from(row.purchasedAt()), YearMonth.from(row.occurredAt())) + 1;
    return new Entry(kind, description, row.categoryLabel(), Math.abs(row.amount()), false, installment, installments);
  }

  private static long sum(List<Entry> entries, CalendarEntryKind kind) {
    return entries.stream().filter(entry -> entry.kind() == kind).mapToLong(Entry::amountCents).sum();
  }
}
