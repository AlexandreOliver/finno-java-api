package api.financas;

import api.financas.dtos.request.CreateAccountRequest;
import api.financas.dtos.request.SaveCriterionRequest;
import api.financas.dtos.request.SavePlannedItemRequest;
import api.financas.dtos.request.SimulationRequest;
import api.financas.dtos.response.AccountResponse;
import api.financas.dtos.response.CriterionResponse;
import api.financas.dtos.response.ProjectionResponse;
import api.financas.dtos.response.SimulationResponse;
import api.financas.dtos.response.SimulationResponse.Option;
import api.financas.entity.CategoryEntity;
import api.financas.entity.UserEntity;
import api.financas.enums.AccountType;
import api.financas.enums.CriterionKind;
import api.financas.enums.PlannedFrequency;
import api.financas.enums.TransactionType;
import api.financas.persistence.CategoryRepository;
import api.financas.persistence.UserRepository;
import api.financas.services.AccountService;
import api.financas.services.AnalysisService;
import api.financas.services.CriterionService;
import api.financas.services.PlannedItemService;
import jakarta.persistence.EntityManager;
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

/** Critérios, projeção e simulação (ADR 0028), de ponta a ponta contra o Postgres. */
@SpringBootTest
@Transactional
class AnalysisIntegrationTest {
  private static final String TIME_ZONE = "America/Sao_Paulo";
  private static final ZoneId ZONE = ZoneId.of(TIME_ZONE);

  @Autowired private UserRepository userRepository;
  @Autowired private CategoryRepository categoryRepository;
  @Autowired private AccountService accountService;
  @Autowired private PlannedItemService plannedItemService;
  @Autowired private CriterionService criterionService;
  @Autowired private AnalysisService analysisService;
  @Autowired private EntityManager entityManager;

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
    bank = accountService.create(owner, new CreateAccountRequest("Conta", AccountType.BANK, "Banco", 100_000, openedOn, null, null, null, null));
    card = accountService.create(owner, new CreateAccountRequest("Cartão", AccountType.CREDIT_CARD, "Banco", 0, openedOn, 6, 13, null, null));
    salary = categoryRepository.findSystemByLabel("Salário").orElseThrow();
    food = categoryRepository.findSystemByLabel("Alimentação").orElseThrow();
  }

  @Test
  void criteriaAcceptOnlyTheirParameters() {
    CriterionResponse surplus = criterionService.create(owner, request(CriterionKind.MIN_SURPLUS, true, 0L, null, null, null));
    assertEquals(0L, surplus.amountCents());
    assertStatus(HttpStatus.CONFLICT, () -> criterionService.create(owner, request(CriterionKind.MIN_SURPLUS, false, 10L, null, null, null)));
    assertStatus(HttpStatus.BAD_REQUEST, () -> criterionService.create(owner, request(CriterionKind.MIN_RESERVE, true, 10L, null, 3, null)));
    assertStatus(HttpStatus.BAD_REQUEST, () -> criterionService.create(owner, request(CriterionKind.MIN_SAVINGS_RATE, true, null, 0, null, null)));
    assertStatus(HttpStatus.BAD_REQUEST, () -> criterionService.create(owner, request(CriterionKind.CATEGORY_GOALS, true, 10L, null, null, null)));
    assertStatus(HttpStatus.BAD_REQUEST, () -> criterionService.create(owner, request(CriterionKind.CARD_INVOICE_CEILING, true, 50_000L, null, null, bank.id())));

    CriterionResponse ceiling = criterionService.create(owner, request(CriterionKind.CARD_INVOICE_CEILING, false, 50_000L, null, null, card.id()));
    assertEquals("Cartão", ceiling.accountLabel());
    CriterionResponse edited = criterionService.update(owner, surplus.id(), request(CriterionKind.MIN_SURPLUS, false, 20_000L, null, null, null));
    assertFalse(edited.required());
    assertEquals(20_000L, edited.amountCents());
    assertStatus(HttpStatus.BAD_REQUEST, () -> criterionService.update(owner, surplus.id(), request(CriterionKind.MIN_RESERVE, false, 1L, null, null, null)));

    // O teto some junto com o cartão.
    accountService.delete(owner, card.id());
    entityManager.flush();
    entityManager.clear();
    assertEquals(1, criterionService.findAll(owner).size());
  }

  @Test
  void theProjectionAddsPlannedItemsToTheBalanceOfToday() {
    plan("Salário", TransactionType.ENTRADA, 300_000, bank, salary, null);
    plan("Mercado", TransactionType.SAIDA, 250_000, bank, food, null);
    criterionService.create(owner, request(CriterionKind.MIN_SURPLUS, true, 60_000L, null, null, null));

    ProjectionResponse projection = analysisService.projection(owner, null, 3, TIME_ZONE);
    assertEquals(3, projection.months().size());
    ProjectionResponse.Month first = projection.months().getFirst();
    assertEquals(thisMonth.toString(), first.month());
    assertEquals(300_000, first.revenueCents());
    assertEquals(250_000, first.expenseCents());
    assertEquals(150_000, first.endBalanceCents());
    assertEquals(200_000, projection.months().get(1).endBalanceCents());
    assertFalse(first.checks().getFirst().passed(), "sobra de 50.000 fica abaixo dos 60.000");
    assertEquals(50_000, first.checks().getFirst().items().getFirst().actualCents());
  }

  @Test
  void theSimulationRecommendsTheFewestInstallmentsThatPassTheRequiredCriteria() {
    plan("Salário", TransactionType.ENTRADA, 300_000, bank, salary, null);
    plan("Contas", TransactionType.SAIDA, 250_000, bank, food, null);
    criterionService.create(owner, request(CriterionKind.MIN_SURPLUS, true, 0L, null, null, null));
    criterionService.create(owner, request(CriterionKind.MAX_INSTALLMENT_LOAD, true, null, 20, null, null));
    criterionService.create(owner, request(CriterionKind.MIN_SAVINGS_RATE, false, null, 10, null, null));

    SimulationResponse result = analysisService.simulate(owner,
        new SimulationRequest("Relógio", 120_000, 100_000, card.id(), food.getId(), today, 5), TIME_ZONE);
    assertEquals(thisMonth.toString(), result.fromMonth());
    assertEquals(thisMonth.plusMonths(11).toString(), result.toMonth());
    assertEquals(5, result.options().size());

    Option cash = result.options().get(0);
    assertEquals(100_000, cash.amountCents(), "em 1x vale o preço à vista");
    assertFalse(cash.passesRequired());
    Option two = result.options().get(1);
    assertFalse(two.passesRequired(), "60.000 por mês deixam a sobra negativa");
    Option three = result.options().get(2);
    assertTrue(three.passesRequired());
    assertEquals(40_000, three.installmentCents());
    assertEquals(thisMonth.plusMonths(2).toString(), three.lastMonth());
    // A taxa de poupança (desejável) cai abaixo de 10% nos três meses.
    assertEquals(3, three.newDesirableFailures());
    Option four = result.options().get(3);
    assertEquals(4, four.newDesirableFailures());
    assertEquals(3, result.recommendedInstallments());

    assertStatus(HttpStatus.BAD_REQUEST, () -> analysisService.simulate(owner,
        new SimulationRequest(null, 120_000, null, bank.id(), food.getId(), today, 3), TIME_ZONE));
  }

  @Test
  void withoutAnyOptionPassingThereIsNoRecommendation() {
    criterionService.create(owner, request(CriterionKind.MIN_SURPLUS, true, 0L, null, null, null));
    SimulationResponse result = analysisService.simulate(owner,
        new SimulationRequest(null, 50_000, null, card.id(), food.getId(), today, 2), TIME_ZONE);
    assertNull(result.recommendedInstallments());
    assertTrue(result.options().stream().noneMatch(Option::passesRequired));
  }

  private void plan(String description, TransactionType type, int amountCents, AccountResponse account, CategoryEntity category, Integer installments) {
    plannedItemService.create(owner, new SavePlannedItemRequest(
        description, type, amountCents, account.id(), category.getId(), PlannedFrequency.MONTHLY, today, null, installments, null));
  }

  private static SaveCriterionRequest request(CriterionKind kind, boolean required, Long amount, Integer percent, Integer months, UUID accountId) {
    return new SaveCriterionRequest(kind, required, amount, percent, months, accountId);
  }

  private static void assertStatus(HttpStatus status, Runnable action) {
    ResponseStatusException error = assertThrows(ResponseStatusException.class, action::run);
    assertEquals(status, error.getStatusCode());
  }
}
