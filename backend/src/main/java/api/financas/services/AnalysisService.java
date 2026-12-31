package api.financas.services;

import api.financas.dtos.request.SimulationRequest;
import api.financas.dtos.response.ProjectionResponse;
import api.financas.dtos.response.ProjectionResponse.GoalCheck;
import api.financas.dtos.response.ProjectionResponse.Month;
import api.financas.dtos.response.SimulationResponse;
import api.financas.dtos.response.SimulationResponse.BrokenGoal;
import api.financas.dtos.response.SimulationResponse.MonthSummary;
import api.financas.dtos.response.SimulationResponse.Option;
import api.financas.dtos.response.SimulationResponse.Shortage;
import api.financas.dtos.response.StatisticsResponse;
import api.financas.entity.AccountEntity;
import api.financas.entity.CategoryEntity;
import api.financas.entity.GoalEntity;
import api.financas.entity.UserEntity;
import api.financas.enums.AccountType;
import api.financas.enums.GoalKind;
import api.financas.enums.GoalPeriod;
import api.financas.enums.MoneyBucket;
import api.financas.enums.MovementKind;
import api.financas.enums.TransactionType;
import api.financas.persistence.AccountRepository;
import api.financas.persistence.CategoryRepository;
import api.financas.persistence.GoalRepository;
import api.financas.persistence.LedgerEntryRepository;
import api.financas.persistence.summary.AnalysisEntry;
import api.financas.services.AnalysisEngine.Data;
import api.financas.services.AnalysisEngine.Flow;
import api.financas.services.AnalysisEngine.GoalSpec;
import api.financas.services.AnalysisEngine.ReserveGoal;
import api.financas.services.AnalysisEngine.Savings;
import api.financas.services.AnalysisEngine.SavingsGoal;
import api.financas.services.PlannedItemService.PendingAmount;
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
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * Análise financeira (ADRs 0028 e 0038): projeção mês a mês com as metas e simulação de uma compra em
 * 1x, 2x, 3x... Lê o livro-razão, os planejados pendentes e as metas, e entrega tudo ao
 * {@link AnalysisEngine}.
 */
@Service
@RequiredArgsConstructor
public class AnalysisService {
  /** Quantos meses a projeção pode mostrar de uma vez. */
  static final int MAX_MONTHS = 24;
  /** Até quantas parcelas a simulação testa. */
  static final int MAX_SIMULATED_INSTALLMENTS = 24;
  /** Meses avaliados na simulação, a partir do atual, além das parcelas da compra. */
  static final int SIMULATION_MONTHS = 12;

  private final LedgerEntryRepository ledgerEntryRepository;
  private final AccountRepository accountRepository;
  private final CategoryRepository categoryRepository;
  private final GoalRepository goalRepository;
  private final PlannedItemService plannedItemService;

  /** Projeção de {@code months} meses a partir de {@code from} (o mês atual, quando nulo). */
  @Transactional(readOnly = true)
  public ProjectionResponse projection(UserEntity owner, YearMonth from, Integer months, String timeZone) {
    ZoneId zone = OccurrenceTime.zone(timeZone);
    LocalDate today = LocalDate.now(zone);
    YearMonth first = from == null ? YearMonth.from(today) : from;
    int count = months == null ? 12 : months;
    if (count < 1 || count > MAX_MONTHS) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A projeção vai de 1 a " + MAX_MONTHS + " meses.");
    }
    if (first.getYear() < 2000 || first.getYear() > 2100) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Mês fora do intervalo aceito.");
    }
    List<YearMonth> range = monthsBetween(first, first.plusMonths(count - 1L));
    Data data = load(owner, range, today, timeZone);
    return new ProjectionResponse(today.toString(), AnalysisEngine.evaluate(data, range));
  }

  /**
   * Simula a compra em cada número de parcelas, de 1 até o máximo pedido, nos meses do atual até o
   * fim das parcelas (pelo menos {@value #SIMULATION_MONTHS}). Entre as opções que não usam a
   * reserva nem os investimentos (ADR 0037), recomenda a que faz descumprir menos metas; no empate, a de
   * menos parcelas (ADR 0038).
   *
   * <p>Julga só até o último mês com renda prevista (ADR 0039): depois dele, a falta de receitas é do que
   * ainda não foi planejado. As parcelas que caem depois precisam caber no que sobra no fim dele.
   */
  @Transactional(readOnly = true)
  public SimulationResponse simulate(UserEntity owner, SimulationRequest request, String timeZone) {
    ZoneId zone = OccurrenceTime.zone(timeZone);
    LocalDate today = LocalDate.now(zone);
    YearMonth current = YearMonth.from(today);
    AccountEntity account = accountRepository.findById(request.accountId())
        .filter(found -> found.getOwner().getId().equals(owner.getId()))
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Local não encontrado."));
    LoanService.requireNotReceivable(account);
    AccountService.requireInNetWorth(account);
    CategoryEntity category = categoryRepository.findVisibleById(request.categoryId(), owner.getId())
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Categoria não encontrada."));
    if (category.getAppliesTo() != TransactionType.SAIDA) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Escolha uma categoria de despesa.");
    }
    int maxInstallments = request.maxInstallments() == null ? 1 : request.maxInstallments();
    if (maxInstallments < 1 || maxInstallments > MAX_SIMULATED_INSTALLMENTS) {
      throw new ResponseStatusException(
          HttpStatus.BAD_REQUEST, "A simulação testa de 1 a " + MAX_SIMULATED_INSTALLMENTS + " parcelas.");
    }
    if (maxInstallments > 1 && account.getType() != AccountType.CREDIT_CARD) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Só compras no cartão de crédito podem ser parceladas.");
    }
    if (maxInstallments > request.amountCents()) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Cada parcela precisa ter pelo menos um centavo.");
    }
    YearMonth purchaseMonth = YearMonth.from(request.date());
    if (purchaseMonth.isBefore(current) || purchaseMonth.isAfter(current.plusMonths(SIMULATION_MONTHS - 1L))) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A data da compra vai do mês atual até daqui a 11 meses.");
    }
    YearMonth last = purchaseMonth.plusMonths(maxInstallments - 1L);
    YearMonth minimumLast = current.plusMonths(SIMULATION_MONTHS - 1L);
    List<YearMonth> range = monthsBetween(current, last.isAfter(minimumLast) ? last : minimumLast);

    Data data = load(owner, range, today, timeZone);
    List<Month> baseline = AnalysisEngine.evaluate(data, range);
    Set<YearMonth> income = AnalysisEngine.incomeMonths(data, range.getLast());
    YearMonth lastIncome = range.stream().filter(income::contains).reduce((first, second) -> second).orElse(null);
    YearMonth judgedUntil = lastIncome == null ? current : lastIncome;
    int judged = range.indexOf(judgedUntil) + 1;
    List<Month> judgedBaseline = baseline.subList(0, judged);
    List<Month> laterBaseline = baseline.subList(judged, baseline.size());
    Set<String> alreadyBroken = brokenGoals(judgedBaseline).keySet();

    List<Option> options = new ArrayList<>();
    for (int count = 1; count <= maxInstallments; count++) {
      long total = count == 1 && request.cashAmountCents() != null ? request.cashAmountCents() : request.amountCents();
      long part = total / count;
      long remainder = total % count;
      List<Flow> purchase = new ArrayList<>();
      for (int k = 0; k < count; k++) {
        purchase.add(new Flow(request.date().plusMonths(k), TransactionType.SAIDA, account.getId(), category.getId(),
            part + (k == 0 ? remainder : 0), count > 1, true));
      }
      List<Month> all = AnalysisEngine.evaluate(data.withExtra(purchase), range);
      List<Month> evaluated = all.subList(0, judged);
      List<Month> later = all.subList(judged, all.size());
      List<Flow> lateInstallments = purchase.stream().filter(flow -> YearMonth.from(flow.date()).isAfter(judgedUntil)).toList();
      // O que a previsão guardaria no último mês ainda pode pagar as parcelas que vêm depois.
      long left = Math.max(0, evaluated.getLast().availableCents() + evaluated.getLast().plannedSavingsCents());
      long uncovered = Math.max(0, lateInstallments.stream().mapToLong(Flow::amountCents).sum() - left);
      Map<String, BrokenGoal> broken = brokenGoals(evaluated);
      Month lowest = evaluated.stream().min(Comparator.comparingLong(Month::endBalanceCents)).orElseThrow();
      Month lowestAvailable = evaluated.stream().min(Comparator.comparingLong(Month::availableCents)).orElseThrow();
      options.add(new Option(
          count,
          total,
          part,
          part + remainder,
          purchaseMonth.plusMonths(count - 1L).toString(),
          lowest.endBalanceCents(),
          lowest.month(),
          lowestAvailable.availableCents(),
          lowestAvailable.month(),
          account.bucket() != MoneyBucket.AVAILABLE || drainsAvailable(judgedBaseline, evaluated)
              || reserveUsed(evaluated) > reserveUsed(judgedBaseline) || uncovered > 0,
          Math.max(0, plannedSavings(judgedBaseline) - plannedSavings(evaluated)),
          lateInstallments.size(),
          uncovered,
          reserveCoversUntil(later),
          Math.max(0, reserveUsed(later) - reserveUsed(laterBaseline)),
          (int) broken.keySet().stream().filter(alreadyBroken::contains).count(),
          broken.entrySet().stream().filter(entry -> !alreadyBroken.contains(entry.getKey())).map(Map.Entry::getValue).toList(),
          evaluated.stream().map(month -> new MonthSummary(month.month(), month.surplusCents(), month.endBalanceCents(),
              month.availableCents())).toList()
      ));
    }
    Integer recommended = options.stream()
        .filter(option -> !option.usesReserve())
        .min(Comparator.comparingInt((Option option) -> option.brokenGoals().size()).thenComparingInt(Option::installments))
        .map(Option::installments)
        .orElse(null);
    return new SimulationResponse(range.getFirst().toString(), judgedUntil.toString(), recommended,
        judgedBaseline.stream().anyMatch(month -> month.goals().stream().anyMatch(AnalysisService::weighs)),
        lastIncome != null, laterBaseline.isEmpty() ? null : laterBaseline.getFirst().month(),
        judgedBaseline.stream().filter(month -> month.availableCents() < 0)
            .min(Comparator.comparingLong(Month::availableCents))
            .map(month -> new Shortage(month.month(), -month.availableCents())).orElse(null),
        reserveCoversUntil(laterBaseline), options);
  }

  /**
   * A reserva de emergência no fim do mês (ADR 0030), para a meta de reserva.
   *
   * @param realizedCents        o lançado até o fim do mês, nas contas de reserva (ou no total)
   * @param pendingCents         os planejados pendentes dessas contas até o fim do mês
   * @param averageExpenseCents  gasto médio dos {@value AnalysisEngine#AVERAGE_MONTHS} meses anteriores
   * @param monthlyGrowthCents   quanto a reserva cresceu por mês, em média, nos 6 meses anteriores
   *                             (transferências e rendimentos); zero sem histórico
   */
  public record ReserveStatus(boolean usesReserveAccounts, long realizedCents, long pendingCents,
                              long averageExpenseCents, long monthlyGrowthCents) { }

  /** A reserva de emergência no fim do mês, com o gasto médio e o ritmo de crescimento. */
  @Transactional(readOnly = true)
  public ReserveStatus reserveStatus(UserEntity owner, YearMonth month, String timeZone) {
    LocalDate today = LocalDate.now(OccurrenceTime.zone(timeZone));
    Data data = load(owner, List.of(month), today, timeZone);
    long realized = AnalysisEngine.realizedReserveEnd(data, month);
    long total = AnalysisEngine.reserveEnd(data, month);
    YearMonth start = month.minusMonths(AnalysisEngine.AVERAGE_MONTHS + 1L);
    if (data.firstMonth() != null && start.isBefore(data.firstMonth())) {
      start = data.firstMonth();
    }
    YearMonth previous = month.minusMonths(1);
    long span = start.until(previous, java.time.temporal.ChronoUnit.MONTHS);
    long growth = span < 1 ? 0
        : (AnalysisEngine.realizedReserveEnd(data, previous) - AnalysisEngine.realizedReserveEnd(data, start)) / span;
    return new ReserveStatus(!data.reserveAccounts().isEmpty(), realized, total - realized,
        AnalysisEngine.averageExpense(data, month, AnalysisEngine.AVERAGE_MONTHS).cents(), growth);
  }

  /** Indicadores em relação ao mês (o atual, quando nulo): gasto médio, gasto anual, reserva (ADR 0030), custo fixo e custo mínimo (ADR 0040). */
  @Transactional(readOnly = true)
  public StatisticsResponse statistics(UserEntity owner, YearMonth reference, String timeZone) {
    LocalDate today = LocalDate.now(OccurrenceTime.zone(timeZone));
    YearMonth month = reference == null ? YearMonth.from(today) : reference;
    if (month.getYear() < 2000 || month.getYear() > 2100) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Mês fora do intervalo aceito.");
    }
    YearMonth january = YearMonth.of(month.getYear() - 1, 1);
    Data data = load(owner, monthsBetween(january, month), today, timeZone);
    AnalysisEngine.Average average6 = AnalysisEngine.averageExpense(data, month, 6);
    AnalysisEngine.Average average12 = AnalysisEngine.averageExpense(data, month, 12);
    AnalysisEngine.Average fixed12 = AnalysisEngine.averageExpense(data, month, 12, Flow::fixedExpense);
    Set<UUID> essential = categoryRepository.findEssentialIds(owner.getId());
    long essential6 = AnalysisEngine.averageExpense(data, month, 6, flow -> essential.contains(flow.categoryId())).cents();
    long revenue12 = 0;
    long expense12 = 0;
    int counted12 = 0;
    for (int back = 1; back <= 12; back++) {
      YearMonth previous = month.minusMonths(back);
      if (data.firstMonth() != null && previous.isBefore(data.firstMonth())) {
        continue;
      }
      counted12++;
      revenue12 += AnalysisEngine.monthTotal(data, previous, TransactionType.ENTRADA);
      expense12 += AnalysisEngine.monthTotal(data, previous, TransactionType.SAIDA);
    }
    long yearToDate = realizedExpense(data, YearMonth.of(month.getYear(), 1), month);
    long previousYear = realizedExpense(data, YearMonth.of(month.getYear() - 1, 1), YearMonth.of(month.getYear() - 1, 12));
    long reserve = AnalysisEngine.realizedReserveEnd(data, month);
    long averageRevenue12 = counted12 == 0 ? 0 : Math.round((double) revenue12 / counted12);
    return new StatisticsResponse(
        month.toString(),
        average6.cents(),
        average6.months(),
        average12.cents(),
        average12.months(),
        averageRevenue12,
        revenue12 == 0 ? null : (int) Math.round(100.0 * (revenue12 - expense12) / revenue12),
        yearToDate,
        previousYear,
        reserve,
        !data.reserveAccounts().isEmpty(),
        monthsCovered(reserve, average6.cents()),
        fixed12.cents(),
        averageRevenue12 == 0 ? null : (int) Math.round(100.0 * fixed12.cents() / averageRevenue12),
        essential.size(),
        essential6,
        monthsCovered(reserve, essential6)
    );
  }

  /** Quantos meses do gasto a reserva cobre, com uma casa decimal; nulo sem gasto. */
  private static Double monthsCovered(long reserve, long monthlyCents) {
    return monthlyCents == 0 ? null : Math.round(10.0 * Math.max(0, reserve) / monthlyCents) / 10.0;
  }

  /** Gasto lançado de {@code from} a {@code to}, sem os planejados. */
  private static long realizedExpense(Data data, YearMonth from, YearMonth to) {
    return data.flows().stream()
        .filter(flow -> !flow.pending() && flow.type() == TransactionType.SAIDA)
        .filter(flow -> {
          YearMonth month = YearMonth.from(flow.date());
          return !month.isBefore(from) && !month.isAfter(to);
        })
        .mapToLong(Flow::amountCents)
        .sum();
  }

  /** A compra deixa o disponível de algum mês negativo, ou mais negativo do que já ficaria sem ela. */
  private static boolean drainsAvailable(List<Month> baseline, List<Month> evaluated) {
    for (int index = 0; index < evaluated.size(); index++) {
      long available = evaluated.get(index).availableCents();
      if (available < 0 && available < baseline.get(index).availableCents()) {
        return true;
      }
    }
    return false;
  }

  private static long reserveUsed(List<Month> months) {
    return months.stream().mapToLong(Month::reserveUsedCents).sum();
  }

  /** O último dos meses seguidos, sem renda, em que o disponível e a reserva cobrem as despesas. */
  private static String reserveCoversUntil(List<Month> months) {
    String until = null;
    for (Month month : months) {
      if (month.availableCents() < 0) {
        break;
      }
      until = month.month();
    }
    return until;
  }

  private static long plannedSavings(List<Month> months) {
    return months.stream().mapToLong(Month::plannedSavingsCents).sum();
  }

  /**
   * As metas que não são cumpridas nos meses, na ordem deles: uma por mês, ou uma por ano nas anuais,
   * que se repetem em todos os meses do ano.
   */
  private static Map<String, BrokenGoal> brokenGoals(List<Month> months) {
    Map<String, BrokenGoal> broken = new LinkedHashMap<>();
    for (Month month : months) {
      for (GoalCheck goal : month.goals()) {
        if (weighs(goal) && !goal.met()) {
          String period = goal.period() == GoalPeriod.YEARLY ? month.month().substring(0, 4) : month.month();
          broken.putIfAbsent(period + "|" + goal.type() + "|" + goal.goalId(), new BrokenGoal(month.month(),
              goal.goalId(), goal.type(), goal.label(), goal.period(), goal.actualCents(), goal.targetCents()));
        }
      }
    }
    return broken;
  }

  /**
   * A reserva não pesa na recomendação (ADR 0038): ela é formada aos poucos, e qualquer compra aumenta o
   * gasto médio que define o alvo. Usar a reserva já tira a opção da recomendação.
   */
  private static boolean weighs(GoalCheck goal) {
    return goal.type() != GoalKind.EMERGENCY_RESERVE;
  }

  /**
   * Carrega os dados: as linhas do livro-razão e os planejados pendentes de janeiro do primeiro ano
   * (ou de 7 meses antes do primeiro, para o gasto médio e o ritmo da reserva, ADR 0030) até
   * dezembro do último ano, para as metas anuais; e o patrimônio (total e da reserva) no fim de cada
   * mês com o que já foi lançado.
   */
  private Data load(UserEntity owner, List<YearMonth> range, LocalDate today, String timeZone) {
    YearMonth last = range.getLast();
    YearMonth current = YearMonth.from(today);
    // A previsão do disponível acumula desde o mês atual (ADR 0037).
    YearMonth first = range.getFirst().isAfter(current) ? current : range.getFirst();
    YearMonth earliest = first.minusMonths(AnalysisEngine.AVERAGE_MONTHS + 1L);
    LocalDate january = LocalDate.of(first.getYear(), 1, 1);
    LocalDate loadFrom = earliest.atDay(1).isBefore(january) ? earliest.atDay(1) : january;
    LocalDate loadTo = LocalDate.of(last.getYear(), 12, 31);
    LocalDateTime toExclusive = loadTo.plusDays(1).atStartOfDay();

    List<AccountEntity> accounts = accountRepository.findAllByOwner_IdOrderByCreatedAtAsc(owner.getId());
    Set<UUID> reserveAccounts = new HashSet<>();
    Set<UUID> investedAccounts = new HashSet<>();
    Set<UUID> receivableAccounts = new HashSet<>();
    Set<UUID> netWorthAccounts = new HashSet<>();
    for (AccountEntity account : accounts) {
      if (account.bucket() != MoneyBucket.OUTSIDE) {
        netWorthAccounts.add(account.getId());
      }
      switch (account.bucket()) {
        case RESERVE -> reserveAccounts.add(account.getId());
        case INVESTED -> investedAccounts.add(account.getId());
        case RECEIVABLE -> receivableAccounts.add(account.getId());
        case AVAILABLE, OUTSIDE -> { }
      }
    }
    List<AnalysisEntry> entries = ledgerEntryRepository.findForAnalysis(owner.getId(), loadFrom.atStartOfDay(), toExclusive);
    Map<YearMonth, Long> realizedEnd = endBalancesIn(owner, netWorthAccounts, accounts, entries, earliest, last, toExclusive);
    Map<YearMonth, Long> realizedReserveEnd = endBalancesIn(owner, reserveAccounts, accounts, entries, earliest, last, toExclusive);
    Map<YearMonth, Long> realizedInvestedEnd = endBalancesIn(owner, investedAccounts, accounts, entries, earliest, last, toExclusive);
    Map<YearMonth, Long> realizedReceivableEnd =
        endBalancesIn(owner, receivableAccounts, accounts, entries, earliest, last, toExclusive);
    Map<YearMonth, Long> reserveTransfers = new HashMap<>();
    Map<YearMonth, Long> investedTransfers = new HashMap<>();

    List<Flow> flows = new ArrayList<>();
    for (AnalysisEntry entry : entries) {
      if (entry.kind() == MovementKind.TRANSFERENCIA) {
        YearMonth month = YearMonth.from(entry.occurredAt());
        if (reserveAccounts.contains(entry.accountId())) {
          reserveTransfers.merge(month, (long) entry.amount(), Long::sum);
        } else if (investedAccounts.contains(entry.accountId())) {
          investedTransfers.merge(month, (long) entry.amount(), Long::sum);
        }
        // Só uma recarga tem categoria: é despesa da conta de origem (ADR 0043).
        if (entry.categoryId() == null) {
          continue;
        }
      }
      // O que cai ou é gasto fora do patrimônio não é receita nem despesa (ADR 0043).
      if (!netWorthAccounts.contains(entry.accountId())) {
        continue;
      }
      long amount = Math.abs((long) entry.amount()) - entry.refunded();
      // O reembolso já está descontado da compra (ADR 0042).
      if (entry.kind() == MovementKind.REEMBOLSO || amount == 0) {
        continue;
      }
      TransactionType type = entry.kind() == MovementKind.ENTRADA ? TransactionType.ENTRADA : TransactionType.SAIDA;
      flows.add(new Flow(entry.occurredAt().toLocalDate(), type, entry.accountId(), entry.categoryId(),
          amount, entry.kind() != MovementKind.TRANSFERENCIA && entry.installments() > 1, false, entry.recurring() > 0));
    }
    for (PendingAmount pending : plannedItemService.pendingAmounts(owner, loadFrom, loadTo, timeZone)) {
      flows.add(new Flow(pending.date(), pending.type(), pending.accountId(), pending.categoryId(),
          pending.amountCents(), pending.installments() > 1, true, pending.recurring()));
    }

    List<GoalEntity> ownedGoals = goalRepository.findAllOwned(owner.getId());
    List<GoalSpec> goals = ownedGoals.stream()
        .filter(goal -> goal.getKind() == GoalKind.SAIDA || goal.getKind() == GoalKind.ENTRADA)
        .map(goal -> new GoalSpec(goal.getId(), goal.getKind(),
            goal.getCategory() == null ? null : goal.getCategory().getId(),
            goal.getCategory() == null ? null : goal.getCategory().getLabel(),
            goal.getPeriod(), goal.getAmount(), goal.getStartsOn(), goal.getEndsOn()))
        .toList();
    List<SavingsGoal> savingsGoals = ownedGoals.stream()
        .filter(goal -> goal.getKind() == GoalKind.SAVINGS)
        .map(goal -> new SavingsGoal(goal.getCategory() == null ? null : goal.getCategory().getId(),
            goal.getAmount() == null ? null : goal.getAmount().longValue(), goal.getPercent(), goal.getStartsOn(), goal.getEndsOn()))
        .toList();
    List<ReserveGoal> reserveGoals = ownedGoals.stream()
        .filter(goal -> goal.getKind() == GoalKind.EMERGENCY_RESERVE)
        .map(goal -> new ReserveGoal(goal.getId(), goal.getAmount() == null ? null : goal.getAmount().longValue(), goal.getMonths(),
            goal.getStartsOn(), goal.getEndsOn()))
        .toList();
    YearMonth firstMonth = accounts.stream()
        .map(account -> YearMonth.from(account.getOpenedOn()))
        .min(YearMonth::compareTo)
        .orElse(null);
    return new Data(today, flows, realizedEnd, goals, reserveAccounts, realizedReserveEnd, firstMonth,
        new Savings(investedAccounts, realizedInvestedEnd, reserveTransfers, investedTransfers, savingsGoals, reserveGoals,
            realizedReceivableEnd));
  }

  /** {@link #endBalances} de um grupo de contas; vazio quando não há nenhuma. */
  private Map<YearMonth, Long> endBalancesIn(UserEntity owner, Set<UUID> ids, List<AccountEntity> accounts,
                                             List<AnalysisEntry> entries, YearMonth from, YearMonth to,
                                             LocalDateTime toExclusive) {
    return ids.isEmpty() ? Map.of()
        : endBalances(accounts, entries, from, to, ledgerEntryRepository.sumFromInAccounts(owner.getId(), ids, toExclusive),
            account -> ids.contains(account.getId()));
  }

  /**
   * Saldo das contas escolhidas no fim de cada mês, só com o que já foi lançado: o saldo de hoje
   * (que conta todas as linhas) menos as linhas depois do fim do mês e os saldos iniciais das contas
   * abertas depois dele.
   */
  private static Map<YearMonth, Long> endBalances(List<AccountEntity> accounts, List<AnalysisEntry> entries,
                                                  YearMonth from, YearMonth to, long afterWindow,
                                                  java.util.function.Predicate<AccountEntity> include) {
    Set<UUID> ids = new HashSet<>();
    long total = 0;
    for (AccountEntity account : accounts) {
      if (include.test(account)) {
        ids.add(account.getId());
        total += account.getBalance();
      }
    }
    Map<YearMonth, Long> result = new HashMap<>();
    for (YearMonth month = from; !month.isAfter(to); month = month.plusMonths(1)) {
      LocalDate end = month.atEndOfMonth();
      long later = afterWindow;
      for (AnalysisEntry entry : entries) {
        if (ids.contains(entry.accountId()) && entry.occurredAt().toLocalDate().isAfter(end)) {
          later += entry.amount();
        }
      }
      long openedLater = 0;
      for (AccountEntity account : accounts) {
        if (ids.contains(account.getId()) && account.getOpenedOn().isAfter(end)) {
          openedLater += account.getOpeningBalance();
        }
      }
      result.put(month, total - later - openedLater);
    }
    return result;
  }

  private static List<YearMonth> monthsBetween(YearMonth first, YearMonth last) {
    List<YearMonth> months = new ArrayList<>();
    for (YearMonth month = first; !month.isAfter(last); month = month.plusMonths(1)) {
      months.add(month);
    }
    return months;
  }
}
