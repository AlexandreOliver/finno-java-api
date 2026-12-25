package api.financas.services;

import api.financas.dtos.request.SaveGoalRequest;
import api.financas.dtos.response.GoalProgressResponse;
import api.financas.dtos.response.GoalResponse;
import api.financas.entity.CategoryEntity;
import api.financas.entity.GoalEntity;
import api.financas.entity.UserEntity;
import api.financas.enums.GoalPeriod;
import api.financas.enums.GoalStatus;
import api.financas.enums.MovementKind;
import api.financas.enums.TransactionType;
import api.financas.persistence.CategoryRepository;
import api.financas.persistence.GoalRepository;
import api.financas.persistence.MovementRepository;
import api.financas.persistence.summary.SummaryProjections.CategoryTotal;
import api.financas.persistence.summary.SummaryProjections.KindTotal;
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
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;

/**
 * Metas de gasto e de receita (ADR 0027). A meta guarda só o valor; o progresso é calculado com as
 * mesmas somas dos resumos (cada parcela no mês dela) e com os planejados pendentes.
 */
@Service
@RequiredArgsConstructor
public class GoalService {
  private final GoalRepository goalRepository;
  private final CategoryRepository categoryRepository;
  private final MovementRepository movementRepository;
  private final PlannedItemService plannedItemService;

  @Transactional(readOnly = true)
  public List<GoalResponse> findAll(UserEntity owner) {
    return goalRepository.findAllOwned(owner.getId()).stream().map(GoalService::toResponse).toList();
  }

  @Transactional
  public GoalResponse create(UserEntity owner, SaveGoalRequest request) {
    GoalEntity goal = new GoalEntity();
    goal.setOwner(owner);
    goal.setCreatedAt(Instant.now());
    apply(owner, goal, request);
    return toResponse(goalRepository.save(goal));
  }

  @Transactional
  public GoalResponse update(UserEntity owner, UUID id, SaveGoalRequest request) {
    GoalEntity goal = findOwned(owner, id);
    apply(owner, goal, request);
    return toResponse(goalRepository.save(goal));
  }

  @Transactional
  public void delete(UserEntity owner, UUID id) {
    goalRepository.delete(findOwned(owner, id));
  }

  /**
   * Progresso de cada meta no período que contém o mês: o próprio mês, numa meta mensal; o ano
   * inteiro, numa anual. Metas atuais aplicadas a qualquer mês: mudar o valor muda também como os
   * meses passados aparecem.
   */
  @Transactional(readOnly = true)
  public List<GoalProgressResponse> progress(UserEntity owner, YearMonth month, String timeZone) {
    if (month == null) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Informe o mês, como 2026-12.");
    }
    if (month.getYear() < SummaryService.MIN_YEAR || month.getYear() > SummaryService.MAX_YEAR) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Ano fora do intervalo aceito.");
    }
    List<GoalEntity> goals = goalRepository.findAllOwned(owner.getId());
    if (goals.isEmpty()) {
      return List.of();
    }
    Map<GoalPeriod, Totals> totals = new HashMap<>();
    for (GoalPeriod period : GoalPeriod.values()) {
      if (goals.stream().anyMatch(goal -> goal.getPeriod() == period)) {
        totals.put(period, totals(owner, startOf(month, period), endOf(month, period), timeZone));
      }
    }
    return goals.stream().map(goal -> {
      Totals periodTotals = totals.get(goal.getPeriod());
      UUID categoryId = goal.getCategory() == null ? null : goal.getCategory().getId();
      long realized = periodTotals.realized(goal.getKind(), categoryId);
      long pending = periodTotals.pending(goal.getKind(), categoryId);
      return new GoalProgressResponse(
          goal.getId(),
          goal.getKind(),
          categoryId,
          goal.getCategory() == null ? null : goal.getCategory().getLabel(),
          goal.getPeriod(),
          goal.getAmount(),
          startOf(month, goal.getPeriod()),
          endOf(month, goal.getPeriod()),
          realized,
          pending,
          statusOf(goal.getKind(), goal.getAmount(), realized, pending)
      );
    }).toList();
  }

  static GoalStatus statusOf(TransactionType kind, int amount, long realized, long pending) {
    if (kind == TransactionType.SAIDA) {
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
      byKind.put(typeOf(row.kind()), row.totalCents());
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

  private void apply(UserEntity owner, GoalEntity goal, SaveGoalRequest request) {
    CategoryEntity category = null;
    if (request.categoryId() != null) {
      category = categoryRepository.findVisibleById(request.categoryId(), owner.getId())
          .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Categoria não encontrada."));
      if (category.getAppliesTo() != request.type()) {
        throw new ResponseStatusException(
            HttpStatus.BAD_REQUEST,
            request.type() == TransactionType.ENTRADA ? "Escolha uma categoria de receita." : "Escolha uma categoria de despesa."
        );
      }
    }
    if (goalRepository.existsSame(owner.getId(), request.type(), request.period(), request.categoryId(), goal.getId())) {
      throw new ResponseStatusException(
          HttpStatus.CONFLICT, "Já existe uma meta " + (request.period() == GoalPeriod.MONTHLY ? "mensal" : "anual")
              + " para " + (category == null ? "o total" : "esta categoria") + ". Edite a que existe."
      );
    }
    goal.setKind(request.type());
    goal.setCategory(category);
    goal.setPeriod(request.period());
    goal.setAmount(request.amountCents());
    goal.setUpdatedAt(Instant.now());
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
        goal.getAmount()
    );
  }
}
