package api.financas.services;

import api.financas.dtos.response.ProjectionResponse.Check;
import api.financas.dtos.response.ProjectionResponse.Item;
import api.financas.dtos.response.ProjectionResponse.Month;
import api.financas.enums.CriterionKind;
import api.financas.enums.GoalKind;
import api.financas.enums.GoalPeriod;
import api.financas.enums.TransactionType;

import java.time.LocalDate;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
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

  /** Uma meta de gasto ou de receita; a poupança e a reserva não entram nos critérios. */
  record GoalSpec(GoalKind kind, UUID categoryId, String categoryLabel, GoalPeriod period, long amountCents,
                  LocalDate startsOn, LocalDate endsOn) { }

  record CriterionSpec(UUID id, CriterionKind kind, boolean required, Long amountCents, Integer percent,
                       Integer months, UUID accountId) { }

  /**
   * Dados da avaliação. {@code realizedEndBalance} é o patrimônio no fim de cada mês só com o que
   * já foi lançado (inclusive parcelas futuras); os pendentes se somam a ele aqui.
   * {@code realizedReserveEnd} é o mesmo, só nas contas de reserva ({@code reserveAccounts}; ADR
   * 0030). {@code firstMonth} é o mês da conta aberta mais cedo: os meses antes dele não entram no
   * gasto médio. {@code savings} é o que a previsão do disponível usa (ADR 0037).
   */
  record Data(LocalDate today, List<Flow> flows, Map<YearMonth, Long> realizedEndBalance, Map<UUID, Card> cards,
              List<GoalSpec> goals, List<CriterionSpec> criteria, Set<UUID> reserveAccounts,
              Map<YearMonth, Long> realizedReserveEnd, YearMonth firstMonth, Savings savings) {

    Data withExtra(List<Flow> extra) {
      List<Flow> all = new ArrayList<>(flows);
      all.addAll(extra);
      return new Data(today, all, realizedEndBalance, cards, goals, criteria, reserveAccounts, realizedReserveEnd,
          firstMonth, savings);
    }
  }

  /** Uma meta de poupança: {@code amountCents} ou {@code percent} das receitas da categoria (ou de todas). */
  record SavingsGoal(UUID categoryId, Long amountCents, Integer percent, LocalDate startsOn, LocalDate endsOn) { }

  /** Uma meta de reserva: {@code amountCents} ou {@code months} meses do gasto médio. */
  record ReserveGoal(Long amountCents, Integer months, LocalDate startsOn, LocalDate endsOn) { }

  /**
   * O que separa o disponível do resto (ADR 0037): os investimentos fora dele e o saldo deles no fim de
   * cada mês, só com o lançado; o que as transferências puseram na reserva e nesses investimentos em
   * cada mês; e as metas de poupança e de reserva.
   */
  record Savings(Set<UUID> investedAccounts, Map<YearMonth, Long> realizedInvestedEnd,
                 Map<YearMonth, Long> reserveTransfers, Map<YearMonth, Long> investedTransfers,
                 List<SavingsGoal> goals, List<ReserveGoal> reserveGoals) {
    static final Savings NONE = new Savings(Set.of(), Map.of(), Map.of(), Map.of(), List.of(), List.of());
  }

  /** As três partes do patrimônio no fim de um mês, o que a previsão guarda nele e o que não coube. */
  record Parts(long available, long reserve, long invested, long plannedSavings, long missingSavings) { }

  /** Quantos meses anteriores entram no gasto médio da reserva (ADR 0030). */
  static final int AVERAGE_MONTHS = 6;

  /** Gasto médio mensal e quantos meses entraram nele. */
  record Average(long cents, int months) { }

  /**
   * Gasto médio dos {@code span} meses antes de {@code month} (ADR 0030). Os meses antes da primeira
   * conta não contam; nos meses que já acabaram, só o lançado; nos outros, também os planejados.
   */
  static Average averageExpense(Data data, YearMonth month, int span) {
    long total = 0;
    int counted = 0;
    for (int back = 1; back <= span; back++) {
      YearMonth previous = month.minusMonths(back);
      if (data.firstMonth() != null && previous.isBefore(data.firstMonth())) {
        continue;
      }
      counted++;
      total += monthTotal(data, previous, TransactionType.SAIDA);
    }
    return new Average(counted == 0 ? 0 : Math.round((double) total / counted), counted);
  }

  /** Receitas ou despesas do mês; num mês que já acabou, só o lançado. */
  static long monthTotal(Data data, YearMonth month, TransactionType type) {
    boolean ended = month.atEndOfMonth().isBefore(data.today());
    return sum(data, flow -> inMonth(flow, month) && flow.type() == type && !(ended && flow.pending()));
  }

  /**
   * A reserva no fim do mês: o saldo das contas de reserva, com os pendentes delas; sem contas de
   * reserva, o patrimônio total (ADR 0030). Não supõe nada guardado.
   */
  static long reserveEnd(Data data, YearMonth month) {
    if (data.reserveAccounts().isEmpty()) {
      return endBalance(data, month);
    }
    return data.realizedReserveEnd().getOrDefault(month, 0L)
        + pendingUntil(data, month, flow -> data.reserveAccounts().contains(flow.accountId()));
  }

  /**
   * O disponível, a reserva e o investido no fim de cada mês pedido (ADR 0037). Do mês atual em diante,
   * supõe que o que falta da meta de poupança do mês sai do disponível e vai para a reserva, até ela
   * completar a meta de reserva, e depois para os investimentos. Só guarda o que cabe no disponível:
   * o resto da meta fica em {@code missingSavings} e não passa para o mês seguinte. O patrimônio não
   * muda. Num mês encerrado, valem os saldos lançados.
   */
  static Map<YearMonth, Parts> parts(Data data, List<YearMonth> months) {
    Map<YearMonth, Parts> result = new HashMap<>();
    YearMonth current = YearMonth.from(data.today());
    YearMonth last = months.getLast();
    for (YearMonth month : months) {
      if (month.isBefore(current)) {
        result.put(month, recordedParts(data, month));
      }
    }
    long toReserve = 0;
    long toInvested = 0;
    // A previsão acumula desde o mês atual, mesmo que o primeiro mês pedido seja depois dele.
    for (YearMonth month = current; !month.isAfter(last); month = month.plusMonths(1)) {
      Parts recorded = recordedParts(data, month);
      long reserve = recorded.reserve() + toReserve;
      long available = recorded.available() - toReserve - toInvested;
      long missing = Math.max(0, savingsTarget(data, month) - Math.max(0, savedIn(data, month)));
      long planned = Math.min(missing, Math.max(0, available));
      Long target = reserveTarget(data, month);
      long reservePart = target == null ? planned : Math.min(planned, Math.max(0, target - reserve));
      toReserve += reservePart;
      toInvested += planned - reservePart;
      result.put(month, new Parts(available - planned, reserve + reservePart,
          recorded.invested() + toInvested, planned, missing - planned));
    }
    return result;
  }

  /** As três partes com o lançado e os pendentes de cada conta, sem supor nada guardado. */
  private static Parts recordedParts(Data data, YearMonth month) {
    Set<UUID> investedAccounts = data.savings().investedAccounts();
    long reserve = data.realizedReserveEnd().getOrDefault(month, 0L)
        + pendingUntil(data, month, flow -> data.reserveAccounts().contains(flow.accountId()));
    long invested = data.savings().realizedInvestedEnd().getOrDefault(month, 0L)
        + pendingUntil(data, month, flow -> investedAccounts.contains(flow.accountId()));
    return new Parts(endBalance(data, month) - reserve - invested, reserve, invested, 0, 0);
  }

  /**
   * Quanto as metas de poupança do mês pedem: o maior entre a do total e a soma das de categorias, como
   * no calendário (ADR 0036). O que cai direto na reserva ou num investimento não entra na base.
   */
  private static long savingsTarget(Data data, YearMonth month) {
    long total = 0;
    long byCategory = 0;
    for (SavingsGoal goal : data.savings().goals()) {
      if (!inEffect(goal.startsOn(), goal.endsOn(), month.atDay(1))) {
        continue;
      }
      long target = goal.amountCents() != null ? goal.amountCents()
          : ceilPercent(goal.percent(), sum(data, flow -> inMonth(flow, month) && flow.type() == TransactionType.ENTRADA
              && (goal.categoryId() == null || goal.categoryId().equals(flow.categoryId()))
              && !data.reserveAccounts().contains(flow.accountId())
              && !data.savings().investedAccounts().contains(flow.accountId())));
      if (goal.categoryId() == null) {
        total += target;
      } else {
        byCategory += target;
      }
    }
    return Math.max(total, byCategory);
  }

  /** O já guardado no mês: o que foi para a reserva e, com ela completa, também para os investimentos. */
  private static long savedIn(Data data, YearMonth month) {
    long saved = data.savings().reserveTransfers().getOrDefault(month, 0L);
    Long target = reserveTarget(data, month);
    boolean complete = !data.reserveAccounts().isEmpty() && target != null
        && isReserveComplete(data.realizedReserveEnd().getOrDefault(month, 0L), target);
    return complete ? saved + data.savings().investedTransfers().getOrDefault(month, 0L) : saved;
  }

  /** Uma meta de zero, sem gasto médio ainda, não diz que a reserva está pronta. */
  static boolean isReserveComplete(long reserve, long target) {
    return target > 0 && reserve >= target;
  }

  /** O alvo da meta de reserva do mês; nulo sem meta, ou enquanto não há gasto médio para calculá-lo. */
  private static Long reserveTarget(Data data, YearMonth month) {
    for (ReserveGoal goal : data.savings().reserveGoals()) {
      if (inEffect(goal.startsOn(), goal.endsOn(), month.atDay(1))) {
        long target = goal.amountCents() != null ? goal.amountCents()
            : goal.months() * averageExpense(data, month, AVERAGE_MONTHS).cents();
        return target > 0 ? target : null;
      }
    }
    return null;
  }

  private static boolean inEffect(LocalDate startsOn, LocalDate endsOn, LocalDate unit) {
    return !startsOn.isAfter(unit) && (endsOn == null || !endsOn.isBefore(unit));
  }

  /** O que foi lançado até o fim do mês, sem os pendentes: nas contas de reserva, ou no total. */
  static long realizedReserveEnd(Data data, YearMonth month) {
    return data.reserveAccounts().isEmpty()
        ? data.realizedEndBalance().getOrDefault(month, 0L)
        : data.realizedReserveEnd().getOrDefault(month, 0L);
  }

  /**
   * Avalia os meses. A reserva mínima compara a reserva no fim do mês com os meses do gasto médio
   * dos {@value #AVERAGE_MONTHS} meses anteriores a ele (ADR 0030); com contas de reserva, conta também
   * o que a previsão manda para ela (ADR 0037).
   */
  static List<Month> evaluate(Data data, List<YearMonth> months) {
    Map<YearMonth, Parts> parts = parts(data, months);
    List<long[]> totals = new ArrayList<>();
    for (YearMonth month : months) {
      long revenue = sum(data, flow -> inMonth(flow, month) && flow.type() == TransactionType.ENTRADA);
      long expense = sum(data, flow -> inMonth(flow, month) && flow.type() == TransactionType.SAIDA);
      long installments = sum(data, flow -> inMonth(flow, month) && flow.type() == TransactionType.SAIDA && flow.installment());
      totals.add(new long[] {revenue, expense, installments, endBalance(data, month)});
    }

    List<Month> result = new ArrayList<>();
    for (int index = 0; index < months.size(); index++) {
      YearMonth month = months.get(index);
      long[] row = totals.get(index);
      Parts split = parts.get(month);
      long reserve = data.reserveAccounts().isEmpty() ? row[3] : split.reserve();
      long revenue = row[0];
      long expense = row[1];
      long installments = row[2];
      long balance = row[3];
      long surplus = revenue - expense;
      List<Check> checks = new ArrayList<>();
      for (CriterionSpec criterion : data.criteria()) {
        List<Item> items = switch (criterion.kind()) {
          case MIN_SURPLUS -> List.of(atLeast(null, surplus, criterion.amountCents()));
          case MIN_RESERVE -> List.of(atLeast(null, reserve, criterion.amountCents() != null
              ? criterion.amountCents()
              : criterion.months() * averageExpense(data, month, AVERAGE_MONTHS).cents()));
          case MIN_SAVINGS_RATE -> List.of(atLeast(null, surplus, ceilPercent(criterion.percent(), revenue)));
          case MAX_INSTALLMENT_LOAD -> List.of(atMost(null, installments, criterion.percent() * revenue / 100));
          case CARD_INVOICE_CEILING -> cardItems(data, criterion, month);
          case CATEGORY_GOALS -> goalItems(data, month, goal -> goal.kind() == GoalKind.SAIDA && goal.categoryId() != null);
          case TOTAL_SPENDING_GOALS -> goalItems(data, month, goal -> goal.kind() == GoalKind.SAIDA && goal.categoryId() == null);
          case REVENUE_GOALS -> goalItems(data, month, goal -> goal.kind() == GoalKind.ENTRADA);
        };
        checks.add(new Check(criterion.id(), criterion.kind(), criterion.required(),
            items.stream().allMatch(Item::passed), items));
      }
      result.add(new Month(month.toString(), revenue, expense, surplus, installments, balance, split.available(),
          split.reserve(), split.invested(), split.plannedSavings(), split.missingSavings(), checks));
    }
    return result;
  }

  /** Patrimônio no fim do mês: o lançado mais os pendentes, que contam a partir de hoje. */
  private static long endBalance(Data data, YearMonth month) {
    return data.realizedEndBalance().getOrDefault(month, 0L) + pendingUntil(data, month, flow -> true);
  }

  /** Os pendentes que contam até o fim do mês: nenhum num mês que já acabou; atrasados inclusive. */
  private static long pendingUntil(Data data, YearMonth month, Predicate<Flow> filter) {
    LocalDate end = month.atEndOfMonth();
    if (end.isBefore(data.today())) {
      return 0;
    }
    long total = 0;
    for (Flow flow : data.flows()) {
      if (flow.pending() && filter.test(flow) && !(flow.date().isAfter(data.today()) && flow.date().isAfter(end))) {
        total += signed(flow);
      }
    }
    return total;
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
      long actual = sum(data, flow -> flow.type() == goal.kind().flowType()
          && (goal.categoryId() == null || Objects.equals(goal.categoryId(), flow.categoryId()))
          && (goal.period() == GoalPeriod.MONTHLY ? inMonth(flow, month) : flow.date().getYear() == month.getYear()));
      String label = (goal.categoryLabel() != null ? goal.categoryLabel()
          : goal.kind() == GoalKind.SAIDA ? "Gasto total" : "Receita total")
          + (goal.period() == GoalPeriod.YEARLY ? " no ano" : "");
      items.add(goal.kind() == GoalKind.SAIDA
          ? atMost(label, actual, goal.amountCents())
          : atLeast(label, actual, goal.amountCents()));
    }
    return items;
  }

  private static boolean inEffect(GoalSpec goal, YearMonth month) {
    LocalDate unit = goal.period() == GoalPeriod.MONTHLY ? month.atDay(1) : LocalDate.of(month.getYear(), 1, 1);
    return inEffect(goal.startsOn(), goal.endsOn(), unit);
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
