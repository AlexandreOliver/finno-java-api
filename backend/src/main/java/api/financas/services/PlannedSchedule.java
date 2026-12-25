package api.financas.services;

import api.financas.entity.PlannedItemEntity;
import api.financas.enums.PlannedFrequency;

import java.time.LocalDate;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.List;

/**
 * Datas das ocorrências de um planejado (ADR 0026). Mensal: o dia da data de início, ou o último
 * dia do mês quando ele é mais curto. Anual: o dia e o mês da data de início (29/02 vira 28/02).
 */
final class PlannedSchedule {
  private PlannedSchedule() {
  }

  /** Ocorrências entre as datas, inclusive, em ordem. */
  static List<LocalDate> between(PlannedItemEntity item, LocalDate from, LocalDate to) {
    return between(item.getFrequency(), item.getStartsOn(), item.getEndsOn(), from, to);
  }

  static List<LocalDate> between(PlannedFrequency frequency, LocalDate startsOn, LocalDate endsOn, LocalDate from, LocalDate to) {
    LocalDate first = from.isAfter(startsOn) ? from : startsOn;
    LocalDate last = endsOn != null && endsOn.isBefore(to) ? endsOn : to;
    List<LocalDate> dates = new ArrayList<>();
    if (first.isAfter(last)) {
      return dates;
    }
    switch (frequency) {
      case ONCE -> dates.add(startsOn);
      case MONTHLY -> {
        for (YearMonth month = YearMonth.from(first); !month.isAfter(YearMonth.from(last)); month = month.plusMonths(1)) {
          dates.add(month.atDay(Math.min(startsOn.getDayOfMonth(), month.lengthOfMonth())));
        }
      }
      case YEARLY -> {
        for (int year = first.getYear(); year <= last.getYear(); year++) {
          YearMonth month = YearMonth.of(year, startsOn.getMonth());
          dates.add(month.atDay(Math.min(startsOn.getDayOfMonth(), month.lengthOfMonth())));
        }
      }
    }
    LocalDate start = first;
    LocalDate end = last;
    dates.removeIf(date -> date.isBefore(start) || date.isAfter(end));
    return dates;
  }

  /** Se o planejado tem ocorrência nesta data. */
  static boolean occursOn(PlannedItemEntity item, LocalDate date) {
    return between(item, date, date).contains(date);
  }
}
