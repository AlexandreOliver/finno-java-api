package api.financas.services;

import api.financas.dtos.response.ProjectionResponse.Check;
import api.financas.dtos.response.ProjectionResponse.Item;
import api.financas.dtos.response.ProjectionResponse.Month;
import api.financas.enums.CriterionKind;
import api.financas.enums.GoalPeriod;
import api.financas.enums.GoalKind;
import api.financas.enums.TransactionType;
import api.financas.services.AnalysisEngine.Card;
import api.financas.services.AnalysisEngine.CriterionSpec;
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

/** Motor da análise financeira (ADR 0028), sem banco. */
class AnalysisEngineTest {
  private static final LocalDate TODAY = LocalDate.of(2026, 12, 10);
  private static final YearMonth DEC = YearMonth.of(2026, 12);
  private static final YearMonth JAN = YearMonth.of(2027, 1);
  private static final UUID BANK = UUID.randomUUID();
  private static final UUID CARD = UUID.randomUUID();
  private static final UUID FOOD = UUID.randomUUID();
  private static final UUID SALARY = UUID.randomUUID();

  @Test
  void monthlyFiguresAndSimpleCriteria() {
    List<Flow> flows = List.of(
        new Flow(LocalDate.of(2026, 12, 5), TransactionType.ENTRADA, BANK, SALARY, 500_000, false, false),
        new Flow(LocalDate.of(2026, 12, 6), TransactionType.SAIDA, BANK, FOOD, 100_000, false, false),
        new Flow(LocalDate.of(2026, 12, 20), TransactionType.SAIDA, CARD, FOOD, 50_000, true, false),
        new Flow(LocalDate.of(2027, 1, 20), TransactionType.SAIDA, CARD, FOOD, 50_000, true, false),
        new Flow(LocalDate.of(2027, 1, 5), TransactionType.ENTRADA, BANK, SALARY, 500_000, false, true),
        new Flow(LocalDate.of(2027, 1, 8), TransactionType.SAIDA, BANK, FOOD, 480_000, false, true)
    );
    List<CriterionSpec> criteria = List.of(
        criterion(CriterionKind.MIN_SURPLUS, true, 0L, null, null),
        criterion(CriterionKind.MIN_SAVINGS_RATE, false, null, 10, null),
        criterion(CriterionKind.MAX_INSTALLMENT_LOAD, true, null, 10, null),
        criterion(CriterionKind.MIN_RESERVE, false, null, null, 1)
    );
    // Sem pendentes, o patrimônio só com o lançado: 350.000 no fim de dezembro, 300.000 em janeiro.
    Data data = new Data(TODAY, flows, Map.of(DEC, 350_000L, JAN, 300_000L), Map.of(), List.of(), criteria, Set.of(), Map.of(), null, Savings.NONE);

    List<Month> months = AnalysisEngine.evaluate(data, List.of(DEC, JAN));
    Month december = months.get(0);
    assertEquals(500_000, december.revenueCents());
    assertEquals(150_000, december.expenseCents());
    assertEquals(350_000, december.surplusCents());
    assertEquals(50_000, december.installmentsCents());
    assertEquals(350_000, december.endBalanceCents(), "os pendentes de janeiro não entram em dezembro");
    assertTrue(december.checks().stream().allMatch(Check::passed));

    Month january = months.get(1);
    assertEquals(-30_000, january.surplusCents());
    assertEquals(300_000 + 500_000 - 480_000, january.endBalanceCents());
    assertFalse(check(january, CriterionKind.MIN_SURPLUS).passed());
    assertEquals(50_000, check(january, CriterionKind.MIN_SAVINGS_RATE).items().getFirst().limitCents());
    assertFalse(check(january, CriterionKind.MIN_SAVINGS_RATE).passed());
    assertTrue(check(january, CriterionKind.MAX_INSTALLMENT_LOAD).passed(), "50.000 de parcelas cabem em 10% de 500.000");
    // Reserva de 1 mês (ADR 0030): o gasto médio dos 6 meses antes de janeiro; só dezembro tem gastos.
    assertEquals(25_000, check(january, CriterionKind.MIN_RESERVE).items().getFirst().limitCents());
    assertEquals(25_000, check(AnalysisEngine.evaluate(data, List.of(JAN)).getFirst(), CriterionKind.MIN_RESERVE)
        .items().getFirst().limitCents(), "o limite não depende de quantos meses foram pedidos");
    // Com a primeira conta aberta em dezembro, só ele entra na média.
    Data openedInDecember = new Data(TODAY, flows, Map.of(DEC, 350_000L, JAN, 300_000L), Map.of(), List.of(), criteria,
        Set.of(), Map.of(), DEC, Savings.NONE);
    assertEquals(150_000, check(AnalysisEngine.evaluate(openedInDecember, List.of(JAN)).getFirst(), CriterionKind.MIN_RESERVE)
        .items().getFirst().limitCents());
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
    List<CriterionSpec> criteria = List.of(criterion(CriterionKind.MIN_RESERVE, true, null, null, 3));
    Data data = new Data(TODAY, flows, Map.of(DEC, 900_000L), Map.of(), List.of(), criteria,
        Set.of(reserve), Map.of(DEC, 500_000L), YearMonth.of(2026, 11), Savings.NONE);

    Item item = check(AnalysisEngine.evaluate(data, List.of(DEC)).getFirst(), CriterionKind.MIN_RESERVE).items().getFirst();
    assertEquals(505_000, item.actualCents(), "o saldo da reserva com o rendimento planejado, não o patrimônio total");
    assertEquals(600_000, item.limitCents(), "3 meses do gasto médio: só novembro conta, com 200.000 lançados");
    assertFalse(item.passed());
    assertEquals(new AnalysisEngine.Average(200_000, 1), AnalysisEngine.averageExpense(data, DEC, 6));
    assertEquals(500_000, AnalysisEngine.realizedReserveEnd(data, DEC));
  }

  @Test
  void overduePendingCountsInTheBalanceFromToday() {
    List<Flow> flows = List.of(new Flow(LocalDate.of(2026, 11, 20), TransactionType.SAIDA, BANK, FOOD, 10_000, false, true));
    Data data = new Data(TODAY, flows, Map.of(YearMonth.of(2026, 11), 100_000L, DEC, 100_000L), Map.of(), List.of(), List.of(), Set.of(), Map.of(), null, Savings.NONE);
    List<Month> months = AnalysisEngine.evaluate(data, List.of(YearMonth.of(2026, 11), DEC));
    assertEquals(100_000, months.get(0).endBalanceCents(), "um mês que já acabou fica só com o lançado");
    assertEquals(90_000, months.get(1).endBalanceCents());
  }

  @Test
  void theCardInvoiceFollowsTheClosingDay() {
    List<Flow> flows = List.of(
        new Flow(LocalDate.of(2026, 12, 5), TransactionType.SAIDA, CARD, FOOD, 30_000, false, false),
        new Flow(LocalDate.of(2026, 12, 6), TransactionType.SAIDA, CARD, FOOD, 40_000, false, false),
        new Flow(LocalDate.of(2027, 1, 2), TransactionType.SAIDA, CARD, FOOD, 20_000, false, true)
    );
    Data data = new Data(TODAY, flows, Map.of(), Map.of(CARD, new Card(CARD, "Nubank", 6)), List.of(),
        List.of(new CriterionSpec(UUID.randomUUID(), CriterionKind.CARD_INVOICE_CEILING, true, 50_000L, null, null, CARD)), Set.of(), Map.of(), null, Savings.NONE);
    List<Month> months = AnalysisEngine.evaluate(data, List.of(DEC, JAN));
    assertEquals(30_000, check(months.get(0), CriterionKind.CARD_INVOICE_CEILING).items().getFirst().actualCents());
    assertEquals("Nubank", check(months.get(0), CriterionKind.CARD_INVOICE_CEILING).items().getFirst().label());
    assertEquals(60_000, check(months.get(1), CriterionKind.CARD_INVOICE_CEILING).items().getFirst().actualCents());
    assertFalse(check(months.get(1), CriterionKind.CARD_INVOICE_CEILING).passed());
  }

  @Test
  void goalsInEffectGiveOneItemEach() {
    List<Flow> flows = List.of(
        new Flow(LocalDate.of(2026, 12, 5), TransactionType.SAIDA, BANK, FOOD, 90_000, false, false),
        new Flow(LocalDate.of(2027, 1, 5), TransactionType.SAIDA, BANK, FOOD, 50_000, false, true),
        new Flow(LocalDate.of(2026, 3, 5), TransactionType.ENTRADA, BANK, SALARY, 900_000, false, false)
    );
    List<GoalSpec> goals = List.of(
        new GoalSpec(GoalKind.SAIDA, FOOD, "Alimentação", GoalPeriod.MONTHLY, 80_000, DEC.atDay(1), DEC.atDay(1)),
        new GoalSpec(GoalKind.SAIDA, null, null, GoalPeriod.MONTHLY, 60_000, JAN.atDay(1), null),
        new GoalSpec(GoalKind.ENTRADA, null, null, GoalPeriod.YEARLY, 1_000_000, LocalDate.of(2026, 1, 1), null)
    );
    List<CriterionSpec> criteria = List.of(
        criterion(CriterionKind.CATEGORY_GOALS, false, null, null, null),
        criterion(CriterionKind.TOTAL_SPENDING_GOALS, true, null, null, null),
        criterion(CriterionKind.REVENUE_GOALS, false, null, null, null)
    );
    List<Month> months = AnalysisEngine.evaluate(new Data(TODAY, flows, Map.of(), Map.of(), goals, criteria, Set.of(), Map.of(), null, Savings.NONE), List.of(DEC, JAN));

    Check food = check(months.get(0), CriterionKind.CATEGORY_GOALS);
    assertEquals("Alimentação", food.items().getFirst().label());
    assertFalse(food.passed());
    assertTrue(check(months.get(1), CriterionKind.CATEGORY_GOALS).items().isEmpty(), "a meta de dezembro não vale em janeiro");
    assertTrue(check(months.get(0), CriterionKind.TOTAL_SPENDING_GOALS).items().isEmpty());
    assertTrue(check(months.get(1), CriterionKind.TOTAL_SPENDING_GOALS).passed());
    Check revenue = check(months.get(0), CriterionKind.REVENUE_GOALS);
    assertEquals("Receita total no ano", revenue.items().getFirst().label());
    assertEquals(900_000, revenue.items().getFirst().actualCents());
    assertFalse(revenue.passed());
    assertTrue(check(months.get(1), CriterionKind.REVENUE_GOALS).items().getFirst().actualCents() == 0, "em 2027 a receita do ano recomeça");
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
        List.of(new ReserveGoal(200_000L, null, DEC.atDay(1), null)));
    List<CriterionSpec> criteria = List.of(criterion(CriterionKind.MIN_RESERVE, true, 200_000L, null, null));
    Data data = new Data(TODAY, flows, total, Map.of(), List.of(), criteria, Set.of(reserve), reserveEnd, null, savings);

    List<Month> months = AnalysisEngine.evaluate(data, List.of(DEC, JAN, feb));
    // Dezembro: 30.000 da meta menos os 10.000 já transferidos; o investido não conta com a reserva incompleta.
    assertMonth(months.get(0), 280_000, 180_000, 40_000, 20_000, 0);
    // Janeiro: 20.000 completam a reserva e os outros 10.000 vão para os investimentos.
    assertMonth(months.get(1), 350_000, 200_000, 51_000, 30_000, 0);
    assertMonth(months.get(2), 420_000, 200_000, 81_000, 30_000, 0);
    assertFalse(check(months.get(0), CriterionKind.MIN_RESERVE).passed());
    assertTrue(check(months.get(1), CriterionKind.MIN_RESERVE).passed(), "o critério vê a mesma reserva da previsão");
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
        List.of(new ReserveGoal(100_000L, null, DEC.atDay(1), null)));
    Data data = new Data(TODAY, List.of(), Map.of(DEC, 300_000L), Map.of(), List.of(), List.of(), Set.of(reserve),
        Map.of(DEC, 100_000L), null, savings);
    assertMonth(AnalysisEngine.evaluate(data, List.of(DEC)).getFirst(), 155_000, 100_000, 45_000, 5_000, 0);
  }

  @Test
  void theForecastSavesOnlyWhatFitsAndLeavesPastMonthsAsRecorded() {
    YearMonth november = YearMonth.of(2026, 11);
    Savings savings = new Savings(Set.of(), Map.of(), Map.of(), Map.of(),
        List.of(new SavingsGoal(null, 30_000L, null, november.atDay(1), null)), List.of());
    List<Flow> flows = List.of(new Flow(LocalDate.of(2027, 1, 5), TransactionType.SAIDA, BANK, FOOD, 5_000, false, true));
    Data data = new Data(TODAY, flows, Map.of(november, 50_000L, DEC, 20_000L, JAN, 20_000L), Map.of(), List.of(),
        List.of(), Set.of(), Map.of(), null, savings);
    List<Month> months = AnalysisEngine.evaluate(data, List.of(november, DEC, JAN));
    assertMonth(months.get(0), 50_000, 0, 0, 0, 0);
    assertMonth(months.get(1), 0, 20_000, 0, 20_000, 10_000);
    assertMonth(months.get(2), -5_000, 20_000, 0, 0, 30_000);
  }

  private static void assertMonth(Month month, long available, long reserve, long invested, long planned, long missing) {
    assertEquals(List.of(available, reserve, invested, planned, missing), List.of(month.availableCents(),
        month.reserveCents(), month.investedCents(), month.plannedSavingsCents(), month.missingSavingsCents()), month.month());
  }

  private static CriterionSpec criterion(CriterionKind kind, boolean required, Long amount, Integer percent, Integer months) {
    return new CriterionSpec(UUID.randomUUID(), kind, required, amount, percent, months, null);
  }

  private static Check check(Month month, CriterionKind kind) {
    return month.checks().stream().filter(check -> check.kind() == kind).findFirst().orElseThrow();
  }
}
