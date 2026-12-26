package api.financas.services;

import api.financas.dtos.response.ProjectionResponse.GoalCheck;
import api.financas.dtos.response.ProjectionResponse.Month;
import api.financas.enums.GoalPeriod;
import api.financas.enums.GoalKind;
import api.financas.enums.TransactionType;
import api.financas.services.AnalysisEngine.Data;
import api.financas.services.AnalysisEngine.Flow;
import api.financas.services.AnalysisEngine.GoalSpec;
import api.financas.services.AnalysisEngine.ReserveGoal;
import api.financas.services.AnalysisEngine.Savings;
import api.financas.services.AnalysisEngine.SavingsGoal;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.time.YearMonth;
import java.util.List;
import java.util.Set;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Motor da análise financeira (ADRs 0028 e 0038), sem banco. */
class AnalysisEngineTest {
  private static final LocalDate TODAY = LocalDate.of(2026, 12, 10);
  private static final YearMonth DEC = YearMonth.of(2026, 12);
  private static final YearMonth JAN = YearMonth.of(2027, 1);
  private static final UUID BANK = UUID.randomUUID();
  private static final UUID CARD = UUID.randomUUID();
  private static final UUID FOOD = UUID.randomUUID();
  private static final UUID SALARY = UUID.randomUUID();

  @Test
  void monthlyFiguresAndTheAverageExpense() {
    List<Flow> flows = List.of(
        new Flow(LocalDate.of(2026, 12, 5), TransactionType.ENTRADA, BANK, SALARY, 500_000, false, false),
        new Flow(LocalDate.of(2026, 12, 6), TransactionType.SAIDA, BANK, FOOD, 100_000, false, false),
        new Flow(LocalDate.of(2026, 12, 20), TransactionType.SAIDA, CARD, FOOD, 50_000, true, false),
        new Flow(LocalDate.of(2027, 1, 20), TransactionType.SAIDA, CARD, FOOD, 50_000, true, false),
        new Flow(LocalDate.of(2027, 1, 5), TransactionType.ENTRADA, BANK, SALARY, 500_000, false, true),
        new Flow(LocalDate.of(2027, 1, 8), TransactionType.SAIDA, BANK, FOOD, 480_000, false, true)
    );
    // Sem pendentes, o patrimônio só com o lançado: 350.000 no fim de dezembro, 300.000 em janeiro.
    Data data = new Data(TODAY, flows, Map.of(DEC, 350_000L, JAN, 300_000L), List.of(), Set.of(), Map.of(), null, Savings.NONE);

    List<Month> months = AnalysisEngine.evaluate(data, List.of(DEC, JAN));
    Month december = months.get(0);
    assertEquals(500_000, december.revenueCents());
    assertEquals(150_000, december.expenseCents());
    assertEquals(350_000, december.surplusCents());
    assertEquals(50_000, december.installmentsCents());
    assertEquals(350_000, december.endBalanceCents(), "os pendentes de janeiro não entram em dezembro");
    assertTrue(december.goals().isEmpty(), "sem metas, nada é avaliado");

    Month january = months.get(1);
    assertEquals(-30_000, january.surplusCents());
    assertEquals(300_000 + 500_000 - 480_000, january.endBalanceCents());
    // O gasto médio dos 6 meses antes de janeiro (ADR 0030); só dezembro tem gastos.
    assertEquals(new AnalysisEngine.Average(25_000, 6), AnalysisEngine.averageExpense(data, JAN, 6));
    // Com a primeira conta aberta em dezembro, só ele entra na média.
    Data openedInDecember = new Data(TODAY, flows, Map.of(DEC, 350_000L, JAN, 300_000L), List.of(), Set.of(), Map.of(), DEC, Savings.NONE);
    assertEquals(new AnalysisEngine.Average(150_000, 1), AnalysisEngine.averageExpense(openedInDecember, JAN, 6));
  }

  @Test
  void theReserveUsesOnlyTheReserveAccountsWhenThereAreSome() {
    UUID reserve = UUID.randomUUID();
    List<Flow> flows = List.of(
        new Flow(LocalDate.of(2026, 11, 10), TransactionType.SAIDA, BANK, FOOD, 200_000, false, false),
        // Um rendimento planejado na reserva soma a partir de hoje.
        new Flow(LocalDate.of(2026, 12, 20), TransactionType.ENTRADA, reserve, SALARY, 5_000, false, true),
        // Um planejado pendente que já devia ter acontecido em novembro não entra no gasto médio.
        new Flow(LocalDate.of(2026, 11, 25), TransactionType.SAIDA, BANK, FOOD, 90_000, false, true)
    );
    UUID goalId = UUID.randomUUID();
    Savings savings = new Savings(Set.of(), Map.of(), Map.of(), Map.of(), List.of(),
        List.of(new ReserveGoal(goalId, null, 3, DEC.atDay(1), null)));
    Data data = new Data(TODAY, flows, Map.of(DEC, 900_000L), List.of(),
        Set.of(reserve), Map.of(DEC, 500_000L), YearMonth.of(2026, 11), savings);

    GoalCheck goal = check(AnalysisEngine.evaluate(data, List.of(DEC)).getFirst(), GoalKind.EMERGENCY_RESERVE);
    assertEquals(goalId, goal.goalId());
    assertEquals(505_000, goal.actualCents(), "o saldo da reserva com o rendimento planejado, não o patrimônio total");
    assertEquals(600_000, goal.targetCents(), "3 meses do gasto médio: só novembro conta, com 200.000 lançados");
    assertFalse(goal.met());
    assertEquals(new AnalysisEngine.Average(200_000, 1), AnalysisEngine.averageExpense(data, DEC, 6));
    assertEquals(500_000, AnalysisEngine.realizedReserveEnd(data, DEC));
  }

  @Test
  void overduePendingCountsInTheBalanceFromToday() {
    List<Flow> flows = List.of(new Flow(LocalDate.of(2026, 11, 20), TransactionType.SAIDA, BANK, FOOD, 10_000, false, true));
    Data data = new Data(TODAY, flows, Map.of(YearMonth.of(2026, 11), 100_000L, DEC, 100_000L), List.of(), Set.of(), Map.of(), null, Savings.NONE);
    List<Month> months = AnalysisEngine.evaluate(data, List.of(YearMonth.of(2026, 11), DEC));
    assertEquals(100_000, months.get(0).endBalanceCents(), "um mês que já acabou fica só com o lançado");
    assertEquals(90_000, months.get(1).endBalanceCents());
  }

  @Test
  void goalsInEffectGiveOneItemEach() {
    List<Flow> flows = List.of(
        new Flow(LocalDate.of(2026, 12, 5), TransactionType.SAIDA, BANK, FOOD, 90_000, false, false),
        new Flow(LocalDate.of(2027, 1, 5), TransactionType.SAIDA, BANK, FOOD, 50_000, false, true),
        new Flow(LocalDate.of(2026, 3, 5), TransactionType.ENTRADA, BANK, SALARY, 900_000, false, false)
    );
    List<GoalSpec> goals = List.of(
        new GoalSpec(UUID.randomUUID(), GoalKind.SAIDA, FOOD, "Alimentação", GoalPeriod.MONTHLY, 80_000, DEC.atDay(1), DEC.atDay(1)),
        new GoalSpec(UUID.randomUUID(), GoalKind.SAIDA, null, null, GoalPeriod.MONTHLY, 60_000, JAN.atDay(1), null),
        new GoalSpec(UUID.randomUUID(), GoalKind.ENTRADA, null, null, GoalPeriod.YEARLY, 1_000_000, LocalDate.of(2026, 1, 1), null)
    );
    List<Month> months = AnalysisEngine.evaluate(new Data(TODAY, flows, Map.of(), goals, Set.of(), Map.of(), null, Savings.NONE), List.of(DEC, JAN));

    List<GoalCheck> december = months.get(0).goals();
    assertEquals(2, december.size(), "o teto do total só começa em janeiro");
    assertEquals(new GoalCheck(goals.get(0).id(), GoalKind.SAIDA, "Alimentação", GoalPeriod.MONTHLY, 90_000, 80_000, false), december.get(0));
    assertEquals(new GoalCheck(goals.get(2).id(), GoalKind.ENTRADA, null, GoalPeriod.YEARLY, 900_000, 1_000_000, false), december.get(1));
    List<GoalCheck> january = months.get(1).goals();
    assertEquals(2, january.size(), "a meta de dezembro não vale em janeiro");
    assertEquals(new GoalCheck(goals.get(1).id(), GoalKind.SAIDA, null, GoalPeriod.MONTHLY, 50_000, 60_000, true), january.get(0));
    assertEquals(0, january.get(1).actualCents(), "em 2027 a receita do ano recomeça");
  }

  @Test
  void theForecastMovesTheSavingsGoalToTheReserveAndThenToInvestments() {
    UUID reserve = UUID.randomUUID();
    UUID invested = UUID.randomUUID();
    YearMonth feb = YearMonth.of(2027, 2);
    List<Flow> flows = List.of(
        new Flow(LocalDate.of(2026, 12, 5), TransactionType.ENTRADA, BANK, SALARY, 100_000, false, false),
        // Rendimentos da reserva e do investimento não entram na base dos 30%.
        new Flow(LocalDate.of(2026, 12, 6), TransactionType.ENTRADA, reserve, SALARY, 10_000, false, false),
        new Flow(LocalDate.of(2027, 1, 5), TransactionType.ENTRADA, BANK, SALARY, 100_000, false, true),
        new Flow(LocalDate.of(2027, 1, 6), TransactionType.ENTRADA, invested, SALARY, 1_000, false, true),
        new Flow(LocalDate.of(2027, 2, 5), TransactionType.ENTRADA, BANK, SALARY, 100_000, false, true)
    );
    Map<YearMonth, Long> total = Map.of(DEC, 500_000L, JAN, 500_000L, feb, 500_000L);
    Map<YearMonth, Long> reserveEnd = Map.of(DEC, 160_000L, JAN, 160_000L, feb, 160_000L);
    Map<YearMonth, Long> investedEnd = Map.of(DEC, 40_000L, JAN, 40_000L, feb, 40_000L);
    Savings savings = new Savings(Set.of(invested), investedEnd, Map.of(DEC, 10_000L), Map.of(DEC, 5_000L),
        List.of(new SavingsGoal(null, null, 30, DEC.atDay(1), null)),
        List.of(new ReserveGoal(UUID.randomUUID(), 200_000L, null, DEC.atDay(1), null)));
    Data data = new Data(TODAY, flows, total, List.of(), Set.of(reserve), reserveEnd, null, savings);

    List<Month> months = AnalysisEngine.evaluate(data, List.of(DEC, JAN, feb));
    // Dezembro: 30.000 da meta menos os 10.000 já transferidos; o investido não conta com a reserva incompleta.
    assertMonth(months.get(0), 280_000, 180_000, 40_000, 20_000, 0);
    // Janeiro: 20.000 completam a reserva e os outros 10.000 vão para os investimentos.
    assertMonth(months.get(1), 350_000, 200_000, 51_000, 30_000, 0);
    assertMonth(months.get(2), 420_000, 200_000, 81_000, 30_000, 0);
    assertFalse(check(months.get(0), GoalKind.EMERGENCY_RESERVE).met());
    assertTrue(check(months.get(1), GoalKind.EMERGENCY_RESERVE).met(), "a meta vê a mesma reserva da previsão");
    for (Month month : months) {
      assertEquals(month.endBalanceCents(), month.availableCents() + month.reserveCents() + month.investedCents());
    }
    assertEquals(months.get(2), AnalysisEngine.evaluate(data, List.of(feb)).getFirst(),
        "a previsão acumula desde hoje, sem depender do primeiro mês pedido");
  }

  @Test
  void withACompleteReserveInvestingCountsAsSaved() {
    UUID reserve = UUID.randomUUID();
    UUID invested = UUID.randomUUID();
    Savings savings = new Savings(Set.of(invested), Map.of(DEC, 40_000L), Map.of(), Map.of(DEC, 25_000L),
        List.of(new SavingsGoal(null, 30_000L, null, DEC.atDay(1), null)),
        List.of(new ReserveGoal(UUID.randomUUID(), 100_000L, null, DEC.atDay(1), null)));
    List<Flow> flows = List.of(new Flow(LocalDate.of(2026, 12, 5), TransactionType.ENTRADA, BANK, SALARY, 100_000, false, false));
    Data data = new Data(TODAY, flows, Map.of(DEC, 300_000L), List.of(), Set.of(reserve),
        Map.of(DEC, 100_000L), null, savings);
    assertMonth(AnalysisEngine.evaluate(data, List.of(DEC)).getFirst(), 155_000, 100_000, 45_000, 5_000, 0);
  }

  @Test
  void theForecastSavesOnlyWhatFitsAndLeavesPastMonthsAsRecorded() {
    YearMonth november = YearMonth.of(2026, 11);
    Savings savings = new Savings(Set.of(), Map.of(), Map.of(), Map.of(),
        List.of(new SavingsGoal(null, 30_000L, null, november.atDay(1), null)), List.of());
    List<Flow> flows = List.of(
        new Flow(LocalDate.of(2026, 12, 5), TransactionType.ENTRADA, BANK, SALARY, 10_000, false, false),
        new Flow(LocalDate.of(2027, 1, 5), TransactionType.ENTRADA, BANK, SALARY, 10_000, false, true),
        new Flow(LocalDate.of(2027, 1, 5), TransactionType.SAIDA, BANK, FOOD, 15_000, false, true));
    Data data = new Data(TODAY, flows, Map.of(november, 50_000L, DEC, 20_000L, JAN, 20_000L), List.of(),
        Set.of(), Map.of(), null, savings);
    List<Month> months = AnalysisEngine.evaluate(data, List.of(november, DEC, JAN));
    assertMonth(months.get(0), 50_000, 0, 0, 0, 0);
    assertMonth(months.get(1), 0, 20_000, 0, 20_000, 10_000);
    assertMonth(months.get(2), -5_000, 20_000, 0, 0, 30_000);
    // A meta de poupança: num mês encerrado, o que sobrou (sem contas de reserva); depois, o que cabe guardar.
    assertEquals(new GoalCheck(null, GoalKind.SAVINGS, null, GoalPeriod.MONTHLY, 0, 30_000, false), check(months.get(0), GoalKind.SAVINGS));
    assertEquals(20_000, check(months.get(1), GoalKind.SAVINGS).actualCents());
    assertFalse(check(months.get(1), GoalKind.SAVINGS).met());
  }

  @Test
  void monthsWithoutIncomeSaveNothingAndUseTheReserve() {
    UUID reserve = UUID.randomUUID();
    YearMonth feb = YearMonth.of(2027, 2);
    YearMonth mar = YearMonth.of(2027, 3);
    List<Flow> flows = List.of(
        new Flow(LocalDate.of(2026, 12, 5), TransactionType.ENTRADA, BANK, SALARY, 200_000, false, false),
        // Janeiro só tem um rendimento pequeno: não é renda.
        new Flow(LocalDate.of(2027, 1, 5), TransactionType.ENTRADA, BANK, SALARY, 1_000, false, true),
        new Flow(LocalDate.of(2027, 1, 8), TransactionType.SAIDA, BANK, FOOD, 61_000, false, true),
        new Flow(LocalDate.of(2027, 2, 8), TransactionType.SAIDA, BANK, FOOD, 60_000, false, true),
        new Flow(LocalDate.of(2027, 3, 8), TransactionType.SAIDA, BANK, FOOD, 60_000, false, true)
    );
    // 150.000 no total: 100.000 na reserva e 50.000 disponíveis; dezembro ainda guarda 20.000.
    Savings savings = new Savings(Set.of(), Map.of(), Map.of(), Map.of(),
        List.of(new SavingsGoal(null, 20_000L, null, DEC.atDay(1), null)), List.of());
    Data data = new Data(TODAY, flows, Map.of(DEC, 150_000L, JAN, 150_000L, feb, 150_000L, mar, 150_000L), List.of(),
        Set.of(reserve), Map.of(DEC, 100_000L, JAN, 100_000L, feb, 100_000L, mar, 100_000L), null, savings);

    List<Month> months = AnalysisEngine.evaluate(data, List.of(DEC, JAN, feb, mar));
    assertMonth(months.get(0), 30_000, 120_000, 0, 20_000, 0);
    assertMonth(months.get(1), 0, 90_000, 0, 0, 0);
    assertMonth(months.get(2), 0, 30_000, 0, 0, 0);
    assertMonth(months.get(3), -30_000, 0, 0, 0, 0);
    assertEquals(List.of(true, false, false, false), months.stream().map(Month::hasIncome).toList());
    assertEquals(List.of(0L, 30_000L, 60_000L, 30_000L), months.stream().map(Month::reserveUsedCents).toList());
    assertTrue(months.get(1).goals().isEmpty(), "sem renda, a poupança não é avaliada");
  }

  private static void assertMonth(Month month, long available, long reserve, long invested, long planned, long missing) {
    assertEquals(List.of(available, reserve, invested, planned, missing), List.of(month.availableCents(),
        month.reserveCents(), month.investedCents(), month.plannedSavingsCents(), month.missingSavingsCents()), month.month());
  }

  private static GoalCheck check(Month month, GoalKind kind) {
    return month.goals().stream().filter(goal -> goal.type() == kind).findFirst().orElseThrow();
  }
}
