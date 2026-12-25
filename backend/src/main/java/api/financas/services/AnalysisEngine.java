package api.financas.services;

import api.financas.dtos.response.ProjectionResponse.Check;
import api.financas.dtos.response.ProjectionResponse.Item;
import api.financas.dtos.response.ProjectionResponse.Month;
import api.financas.enums.CriterionKind;
import api.financas.enums.GoalPeriod;
import api.financas.enums.TransactionType;

import java.time.LocalDate;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import java.util.function.Predicate;

/**
 * Motor da análise financeira (ADR 0028): avalia os critérios mês a mês sobre os fluxos (lançados,
 * planejados pendentes e, na simulação, a compra hipotética). Não acessa o banco: recebe tudo pronto.
 */
final class AnalysisEngine {
  private AnalysisEngine() {
  }

  /**
   * Uma receita ou despesa numa data, em centavos positivos. {@code pending} marca o que ainda não
   * foi lançado (planejados e a compra simulada): conta no patrimônio a partir de hoje.
   */
  record Flow(LocalDate date, TransactionType type, UUID accountId, UUID categoryId, long amountCents,
              boolean installment, boolean pending) { }

  record Card(UUID id, String label, int closingDay) { }

  record GoalSpec(TransactionType kind, UUID categoryId, String categoryLabel, GoalPeriod period, long amountCents,
                  LocalDate startsOn, LocalDate endsOn) { }

  record CriterionSpec(UUID id, CriterionKind kind, boolean required, Long amountCents, Integer percent,
                       Integer months, UUID accountId) { }

  /**
   * Dados da avaliação. {@code realizedEndBalance} é o patrimônio no fim de cada mês só com o que
   * já foi lançado (inclusive parcelas futuras); os pendentes se somam a ele aqui.
   */
  record Data(LocalDate today, List<Flow> flows, Map<YearMonth, Long> realizedEndBalance, Map<UUID, Card> cards,
              List<GoalSpec> goals, List<CriterionSpec> criteria) {

    Data withExtra(List<Flow> extra) {
      List<Flow> all = new ArrayList<>(flows);
      all.addAll(extra);
      return new Data(today, all, realizedEndBalance, cards, goals, criteria);
    }
  }

  /** Meses da despesa média da reserva mínima, a partir do primeiro mês avaliado. */
  static final int RESERVE_BASE_MONTHS = 12;

  /**
   * Avalia os meses. A reserva em meses de despesa usa a despesa média dos
   * {@value #RESERVE_BASE_MONTHS} meses a partir do primeiro avaliado, seja quantos forem os meses
   * pedidos: o mesmo mês tem o mesmo limite na visão geral e na projeção.
   */
  static List<Month> evaluate(Data data, List<YearMonth> months) {
    List<long[]> totals = new ArrayList<>();
    long expenseSum = 0;
    YearMonth base = months.isEmpty() ? null : months.getFirst();
    for (int index = 0; base != null && index < RESERVE_BASE_MONTHS; index++) {
      YearMonth month = base.plusMonths(index);
      expenseSum += sum(data, flow -> inMonth(flow, month) && flow.type() == TransactionType.SAIDA);
    }
    for (YearMonth month : months) {
      long revenue = sum(data, flow -> inMonth(flow, month) && flow.type() == TransactionType.ENTRADA);
      long expense = sum(data, flow -> inMonth(flow, month) && flow.type() == TransactionType.SAIDA);
      long installments = sum(data, flow -> inMonth(flow, month) && flow.type() == TransactionType.SAIDA && flow.installment());
      totals.add(new long[] {revenue, expense, installments, endBalance(data, month)});
    }
    long averageExpense = Math.round((double) expenseSum / RESERVE_BASE_MONTHS);

    List<Month> result = new ArrayList<>();
    for (int index = 0; index < months.size(); index++) {
      YearMonth month = months.get(index);
      long[] row = totals.get(index);
      long revenue = row[0];
      long expense = row[1];
      long installments = row[2];
      long balance = row[3];
      long surplus = revenue - expense;
      List<Check> checks = new ArrayList<>();
      for (CriterionSpec criterion : data.criteria()) {
        List<Item> items = switch (criterion.kind()) {
          case MIN_SURPLUS -> List.of(atLeast(null, surplus, criterion.amountCents()));
          case MIN_RESERVE -> List.of(atLeast(null, balance,
              criterion.amountCents() != null ? criterion.amountCents() : criterion.months() * averageExpense));
          case MIN_SAVINGS_RATE -> List.of(atLeast(null, surplus, ceilPercent(criterion.percent(), revenue)));
          case MAX_INSTALLMENT_LOAD -> List.of(atMost(null, installments, criterion.percent() * revenue / 100));
          case CARD_INVOICE_CEILING -> cardItems(data, criterion, month);
          case CATEGORY_GOALS -> goalItems(data, month, goal -> goal.kind() == TransactionType.SAIDA && goal.categoryId() != null);
          case TOTAL_SPENDING_GOALS -> goalItems(data, month, goal -> goal.kind() == TransactionType.SAIDA && goal.categoryId() == null);
          case REVENUE_GOALS -> goalItems(data, month, goal -> goal.kind() == TransactionType.ENTRADA);
        };
        checks.add(new Check(criterion.id(), criterion.kind(), criterion.required(),
            items.stream().allMatch(Item::passed), items));
      }
      result.add(new Month(month.toString(), revenue, expense, surplus, installments, balance, checks));
    }
    return result;
  }

  /** Patrimônio no fim do mês: o lançado mais os pendentes, que contam a partir de hoje. */
  private static long endBalance(Data data, YearMonth month) {
    LocalDate end = month.atEndOfMonth();
    long balance = data.realizedEndBalance().getOrDefault(month, 0L);
    if (end.isBefore(data.today())) {
      return balance;
    }
    for (Flow flow : data.flows()) {
      if (flow.pending() && !(flow.date().isAfter(data.today()) && flow.date().isAfter(end))) {
        balance += signed(flow);
      }
    }
    return balance;
  }

  private static List<Item> cardItems(Data data, CriterionSpec criterion, YearMonth month) {
    Card card = data.cards().get(criterion.accountId());
    if (card == null) {
      return List.of();
    }
    long invoice = 0;
    for (Flow flow : data.flows()) {
      if (card.id().equals(flow.accountId())
          && CardInvoiceService.invoiceMonth(flow.date(), card.closingDay()).equals(month)) {
        invoice -= signed(flow);
      }
    }
    return List.of(atMost(card.label(), invoice, criterion.amountCents()));
  }

  /** Um item por meta que vale no mês, com o lançado mais o pendente do período dela. */
  private static List<Item> goalItems(Data data, YearMonth month, Predicate<GoalSpec> filter) {
    List<Item> items = new ArrayList<>();
    for (GoalSpec goal : data.goals()) {
      if (!filter.test(goal) || !inEffect(goal, month)) {
        continue;
      }
      long actual = sum(data, flow -> flow.type() == goal.kind()
          && (goal.categoryId() == null || Objects.equals(goal.categoryId(), flow.categoryId()))
          && (goal.period() == GoalPeriod.MONTHLY ? inMonth(flow, month) : flow.date().getYear() == month.getYear()));
      String label = (goal.categoryLabel() != null ? goal.categoryLabel()
          : goal.kind() == TransactionType.SAIDA ? "Gasto total" : "Receita total")
          + (goal.period() == GoalPeriod.YEARLY ? " no ano" : "");
      items.add(goal.kind() == TransactionType.SAIDA
          ? atMost(label, actual, goal.amountCents())
          : atLeast(label, actual, goal.amountCents()));
    }
    return items;
  }

  private static boolean inEffect(GoalSpec goal, YearMonth month) {
    LocalDate unit = goal.period() == GoalPeriod.MONTHLY ? month.atDay(1) : LocalDate.of(month.getYear(), 1, 1);
    return !goal.startsOn().isAfter(unit) && (goal.endsOn() == null || !goal.endsOn().isBefore(unit));
  }

  private static long ceilPercent(int percent, long revenue) {
    return Math.max(0, (percent * revenue + 99) / 100);
  }

  private static Item atLeast(String label, long actual, long limit) {
    return new Item(label, actual, limit, actual >= limit);
  }

  private static Item atMost(String label, long actual, long limit) {
    return new Item(label, actual, limit, actual <= limit);
  }

  private static boolean inMonth(Flow flow, YearMonth month) {
    return YearMonth.from(flow.date()).equals(month);
  }

  private static long signed(Flow flow) {
    return flow.type() == TransactionType.ENTRADA ? flow.amountCents() : -flow.amountCents();
  }

  private static long sum(Data data, Predicate<Flow> filter) {
    return data.flows().stream().filter(filter).mapToLong(Flow::amountCents).sum();
  }
}
