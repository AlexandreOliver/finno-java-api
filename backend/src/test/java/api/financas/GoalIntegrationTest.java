package api.financas;

import api.financas.dtos.request.CreateAccountRequest;
import api.financas.dtos.request.CreateCategoryRequest;
import api.financas.dtos.request.SaveGoalRequest;
import api.financas.dtos.request.UpdateGoalRequest;
import api.financas.dtos.request.SavePlannedItemRequest;
import api.financas.dtos.request.SaveTransactionRequest;
import api.financas.dtos.response.AccountResponse;
import api.financas.dtos.response.CategoryResponse;
import api.financas.dtos.response.GoalProgressResponse;
import api.financas.dtos.response.GoalResponse;
import api.financas.entity.CategoryEntity;
import api.financas.entity.UserEntity;
import api.financas.enums.AccountType;
import api.financas.enums.GoalChangeScope;
import api.financas.enums.GoalKind;
import api.financas.enums.GoalPeriod;
import api.financas.enums.GoalStatus;
import api.financas.enums.PlannedFrequency;
import api.financas.enums.TransactionType;
import api.financas.persistence.CategoryRepository;
import api.financas.persistence.UserRepository;
import api.financas.services.AccountService;
import api.financas.services.CategoryService;
import api.financas.services.GoalService;
import api.financas.services.PlannedItemService;
import api.financas.services.TransactionService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Metas de gasto e de receita (ADR 0027), de ponta a ponta contra o Postgres. */
@SpringBootTest
@Transactional
class GoalIntegrationTest {
  private static final String TIME_ZONE = "America/Sao_Paulo";
  private static final ZoneId ZONE = ZoneId.of(TIME_ZONE);

  @Autowired private UserRepository userRepository;
  @Autowired private CategoryRepository categoryRepository;
  @Autowired private AccountService accountService;
  @Autowired private CategoryService categoryService;
  @Autowired private TransactionService transactionService;
  @Autowired private PlannedItemService plannedItemService;
  @Autowired private GoalService goalService;

  private final LocalDate today = LocalDate.now(ZONE);
  private final YearMonth thisMonth = YearMonth.from(today);
  private UserEntity owner;
  private AccountResponse bank;
  private AccountResponse card;
  private CategoryEntity salary;
  private CategoryEntity food;

  @BeforeEach
  void seed() {
    owner = new UserEntity();
    owner.setName("Pessoa");
    owner.setEmail("meta-" + UUID.randomUUID() + "@example.com");
    owner.setPassword("x");
    owner.setCreatedAt(Instant.now());
    owner.setUpdatedAt(Instant.now());
    owner = userRepository.save(owner);
    LocalDate openedOn = thisMonth.minusMonths(6).atDay(1);
    bank = accountService.create(owner, new CreateAccountRequest("Conta", AccountType.BANK, "Banco", 0, openedOn, null, null, null, null, null));
    card = accountService.create(owner, new CreateAccountRequest("Cartão", AccountType.CREDIT_CARD, "Banco", 0, openedOn, 6, 13, null, null, null));
    salary = categoryRepository.findSystemByLabel("Salário").orElseThrow();
    food = categoryRepository.findSystemByLabel("Alimentação").orElseThrow();
  }

  @Test
  void aSpendingGoalCountsWhatWasSpentAndWhatIsStillPlanned() {
    GoalResponse goal = goalService.create(owner, new SaveGoalRequest(GoalKind.SAIDA, food.getId(), GoalPeriod.MONTHLY, 100_000, null, null, thisMonth, null));
    assertEquals("Alimentação", goal.categoryLabel());
    goalService.create(owner, new SaveGoalRequest(GoalKind.SAIDA, null, GoalPeriod.MONTHLY, 500_000, null, null, thisMonth, null));

    spend(food, 30_000, bank, null);
    GoalProgressResponse progress = progressOf(goal.id(), thisMonth);
    assertEquals(30_000, progress.realizedCents());
    assertEquals(0, progress.pendingCents());
    assertEquals(GoalStatus.WITHIN, progress.status());
    assertEquals(thisMonth.atDay(1), progress.periodStart());

    // Um planejado pendente que faria passar do teto deixa a meta em risco.
    plannedItemService.create(owner, new SavePlannedItemRequest(
        "Mercado", TransactionType.SAIDA, 80_000, bank.id(), food.getId(), PlannedFrequency.ONCE, today, null, null, null));
    progress = progressOf(goal.id(), thisMonth);
    assertEquals(80_000, progress.pendingCents());
    assertEquals(GoalStatus.AT_RISK, progress.status());

    spend(food, 75_000, bank, null);
    progress = progressOf(goal.id(), thisMonth);
    assertEquals(GoalStatus.EXCEEDED, progress.status());

    GoalProgressResponse total = goalService.progress(owner, thisMonth, TIME_ZONE).stream()
        .filter(row -> row.categoryId() == null).findFirst().orElseThrow();
    assertNull(total.categoryLabel());
    assertEquals(105_000, total.realizedCents());
    assertEquals(GoalStatus.WITHIN, total.status());
  }

  @Test
  void cardInstallmentsCountInTheirOwnMonths() {
    GoalResponse goal = goalService.create(owner, new SaveGoalRequest(GoalKind.SAIDA, food.getId(), GoalPeriod.MONTHLY, 50_000, null, null, thisMonth, null));
    spend(food, 30_000, card, 3);
    plannedItemService.create(owner, new SavePlannedItemRequest(
        "Relógio", TransactionType.SAIDA, 50_000, card.id(), food.getId(), PlannedFrequency.ONCE, today, null, 5, null));

    GoalProgressResponse now = progressOf(goal.id(), thisMonth);
    assertEquals(10_000, now.realizedCents());
    assertEquals(10_000, now.pendingCents());
    GoalProgressResponse inFourMonths = progressOf(goal.id(), thisMonth.plusMonths(4));
    assertEquals(0, inFourMonths.realizedCents());
    assertEquals(10_000, inFourMonths.pendingCents());
    assertEquals(0, progressOf(goal.id(), thisMonth.plusMonths(5)).pendingCents());
  }

  @Test
  void aYearlyRevenueGoalLooksAtTheWholeYear() {
    GoalResponse goal = goalService.create(owner, new SaveGoalRequest(GoalKind.ENTRADA, null, GoalPeriod.YEARLY, 1_000_000, null, null, thisMonth, null));
    transactionService.create(owner, new SaveTransactionRequest(
        "Salário", TransactionType.ENTRADA, 480_000, now(), TIME_ZONE, bank.id(), salary.getId(), null));

    GoalProgressResponse progress = progressOf(goal.id(), thisMonth);
    assertEquals(LocalDate.of(today.getYear(), 1, 1), progress.periodStart());
    assertEquals(LocalDate.of(today.getYear(), 12, 31), progress.periodEnd());
    assertEquals(480_000, progress.realizedCents());
    assertEquals(GoalStatus.BELOW, progress.status());

    // Um salário mensal planejado até o fim do ano pode alcançar a meta, ou não, conforme o mês.
    plannedItemService.create(owner, new SavePlannedItemRequest(
        "Salário", TransactionType.ENTRADA, 600_000, bank.id(), salary.getId(), PlannedFrequency.ONCE, today, null, null, null));
    assertEquals(GoalStatus.ON_TRACK, progressOf(goal.id(), thisMonth).status());

    transactionService.create(owner, new SaveTransactionRequest(
        "Bônus", TransactionType.ENTRADA, 600_000, now(), TIME_ZONE, bank.id(), salary.getId(), null));
    assertEquals(GoalStatus.REACHED, progressOf(goal.id(), thisMonth).status());
  }

  @Test
  void validatesGoalsAndProtectsTheirCategories() {
    goalService.create(owner, new SaveGoalRequest(GoalKind.SAIDA, food.getId(), GoalPeriod.MONTHLY, 100_000, null, null, thisMonth, null));
    ResponseStatusException duplicated = assertThrows(ResponseStatusException.class, () -> goalService.create(
        owner, new SaveGoalRequest(GoalKind.SAIDA, food.getId(), GoalPeriod.MONTHLY, 1, null, null, thisMonth, null)));
    assertEquals(HttpStatus.CONFLICT, duplicated.getStatusCode());
    // A mesma categoria com outro período é outra meta.
    goalService.create(owner, new SaveGoalRequest(GoalKind.SAIDA, food.getId(), GoalPeriod.YEARLY, 1_000_000, null, null, thisMonth, null));
    ResponseStatusException wrongType = assertThrows(ResponseStatusException.class, () -> goalService.create(
        owner, new SaveGoalRequest(GoalKind.ENTRADA, food.getId(), GoalPeriod.MONTHLY, 1, null, null, thisMonth, null)));
    assertEquals(HttpStatus.BAD_REQUEST, wrongType.getStatusCode());

    CategoryResponse custom = categoryService.create(owner, new CreateCategoryRequest("Pets", "Ração e veterinário", TransactionType.SAIDA));
    GoalResponse goal = goalService.create(owner, new SaveGoalRequest(GoalKind.SAIDA, custom.id(), GoalPeriod.MONTHLY, 20_000, null, null, thisMonth, null));
    ResponseStatusException inUse = assertThrows(ResponseStatusException.class, () -> categoryService.delete(owner, custom.id()));
    assertEquals(HttpStatus.CONFLICT, inUse.getStatusCode());
    goalService.delete(owner, goal.id(), null, null);
    categoryService.delete(owner, custom.id());
    assertEquals(2, goalService.findAll(owner, thisMonth).size());
  }

  @Test
  void goalsHaveValidityAndChangesSplitIt() {
    GoalResponse goal = goalService.create(owner, new SaveGoalRequest(GoalKind.SAIDA, food.getId(), GoalPeriod.MONTHLY, 80_000, null, null, thisMonth, null));
    assertEquals(thisMonth, goal.startsOn());
    assertNull(goal.endsOn());
    assertTrue(goalService.findAll(owner, thisMonth.minusMonths(1)).isEmpty());
    assertEquals(80_000, amountIn(thisMonth.plusMonths(6)));

    // Só no mês que vem: os outros meses continuam com o valor antigo.
    YearMonth next = thisMonth.plusMonths(1);
    goalService.update(owner, goal.id(), new UpdateGoalRequest(120_000, null, null, next, GoalChangeScope.ONLY_THIS));
    assertEquals(80_000, amountIn(thisMonth));
    assertEquals(120_000, amountIn(next));
    assertEquals(80_000, amountIn(next.plusMonths(1)));

    // Daqui a três meses em diante, outro valor; os meses anteriores não mudam.
    YearMonth later = thisMonth.plusMonths(3);
    goalService.update(owner, idIn(later), new UpdateGoalRequest(60_000, null, null, later, GoalChangeScope.FROM_THIS));
    assertEquals(80_000, amountIn(later.minusMonths(1)));
    assertEquals(60_000, amountIn(later));
    assertEquals(60_000, amountIn(later.plusMonths(12)));
    assertEquals(120_000, amountIn(next));

    // Tirar só de um mês abre um buraco; encerrar a partir de um mês corta o resto.
    goalService.delete(owner, idIn(thisMonth.plusMonths(2)), thisMonth.plusMonths(2), GoalChangeScope.ONLY_THIS);
    assertTrue(goalService.findAll(owner, thisMonth.plusMonths(2)).isEmpty());
    goalService.delete(owner, idIn(later.plusMonths(2)), later.plusMonths(2), GoalChangeScope.FROM_THIS);
    assertEquals(60_000, amountIn(later.plusMonths(1)));
    assertTrue(goalService.findAll(owner, later.plusMonths(2)).isEmpty());

    // Uma meta nova no buraco vale só até a próxima vigência.
    GoalResponse filler = goalService.create(owner, new SaveGoalRequest(
        GoalKind.SAIDA, food.getId(), GoalPeriod.MONTHLY, 70_000, null, null, thisMonth.plusMonths(2), null));
    assertEquals(thisMonth.plusMonths(2), filler.endsOn());
    ResponseStatusException taken = assertThrows(ResponseStatusException.class, () -> goalService.create(owner, new SaveGoalRequest(
        GoalKind.SAIDA, food.getId(), GoalPeriod.MONTHLY, 1, null, null, later, null)));
    assertEquals(HttpStatus.CONFLICT, taken.getStatusCode());

    // A meta anual vale por ano; "só neste ano" termina no mesmo ano.
    GoalResponse yearly = goalService.create(owner, new SaveGoalRequest(
        GoalKind.ENTRADA, null, GoalPeriod.YEARLY, 1_000_000, null, null, thisMonth, true));
    assertEquals(YearMonth.of(today.getYear(), 1), yearly.startsOn());
    assertEquals(YearMonth.of(today.getYear(), 1), yearly.endsOn());
    assertTrue(goalService.findAll(owner, thisMonth.plusYears(1)).stream().noneMatch(row -> row.period() == GoalPeriod.YEARLY));
  }

  private int amountIn(YearMonth month) {
    return goalService.findAll(owner, month).stream().filter(row -> row.period() == GoalPeriod.MONTHLY)
        .findFirst().orElseThrow().amountCents();
  }

  private UUID idIn(YearMonth month) {
    return goalService.findAll(owner, month).stream().filter(row -> row.period() == GoalPeriod.MONTHLY)
        .findFirst().orElseThrow().id();
  }

  private void spend(CategoryEntity category, int amountCents, AccountResponse account, Integer installments) {
    transactionService.create(owner, new SaveTransactionRequest(
        "Gasto", TransactionType.SAIDA, amountCents, now(), TIME_ZONE, account.id(), category.getId(), installments));
  }

  private LocalDateTime now() {
    return LocalDateTime.now(ZONE).minusMinutes(5).truncatedTo(ChronoUnit.MINUTES);
  }

  private GoalProgressResponse progressOf(UUID goalId, YearMonth month) {
    List<GoalProgressResponse> rows = goalService.progress(owner, month, TIME_ZONE);
    return rows.stream().filter(row -> row.goalId().equals(goalId)).findFirst().orElseThrow();
  }
}
