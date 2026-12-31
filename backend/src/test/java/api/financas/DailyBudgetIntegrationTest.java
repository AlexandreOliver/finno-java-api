package api.financas;

import api.financas.dtos.request.CreateAccountRequest;
import api.financas.dtos.request.SaveGoalRequest;
import api.financas.dtos.request.SavePlannedItemRequest;
import api.financas.dtos.request.SaveTransactionRequest;
import api.financas.dtos.response.AccountResponse;
import api.financas.dtos.response.DailyBudgetResponse;
import api.financas.dtos.response.DailyBudgetResponse.Entry;
import api.financas.dtos.response.PlannedItemResponse;
import api.financas.entity.CategoryEntity;
import api.financas.entity.UserEntity;
import api.financas.enums.AccountType;
import api.financas.enums.CalendarEntryKind;
import api.financas.enums.GoalKind;
import api.financas.enums.GoalPeriod;
import api.financas.enums.PlannedFrequency;
import api.financas.enums.TransactionType;
import api.financas.persistence.CategoryRepository;
import api.financas.persistence.UserRepository;
import api.financas.services.AccountService;
import api.financas.services.DailyBudgetService;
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
import java.time.YearMonth;
import java.time.ZoneId;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** O calendário de limite diário (ADR 0036), contra o Postgres. */
@SpringBootTest
@Transactional
class DailyBudgetIntegrationTest {
  private static final String TIME_ZONE = "America/Sao_Paulo";

  @Autowired private UserRepository userRepository;
  @Autowired private CategoryRepository categoryRepository;
  @Autowired private AccountService accountService;
  @Autowired private TransactionService transactionService;
  @Autowired private PlannedItemService plannedItemService;
  @Autowired private GoalService goalService;
  @Autowired private DailyBudgetService dailyBudgetService;

  /** Um mês encerrado: os números não dependem do dia em que o teste roda. */
  private final YearMonth last = YearMonth.now(ZoneId.of(TIME_ZONE)).minusMonths(1);
  private final int length = last.lengthOfMonth();
  private UserEntity owner;
  private AccountResponse bank;
  private AccountResponse card;
  private CategoryEntity salary;
  private CategoryEntity food;

  @BeforeEach
  void seed() {
    owner = new UserEntity();
    owner.setName("Pessoa");
    owner.setEmail("calendario-" + UUID.randomUUID() + "@example.com");
    owner.setPassword("x");
    owner.setCreatedAt(Instant.now());
    owner.setUpdatedAt(Instant.now());
    owner = userRepository.save(owner);
    LocalDate openedOn = last.minusMonths(3).atDay(1);
    bank = accountService.create(owner, new CreateAccountRequest("Conta", AccountType.BANK, "Banco", 0, openedOn, null, null, null, null, null));
    card = accountService.create(owner, new CreateAccountRequest("Cartão", AccountType.CREDIT_CARD, "Banco", 0, openedOn, 6, 13, null, null, null));
    salary = categoryRepository.findSystemByLabel("Salário").orElseThrow();
    food = categoryRepository.findSystemByLabel("Alimentação").orElseThrow();
  }

  @Test
  void separatesSavingsPlannedBillsAndInstallmentsBeforeTheDailyLimit() {
    record("Salário", TransactionType.ENTRADA, salary, 200_000, bank, last.atDay(5), null);
    goalService.create(owner, new SaveGoalRequest(GoalKind.SAVINGS, null, GoalPeriod.MONTHLY, null, 30, null, last, null));
    // Aluguel planejado e lançado por um valor diferente; internet ainda pendente.
    PlannedItemResponse rent = plan("Aluguel", 40_000, last.atDay(10));
    plannedItemService.realize(owner, rent.id(), last.atDay(10), TIME_ZONE, new SaveTransactionRequest(
        "Aluguel", TransactionType.SAIDA, 41_000, last.atDay(11).atTime(9, 0), TIME_ZONE, bank.id(), food.getId(), null));
    plan("Internet", 8_000, last.atDay(15));
    // Compra em 3x de 5.000 no mês anterior: a segunda parcela cai neste.
    record("Tênis", TransactionType.SAIDA, food, 15_000, card, last.minusMonths(1).atDay(8), 3);
    // Uma compra à vista no cartão conta no dia dela.
    record("Mercado", TransactionType.SAIDA, food, 30_000, card, last.atDay(1), null);

    DailyBudgetResponse budget = budget(last);

    assertEquals(200_000, budget.incomeCents());
    assertTrue(budget.hasSavingsGoal());
    assertEquals(60_000, budget.savingsCents());
    assertEquals(30, budget.savingsPercent());
    assertEquals(54_000, budget.committedCents(), "aluguel lançado, internet pendente e a parcela");
    assertEquals(86_000, budget.freeCents());
    assertEquals(86_000 / length, budget.baseLimitCents());
    assertEquals(86_000 / length, budget.days().getFirst().limitCents());
    assertEquals(30_000, budget.days().getFirst().spentCents());
    assertEquals(56_000 / (length - 1), budget.days().get(1).limitCents(), "o que passou diminui os dias seguintes");
    assertEquals(30_000 / length, budget.averageSpentCents());
    assertEquals(116_000, budget.projectedSavingsCents());

    Entry installment = budget.days().get(7).entries().getFirst();
    assertEquals(CalendarEntryKind.COMMITTED, installment.kind());
    assertEquals(2, installment.installment());
    assertEquals(3, installment.installments());
    assertEquals(5_000, installment.amountCents());
    assertEquals(41_000, budget.days().get(10).committedCents());
    assertEquals(0, budget.days().get(10).spentCents());
    assertFalse(budget.days().get(10).entries().getFirst().pending());
    assertTrue(budget.days().get(14).entries().getFirst().pending());
  }

  @Test
  void whatHappensInTheReserveDoesNotChangeTheLimit() {
    record("Salário", TransactionType.ENTRADA, salary, 200_000, bank, last.atDay(5), null);
    goalService.create(owner, new SaveGoalRequest(GoalKind.SAVINGS, null, GoalPeriod.MONTHLY, null, 30, null, last, null));
    DailyBudgetResponse before = budget(last);
    AccountResponse reserve = accountService.create(owner, new CreateAccountRequest("CDB", AccountType.INVESTMENT, null,
        100_000, last.minusMonths(3).atDay(1), null, null, true, null, null));
    record("Rendimento", TransactionType.ENTRADA, salary, 7_000, reserve, last.atDay(2), null);
    record("Conserto do carro", TransactionType.SAIDA, food, 50_000, reserve, last.atDay(3), null);

    DailyBudgetResponse budget = budget(last);

    assertEquals(200_000, budget.incomeCents());
    assertEquals(60_000, budget.savingsCents(), "o rendimento também não aumenta a economia pedida");
    assertEquals(before.freeCents(), budget.freeCents());
    assertEquals(before.averageSpentCents(), budget.averageSpentCents());
    assertEquals(before.days().get(3).limitCents(), budget.days().get(3).limitCents());
    assertEquals(0, budget.days().get(2).spentCents());
    assertEquals(CalendarEntryKind.OUTSIDE_INCOME, budget.days().get(1).entries().getFirst().kind());
    assertEquals(CalendarEntryKind.OUTSIDE_EXPENSE, budget.days().get(2).entries().getFirst().kind());
  }

  @Test
  void aFutureMonthUsesThePlannedOnesAndHasNoAverages() {
    YearMonth next = last.plusMonths(2);
    plannedItemService.create(owner, new SavePlannedItemRequest("Salário", TransactionType.ENTRADA, 310_000, bank.id(),
        salary.getId(), PlannedFrequency.MONTHLY, next.atDay(5), null, null, null));

    DailyBudgetResponse budget = budget(next);

    assertEquals(310_000, budget.incomeCents());
    assertFalse(budget.hasSavingsGoal());
    assertEquals(0, budget.savingsCents());
    assertNull(budget.averageSpentCents());
    assertNull(budget.projectedSavingsCents());
    assertTrue(budget.days().stream().allMatch(day -> day.limitCents() == 310_000 / next.lengthOfMonth()));
  }

  @Test
  void overlappingSavingsGoalsUseTheLargest() {
    record("Salário", TransactionType.ENTRADA, salary, 100_000, bank, last.atDay(5), null);
    goalService.create(owner, new SaveGoalRequest(GoalKind.SAVINGS, null, GoalPeriod.MONTHLY, null, 10, null, last, null));
    goalService.create(owner, new SaveGoalRequest(GoalKind.SAVINGS, salary.getId(), GoalPeriod.MONTHLY, null, 30, null, last, null));

    DailyBudgetResponse budget = budget(last);

    assertEquals(30_000, budget.savingsCents());
    assertNull(budget.savingsPercent());
  }

  @Test
  void aMonthThatDoesNotCloseHasZeroLimit() {
    plan("Aluguel", 40_000, last.atDay(10));
    DailyBudgetResponse budget = budget(last);
    assertEquals(-40_000, budget.freeCents());
    assertEquals(0, budget.baseLimitCents());
    assertTrue(budget.days().stream().allMatch(day -> day.limitCents() == 0));
  }

  @Test
  void requiresAMonthAndAValidTimeZone() {
    assertEquals(HttpStatus.BAD_REQUEST, assertThrows(ResponseStatusException.class,
        () -> dailyBudgetService.monthly(owner, null, TIME_ZONE)).getStatusCode());
    assertEquals(HttpStatus.BAD_REQUEST, assertThrows(ResponseStatusException.class,
        () -> dailyBudgetService.monthly(owner, last, "Marte")).getStatusCode());
  }

  private DailyBudgetResponse budget(YearMonth month) {
    return dailyBudgetService.monthly(owner, month, TIME_ZONE);
  }

  private PlannedItemResponse plan(String description, int amountCents, LocalDate date) {
    return plannedItemService.create(owner, new SavePlannedItemRequest(description, TransactionType.SAIDA, amountCents,
        bank.id(), food.getId(), PlannedFrequency.ONCE, date, null, null, true));
  }

  private void record(String description, TransactionType type, CategoryEntity category, int amountCents,
                      AccountResponse account, LocalDate date, Integer installments) {
    transactionService.create(owner, new SaveTransactionRequest(description, type, amountCents, date.atTime(12, 0), TIME_ZONE,
        account.id(), category.getId(), installments));
  }
}
