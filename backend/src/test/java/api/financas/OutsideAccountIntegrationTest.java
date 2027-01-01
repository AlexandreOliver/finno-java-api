package api.financas;

import api.financas.dtos.request.CreateAccountRequest;
import api.financas.dtos.request.MovementSearchRequest;
import api.financas.dtos.request.SaveGoalRequest;
import api.financas.dtos.request.SaveLoanRequest;
import api.financas.dtos.request.SavePlannedItemRequest;
import api.financas.dtos.request.SaveTransactionRequest;
import api.financas.dtos.request.SaveTransferRequest;
import api.financas.dtos.request.SimulationRequest;
import api.financas.dtos.request.UpdateAccountRequest;
import api.financas.dtos.response.AccountResponse;
import api.financas.dtos.response.CategoryStatisticsResponse;
import api.financas.dtos.response.DailyBudgetResponse;
import api.financas.dtos.response.MonthlySummaryResponse;
import api.financas.dtos.response.MovementPageResponse;
import api.financas.dtos.response.MovementResponse;
import api.financas.dtos.response.ProjectionResponse;
import api.financas.dtos.response.TransactionResponse;
import api.financas.dtos.response.TransferResponse;
import api.financas.entity.AccountEntity;
import api.financas.entity.CategoryEntity;
import api.financas.entity.UserEntity;
import api.financas.enums.AccountType;
import api.financas.enums.CalendarEntryKind;
import api.financas.enums.GoalKind;
import api.financas.enums.GoalPeriod;
import api.financas.enums.MovementKind;
import api.financas.enums.PlannedFrequency;
import api.financas.enums.TransactionType;
import api.financas.enums.WealthTreatment;
import api.financas.persistence.AccountRepository;
import api.financas.persistence.CategoryRepository;
import api.financas.persistence.UserRepository;
import api.financas.services.AccountService;
import api.financas.services.AnalysisService;
import api.financas.services.CategoryStatisticsService;
import api.financas.services.DailyBudgetService;
import api.financas.services.GoalService;
import api.financas.services.LoanService;
import api.financas.services.MovementService;
import api.financas.services.PlannedItemService;
import api.financas.services.SummaryService;
import api.financas.services.TransactionService;
import api.financas.services.TransferService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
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

/** Contas fora do patrimônio, como um cartão de transporte (ADR 0043), contra o Postgres. */
@SpringBootTest
@Transactional
class OutsideAccountIntegrationTest {
  private static final String TIME_ZONE = "America/Sao_Paulo";
  private static final ZoneId ZONE = ZoneId.of(TIME_ZONE);

  @Autowired private UserRepository userRepository;
  @Autowired private AccountRepository accountRepository;
  @Autowired private CategoryRepository categoryRepository;
  @Autowired private AccountService accountService;
  @Autowired private TransactionService transactionService;
  @Autowired private TransferService transferService;
  @Autowired private MovementService movementService;
  @Autowired private SummaryService summaryService;
  @Autowired private CategoryStatisticsService categoryStatisticsService;
  @Autowired private DailyBudgetService dailyBudgetService;
  @Autowired private GoalService goalService;
  @Autowired private AnalysisService analysisService;
  @Autowired private PlannedItemService plannedItemService;
  @Autowired private LoanService loanService;

  private final YearMonth month = YearMonth.now(ZONE);
  private final LocalDate openedOn = month.atDay(1);
  private UserEntity owner;
  private AccountResponse bank;
  private AccountResponse transit;
  private CategoryEntity salary;
  private CategoryEntity transport;
  private CategoryEntity food;

  @BeforeEach
  void seed() {
    owner = new UserEntity();
    owner.setName("Pessoa");
    owner.setEmail("fora-" + UUID.randomUUID() + "@example.com");
    owner.setPassword("x");
    owner.setCreatedAt(Instant.now());
    owner.setUpdatedAt(Instant.now());
    owner = userRepository.save(owner);
    bank = create("Conta", AccountType.BANK, null, null);
    transit = create("Cartão de transporte", AccountType.BANK, null, WealthTreatment.OUTSIDE);
    salary = categoryRepository.findSystemByLabel("Salário").orElseThrow();
    transport = categoryRepository.findSystemByLabel("Transporte").orElseThrow();
    food = categoryRepository.findSystemByLabel("Alimentação").orElseThrow();
  }

  /** Salário de 300.000, comida de 20.000, recarga de 10.000 e duas passagens de 238, além de uma receita antiga no cartão. */
  private TransferResponse useTheCard() {
    record(TransactionType.ENTRADA, salary, 300_000, bank);
    record(TransactionType.SAIDA, food, 20_000, bank);
    TransferResponse topUp = topUp(10_000, null);
    record(TransactionType.SAIDA, transport, 238, transit);
    record(TransactionType.SAIDA, transport, 238, transit);
    oldRevenue(500);
    return topUp;
  }

  @Test
  void everyScreenCountsTheTopUpAndIgnoresTheFares() {
    var expenseGoal = goalService.create(owner, new SaveGoalRequest(GoalKind.SAIDA, null, GoalPeriod.MONTHLY, 50_000, null, null, month, null));
    var transportGoal = goalService.create(owner,
        new SaveGoalRequest(GoalKind.SAIDA, transport.getId(), GoalPeriod.MONTHLY, 15_000, null, null, month, null));
    var savings = goalService.create(owner, new SaveGoalRequest(GoalKind.SAVINGS, null, GoalPeriod.MONTHLY, null, 10, null, month, null));
    useTheCard();

    // Visão geral.
    MonthlySummaryResponse summary = summaryService.monthly(owner, month);
    assertEquals(300_000, summary.month().revenueCents());
    assertEquals(30_000, summary.month().expenseCents());
    assertEquals(10_000, summary.expensesByCategory().stream()
        .filter(row -> row.categoryId().equals(transport.getId())).findFirst().orElseThrow().amountCents());
    var history = summaryService.balanceHistory(owner, month.getYear(), TIME_ZONE).points().getLast();
    assertEquals(270_000, history.balanceCents(), "o saldo do cartão fica fora do patrimônio");
    assertEquals(270_000, history.availableCents());

    // Transações, na lista toda e com o filtro de despesas.
    MovementPageResponse all = search(null, null, null);
    assertEquals(300_000, all.revenueCents());
    assertEquals(30_000, all.expenseCents());
    assertEquals(0, all.transfersCents());
    assertEquals(6, all.totalElements());
    MovementPageResponse expenses = search(MovementKind.SAIDA, null, null);
    assertEquals(30_000, expenses.expenseCents());
    assertEquals(4, expenses.totalElements(), "a recarga aparece entre as despesas");
    assertEquals(10_000, search(null, null, transport.getId()).expenseCents());
    assertEquals(4, search(null, transit.id(), null).totalElements());

    // Categorias.
    CategoryStatisticsResponse categories =
        categoryStatisticsService.byCategory(owner, month.getYear(), TransactionType.SAIDA, TIME_ZONE);
    assertEquals(30_000, categories.categories().stream().mapToLong(item -> item.months().get(11 + month.getMonthValue())).sum());

    // Metas.
    var progress = goalService.progress(owner, month, TIME_ZONE);
    assertEquals(30_000, progress.stream().filter(goal -> goal.goalId().equals(expenseGoal.id())).findFirst().orElseThrow().realizedCents());
    assertEquals(10_000, progress.stream().filter(goal -> goal.goalId().equals(transportGoal.id())).findFirst().orElseThrow().realizedCents());
    var saved = progress.stream().filter(goal -> goal.goalId().equals(savings.id())).findFirst().orElseThrow();
    assertEquals(300_000, saved.baseCents());
    assertEquals(270_000, saved.realizedCents());

    // Calendário: a recarga é gasto do dia, e as passagens aparecem sem mudar o limite.
    DailyBudgetResponse calendar = dailyBudgetService.monthly(owner, month, TIME_ZONE);
    assertEquals(300_000, calendar.incomeCents());
    assertEquals(30_000, calendar.savingsCents());
    assertEquals(0, calendar.committedCents());
    assertEquals(30_000, calendar.days().stream().mapToLong(DailyBudgetResponse.Day::spentCents).sum());
    List<DailyBudgetResponse.Entry> entries = calendar.days().stream().flatMap(day -> day.entries().stream()).toList();
    assertEquals(1, entries.stream().filter(entry -> entry.amountCents() == 10_000 && entry.installments() == 1
        && entry.kind() == CalendarEntryKind.DAILY && entry.description().equals("Recarga")).count());
    assertEquals(2, entries.stream().filter(entry -> entry.kind() == CalendarEntryKind.OUTSIDE_EXPENSE).count());

    // Análise e previsão.
    ProjectionResponse.Month projected = analysisService.projection(owner, month, 1, TIME_ZONE).months().getFirst();
    assertEquals(300_000, projected.revenueCents());
    assertEquals(30_000, projected.expenseCents());
    assertEquals(0, projected.installmentsCents(), "as duas linhas da recarga não são parcelas");
    assertEquals(270_000, projected.endBalanceCents());
    assertEquals(270_000, projected.reserveCents() + projected.availableCents() + projected.investedCents());
    var statistics = analysisService.statistics(owner, month.plusMonths(1), TIME_ZONE);
    assertEquals(30_000, statistics.averageMonthlyExpense6Cents() * statistics.averageMonths6());

    assertEquals(10_024, balanceOf(transit), "recarga, crédito e passagens mudam só o saldo do cartão");
    assertEquals(270_000, balanceOf(bank));
  }

  @Test
  void aTopUpNeedsAnExpenseCategoryAndOtherTransfersHaveNone() {
    assertStatus(HttpStatus.BAD_REQUEST, () -> transfer(bank, transit, null));
    assertStatus(HttpStatus.BAD_REQUEST, () -> transfer(bank, transit, salary.getId()));
    assertStatus(HttpStatus.NOT_FOUND, () -> transfer(bank, transit, UUID.randomUUID()));
    AccountResponse cash = create("Espécie", AccountType.CASH, null, null);
    assertStatus(HttpStatus.BAD_REQUEST, () -> transfer(bank, cash, transport.getId()));
    assertNull(transfer(bank, cash, null).categoryId());

    TransferResponse topUp = topUp(10_000, "Janeiro");
    assertEquals("Transporte", topUp.categoryLabel());
    MovementResponse item = search(MovementKind.TRANSFERENCIA, transit.id(), null).items().getFirst();
    assertEquals(transport.getId(), item.categoryId());
    assertEquals(transit.id(), item.targetAccountId());
  }

  @Test
  void moneyDoesNotLeaveTheCardButAWrongTopUpCanBeDeleted() {
    TransferResponse topUp = topUp(10_000, null);
    assertStatus(HttpStatus.BAD_REQUEST, () -> transfer(transit, bank, null));
    AccountResponse other = create("Outro cartão", AccountType.CASH, null, WealthTreatment.OUTSIDE);
    assertStatus(HttpStatus.BAD_REQUEST, () -> transfer(transit, other, transport.getId()));

    transferService.delete(owner, topUp.id());
    assertEquals(0, balanceOf(transit));
    assertEquals(0, balanceOf(bank));
    assertEquals(0, summaryService.monthly(owner, month).month().expenseCents());
  }

  @Test
  void loansPlannedItemsAndTheSimulatorRefuseTheAccount() {
    assertStatus(HttpStatus.BAD_REQUEST, () -> loanService.create(owner,
        new SaveLoanRequest(transit.id(), 100, now(), TIME_ZONE, "Ana", null)));
    assertStatus(HttpStatus.BAD_REQUEST, () -> plannedItemService.create(owner, new SavePlannedItemRequest(
        "Passagem", TransactionType.SAIDA, 238, transit.id(), transport.getId(), PlannedFrequency.MONTHLY, openedOn, null, null, null)));
    assertStatus(HttpStatus.BAD_REQUEST, () -> analysisService.simulate(owner, new SimulationRequest(
        null, 100, null, transit.id(), transport.getId(), LocalDate.now(ZONE), 1), TIME_ZONE));
  }

  @Test
  void theTreatmentFollowsTheTypeUntilItIsChosen() {
    assertEquals(WealthTreatment.AVAILABLE, bank.wealthTreatment());
    assertEquals(WealthTreatment.NET_WORTH_ONLY, create("Tesouro", AccountType.INVESTMENT, null, null).wealthTreatment());
    AccountResponse liquid = create("Caixinha", AccountType.INVESTMENT, null, WealthTreatment.AVAILABLE);
    assertTrue(liquid.countsAsAvailable());
    assertEquals(WealthTreatment.NET_WORTH_ONLY, create("Reserva", AccountType.BANK, true, null).wealthTreatment());
    assertStatus(HttpStatus.BAD_REQUEST, () -> create("Reserva 2", AccountType.BANK, true, WealthTreatment.OUTSIDE));
    assertStatus(HttpStatus.BAD_REQUEST, () -> accountService.create(owner, new CreateAccountRequest(
        "Crédito", AccountType.CREDIT_CARD, null, 0, openedOn, 6, 13, null, null, WealthTreatment.OUTSIDE)));
  }

  @Test
  void theTreatmentOnlyCrossesTheNetWorthWithoutEntries() {
    assertEquals(WealthTreatment.OUTSIDE, change(transit, null).wealthTreatment(), "sem a opção, nada muda");
    assertEquals(WealthTreatment.AVAILABLE, change(transit, WealthTreatment.AVAILABLE).wealthTreatment());
    change(transit, WealthTreatment.OUTSIDE);
    topUp(10_000, null);
    assertStatus(HttpStatus.CONFLICT, () -> change(transit, WealthTreatment.AVAILABLE));
    assertStatus(HttpStatus.CONFLICT, () -> change(bank, WealthTreatment.OUTSIDE));
    assertEquals(WealthTreatment.NET_WORTH_ONLY, change(bank, WealthTreatment.NET_WORTH_ONLY).wealthTreatment());
    assertEquals(WealthTreatment.AVAILABLE, change(bank, WealthTreatment.AVAILABLE).wealthTreatment());
  }

  private AccountResponse create(String label, AccountType type, Boolean reserve, WealthTreatment treatment) {
    return accountService.create(owner, new CreateAccountRequest(label, type, null, 0, openedOn, null, null, reserve, null, treatment));
  }

  @Test
  void revenueIsRefusedButAnOldOneCanBeMovedOrDeleted() {
    assertStatus(HttpStatus.BAD_REQUEST, () -> transactionService.create(owner, request(TransactionType.ENTRADA, salary, 500, transit)));
    TransactionResponse fare = transactionService.create(owner, request(TransactionType.SAIDA, transport, 238, transit));
    assertStatus(HttpStatus.BAD_REQUEST,
        () -> transactionService.update(owner, fare.id(), request(TransactionType.ENTRADA, salary, 238, transit)));
    TransactionResponse pay = transactionService.create(owner, request(TransactionType.ENTRADA, salary, 1_000, bank));
    assertStatus(HttpStatus.BAD_REQUEST,
        () -> transactionService.update(owner, pay.id(), request(TransactionType.ENTRADA, salary, 1_000, transit)));
    assertEquals(-238, balanceOf(transit));

    TransactionResponse moved = oldRevenue(500);
    TransactionResponse deleted = oldRevenue(700);
    assertEquals(962, balanceOf(transit));
    transactionService.update(owner, moved.id(), request(TransactionType.ENTRADA, salary, 500, bank));
    transactionService.delete(owner, deleted.id());
    assertEquals(-238, balanceOf(transit));
    assertEquals(1_500, balanceOf(bank));
  }

  @Test
  void aNetWorthPotStillTakesRevenue() {
    AccountResponse trip = create("Viagem", AccountType.POT, null, WealthTreatment.NET_WORTH_ONLY);
    record(TransactionType.ENTRADA, salary, 500, trip);
    assertEquals(500, balanceOf(trip));
  }

  /** Uma receita de antes da recusa: a conta só fica fora do patrimônio depois dela. */
  private TransactionResponse oldRevenue(int amount) {
    AccountEntity account = accountRepository.findById(transit.id()).orElseThrow();
    account.setWealthTreatment(WealthTreatment.AVAILABLE);
    TransactionResponse revenue = transactionService.create(owner, request(TransactionType.ENTRADA, salary, amount, transit));
    account.setWealthTreatment(WealthTreatment.OUTSIDE);
    accountRepository.saveAndFlush(account);
    return revenue;
  }

  private static SaveTransactionRequest request(TransactionType type, CategoryEntity category, int amount, AccountResponse account) {
    return new SaveTransactionRequest("Lançamento", type, amount, now(), TIME_ZONE, account.id(), category.getId(), null);
  }

  /** O cartão de transporte já usado vira caixinha sem mudar nenhum número (ADR 0044). */
  @Test
  void aUsedAccountBecomesAPotKeepingItsEntriesAndTreatment() {
    useTheCard();
    MonthlySummaryResponse before = summaryService.monthly(owner, month);
    int balance = balanceOf(transit);

    AccountResponse pot = become(transit, AccountType.POT, null);

    assertEquals(AccountType.POT, pot.type());
    assertEquals(WealthTreatment.OUTSIDE, pot.wealthTreatment());
    assertEquals(balance, balanceOf(pot));
    MonthlySummaryResponse after = summaryService.monthly(owner, month);
    assertEquals(before.month(), after.month());
    transit = pot;
    topUp(1_000, null);
    assertStatus(HttpStatus.CONFLICT, () -> change(pot, WealthTreatment.NET_WORTH_ONLY));
    assertStatus(HttpStatus.BAD_REQUEST, () -> become(pot, AccountType.BANK, null));
  }

  @Test
  void aPotIsNeverAvailableAndOnlyBankOrCashBecomeOne() {
    assertStatus(HttpStatus.BAD_REQUEST, () -> create("Viagem", AccountType.POT, null, null));
    assertStatus(HttpStatus.BAD_REQUEST, () -> create("Viagem", AccountType.POT, null, WealthTreatment.AVAILABLE));
    assertEquals(WealthTreatment.NET_WORTH_ONLY, create("Viagem", AccountType.POT, null, WealthTreatment.NET_WORTH_ONLY).wealthTreatment());

    assertStatus(HttpStatus.BAD_REQUEST, () -> become(bank, AccountType.POT, null));
    assertEquals(AccountType.POT, become(bank, AccountType.POT, WealthTreatment.NET_WORTH_ONLY).type());
    AccountResponse cash = create("Cofre", AccountType.CASH, null, null);
    assertStatus(HttpStatus.BAD_REQUEST, () -> become(cash, AccountType.BANK, null));
    assertEquals(AccountType.POT, become(cash, AccountType.POT, WealthTreatment.OUTSIDE).type());
    AccountResponse invested = create("CDB", AccountType.INVESTMENT, null, null);
    assertStatus(HttpStatus.BAD_REQUEST, () -> become(invested, AccountType.POT, null));
  }

  private AccountResponse become(AccountResponse account, AccountType type, WealthTreatment treatment) {
    return accountService.update(owner, account.id(), new UpdateAccountRequest(
        account.label(), null, 0, openedOn, null, null, null, null, treatment, type));
  }

  private AccountResponse change(AccountResponse account, WealthTreatment treatment) {
    return accountService.update(owner, account.id(), new UpdateAccountRequest(
        account.label(), null, 0, openedOn, null, null, null, null, treatment, null));
  }

  private TransferResponse topUp(int amount, String description) {
    return transferService.create(owner, new SaveTransferRequest(
        bank.id(), transit.id(), amount, now(), TIME_ZONE, description, transport.getId()));
  }

  private TransferResponse transfer(AccountResponse source, AccountResponse target, UUID categoryId) {
    return transferService.create(owner, new SaveTransferRequest(source.id(), target.id(), 100, now(), TIME_ZONE, null, categoryId));
  }

  private void record(TransactionType type, CategoryEntity category, int amount, AccountResponse account) {
    transactionService.create(owner, request(type, category, amount, account));
  }

  private MovementPageResponse search(MovementKind kind, UUID accountId, UUID categoryId) {
    return movementService.findPage(owner, new MovementSearchRequest(
        null, null, kind, accountId == null ? null : List.of(accountId), categoryId, null, null, null, false, TIME_ZONE));
  }

  private int balanceOf(AccountResponse account) {
    return accountService.findAll(owner).stream().filter(row -> row.id().equals(account.id())).findFirst().orElseThrow().balanceCents();
  }

  private static LocalDateTime now() {
    return LocalDateTime.now(ZONE).truncatedTo(ChronoUnit.MINUTES);
  }

  private static void assertStatus(HttpStatus status, Executable action) {
    assertEquals(status, assertThrows(ResponseStatusException.class, action).getStatusCode());
  }
}
