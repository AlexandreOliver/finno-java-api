package api.financas.services;

import api.financas.dtos.response.AccountBalanceHistoryResponse;
import api.financas.dtos.response.BalanceHistoryResponse;
import api.financas.dtos.response.MonthlySummaryResponse;
import api.financas.dtos.response.MonthlySummaryResponse.AccountChange;
import api.financas.dtos.response.MonthlySummaryResponse.CategoryAmount;
import api.financas.dtos.response.MonthlySummaryResponse.MonthTotals;
import api.financas.entity.AccountEntity;
import api.financas.entity.UserEntity;
import api.financas.enums.MoneyBucket;
import api.financas.enums.MovementKind;
import api.financas.persistence.AccountRepository;
import api.financas.persistence.LedgerEntryRepository;
import api.financas.persistence.MovementRepository;
import api.financas.persistence.summary.AccountMonthTotal;
import api.financas.persistence.summary.SummaryProjections.AccountChangeTotal;
import api.financas.persistence.summary.SummaryProjections.KindTotal;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * Resumos do painel, calculados com somas agrupadas sobre o livro-razão, sem tabela de totais
 * (ADR 0013 e 0020). Receitas e despesas saem dos cabeçalhos; tudo que é por conta sai das linhas.
 * Meses são do calendário local de cada lançamento (ADR 0011).
 */
@Service
@RequiredArgsConstructor
public class SummaryService {
  static final int MIN_YEAR = OccurrenceTime.EARLIEST.getYear();
  static final int MAX_YEAR = OccurrenceTime.LATEST.getYear() - 1;

  private final AccountRepository accountRepository;
  private final MovementRepository movementRepository;
  private final LedgerEntryRepository ledgerEntryRepository;

  @Transactional(readOnly = true)
  public MonthlySummaryResponse monthly(UserEntity owner, YearMonth month) {
    if (month == null) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Informe o mês, como 2026-12.");
    }
    requireYearInRange(month.getYear());
    UUID ownerId = owner.getId();
    LocalDateTime fromAt = startOf(month);
    LocalDateTime toExclusive = startOf(month.plusMonths(1));

    Map<UUID, AccountChangeTotal> changes = ledgerEntryRepository.sumChangesByAccount(ownerId, fromAt, toExclusive)
        .stream()
        .collect(Collectors.toMap(AccountChangeTotal::accountId, row -> row));

    // O saldo de hoje não conta parcelas de meses futuros (ADR 0025).
    Map<UUID, Long> upcoming = ledgerEntryRepository.sumUpcomingByAccount(ownerId)
        .stream()
        .collect(Collectors.toMap(
            LedgerEntryRepository.AccountUpcomingTotal::getAccountId,
            LedgerEntryRepository.AccountUpcomingTotal::getTotalCents
        ));
    List<AccountChange> accounts = accountRepository.findAllByOwner_IdOrderByCreatedAtAsc(ownerId)
        .stream()
        .map(account -> {
          AccountChangeTotal change = changes.get(account.getId());
          return new AccountChange(
              account.getId(),
              account.getLabel(),
              account.getType(),
              account.getInstitutionName(),
              (int) (account.getBalance() - upcoming.getOrDefault(account.getId(), 0L)),
              change == null ? 0 : change.netCents(),
              change == null ? 0 : change.transfersInCents(),
              change == null ? 0 : change.transfersOutCents()
          );
        })
        .toList();

    List<CategoryAmount> expensesByCategory = movementRepository
        .sumByCategory(ownerId, MovementKind.SAIDA, fromAt, toExclusive)
        .stream()
        .map(row -> new CategoryAmount(row.categoryId(), row.categoryLabel(), row.totalCents()))
        .toList();

    return new MonthlySummaryResponse(
        totals(ownerId, month),
        totals(ownerId, month.minusMonths(1)),
        expensesByCategory,
        accounts
    );
  }

  /**
   * Saldo total no fim de cada mês do ano, com a divisão em disponível, reserva, investido e a receber
   * (ADRs 0037 e 0041): a soma, por mês, dos saldos de {@link #accountBalanceHistory}, sem as contas fora do
   * patrimônio (ADR 0043). As duas linhas de uma
   * transferência se anulam no total (ADR 0007), mas mudam a divisão quando as contas são de partes
   * diferentes.
   *
   * @param timeZone fuso IANA de quem consulta, para saber qual é o mês corrente
   */
  @Transactional(readOnly = true)
  public BalanceHistoryResponse balanceHistory(UserEntity owner, Integer year, String timeZone) {
    YearMonth lastMonth = lastMonthOf(year, timeZone);
    if (lastMonth == null) {
      return new BalanceHistoryResponse(year, List.of());
    }
    List<AccountEntity> accounts = accountRepository.findAllByOwner_IdOrderByCreatedAtAsc(owner.getId());
    Map<UUID, Map<YearMonth, AccountMonthTotal>> totals = monthTotals(owner, year);
    long[][] sums = new long[lastMonth.getMonthValue()][MoneyBucket.values().length];
    for (AccountEntity account : accounts) {
      List<AccountBalanceHistoryResponse.Point> points =
          accountHistory(account, totals.getOrDefault(account.getId(), Map.of()), year, lastMonth).points();
      for (int index = 0; index < points.size(); index++) {
        sums[index][account.bucket().ordinal()] += points.get(index).balanceCents();
      }
    }
    List<BalanceHistoryResponse.Point> points = new ArrayList<>();
    for (int index = 0; index < sums.length; index++) {
      long available = sums[index][MoneyBucket.AVAILABLE.ordinal()];
      long reserve = sums[index][MoneyBucket.RESERVE.ordinal()];
      long invested = sums[index][MoneyBucket.INVESTED.ordinal()];
      long receivable = sums[index][MoneyBucket.RECEIVABLE.ordinal()];
      points.add(new BalanceHistoryResponse.Point(
          YearMonth.of(year, index + 1).toString(), available + reserve + invested + receivable, available, reserve, invested, receivable));
    }
    return new BalanceHistoryResponse(year, points);
  }

  /**
   * Saldo de cada conta no fim de cada mês do ano, com as receitas, despesas e transferências do
   * mês (ADR 0021). Calculado de trás para frente a partir do saldo
   * atual de cada conta, numa só consulta agrupada por conta e mês. Meses que terminam antes da
   * abertura não contam o saldo inicial (ADR 0014), então a soma das contas em cada mês é o saldo
   * total do mesmo mês.
   *
   * @param timeZone fuso IANA de quem consulta, para saber qual é o mês corrente
   */
  @Transactional(readOnly = true)
  public AccountBalanceHistoryResponse accountBalanceHistory(UserEntity owner, Integer year, String timeZone) {
    YearMonth lastMonth = lastMonthOf(year, timeZone);
    if (lastMonth == null) {
      return new AccountBalanceHistoryResponse(year, List.of());
    }
    Map<UUID, Map<YearMonth, AccountMonthTotal>> totals = monthTotals(owner, year);

    List<AccountBalanceHistoryResponse.AccountHistory> accounts = accountRepository
        .findAllByOwner_IdOrderByCreatedAtAsc(owner.getId())
        .stream()
        .map(account -> accountHistory(account, totals.getOrDefault(account.getId(), Map.of()), year, lastMonth))
        .toList();
    return new AccountBalanceHistoryResponse(year, accounts);
  }

  /** O último mês do ano já iniciado no fuso informado; nulo num ano futuro. */
  private static YearMonth lastMonthOf(Integer year, String timeZone) {
    if (year == null) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Informe o ano, como 2026.");
    }
    requireYearInRange(year);
    ZoneId zone = OccurrenceTime.zone(timeZone);
    YearMonth currentMonth = YearMonth.from(LocalDate.now(zone));
    if (year > currentMonth.getYear()) {
      return null;
    }
    return year < currentMonth.getYear() ? YearMonth.of(year, 12) : currentMonth;
  }

  /** As somas de cada conta em cada mês, desde janeiro do ano. */
  private Map<UUID, Map<YearMonth, AccountMonthTotal>> monthTotals(UserEntity owner, int year) {
    return ledgerEntryRepository
        .sumByAccountAndMonthSince(owner.getId(), startOf(YearMonth.of(year, 1)))
        .stream()
        .collect(Collectors.groupingBy(
            AccountMonthTotal::accountId,
            Collectors.toMap(row -> YearMonth.of(row.year(), row.month()), row -> row)
        ));
  }

  private static AccountBalanceHistoryResponse.AccountHistory accountHistory(
      AccountEntity account,
      Map<YearMonth, AccountMonthTotal> byMonth,
      int year,
      YearMonth lastMonth
  ) {
    long changedAfterLastMonth = byMonth.entrySet().stream()
        .filter(entry -> entry.getKey().isAfter(lastMonth))
        .mapToLong(entry -> entry.getValue().netCents())
        .sum();
    long balance = account.getBalance() - changedAfterLastMonth;

    List<AccountBalanceHistoryResponse.Point> points = new ArrayList<>();
    for (YearMonth month = lastMonth; month.getYear() == year; month = month.minusMonths(1)) {
      long openingNotYet = account.getOpenedOn().isAfter(month.atEndOfMonth()) ? account.getOpeningBalance() : 0;
      AccountMonthTotal total = byMonth.get(month);
      points.add(new AccountBalanceHistoryResponse.Point(
          month.toString(),
          balance - openingNotYet,
          total == null ? 0 : total.netCents(),
          total == null ? 0 : total.revenueCents(),
          total == null ? 0 : total.expenseCents(),
          total == null ? 0 : total.transfersInCents(),
          total == null ? 0 : total.transfersOutCents()
      ));
      balance -= total == null ? 0 : total.netCents();
    }
    Collections.reverse(points);
    return new AccountBalanceHistoryResponse.AccountHistory(
        account.getId(),
        account.getLabel(),
        account.getType(),
        account.getInstitutionName(),
        account.getOpenedOn(),
        points
    );
  }

  private MonthTotals totals(UUID ownerId, YearMonth month) {
    long revenue = 0;
    long expense = 0;
    if (month.getYear() >= MIN_YEAR) {
      for (KindTotal row : movementRepository.sumRevenueAndExpense(ownerId, startOf(month), startOf(month.plusMonths(1)))) {
        if (row.kind() == MovementKind.ENTRADA) {
          revenue = row.totalCents();
        } else {
          // Despesas comuns e recargas (ADR 0043).
          expense += row.totalCents();
        }
      }
    }
    return new MonthTotals(month.toString(), revenue, expense, revenue - expense);
  }

  private static LocalDateTime startOf(YearMonth month) {
    return month.atDay(1).atStartOfDay();
  }

  private static void requireYearInRange(int year) {
    if (year < MIN_YEAR || year > MAX_YEAR) {
      throw new ResponseStatusException(
          HttpStatus.BAD_REQUEST,
          "Informe um ano entre " + MIN_YEAR + " e " + MAX_YEAR + "."
      );
    }
  }
}
