package api.financas.services;

import api.financas.enums.PlannedFrequency;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;

/** Datas das ocorrências dos planejados (ADR 0026). */
class PlannedScheduleTest {

  @Test
  void monthlyKeepsTheDayAndUsesTheLastDayOfShorterMonths() {
    assertEquals(
        List.of(LocalDate.of(2027, 1, 31), LocalDate.of(2027, 2, 28), LocalDate.of(2027, 3, 31)),
        PlannedSchedule.between(PlannedFrequency.MONTHLY, LocalDate.of(2026, 10, 31), null,
            LocalDate.of(2027, 1, 1), LocalDate.of(2027, 3, 31))
    );
  }

  @Test
  void monthlyRespectsStartEndAndTheRange() {
    assertEquals(
        List.of(LocalDate.of(2026, 12, 5), LocalDate.of(2027, 1, 5)),
        PlannedSchedule.between(PlannedFrequency.MONTHLY, LocalDate.of(2026, 12, 5), LocalDate.of(2027, 1, 20),
            LocalDate.of(2026, 11, 1), LocalDate.of(2027, 6, 30))
    );
    assertEquals(
        List.of(LocalDate.of(2027, 2, 5)),
        PlannedSchedule.between(PlannedFrequency.MONTHLY, LocalDate.of(2026, 1, 5), null,
            LocalDate.of(2027, 2, 6).minusDays(1), LocalDate.of(2027, 2, 28))
    );
  }

  @Test
  void yearlyAndOnce() {
    assertEquals(
        List.of(LocalDate.of(2027, 2, 28), LocalDate.of(2028, 2, 29)),
        PlannedSchedule.between(PlannedFrequency.YEARLY, LocalDate.of(2024, 2, 29), null,
            LocalDate.of(2027, 1, 1), LocalDate.of(2028, 12, 31))
    );
    assertEquals(
        List.of(LocalDate.of(2027, 1, 20)),
        PlannedSchedule.between(PlannedFrequency.ONCE, LocalDate.of(2027, 1, 20), null,
            LocalDate.of(2027, 1, 1), LocalDate.of(2027, 1, 31))
    );
    assertEquals(
        List.of(),
        PlannedSchedule.between(PlannedFrequency.ONCE, LocalDate.of(2027, 1, 20), null,
            LocalDate.of(2027, 2, 1), LocalDate.of(2027, 2, 28))
    );
  }
}
