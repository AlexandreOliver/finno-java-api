package api.financas.services;

import api.financas.dtos.request.SimulationRequest;
import api.financas.dtos.response.ProjectionResponse;
import api.financas.dtos.response.ProjectionResponse.Check;
import api.financas.dtos.response.ProjectionResponse.Item;
import api.financas.dtos.response.ProjectionResponse.Month;
import api.financas.dtos.response.SimulationResponse;
import api.financas.dtos.response.SimulationResponse.Failure;
import api.financas.dtos.response.SimulationResponse.MonthSummary;
import api.financas.dtos.response.SimulationResponse.Option;
import api.financas.entity.AccountEntity;
import api.financas.entity.CategoryEntity;
import api.financas.entity.UserEntity;
import api.financas.enums.AccountType;
import api.financas.enums.MovementKind;
import api.financas.enums.TransactionType;
import api.financas.persistence.AccountRepository;
import api.financas.persistence.CategoryRepository;
import api.financas.persistence.CriterionRepository;
import api.financas.persistence.GoalRepository;
import api.financas.persistence.LedgerEntryRepository;
import api.financas.persistence.summary.AnalysisEntry;
import api.financas.services.AnalysisEngine.Card;
import api.financas.services.AnalysisEngine.CriterionSpec;
import api.financas.services.AnalysisEngine.Data;
import api.financas.services.AnalysisEngine.Flow;
import api.financas.services.AnalysisEngine.GoalSpec;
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
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * Análise financeira (ADR 0028): projeção mês a mês com os critérios e simulação de uma compra em
 * 1x, 2x, 3x... Lê o livro-razão, os planejados pendentes, as metas e os critérios, e entrega tudo
 * ao {@link AnalysisEngine}.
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
  private final CriterionRepository criterionRepository;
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
   * fim das parcelas (pelo menos {@value #SIMULATION_MONTHS}). Recomenda a opção sem falha nova em
   * critério obrigatório e com menos falhas novas nos desejáveis; no empate, a de menos parcelas.
   */
  @Transactional(readOnly = true)
  public SimulationResponse simulate(UserEntity owner, SimulationRequest request, String timeZone) {
    ZoneId zone = OccurrenceTime.zone(timeZone);
    LocalDate today = LocalDate.now(zone);
    YearMonth current = YearMonth.from(today);
    AccountEntity account = accountRepository.findById(request.accountId())
        .filter(found -> found.getOwner().getId().equals(owner.getId()))
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Local não encontrado."));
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
    Set<String> baselineFailures = new HashSet<>();
    for (Month month : baseline) {
      forEachFailure(month, (check, item) -> baselineFailures.add(keyOf(month.month(), check, item)));
    }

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
      List<Month> evaluated = AnalysisEngine.evaluate(data.withExtra(purchase), range);
      List<Failure> failures = new ArrayList<>();
      int[] existing = {0};
      for (Month month : evaluated) {
        forEachFailure(month, (check, item) -> {
          if (baselineFailures.contains(keyOf(month.month(), check, item))) {
            existing[0]++;
          } else {
            failures.add(new Failure(month.month(), check.criterionId(), check.kind(), check.required(),
                item.label(), item.actualCents(), item.limitCents()));
          }
        });
      }
      int newRequired = (int) failures.stream().filter(Failure::required).count();
      Month lowest = evaluated.stream().min(Comparator.comparingLong(Month::endBalanceCents)).orElseThrow();
      options.add(new Option(
          count,
          total,
          part,
          part + remainder,
          purchaseMonth.plusMonths(count - 1L).toString(),
          lowest.endBalanceCents(),
          lowest.month(),
          newRequired == 0,
          newRequired,
          failures.size() - newRequired,
          existing[0],
          failures,
          evaluated.stream().map(month -> new MonthSummary(month.month(), month.surplusCents(), month.endBalanceCents())).toList()
      ));
    }
    Integer recommended = options.stream()
        .filter(Option::passesRequired)
        .min(Comparator.comparingInt(Option::newDesirableFailures).thenComparingInt(Option::installments))
        .map(Option::installments)
        .orElse(null);
    return new SimulationResponse(range.getFirst().toString(), range.getLast().toString(), recommended, options);
  }

  private interface FailureVisitor {
    void visit(Check check, Item item);
  }

  /** Visita cada item que falhou; um critério sem itens (como metas que não valem) não falha. */
  private static void forEachFailure(Month month, FailureVisitor visitor) {
    for (Check check : month.checks()) {
      for (Item item : check.items()) {
        if (!item.passed()) {
          visitor.visit(check, item);
        }
      }
    }
  }

  private static String keyOf(String month, Check check, Item item) {
    return month + "|" + check.criterionId() + "|" + item.label();
  }

  /**
   * Carrega os dados: as linhas do livro-razão e os planejados pendentes de janeiro do primeiro ano
   * (ou do mês anterior ao primeiro, para a fatura do cartão) até dezembro do último ano, para as
   * metas anuais, cobrindo pelo menos os 12 meses da despesa média da reserva; e o patrimônio no fim
   * de cada mês com o que já foi lançado.
   */
  private Data load(UserEntity owner, List<YearMonth> range, LocalDate today, String timeZone) {
    YearMonth first = range.getFirst();
    // Até onde a reserva mínima olha a despesa média, mesmo quando a janela pedida é menor.
    YearMonth baseLast = first.plusMonths(AnalysisEngine.RESERVE_BASE_MONTHS - 1L);
    YearMonth last = range.getLast().isAfter(baseLast) ? range.getLast() : baseLast;
    LocalDate january = LocalDate.of(first.getYear(), 1, 1);
    LocalDate previous = first.minusMonths(1).atDay(1);
    LocalDate loadFrom = previous.isBefore(january) ? previous : january;
    LocalDate loadTo = LocalDate.of(last.getYear(), 12, 31);
    LocalDateTime toExclusive = loadTo.plusDays(1).atStartOfDay();

    List<AccountEntity> accounts = accountRepository.findAllByOwner_IdOrderByCreatedAtAsc(owner.getId());
    long total = accounts.stream().mapToLong(AccountEntity::getBalance).sum();
    long afterWindow = ledgerEntryRepository.sumFrom(owner.getId(), toExclusive);
    List<AnalysisEntry> entries = ledgerEntryRepository.findForAnalysis(owner.getId(), loadFrom.atStartOfDay(), toExclusive);

    Map<YearMonth, Long> realizedEnd = new HashMap<>();
    for (YearMonth month : range) {
      LocalDate end = month.atEndOfMonth();
      long later = afterWindow;
      for (AnalysisEntry entry : entries) {
        if (entry.occurredAt().toLocalDate().isAfter(end)) {
          later += entry.amount();
        }
      }
      long openedLater = accounts.stream()
          .filter(account -> account.getOpenedOn().isAfter(end))
          .mapToLong(AccountEntity::getOpeningBalance)
          .sum();
      realizedEnd.put(month, total - later - openedLater);
    }

    List<Flow> flows = new ArrayList<>();
    for (AnalysisEntry entry : entries) {
      if (entry.kind() == MovementKind.TRANSFERENCIA) {
        continue;
      }
      TransactionType type = entry.kind() == MovementKind.ENTRADA ? TransactionType.ENTRADA : TransactionType.SAIDA;
      flows.add(new Flow(entry.occurredAt().toLocalDate(), type, entry.accountId(), entry.categoryId(),
          Math.abs((long) entry.amount()), entry.installments() > 1, false));
    }
    for (PendingAmount pending : plannedItemService.pendingAmounts(owner, loadFrom, loadTo, timeZone)) {
      flows.add(new Flow(pending.date(), pending.type(), pending.accountId(), pending.categoryId(),
          pending.amountCents(), pending.installments() > 1, true));
    }

    Map<UUID, Card> cards = new HashMap<>();
    for (AccountEntity account : accounts) {
      if (account.getType() == AccountType.CREDIT_CARD) {
        cards.put(account.getId(), new Card(account.getId(), account.getLabel(), account.getClosingDay()));
      }
    }
    List<GoalSpec> goals = goalRepository.findAllOwned(owner.getId()).stream()
        .map(goal -> new GoalSpec(goal.getKind(),
            goal.getCategory() == null ? null : goal.getCategory().getId(),
            goal.getCategory() == null ? null : goal.getCategory().getLabel(),
            goal.getPeriod(), goal.getAmount(), goal.getStartsOn(), goal.getEndsOn()))
        .toList();
    List<CriterionSpec> criteria = criterionRepository.findAllOwned(owner.getId()).stream()
        .map(criterion -> new CriterionSpec(criterion.getId(), criterion.getKind(), criterion.getRequired(),
            criterion.getAmountCents(), criterion.getPercent(), criterion.getMonths(),
            criterion.getAccount() == null ? null : criterion.getAccount().getId()))
        .toList();
    return new Data(today, flows, realizedEnd, cards, goals, criteria);
  }

  private static List<YearMonth> monthsBetween(YearMonth first, YearMonth last) {
    List<YearMonth> months = new ArrayList<>();
    for (YearMonth month = first; !month.isAfter(last); month = month.plusMonths(1)) {
      months.add(month);
    }
    return months;
  }
}
