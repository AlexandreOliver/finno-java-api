package api.financas.services;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;

/** A conta do limite que se ajusta (ADR 0036). */
class DailyLimitsTest {

  @Test
  void whatIsLeftOverRaisesTheNextDaysAndWhatIsOverspentLowersThem() {
    // 400 em 4 dias: gastar 40 no primeiro deixa 360 para 3; gastar 200 no segundo deixa 160 para 2.
    assertArrayEquals(new long[] {100, 120, 80, 80}, DailyLimits.of(400, new long[] {40, 200, 0, 0}, 2));
  }

  @Test
  void aFutureMonthHasTheSameLimitEveryDay() {
    assertArrayEquals(new long[] {100, 100, 100, 100}, DailyLimits.of(400, new long[4], 0));
  }

  @Test
  void aFinishedMonthAdjustsUntilTheLastDay() {
    assertArrayEquals(new long[] {100, 100, 150, 0}, DailyLimits.of(400, new long[] {100, 0, 300, 10}, 4));
  }

  @Test
  void neverGoesBelowZero() {
    assertArrayEquals(new long[] {0, 0, 0}, DailyLimits.of(-500, new long[] {10, 0, 0}, 1));
    assertArrayEquals(new long[] {100, 0, 0}, DailyLimits.of(300, new long[] {900, 0, 0}, 1));
  }
}
