package api.financas.services;

import api.financas.dtos.request.SaveGoalRequest;
import api.financas.dtos.request.UpdateGoalRequest;
import api.financas.dtos.response.GoalProgressResponse;
import api.financas.dtos.response.GoalResponse;
import api.financas.entity.CategoryEntity;
import api.financas.entity.GoalEntity;
import api.financas.entity.UserEntity;
import api.financas.entity.AccountEntity;
import api.financas.enums.GoalChangeScope;
import api.financas.enums.GoalKind;
import api.financas.enums.GoalPeriod;
import api.financas.enums.GoalStatus;
import api.financas.enums.MoneyBucket;
import api.financas.enums.MovementKind;
import api.financas.enums.TransactionType;
import api.financas.persistence.AccountRepository;
import api.financas.persistence.CategoryRepository;
import api.financas.persistence.GoalRepository;
import api.financas.persistence.LedgerEntryRepository;
import api.financas.persistence.MovementRepository;
import api.financas.persistence.summary.SummaryProjections.CategoryTotal;
import api.financas.persistence.summary.SummaryProjections.KindTotal;
import api.financas.services.AnalysisService.ReserveStatus;
import api.financas.services.PlannedItemService.PendingAmount;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * Metas de gasto e de receita (ADR 0027) e de poupança e reserva de emergência (ADR 0030), com vigência. A meta guarda o valor e os períodos em que
 * vale; o progresso é calculado com as mesmas somas dos resumos (cada parcela no mês dela) e com os
 * planejados pendentes.
 */
@Service
@RequiredArgsConstructor
public class GoalService {
  private final GoalRepository goalRepository;
  private final CategoryRepository categoryRepository;
  private final MovementRepository movementRepository;
  private final PlannedItemService plannedItemService;
  private final AccountRepository accountRepository;
  private final LedgerEntryRepository ledgerEntryRepository;
  private final AnalysisService analysisService;

  /** As metas que valem no mês: as mensais nele, as anuais no ano dele. */
  @Transactional(readOnly = true)
  public List<GoalResponse> findAll(UserEntity owner, YearMonth month) {
    requireMonth(month);
    return inEffect(owner, month).stream().map(GoalService::toResponse).toList();
  }

  /**
   * Cria uma meta a partir do mês (numa anual, do ano dele), ou só nele. Se já existe uma meta igual
   * nesse período, responde 409; se existe uma que começa depois, a nova vale até o período antes dela.
   */
  @Transactional
  public GoalResponse create(UserEntity owner, SaveGoalRequest request) {
    requireMonth(request.month());
    requireParameters(request.type(), request.period(), request.categoryId(), request.amountCents(), request.percent(),
        request.months());
    CategoryEntity category = categoryFor(owner, request);
    LocalDate unit = unitOf(request.period(), request.month());
    LocalDate end;
    List<GoalEntity> same = goalRepository.findAllOwned(owner.getId()).stream()
        .filter(goal -> goal.getKind() == request.type()
            && goal.getPeriod() == request.period()
            && Objects.equals(categoryIdOf(goal), request.categoryId()))
        .toList();
    if (same.stream().anyMatch(goal -> covers(goal, unit))) {
      if (request.type() == GoalKind.EMERGENCY_RESERVE) {
        throw new ResponseStatusException(HttpStatus.CONFLICT, "Já existe uma meta de reserva de emergência neste mês. Edite a que existe.");
      }
      throw new ResponseStatusException(
          HttpStatus.CONFLICT, "Já existe uma meta " + (request.type() == GoalKind.SAVINGS ? "de poupança "
              : request.period() == GoalPeriod.MONTHLY ? "mensal" : "anual")
              + " para " + (category == null ? "o total" : "esta categoria")
              + (request.period() == GoalPeriod.MONTHLY ? " neste mês" : " neste ano") + ". Edite a que existe."
      );
    }
    if (Boolean.TRUE.equals(request.onlyThisPeriod())) {
      end = unit;
    } else {
      end = same.stream()
          .map(GoalEntity::getStartsOn)
          .filter(start -> start.isAfter(unit))
          .min(LocalDate::compareTo)
          .map(start -> previous(request.period(), start))
          .orElse(null);
    }
    GoalEntity goal = new GoalEntity();
    goal.setOwner(owner);
    goal.setKind(request.type());
    goal.setCategory(category);
    goal.setPeriod(request.period());
    goal.setAmount(request.amountCents());
    goal.setPercent(request.percent());
    goal.setMonths(request.months());
    goal.setStartsOn(unit);
    goal.setEndsOn(end);
    goal.setCreatedAt(Instant.now());
    goal.setUpdatedAt(Instant.now());
    return toResponse(goalRepository.save(goal));
  }

  /**
   * Muda o valor só no mês (ou ano) ou dele em diante. A vigência se divide: os períodos anteriores
   * continuam com o valor antigo, e, em "só neste", os seguintes também.
   */
  @Transactional
  public GoalResponse update(UserEntity owner, UUID id, UpdateGoalRequest request) {
    requireMonth(request.month());
    GoalEntity goal = findOwned(owner, id);
    requireParameters(goal.getKind(), goal.getPeriod(), categoryIdOf(goal), request.amountCents(), request.percent(),
        request.months());
    LocalDate unit = requireCovered(goal, request.month());
    LocalDate oldStart = goal.getStartsOn();
    LocalDate oldEnd = goal.getEndsOn();
    switch (request.scope()) {
      case FROM_THIS -> {
        if (oldStart.isBefore(unit)) {
          goalRepository.save(copyOf(goal, oldStart, previous(goal.getPeriod(), unit)));
        }
        goal.setStartsOn(unit);
      }
      case ONLY_THIS -> {
        if (oldStart.isBefore(unit)) {
          goalRepository.save(copyOf(goal, oldStart, previous(goal.getPeriod(), unit)));
        }
        if (oldEnd == null || oldEnd.isAfter(unit)) {
          goalRepository.save(copyOf(goal, next(goal.getPeriod(), unit), oldEnd));
        }
        goal.setStartsOn(unit);
        goal.setEndsOn(unit);
      }
      case ALL -> throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Escolha só neste período ou a partir dele.");
    }
    goal.setAmount(request.amountCents());
    goal.setPercent(request.percent());
    goal.setMonths(request.months());
    goal.setUpdatedAt(Instant.now());
    return toResponse(goalRepository.save(goal));
  }

  /**
   * Tira a meta só do mês (ou ano), encerra a partir dele ou a exclui em todos os períodos
   * ({@code ALL}, o padrão).
   */
  @Transactional
  public void delete(UserEntity owner, UUID id, YearMonth month, GoalChangeScope scope) {
    GoalEntity goal = findOwned(owner, id);
    if (scope == null || scope == GoalChangeScope.ALL) {
      goalRepository.delete(goal);
      return;
    }
    requireMonth(month);
    LocalDate unit = requireCovered(goal, month);
    GoalPeriod period = goal.getPeriod();
    LocalDate oldEnd = goal.getEndsOn();
    boolean startsHere = goal.getStartsOn().equals(unit);
    boolean endsHere = unit.equals(oldEnd);
    if (scope == GoalChangeScope.FROM_THIS || (startsHere && endsHere)) {
      if (startsHere) {
        goalRepository.delete(goal);
        return;
      }
      goal.setEndsOn(previous(period, unit));
    } else if (startsHere) {
      goal.setStartsOn(next(period, unit));
    } else if (endsHere) {
      goal.setEndsOn(previous(period, unit));
    } else {
      goalRepository.save(copyOf(goal, next(period, unit), oldEnd));
      goal.setEndsOn(previous(period, unit));
    }
    goal.setUpdatedAt(Instant.now());
    goalRepository.save(goal);
  }

  /**
   * Progresso das metas que valem no mês, cada uma no período que o contém: o próprio mês, numa
   * meta mensal; o ano inteiro, numa anual. Cada período é comparado com o valor que valia nele.
   */
  @Transactional(readOnly = true)
  public List<GoalProgressResponse> progress(UserEntity owner, YearMonth month, String timeZone) {
    if (month == null) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Informe o mês, como 2026-12.");
    }
    requireMonth(month);
    List<GoalEntity> goals = inEffect(owner, month);
    if (goals.isEmpty()) {
      return List.of();
    }
    Map<GoalPeriod, Totals> totals = new HashMap<>();
    for (GoalPeriod period : GoalPeriod.values()) {
      if (goals.stream().anyMatch(goal -> goal.getPeriod() == period && goal.getKind() != GoalKind.EMERGENCY_RESERVE)) {
        totals.put(period, totals(owner, startOf(month, period), endOf(month, period), timeZone));
      }
    }
    List<AccountEntity> accounts = accountRepository.findAllByOwner_IdOrderByCreatedAtAsc(owner.getId());
    Set<UUID> reserveAccounts = idsIn(accounts, MoneyBucket.RESERVE);
    Set<UUID> investedAccounts = idsIn(accounts, MoneyBucket.INVESTED);
    ReserveStatus reserve = goals.stream().anyMatch(goal -> goal.getKind() == GoalKind.EMERGENCY_RESERVE)
        ? analysisService.reserveStatus(owner, month, timeZone)
        : null;
    boolean reserveComplete = !reserveAccounts.isEmpty() && goals.stream()
        .filter(goal -> goal.getKind() == GoalKind.EMERGENCY_RESERVE)
        .anyMatch(goal -> AnalysisEngine.isReserveComplete(
            reserve.realizedCents(), reserveTargetOf(goal, reserve.averageExpenseCents())));
    // Com a reserva completa, guardar é também mandar para um investimento (ADR 0037).
    Set<UUID> savingsAccounts = new HashSet<>(reserveAccounts);
    if (reserveComplete) {
      savingsAccounts.addAll(investedAccounts);
    }
    return goals.stream().map(goal -> {
      UUID categoryId = categoryIdOf(goal);
      LocalDate from = startOf(month, goal.getPeriod());
      LocalDate to = endOf(month, goal.getPeriod());
      long realized;
      long pending;
      long target;
      Long base = null;
      YearMonth estimated = null;
      switch (goal.getKind()) {
        case SAIDA, ENTRADA -> {
          Totals periodTotals = totals.get(goal.getPeriod());
          realized = periodTotals.realized(goal.getKind().flowType(), categoryId);
          pending = periodTotals.pending(goal.getKind().flowType(), categoryId);
          target = goal.getAmount();
        }
        case SAVINGS -> {
          Totals periodTotals = totals.get(goal.getPeriod());
          base = savingsBase(owner, periodTotals, outsideAvailable(accounts), categoryId, from, to);
          target = savingsTargetOf(goal, base);
          if (reserveAccounts.isEmpty()) {
            // Sem contas de reserva, guardar é o que sobra do mês.
            realized = periodTotals.realized(TransactionType.ENTRADA, null) - periodTotals.realized(TransactionType.SAIDA, null);
            pending = periodTotals.pending(TransactionType.ENTRADA, null) - periodTotals.pending(TransactionType.SAIDA, null);
          } else {
            realized = ledgerEntryRepository.sumTransfersInAccounts(
                owner.getId(), savingsAccounts, from.atStartOfDay(), to.plusDays(1).atStartOfDay());
            pending = 0;
          }
        }
        case EMERGENCY_RESERVE -> {
          base = reserve.averageExpenseCents();
          target = reserveTargetOf(goal, base);
          realized = reserve.realizedCents();
          pending = reserve.pendingCents();
          if (realized + pending < target && reserve.monthlyGrowthCents() > 0) {
            long missing = target - realized - pending;
            estimated = month.plusMonths((missing + reserve.monthlyGrowthCents() - 1) / reserve.monthlyGrowthCents());
          }
        }
        default -> throw new IllegalStateException();
      }
      return new GoalProgressResponse(
          goal.getId(),
          goal.getKind(),
          categoryId,
          goal.getCategory() == null ? null : goal.getCategory().getLabel(),
          goal.getPeriod(),
          goal.getAmount(),
          goal.getPercent(),
          goal.getMonths(),
          target,
          base,
          from,
          to,
          realized,
          pending,
          statusOf(goal.getKind(), target, realized, pending),
          !reserveAccounts.isEmpty(),
          reserveComplete,
          estimated
      );
    }).toList();
  }

  /**
   * Quanto as metas de poupança do mês pedem para guardar (ADR 0036). A meta do total e as de
   * categorias podem se sobrepor: vale o maior entre a do total e a soma das de categorias.
   *
   * @param percent o percentual, quando o valor vem de uma única meta em percentual de todas as receitas
   */
  public record SavingsTarget(long amountCents, Integer percent) { }

  /** O alvo de poupança do mês, ou vazio quando não há meta de poupança nele. */
  @Transactional(readOnly = true)
  public Optional<SavingsTarget> savingsTarget(UserEntity owner, YearMonth month, String timeZone) {
    requireMonth(month);
    List<GoalEntity> goals = inEffect(owner, month).stream().filter(goal -> goal.getKind() == GoalKind.SAVINGS).toList();
    if (goals.isEmpty()) {
      return Optional.empty();
    }
    Totals totals = totals(owner, month.atDay(1), month.atEndOfMonth(), timeZone);
    Set<UUID> outside = outsideAvailable(accountRepository.findAllByOwner_IdOrderByCreatedAtAsc(owner.getId()));
    long total = 0;
    long byCategory = 0;
    for (GoalEntity goal : goals) {
      UUID categoryId = categoryIdOf(goal);
      long base = savingsBase(owner, totals, outside, categoryId, month.atDay(1), month.atEndOfMonth());
      if (categoryId == null) {
        total += savingsTargetOf(goal, base);
      } else {
        byCategory += savingsTargetOf(goal, base);
      }
    }
    Integer percent = goals.size() == 1 && goals.getFirst().getCategory() == null ? goals.getFirst().getPercent() : null;
    return Optional.of(new SavingsTarget(Math.max(total, byCategory), percent));
  }

  private static Set<UUID> idsIn(List<AccountEntity> accounts, MoneyBucket bucket) {
    return accounts.stream().filter(account -> account.bucket() == bucket).map(AccountEntity::getId).collect(Collectors.toSet());
  }

  /** As contas do patrimônio fora do disponível; as receitas das que estão fora dele já não entram nos totais (ADR 0043). */
  private static Set<UUID> outsideAvailable(List<AccountEntity> accounts) {
    return accounts.stream()
        .filter(account -> account.bucket() != MoneyBucket.AVAILABLE && account.bucket() != MoneyBucket.OUTSIDE)
        .map(AccountEntity::getId).collect(Collectors.toSet());
  }

  /**
   * As receitas do período que são a base da poupança, lançadas e pendentes. O que cai direto na
   * reserva ou num investimento, como um rendimento, já está guardado e fica de fora (ADR 0037).
   */
  private long savingsBase(UserEntity owner, Totals totals, Set<UUID> outside, UUID categoryId, LocalDate from, LocalDate to) {
    long revenue = totals.realized(TransactionType.ENTRADA, categoryId) + totals.pending(TransactionType.ENTRADA, categoryId);
    if (outside.isEmpty()) {
      return revenue;
    }
    long recorded = ledgerEntryRepository
        .sumRevenueInAccounts(owner.getId(), outside, from.atStartOfDay(), to.plusDays(1).atStartOfDay()).stream()
        .filter(row -> categoryId == null || categoryId.equals(row.categoryId()))
        .mapToLong(CategoryTotal::totalCents)
        .sum();
    long pending = totals.pending().stream()
        .filter(amount -> amount.type() == TransactionType.ENTRADA && outside.contains(amount.accountId())
            && (categoryId == null || categoryId.equals(amount.categoryId())))
        .mapToLong(PendingAmount::amountCents)
        .sum();
    return revenue - recorded - pending;
  }

  private static long reserveTargetOf(GoalEntity goal, long averageExpense) {
    return goal.getAmount() != null ? goal.getAmount() : goal.getMonths() * averageExpense;
  }

  private static long savingsTargetOf(GoalEntity goal, long base) {
    return goal.getAmount() != null ? goal.getAmount() : ceilPercent(goal.getPercent(), base);
  }

  private static long ceilPercent(int percent, long base) {
    return Math.max(0, (percent * base + 99) / 100);
  }

  /**
   * Os parâmetros de cada tipo de meta: gasto e receita têm um valor; a poupança, um valor ou um
   * percentual das receitas; a reserva, um valor ou um número de meses do gasto médio, sem
   * categoria. Poupança e reserva são mensais (ADR 0030).
   */
  private static void requireParameters(GoalKind kind, GoalPeriod period, UUID categoryId, Integer amount,
                                        Integer percent, Integer months) {
    switch (kind) {
      case SAIDA, ENTRADA -> {
        if (amount == null || percent != null || months != null) {
          throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Informe o valor da meta.");
        }
      }
      case SAVINGS -> {
        if (period != GoalPeriod.MONTHLY) {
          throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A meta de poupança é mensal.");
        }
        if ((amount == null) == (percent == null) || months != null) {
          throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Informe um percentual das receitas ou um valor.");
        }
        if (percent != null && (percent < 1 || percent > 100)) {
          throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "O percentual vai de 1 a 100.");
        }
      }
      case EMERGENCY_RESERVE -> {
        if (period != GoalPeriod.MONTHLY || categoryId != null) {
          throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A reserva de emergência não tem categoria nem período anual.");
        }
        if ((amount == null) == (months == null) || percent != null) {
          throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Informe quantos meses do gasto médio ou um valor.");
        }
        if (months != null && (months < 1 || months > 24)) {
          throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A reserva vai de 1 a 24 meses do gasto médio.");
        }
      }
    }
  }

  /** Um teto no gasto; um mínimo na receita, na poupança e na reserva. */
  static GoalStatus statusOf(GoalKind kind, long amount, long realized, long pending) {
    if (kind == GoalKind.SAIDA) {
      if (realized > amount) {
        return GoalStatus.EXCEEDED;
      }
      return realized + pending > amount ? GoalStatus.AT_RISK : GoalStatus.WITHIN;
    }
    if (realized >= amount) {
      return GoalStatus.REACHED;
    }
    return realized + pending >= amount ? GoalStatus.ON_TRACK : GoalStatus.BELOW;
  }

  /** Somas lançadas e pendentes de um período, por tipo e por categoria. */
  private record Totals(
      Map<TransactionType, Long> realizedByKind,
      Map<TransactionType, Map<UUID, Long>> realizedByCategory,
      List<PendingAmount> pending
  ) {
    long realized(TransactionType kind, UUID categoryId) {
      if (categoryId == null) {
        return realizedByKind.getOrDefault(kind, 0L);
      }
      return realizedByCategory.getOrDefault(kind, Map.of()).getOrDefault(categoryId, 0L);
    }

    long pending(TransactionType kind, UUID categoryId) {
      return pending.stream()
          .filter(amount -> amount.type() == kind && (categoryId == null || Objects.equals(categoryId, amount.categoryId())))
          .mapToLong(PendingAmount::amountCents)
          .sum();
    }
  }

  private Totals totals(UserEntity owner, LocalDate from, LocalDate to, String timeZone) {
    LocalDateTime fromAt = from.atStartOfDay();
    LocalDateTime toExclusive = to.plusDays(1).atStartOfDay();
    Map<TransactionType, Long> byKind = new HashMap<>();
    for (KindTotal row : movementRepository.sumRevenueAndExpense(owner.getId(), fromAt, toExclusive)) {
      // As recargas somam com as despesas (ADR 0043).
      byKind.merge(typeOf(row.kind()), row.totalCents(), Long::sum);
    }
    Map<TransactionType, Map<UUID, Long>> byCategory = new HashMap<>();
    for (TransactionType type : TransactionType.values()) {
      Map<UUID, Long> amounts = new HashMap<>();
      for (CategoryTotal row : movementRepository.sumByCategory(owner.getId(), kindOf(type), fromAt, toExclusive)) {
        amounts.put(row.categoryId(), row.totalCents());
      }
      byCategory.put(type, amounts);
    }
    return new Totals(byKind, byCategory, plannedItemService.pendingAmounts(owner, from, to, timeZone));
  }

  private static TransactionType typeOf(MovementKind kind) {
    return kind == MovementKind.ENTRADA ? TransactionType.ENTRADA : TransactionType.SAIDA;
  }

  private static MovementKind kindOf(TransactionType type) {
    return type == TransactionType.ENTRADA ? MovementKind.ENTRADA : MovementKind.SAIDA;
  }

  private static LocalDate startOf(YearMonth month, GoalPeriod period) {
    return period == GoalPeriod.MONTHLY ? month.atDay(1) : LocalDate.of(month.getYear(), 1, 1);
  }

  private static LocalDate endOf(YearMonth month, GoalPeriod period) {
    return period == GoalPeriod.MONTHLY ? month.atEndOfMonth() : LocalDate.of(month.getYear(), 12, 31);
  }

  private CategoryEntity categoryFor(UserEntity owner, SaveGoalRequest request) {
    if (request.categoryId() == null) {
      return null;
    }
    CategoryEntity category = categoryRepository.findVisibleById(request.categoryId(), owner.getId())
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Categoria não encontrada."));
    // Na poupança, a categoria é a receita da base do percentual.
    TransactionType expected = request.type() == GoalKind.SAVINGS ? TransactionType.ENTRADA : request.type().flowType();
    if (category.getAppliesTo() != expected) {
      throw new ResponseStatusException(
          HttpStatus.BAD_REQUEST,
          expected == TransactionType.ENTRADA ? "Escolha uma categoria de receita." : "Escolha uma categoria de despesa."
      );
    }
    return category;
  }

  private List<GoalEntity> inEffect(UserEntity owner, YearMonth month) {
    // Gastos, receitas, poupança e reserva; mensais antes de anuais; o total antes das categorias.
    return goalRepository.findAllOwned(owner.getId()).stream()
        .filter(goal -> covers(goal, unitOf(goal.getPeriod(), month)))
        .sorted(Comparator.comparing((GoalEntity goal) -> goal.getKind().ordinal())
            .thenComparing(GoalEntity::getPeriod)
            .thenComparing(goal -> goal.getCategory() == null ? "" : goal.getCategory().getLabel(), String.CASE_INSENSITIVE_ORDER))
        .toList();
  }

  private static void requireMonth(YearMonth month) {
    if (month == null) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Informe o mês, como 2026-12.");
    }
    if (month.getYear() < SummaryService.MIN_YEAR || month.getYear() > SummaryService.MAX_YEAR) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Ano fora do intervalo aceito.");
    }
  }

  private static LocalDate requireCovered(GoalEntity goal, YearMonth month) {
    LocalDate unit = unitOf(goal.getPeriod(), month);
    if (!covers(goal, unit)) {
      throw new ResponseStatusException(
          HttpStatus.BAD_REQUEST, goal.getPeriod() == GoalPeriod.MONTHLY ? "A meta não vale neste mês." : "A meta não vale neste ano."
      );
    }
    return unit;
  }

  /** O primeiro dia do período da meta que contém o mês: o mês, ou janeiro do ano dele. */
  private static LocalDate unitOf(GoalPeriod period, YearMonth month) {
    return period == GoalPeriod.MONTHLY ? month.atDay(1) : LocalDate.of(month.getYear(), 1, 1);
  }

  private static LocalDate previous(GoalPeriod period, LocalDate unit) {
    return period == GoalPeriod.MONTHLY ? unit.minusMonths(1) : unit.minusYears(1);
  }

  private static LocalDate next(GoalPeriod period, LocalDate unit) {
    return period == GoalPeriod.MONTHLY ? unit.plusMonths(1) : unit.plusYears(1);
  }

  private static boolean covers(GoalEntity goal, LocalDate unit) {
    return !unit.isBefore(goal.getStartsOn()) && (goal.getEndsOn() == null || !unit.isAfter(goal.getEndsOn()));
  }

  private static UUID categoryIdOf(GoalEntity goal) {
    return goal.getCategory() == null ? null : goal.getCategory().getId();
  }

  /** Outra vigência da mesma meta, com o valor atual. */
  private static GoalEntity copyOf(GoalEntity goal, LocalDate startsOn, LocalDate endsOn) {
    GoalEntity copy = new GoalEntity();
    copy.setOwner(goal.getOwner());
    copy.setKind(goal.getKind());
    copy.setCategory(goal.getCategory());
    copy.setPeriod(goal.getPeriod());
    copy.setAmount(goal.getAmount());
    copy.setPercent(goal.getPercent());
    copy.setMonths(goal.getMonths());
    copy.setStartsOn(startsOn);
    copy.setEndsOn(endsOn);
    copy.setCreatedAt(goal.getCreatedAt());
    copy.setUpdatedAt(Instant.now());
    return copy;
  }

  private GoalEntity findOwned(UserEntity owner, UUID id) {
    return goalRepository.findOwned(id, owner.getId())
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Meta não encontrada."));
  }

  private static GoalResponse toResponse(GoalEntity goal) {
    return new GoalResponse(
        goal.getId(),
        goal.getKind(),
        goal.getCategory() == null ? null : goal.getCategory().getId(),
        goal.getCategory() == null ? null : goal.getCategory().getLabel(),
        goal.getPeriod(),
        goal.getAmount(),
        goal.getPercent(),
        goal.getMonths(),
        YearMonth.from(goal.getStartsOn()),
        goal.getEndsOn() == null ? null : YearMonth.from(goal.getEndsOn())
    );
  }
}
