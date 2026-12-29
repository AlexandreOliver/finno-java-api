package api.financas.services;

import api.financas.dtos.response.ProjectionResponse.GoalCheck;
import api.financas.dtos.response.ProjectionResponse.Month;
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
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.function.Predicate;
import java.util.stream.Collectors;

/**
 * Motor da análise financeira (ADRs 0028 e 0038): avalia as metas mês a mês sobre os fluxos (lançados,
 * planejados pendentes e, na simulação, a compra hipotética). Não acessa o banco: recebe tudo pronto.
 */
final class AnalysisEngine {
  private AnalysisEngine() {
  }

  /**
   * Uma receita ou despesa numa data, em centavos positivos. {@code pending} marca o que ainda não
   * foi lançado (planejados e a compra simulada): conta no patrimônio a partir de hoje.
   * {@code recurring} marca o que veio de um planejado mensal ou anual (ADR 0040).
   */
  record Flow(LocalDate date, TransactionType type, UUID accountId, UUID categoryId, long amountCents,
              boolean installment, boolean pending, boolean recurring) {

    Flow(LocalDate date, TransactionType type, UUID accountId, UUID categoryId, long amountCents,
         boolean installment, boolean pending) {
      this(date, type, accountId, categoryId, amountCents, installment, pending, false);
    }

    /** Custo fixo (ADR 0040): uma parcela, ou uma despesa de um planejado que se repete. */
    boolean fixedExpense() {
      return type == TransactionType.SAIDA && (installment || recurring);
    }
  }

  /** Uma meta de gasto ou de receita; a poupança e a reserva ficam em {@link Savings}. */
  record GoalSpec(UUID id, GoalKind kind, UUID categoryId, String categoryLabel, GoalPeriod period, long amountCents,
                  LocalDate startsOn, LocalDate endsOn) { }

  /**
   * Dados da avaliação. {@code realizedEndBalance} é o patrimônio no fim de cada mês só com o que
   * já foi lançado (inclusive parcelas futuras); os pendentes se somam a ele aqui.
   * {@code realizedReserveEnd} é o mesmo, só nas contas de reserva ({@code reserveAccounts}; ADR
   * 0030). {@code firstMonth} é o mês da conta aberta mais cedo: os meses antes dele não entram no
   * gasto médio. {@code savings} é o que a previsão do disponível usa (ADR 0037).
   */
  record Data(LocalDate today, List<Flow> flows, Map<YearMonth, Long> realizedEndBalance,
              List<GoalSpec> goals, Set<UUID> reserveAccounts,
              Map<YearMonth, Long> realizedReserveEnd, YearMonth firstMonth, Savings savings) {

    Data withExtra(List<Flow> extra) {
      List<Flow> all = new ArrayList<>(flows);
      all.addAll(extra);
      return new Data(today, all, realizedEndBalance, goals, reserveAccounts, realizedReserveEnd, firstMonth, savings);
    }
  }

  /** Uma meta de poupança: {@code amountCents} ou {@code percent} das receitas da categoria (ou de todas). */
  record SavingsGoal(UUID categoryId, Long amountCents, Integer percent, LocalDate startsOn, LocalDate endsOn) { }

  /** Uma meta de reserva: {@code amountCents} ou {@code months} meses do gasto médio. */
  record ReserveGoal(UUID id, Long amountCents, Integer months, LocalDate startsOn, LocalDate endsOn) { }

  /**
   * O que separa o disponível do resto (ADR 0037): os investimentos fora dele e o saldo deles no fim de
   * cada mês, só com o lançado; o que as transferências puseram na reserva e nesses investimentos em
   * cada mês; as metas de poupança e de reserva; e o que foi emprestado e ainda não voltou no fim de cada
   * mês, que a previsão não supõe receber de volta (ADR 0041).
   */
  record Savings(Set<UUID> investedAccounts, Map<YearMonth, Long> realizedInvestedEnd,
                 Map<YearMonth, Long> reserveTransfers, Map<YearMonth, Long> investedTransfers,
                 List<SavingsGoal> goals, List<ReserveGoal> reserveGoals, Map<YearMonth, Long> realizedReceivableEnd) {
    Savings(Set<UUID> investedAccounts, Map<YearMonth, Long> realizedInvestedEnd,
            Map<YearMonth, Long> reserveTransfers, Map<YearMonth, Long> investedTransfers,
            List<SavingsGoal> goals, List<ReserveGoal> reserveGoals) {
      this(investedAccounts, realizedInvestedEnd, reserveTransfers, investedTransfers, goals, reserveGoals, Map.of());
    }

    static final Savings NONE = new Savings(Set.of(), Map.of(), Map.of(), Map.of(), List.of(), List.of());
  }

  /**
   * As partes do patrimônio no fim de um mês, o que a previsão guarda nele, o que não coube e, num
   * mês sem renda, o que saiu da reserva (ADR 0039).
   */
  record Parts(long available, long reserve, long invested, long receivable, long plannedSavings, long missingSavings, long reserveUsed) { }

  /** Quantos meses anteriores entram no gasto médio da reserva (ADR 0030). */
  static final int AVERAGE_MONTHS = 6;

  /** Gasto médio mensal e quantos meses entraram nele. */
  record Average(long cents, int months) { }

  /**
   * Gasto médio dos {@code span} meses antes de {@code month} (ADR 0030). Os meses antes da primeira
   * conta não contam; nos meses que já acabaram, só o lançado; nos outros, também os planejados.
   */
  static Average averageExpense(Data data, YearMonth month, int span) {
    return averageExpense(data, month, span, flow -> true);
  }

  /** {@link #averageExpense(Data, YearMonth, int)} só das despesas escolhidas, nos mesmos meses. */
  static Average averageExpense(Data data, YearMonth month, int span, Predicate<Flow> filter) {
    long total = 0;
    int counted = 0;
    for (int back = 1; back <= span; back++) {
      YearMonth previous = month.minusMonths(back);
      if (data.firstMonth() != null && previous.isBefore(data.firstMonth())) {
        continue;
      }
      counted++;
      total += monthTotal(data, previous, TransactionType.SAIDA, filter);
    }
    return new Average(counted == 0 ? 0 : Math.round((double) total / counted), counted);
  }

  /** Receitas ou despesas do mês; num mês que já acabou, só o lançado. */
  static long monthTotal(Data data, YearMonth month, TransactionType type) {
    return monthTotal(data, month, type, flow -> true);
  }

  private static long monthTotal(Data data, YearMonth month, TransactionType type, Predicate<Flow> filter) {
    boolean ended = month.atEndOfMonth().isBefore(data.today());
    return sum(data, flow -> inMonth(flow, month) && flow.type() == type && !(ended && flow.pending()) && filter.test(flow));
  }

  /**
   * A reserva no fim do mês: o saldo das contas de reserva, com os pendentes delas; sem contas de
   * reserva, o patrimônio sem o emprestado (ADRs 0030 e 0041). Não supõe nada guardado.
   */
  static long reserveEnd(Data data, YearMonth month) {
    if (data.reserveAccounts().isEmpty()) {
      return endBalance(data, month) - receivableEnd(data, month);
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
   *
   * <p>Num mês sem renda (ADR 0039), não supõe nada guardado, e o que falta no disponível sai da reserva,
   * enquanto houver.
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
    Set<YearMonth> income = incomeMonths(data, last);
    long toReserve = 0;
    long toInvested = 0;
    // A previsão acumula desde o mês atual, mesmo que o primeiro mês pedido seja depois dele.
    for (YearMonth month = current; !month.isAfter(last); month = month.plusMonths(1)) {
      Parts recorded = recordedParts(data, month);
      long reserve = recorded.reserve() + toReserve;
      long available = recorded.available() - toReserve - toInvested;
      if (!income.contains(month)) {
        long used = Math.min(Math.max(0, -available), Math.max(0, reserve));
        toReserve -= used;
        result.put(month, new Parts(available + used, reserve - used, recorded.invested() + toInvested,
            recorded.receivable(), 0, 0, used));
        continue;
      }
      long missing = Math.max(0, savingsTarget(data, month) - Math.max(0, savedIn(data, month)));
      long planned = Math.min(missing, Math.max(0, available));
      Long target = reserveTarget(data, month);
      long reservePart = target == null ? planned : Math.min(planned, Math.max(0, target - reserve));
      toReserve += reservePart;
      toInvested += planned - reservePart;
      result.put(month, new Parts(available - planned, reserve + reservePart,
          recorded.invested() + toInvested, recorded.receivable(), planned, missing - planned, 0));
    }
    return result;
  }

  /** Um mês tem renda quando recebe pelo menos 1/{@value} da receita mensal típica (ADR 0039). */
  static final int INCOME_FRACTION = 3;

  /**
   * Os meses com renda até {@code last}, a partir de 6 meses antes do atual (ADR 0039): os que recebem, fora
   * da reserva e dos investimentos, pelo menos um terço da receita típica. Assim, um rendimento ou uma venda
   * pequena não vale como salário. A típica é a maior entre a média dos meses encerrados e a dos meses do
   * atual em diante, sem contar os que não recebem nada.
   */
  static Set<YearMonth> incomeMonths(Data data, YearMonth last) {
    YearMonth current = YearMonth.from(data.today());
    Map<YearMonth, Long> received = new HashMap<>();
    for (YearMonth month = current.minusMonths(AVERAGE_MONTHS); !month.isAfter(last); month = month.plusMonths(1)) {
      YearMonth target = month;
      boolean ended = month.isBefore(current);
      received.put(month, sum(data, flow -> inMonth(flow, target) && flow.type() == TransactionType.ENTRADA
          && !(ended && flow.pending()) && !data.reserveAccounts().contains(flow.accountId())
          && !data.savings().investedAccounts().contains(flow.accountId())));
    }
    double typical = Math.max(averageReceived(received, month -> month.isBefore(current)),
        averageReceived(received, month -> !month.isBefore(current)));
    return received.entrySet().stream()
        .filter(entry -> entry.getValue() > 0 && entry.getValue() * INCOME_FRACTION >= typical)
        .map(Map.Entry::getKey)
        .collect(Collectors.toSet());
  }

  private static double averageReceived(Map<YearMonth, Long> received, Predicate<YearMonth> filter) {
    return received.entrySet().stream().filter(entry -> filter.test(entry.getKey()) && entry.getValue() > 0)
        .mapToLong(Map.Entry::getValue).average().orElse(0);
  }

  /** O emprestado no fim do mês (ADR 0041). Não há planejados nessa conta. */
  private static long receivableEnd(Data data, YearMonth month) {
    return data.savings().realizedReceivableEnd().getOrDefault(month, 0L);
  }

  /** As partes com o lançado e os pendentes de cada conta, sem supor nada guardado. */
  private static Parts recordedParts(Data data, YearMonth month) {
    Set<UUID> investedAccounts = data.savings().investedAccounts();
    long reserve = data.realizedReserveEnd().getOrDefault(month, 0L)
        + pendingUntil(data, month, flow -> data.reserveAccounts().contains(flow.accountId()));
    long invested = data.savings().realizedInvestedEnd().getOrDefault(month, 0L)
        + pendingUntil(data, month, flow -> investedAccounts.contains(flow.accountId()));
    long receivable = receivableEnd(data, month);
    return new Parts(endBalance(data, month) - reserve - invested - receivable, reserve, invested, receivable, 0, 0, 0);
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

  /** O que foi lançado até o fim do mês, sem os pendentes: nas contas de reserva, ou no total sem o emprestado. */
  static long realizedReserveEnd(Data data, YearMonth month) {
    return data.reserveAccounts().isEmpty()
        ? data.realizedEndBalance().getOrDefault(month, 0L) - receivableEnd(data, month)
        : data.realizedReserveEnd().getOrDefault(month, 0L);
  }

  /**
   * Avalia os meses e as metas de cada um (ADR 0038). A meta de reserva usa a reserva no fim do mês,
   * com o que a previsão manda para ela (ADR 0037); sem contas de reserva, o patrimônio sem o emprestado.
   */
  static List<Month> evaluate(Data data, List<YearMonth> months) {
    Map<YearMonth, Parts> parts = parts(data, months);
    Set<YearMonth> income = incomeMonths(data, months.getLast());
    YearMonth current = YearMonth.from(data.today());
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
      long reserve = data.reserveAccounts().isEmpty() ? row[3] - split.receivable() : split.reserve();
      long revenue = row[0];
      long expense = row[1];
      long installments = row[2];
      long balance = row[3];
      long surplus = revenue - expense;
      List<GoalCheck> goals = flowGoals(data, month);
      // Num mês sem renda, a previsão não supõe nada guardado: a poupança não é avaliada (ADR 0039).
      if (month.isBefore(current) || income.contains(month)) {
        savingsCheck(data, month, split, surplus).ifPresent(goals::add);
      }
      reserveCheck(data, month, reserve).ifPresent(goals::add);
      result.add(new Month(month.toString(), revenue, expense, surplus, installments, balance, split.available(),
          split.reserve(), split.invested(), split.receivable(), split.plannedSavings(), split.missingSavings(), income.contains(month),
          split.reserveUsed(), goals));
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

  /** As metas de gasto e de receita que valem no mês, com o lançado mais o pendente do período de cada uma. */
  private static List<GoalCheck> flowGoals(Data data, YearMonth month) {
    List<GoalCheck> checks = new ArrayList<>();
    for (GoalSpec goal : data.goals()) {
      if (!inEffect(goal, month)) {
        continue;
      }
      long actual = sum(data, flow -> flow.type() == goal.kind().flowType()
          && (goal.categoryId() == null || Objects.equals(goal.categoryId(), flow.categoryId()))
          && (goal.period() == GoalPeriod.MONTHLY ? inMonth(flow, month) : flow.date().getYear() == month.getYear()));
      boolean met = goal.kind() == GoalKind.SAIDA ? actual <= goal.amountCents() : actual >= goal.amountCents();
      checks.add(new GoalCheck(goal.id(), goal.kind(), goal.categoryLabel(), goal.period(), actual, goal.amountCents(), met));
    }
    return checks;
  }

  /**
   * A poupança do mês, com todas as metas dela juntas. Do mês atual em diante, é cumprida quando o que
   * falta guardar cabe no disponível; num mês encerrado, quando foi guardado.
   */
  private static Optional<GoalCheck> savingsCheck(Data data, YearMonth month, Parts parts, long surplus) {
    long target = savingsTarget(data, month);
    if (target <= 0) {
      return Optional.empty();
    }
    long actual;
    if (month.isBefore(YearMonth.from(data.today()))) {
      actual = data.reserveAccounts().isEmpty() ? surplus : savedIn(data, month);
    } else {
      actual = target - parts.missingSavings();
    }
    return Optional.of(new GoalCheck(null, GoalKind.SAVINGS, null, GoalPeriod.MONTHLY, actual, target, actual >= target));
  }

  private static Optional<GoalCheck> reserveCheck(Data data, YearMonth month, long reserve) {
    Long target = reserveTarget(data, month);
    if (target == null) {
      return Optional.empty();
    }
    UUID id = data.savings().reserveGoals().stream()
        .filter(goal -> inEffect(goal.startsOn(), goal.endsOn(), month.atDay(1)))
        .findFirst().orElseThrow().id();
    return Optional.of(new GoalCheck(id, GoalKind.EMERGENCY_RESERVE, null, GoalPeriod.MONTHLY, reserve, target, reserve >= target));
  }

  private static boolean inEffect(GoalSpec goal, YearMonth month) {
    LocalDate unit = goal.period() == GoalPeriod.MONTHLY ? month.atDay(1) : LocalDate.of(month.getYear(), 1, 1);
    return inEffect(goal.startsOn(), goal.endsOn(), unit);
  }

  private static long ceilPercent(int percent, long revenue) {
    return Math.max(0, (percent * revenue + 99) / 100);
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
