package api.financas.services;

import api.financas.dtos.response.BalanceHistoryResponse;
import api.financas.dtos.response.MonthlySummaryResponse;
import api.financas.dtos.response.MonthlySummaryResponse.AccountChange;
import api.financas.dtos.response.MonthlySummaryResponse.CategoryAmount;
import api.financas.dtos.response.MonthlySummaryResponse.MonthTotals;
import api.financas.entity.AccountEntity;
import api.financas.entity.UserEntity;
import api.financas.enums.TransactionType;
import api.financas.persistence.AccountRepository;
import api.financas.persistence.TransactionRepository;
import api.financas.persistence.TransferRepository;
import api.financas.persistence.summary.SummaryProjections.AccountTotal;
import api.financas.persistence.summary.SummaryProjections.MonthNet;
import api.financas.persistence.summary.SummaryProjections.TypeTotal;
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
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * Resumos do painel, calculados com somas agrupadas sobre as movimentações e transferências,
 * sem tabela de totais (ADR 0013). Meses são do calendário local de cada lançamento (ADR 0011).
 */
@Service
@RequiredArgsConstructor
public class SummaryService {
  static final int MIN_YEAR = OccurrenceTime.EARLIEST.getYear();
  static final int MAX_YEAR = OccurrenceTime.LATEST.getYear() - 1;

  private final AccountRepository accountRepository;
  private final TransactionRepository transactionRepository;
  private final TransferRepository transferRepository;

  @Transactional(readOnly = true)
  public MonthlySummaryResponse monthly(UserEntity owner, YearMonth month) {
    if (month == null) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Informe o mês, como 2026-12.");
    }
    requireYearInRange(month.getYear());
    UUID ownerId = owner.getId();
    LocalDateTime fromAt = startOf(month);
    LocalDateTime toExclusive = startOf(month.plusMonths(1));

    Map<UUID, Long> transactionNet = byAccount(transactionRepository.sumNetByAccount(ownerId, fromAt, toExclusive));
    Map<UUID, Long> transfersIn = byAccount(transferRepository.sumIncomingByAccount(ownerId, fromAt, toExclusive));
    Map<UUID, Long> transfersOut = byAccount(transferRepository.sumOutgoingByAccount(ownerId, fromAt, toExclusive));

    List<AccountChange> accounts = accountRepository.findAllByOwner_IdOrderByCreatedAtAsc(ownerId)
        .stream()
        .map(account -> {
          long in = transfersIn.getOrDefault(account.getId(), 0L);
          long out = transfersOut.getOrDefault(account.getId(), 0L);
          long change = transactionNet.getOrDefault(account.getId(), 0L) + in - out;
          return new AccountChange(
              account.getId(),
              account.getLabel(),
              account.getType(),
              account.getInstitutionName(),
              account.getBalance(),
              change,
              in,
              out
          );
        })
        .toList();

    List<CategoryAmount> expensesByCategory = transactionRepository
        .sumByCategory(ownerId, TransactionType.SAIDA, fromAt, toExclusive)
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
   * Saldo total no fim de cada mês do ano, calculado de trás para frente: o saldo atual menos
   * o que as movimentações mudaram depois de cada mês, menos o saldo inicial das contas abertas
   * depois dele (ADR 0014). Transferências não mudam o total (ADR 0007) e ficam de fora.
   * A consulta lê só as movimentações a partir de janeiro do ano pedido.
   *
   * @param timeZone fuso IANA de quem consulta, para saber qual é o mês corrente
   */
  @Transactional(readOnly = true)
  public BalanceHistoryResponse balanceHistory(UserEntity owner, Integer year, String timeZone) {
    if (year == null) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Informe o ano, como 2026.");
    }
    requireYearInRange(year);
    ZoneId zone = OccurrenceTime.zone(timeZone);
    YearMonth currentMonth = YearMonth.from(LocalDate.now(zone));
    if (year > currentMonth.getYear()) {
      return new BalanceHistoryResponse(year, List.of());
    }
    YearMonth lastMonth = year < currentMonth.getYear() ? YearMonth.of(year, 12) : currentMonth;

    List<AccountEntity> accounts = accountRepository.findAllByOwner_IdOrderByCreatedAtAsc(owner.getId());
    long currentTotal = accounts.stream().mapToLong(AccountEntity::getBalance).sum();
    Map<YearMonth, Long> netByMonth = transactionRepository
        .sumNetByMonthSince(owner.getId(), startOf(YearMonth.of(year, 1)))
        .stream()
        .collect(Collectors.toMap(
            row -> YearMonth.of(row.year(), row.month()),
            MonthNet::netCents
        ));

    long changedAfterLastMonth = netByMonth.entrySet().stream()
        .filter(entry -> entry.getKey().isAfter(lastMonth))
        .mapToLong(Map.Entry::getValue)
        .sum();
    long balance = currentTotal - changedAfterLastMonth;

    List<BalanceHistoryResponse.Point> points = new ArrayList<>();
    for (YearMonth month = lastMonth; month.getYear() == year; month = month.minusMonths(1)) {
      LocalDate monthEnd = month.atEndOfMonth();
      long openedLater = accounts.stream()
          .filter(account -> account.getOpenedOn().isAfter(monthEnd))
          .mapToLong(AccountEntity::getOpeningBalance)
          .sum();
      points.add(new BalanceHistoryResponse.Point(month.toString(), balance - openedLater));
      balance -= netByMonth.getOrDefault(month, 0L);
    }
    Collections.reverse(points);
    return new BalanceHistoryResponse(year, points);
  }

  private MonthTotals totals(UUID ownerId, YearMonth month) {
    long revenue = 0;
    long expense = 0;
    if (month.getYear() >= MIN_YEAR) {
      for (TypeTotal row : transactionRepository.sumByType(ownerId, startOf(month), startOf(month.plusMonths(1)))) {
        if (row.type() == TransactionType.ENTRADA) {
          revenue = row.totalCents();
        } else {
          expense = row.totalCents();
        }
      }
    }
    return new MonthTotals(month.toString(), revenue, expense, revenue - expense);
  }

  private static Map<UUID, Long> byAccount(List<AccountTotal> rows) {
    Map<UUID, Long> totals = new HashMap<>();
    rows.forEach(row -> totals.put(row.accountId(), row.totalCents()));
    return totals;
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
