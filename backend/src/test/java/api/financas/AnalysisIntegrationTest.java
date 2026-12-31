package api.financas;

import api.financas.dtos.request.CreateAccountRequest;
import api.financas.dtos.request.SaveGoalRequest;
import api.financas.dtos.request.SavePlannedItemRequest;
import api.financas.dtos.request.SimulationRequest;
import api.financas.dtos.response.AccountResponse;
import api.financas.dtos.response.ProjectionResponse;
import api.financas.dtos.response.SimulationResponse;
import api.financas.dtos.response.SimulationResponse.Option;
import api.financas.entity.CategoryEntity;
import api.financas.entity.UserEntity;
import api.financas.enums.AccountType;
import api.financas.enums.GoalKind;
import api.financas.enums.GoalPeriod;
import api.financas.enums.PlannedFrequency;
import api.financas.enums.TransactionType;
import api.financas.persistence.CategoryRepository;
import api.financas.persistence.UserRepository;
import api.financas.services.AccountService;
import api.financas.services.AnalysisService;
import api.financas.services.GoalService;
import api.financas.services.PlannedItemService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.ZoneId;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Projeção e simulação com as metas (ADRs 0028 e 0038), de ponta a ponta contra o Postgres. */
@SpringBootTest
@Transactional
class AnalysisIntegrationTest {
  private static final String TIME_ZONE = "America/Sao_Paulo";
  private static final ZoneId ZONE = ZoneId.of(TIME_ZONE);

  @Autowired private UserRepository userRepository;
  @Autowired private CategoryRepository categoryRepository;
  @Autowired private AccountService accountService;
  @Autowired private PlannedItemService plannedItemService;
  @Autowired private GoalService goalService;
  @Autowired private AnalysisService analysisService;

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
    owner.setEmail("analise-" + UUID.randomUUID() + "@example.com");
    owner.setPassword("x");
    owner.setCreatedAt(Instant.now());
    owner.setUpdatedAt(Instant.now());
    owner = userRepository.save(owner);
    LocalDate openedOn = thisMonth.minusMonths(1).atDay(1);
    bank = accountService.create(owner, new CreateAccountRequest("Conta", AccountType.BANK, "Banco", 100_000, openedOn, null, null, null, null, null));
    card = accountService.create(owner, new CreateAccountRequest("Cartão", AccountType.CREDIT_CARD, "Banco", 0, openedOn, 6, 13, null, null, null));
    salary = categoryRepository.findSystemByLabel("Salário").orElseThrow();
    food = categoryRepository.findSystemByLabel("Alimentação").orElseThrow();
  }

  @Test
  void theProjectionAddsPlannedItemsToTheBalanceOfToday() {
    plan("Salário", TransactionType.ENTRADA, 300_000, bank, salary, null);
    plan("Mercado", TransactionType.SAIDA, 250_000, bank, food, null);
    goal(GoalKind.SAIDA, null, GoalPeriod.MONTHLY, 240_000);

    ProjectionResponse projection = analysisService.projection(owner, null, 3, TIME_ZONE);
    assertEquals(3, projection.months().size());
    ProjectionResponse.Month first = projection.months().getFirst();
    assertEquals(thisMonth.toString(), first.month());
    assertEquals(300_000, first.revenueCents());
    assertEquals(250_000, first.expenseCents());
    assertEquals(150_000, first.endBalanceCents());
    assertEquals(200_000, projection.months().get(1).endBalanceCents());
    assertEquals(1, first.goals().size());
    assertFalse(first.goals().getFirst().met(), "250.000 planejados passam do teto de 240.000");
    assertEquals(250_000, first.goals().getFirst().actualCents());
  }

  @Test
  void theSimulationRecommendsTheOptionThatBreaksTheFewestGoals() {
    plan("Salário", TransactionType.ENTRADA, 300_000, bank, salary, null);
    plan("Contas", TransactionType.SAIDA, 200_000, bank, food, null);
    goal(GoalKind.SAIDA, null, GoalPeriod.MONTHLY, 240_000);
    // Uma meta que já não seria cumprida sem a compra não pesa.
    goal(GoalKind.SAIDA, food, GoalPeriod.MONTHLY, 150_000);
    // A reserva incompleta também não.
    goal(GoalKind.EMERGENCY_RESERVE, null, GoalPeriod.MONTHLY, 9_000_000);

    SimulationResponse result = simulate(120_000, 100_000, 5);
    assertTrue(result.hasGoals());
    assertEquals(thisMonth.toString(), result.fromMonth());
    assertEquals(thisMonth.plusMonths(11).toString(), result.toMonth());
    assertEquals(5, result.options().size());

    Option cash = result.options().get(0);
    assertEquals(100_000, cash.amountCents(), "em 1x vale o preço à vista");
    assertEquals(1, cash.brokenGoals().size());
    assertEquals(300_000, cash.brokenGoals().getFirst().actualCents());
    assertEquals(240_000, cash.brokenGoals().getFirst().targetCents());
    assertEquals(12, cash.alreadyBrokenGoals(), "a de Alimentação, nos 12 meses");
    assertEquals(2, result.options().get(1).brokenGoals().size(), "60.000 por mês passam do teto em dois meses");
    Option three = result.options().get(2);
    assertTrue(three.brokenGoals().isEmpty());
    assertEquals(40_000, three.installmentCents());
    assertEquals(thisMonth.plusMonths(2).toString(), three.lastMonth());
    assertEquals(3, result.recommendedInstallments(), "a primeira que cumpre todas");

    assertStatus(HttpStatus.BAD_REQUEST, () -> analysisService.simulate(owner,
        new SimulationRequest(null, 120_000, null, bank.id(), food.getId(), today, 3), TIME_ZONE));
  }

  @Test
  void aYearlyGoalCountsOncePerYear() {
    plan("Salário", TransactionType.ENTRADA, 300_000, bank, salary, null);
    goal(GoalKind.SAIDA, null, GoalPeriod.YEARLY, 10_000);
    Option cash = simulate(20_000, null, 1).options().getFirst();
    assertEquals(1, cash.brokenGoals().size(), "estoura em todos os meses do ano, mas é uma meta só");
    assertEquals(thisMonth.toString(), cash.brokenGoals().getFirst().month());
  }

  @Test
  void theSavingsGoalBreaksWhenThePurchaseTakesItsMoney() {
    plan("Salário", TransactionType.ENTRADA, 100_000, bank, salary, null);
    plan("Contas", TransactionType.SAIDA, 70_000, bank, food, null);
    goal(GoalKind.SAVINGS, null, GoalPeriod.MONTHLY, 30_000);
    // Disponível no fim do mês: 100.000 depois de guardar. A compra de 110.000 tira 10.000 da meta.
    SimulationResponse result = simulate(110_000, null, 2);
    Option cash = result.options().getFirst();
    assertFalse(cash.usesReserve());
    assertEquals(1, cash.brokenGoals().size());
    assertEquals(GoalKind.SAVINGS, cash.brokenGoals().getFirst().type());
    assertEquals(20_000, cash.brokenGoals().getFirst().actualCents());
    assertEquals(10_000, cash.savingsCutCents());
  }

  @Test
  void anOptionThatNeedsMoreThanTheAvailableIsNeverRecommended() {
    // Só os 100.000 da conta, sem receitas nem metas.
    SimulationResponse result = simulate(150_000, null, 2);
    assertFalse(result.hasGoals());
    assertFalse(result.hasIncome());
    assertEquals(thisMonth.toString(), result.toMonth(), "sem renda, julga só o mês atual");
    assertNull(result.recommendedInstallments());
    assertTrue(result.options().stream().allMatch(Option::usesReserve));
    assertEquals(1, simulate(50_000, null, 2).recommendedInstallments(), "sem metas, a de menos parcelas que cabe");
  }

  @Test
  void thePurchaseIsJudgedOnlyUntilTheLastMonthWithPlannedIncome() {
    // Salário só por três meses; as despesas continuam. O disponível fica negativo depois deles.
    planUntil("Salário", TransactionType.ENTRADA, 200_000, bank, salary, today.plusMonths(2));
    plan("Contas", TransactionType.SAIDA, 170_000, bank, food, null);
    SimulationResponse result = simulate(60_000, null, 6);
    assertTrue(result.hasIncome());
    assertEquals(thisMonth.plusMonths(2).toString(), result.toMonth());
    assertEquals(thisMonth.plusMonths(3).toString(), result.noIncomeFrom());
    assertNull(result.shortage());
    // 190.000 no fim do terceiro mês cobrem um mês de despesas; com a compra, nenhum.
    assertEquals(thisMonth.plusMonths(3).toString(), result.reserveCoversUntil());
    assertEquals(1, result.recommendedInstallments());
    assertNull(result.options().getFirst().reserveCoversUntil());
    assertEquals(0, result.options().get(2).installmentsWithoutIncome());
    assertEquals(3, result.options().get(5).installmentsWithoutIncome());
    assertFalse(result.options().get(5).usesReserve(), "as 3 parcelas depois cabem no que sobra");

    // 300.000 em 6x: até o terceiro mês saem 150.000 e sobram 40.000, menos que os 150.000 que faltam.
    Option six = simulate(300_000, null, 6).options().get(5);
    assertEquals(110_000, six.uncoveredCents());
    assertTrue(six.usesReserve());
  }

  @Test
  void aShortageThatAlreadyExistsIsReportedApart() {
    plan("Salário", TransactionType.ENTRADA, 100_000, bank, salary, null);
    plan("Contas", TransactionType.SAIDA, 110_000, bank, food, null);
    SimulationResponse result = simulate(1_000, null, 1);
    assertEquals(thisMonth.plusMonths(11).toString(), result.shortage().month());
    assertEquals(20_000, result.shortage().cents());
    assertNull(result.recommendedInstallments());
    assertNull(result.noIncomeFrom());
  }

  private SimulationResponse simulate(int amountCents, Integer cashAmountCents, int maxInstallments) {
    return analysisService.simulate(owner, new SimulationRequest("Relógio", amountCents, cashAmountCents, card.id(),
        food.getId(), today, maxInstallments), TIME_ZONE);
  }

  private void goal(GoalKind kind, CategoryEntity category, GoalPeriod period, int amountCents) {
    goalService.create(owner, new SaveGoalRequest(
        kind, category == null ? null : category.getId(), period, amountCents, null, null, thisMonth, null));
  }

  private void planUntil(String description, TransactionType type, int amountCents, AccountResponse account, CategoryEntity category, LocalDate endsOn) {
    plannedItemService.create(owner, new SavePlannedItemRequest(
        description, type, amountCents, account.id(), category.getId(), PlannedFrequency.MONTHLY, today, endsOn, null, null));
  }

  private void plan(String description, TransactionType type, int amountCents, AccountResponse account, CategoryEntity category, Integer installments) {
    plannedItemService.create(owner, new SavePlannedItemRequest(
        description, type, amountCents, account.id(), category.getId(), PlannedFrequency.MONTHLY, today, null, installments, null));
  }

  private static void assertStatus(HttpStatus status, Runnable action) {
    ResponseStatusException error = assertThrows(ResponseStatusException.class, action::run);
    assertEquals(status, error.getStatusCode());
  }
}
