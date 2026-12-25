package api.financas.services;

import api.financas.dtos.response.CategoryStatisticsResponse;
import api.financas.entity.UserEntity;
import api.financas.enums.MovementKind;
import api.financas.enums.TransactionType;
import api.financas.persistence.AccountRepository;
import api.financas.persistence.LedgerEntryRepository;
import api.financas.persistence.summary.SummaryProjections.CategoryMonthTotal;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDate;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** Somas mês a mês de cada categoria, para a tela de Categorias (ADR 0031). */
@Service
@RequiredArgsConstructor
public class CategoryStatisticsService {
  static final int MONTHS = 24;

  private final LedgerEntryRepository ledgerEntryRepository;
  private final AccountRepository accountRepository;

  @Transactional(readOnly = true)
  public CategoryStatisticsResponse byCategory(UserEntity owner, Integer requestedYear, TransactionType type, String timeZone) {
    LocalDate today = LocalDate.now(OccurrenceTime.zone(timeZone));
    int year = requestedYear == null ? today.getYear() : requestedYear;
    if (year < 2000 || year > 2100) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Ano fora do intervalo aceito.");
    }
    TransactionType kind = type == null ? TransactionType.SAIDA : type;
    YearMonth start = YearMonth.of(year - 1, 1);
    List<CategoryMonthTotal> totals = ledgerEntryRepository.sumByCategoryAndMonth(
        owner.getId(),
        kind == TransactionType.ENTRADA ? MovementKind.ENTRADA : MovementKind.SAIDA,
        start.atDay(1).atStartOfDay(),
        YearMonth.of(year + 1, 1).atDay(1).atStartOfDay());

    Map<UUID, String> labels = new LinkedHashMap<>();
    Map<UUID, long[]> series = new LinkedHashMap<>();
    for (CategoryMonthTotal total : totals) {
      int index = (total.year() - start.getYear()) * 12 + total.month() - 1;
      if (index < 0 || index >= MONTHS) {
        continue;
      }
      labels.put(total.categoryId(), total.categoryLabel());
      long cents = kind == TransactionType.SAIDA ? -total.totalCents() : total.totalCents();
      series.computeIfAbsent(total.categoryId(), id -> new long[MONTHS])[index] += cents;
    }

    List<CategoryStatisticsResponse.Item> items = new ArrayList<>();
    series.forEach((id, months) -> items.add(new CategoryStatisticsResponse.Item(
        id, labels.get(id), Arrays.stream(months).boxed().toList())));
    items.sort(Comparator.comparingLong((CategoryStatisticsResponse.Item item) -> -yearTotal(item))
        .thenComparing(CategoryStatisticsResponse.Item::categoryLabel, String.CASE_INSENSITIVE_ORDER));

    String firstMonth = accountRepository.findAllByOwner_IdOrderByCreatedAtAsc(owner.getId()).stream()
        .map(account -> YearMonth.from(account.getOpenedOn()))
        .min(YearMonth::compareTo)
        .map(YearMonth::toString)
        .orElse(null);
    return new CategoryStatisticsResponse(year, kind, YearMonth.from(today).toString(), firstMonth, items);
  }

  private static long yearTotal(CategoryStatisticsResponse.Item item) {
    return item.months().subList(12, MONTHS).stream().mapToLong(Long::longValue).sum();
  }
}
