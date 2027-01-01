package api.financas;

import api.financas.dtos.request.CreateAccountRequest;
import api.financas.dtos.request.SaveGoalRequest;
import api.financas.dtos.request.SaveTransactionRequest;
import api.financas.dtos.request.SaveTransferRequest;
import api.financas.dtos.request.SimulationRequest;
import api.financas.dtos.request.UpdateAccountRequest;
import api.financas.dtos.response.AccountResponse;
import api.financas.dtos.response.GoalProgressResponse;
import api.financas.dtos.response.GoalResponse;
import api.financas.dtos.response.ProjectionResponse;
import api.financas.dtos.response.SimulationResponse;
import api.financas.dtos.response.StatisticsResponse;
import api.financas.entity.CategoryEntity;
import api.financas.entity.UserEntity;
import api.financas.enums.AccountType;
import api.financas.enums.GoalKind;
import api.financas.enums.GoalPeriod;
import api.financas.enums.GoalStatus;
import api.financas.enums.TransactionType;
import api.financas.persistence.CategoryRepository;
import api.financas.persistence.UserRepository;
import api.financas.services.AccountService;
import api.financas.services.AnalysisService;
import api.financas.services.GoalService;
import api.financas.services.TransactionService;
import api.financas.services.TransferService;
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
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Reserva de emergência, metas de poupança e de reserva e os indicadores (ADR 0030), contra o Postgres. */
@SpringBootTest
@Transactional
class ReserveIntegrationTest {
  private static final String TIME_ZONE = "America/Sao_Paulo";
  private static final ZoneId ZONE = ZoneId.of(TIME_ZONE);

  @Autowired private UserRepository userRepository;
  @Autowired private CategoryRepository categoryRepository;
  @Autowired private AccountService accountService;
  @Autowired private TransactionService transactionService;
  @Autowired private TransferService transferService;
  @Autowired private GoalService goalService;
  @Autowired private AnalysisService analysisService;

  private final YearMonth thisMonth = YearMonth.now(ZONE);
  private UserEntity owner;
  private AccountResponse bank;
  private AccountResponse cdb;
  private CategoryEntity salary;
  private CategoryEntity food;
  private CategoryEntity yields;

  @BeforeEach
  void seed() {
    owner = new UserEntity();
    owner.setName("Pessoa");
    owner.setEmail("reserva-" + UUID.randomUUID() + "@example.com");
    owner.setPassword("x");
    owner.setCreatedAt(Instant.now());
    owner.setUpdatedAt(Instant.now());
    owner = userRepository.save(owner);
    LocalDate openedOn = thisMonth.minusMonths(6).atDay(1);
    bank = accountService.create(owner, new CreateAccountRequest("Conta", AccountType.BANK, "Banco", 0, openedOn, null, null, null, null, null));
    cdb = accountService.create(owner, new CreateAccountRequest("CDB liquidez diária", AccountType.INVESTMENT, "Banco", 0, openedOn, null, null, true, null, null));
    salary = categoryRepository.findSystemByLabel("Salário").orElseThrow();
    food = categoryRepository.findSystemByLabel("Alimentação").orElseThrow();
    CategoryEntity custom = new CategoryEntity();
    custom.setLabel("Rendimentos");
    custom.setDescription("Juros do CDB");
    custom.setAppliesTo(TransactionType.ENTRADA);
    custom.setOwner(owner);
    yields = categoryRepository.save(custom);

    // Três meses com salário de 400.000 e gastos de 100.000; no último, 100.000 guardados.
    for (int back = 1; back <= 3; back++) {
      LocalDateTime day = thisMonth.minusMonths(back).atDay(10).atTime(12, 0);
      record(TransactionType.ENTRADA, salary, 400_000, bank, day);
      record(TransactionType.SAIDA, food, 100_000, bank, day);
    }
    transferService.create(owner, new SaveTransferRequest(
        bank.id(), cdb.id(), 100_000, thisMonth.minusMonths(1).atDay(15).atTime(12, 0), TIME_ZONE, "Reserva", null));
    // Neste mês: salário de 500.000, 150.000 guardados e um rendimento de 2.000 no CDB.
    record(TransactionType.ENTRADA, salary, 500_000, bank, now());
    transferService.create(owner, new SaveTransferRequest(bank.id(), cdb.id(), 150_000, now(), TIME_ZONE, "Reserva", null));
    record(TransactionType.ENTRADA, yields, 2_000, cdb, now());
  }

  @Test
  void accountsCanBeInvestmentsAndReservesButNotCards() {
    assertTrue(cdb.emergencyReserve());
    assertEquals(AccountType.INVESTMENT, cdb.type());
    ResponseStatusException card = assertThrows(ResponseStatusException.class, () -> accountService.create(owner,
        new CreateAccountRequest("Cartão", AccountType.CREDIT_CARD, "Banco", 0, thisMonth.atDay(1), 6, 13, true, null, null)));
    assertEquals(HttpStatus.BAD_REQUEST, card.getStatusCode());
    // Editar sem informar a marca mantém como está; falso tira da reserva.
    AccountResponse kept = accountService.update(owner, cdb.id(),
        new UpdateAccountRequest("CDB", "Banco", 0, thisMonth.minusMonths(6).atDay(1), null, null, null, null, null, null));
    assertTrue(kept.emergencyReserve());
    AccountResponse removed = accountService.update(owner, cdb.id(),
        new UpdateAccountRequest("CDB", "Banco", 0, thisMonth.minusMonths(6).atDay(1), null, null, false, null, null, null));
    assertFalse(removed.emergencyReserve());
  }

  @Test
  void theSavingsGoalCountsWhatWasTransferredToTheReserve() {
    GoalResponse goal = goalService.create(owner,
        new SaveGoalRequest(GoalKind.SAVINGS, salary.getId(), GoalPeriod.MONTHLY, null, 30, null, thisMonth, null));
    assertEquals(30, goal.percent());
    GoalProgressResponse progress = progressOf(goal.id());
    assertEquals(500_000, progress.baseCents(), "o salário do mês");
    assertEquals(150_000, progress.targetCents());
    assertEquals(150_000, progress.realizedCents(), "o rendimento não conta como guardado");
    assertEquals(GoalStatus.REACHED, progress.status());
    assertTrue(progress.usesReserveAccounts());

    assertThrows(ResponseStatusException.class, () -> goalService.create(owner,
        new SaveGoalRequest(GoalKind.SAVINGS, null, GoalPeriod.MONTHLY, 10_000, 30, null, thisMonth, null)));
    assertThrows(ResponseStatusException.class, () -> goalService.create(owner,
        new SaveGoalRequest(GoalKind.SAVINGS, food.getId(), GoalPeriod.MONTHLY, null, 30, null, thisMonth, null)));
    assertThrows(ResponseStatusException.class, () -> goalService.create(owner,
        new SaveGoalRequest(GoalKind.SAVINGS, null, GoalPeriod.YEARLY, null, 30, null, thisMonth, null)));
  }

  @Test
  void theReserveGoalComparesTheReserveWithMonthsOfTheAverageExpense() {
    GoalResponse goal = goalService.create(owner,
        new SaveGoalRequest(GoalKind.EMERGENCY_RESERVE, null, GoalPeriod.MONTHLY, null, null, 6, thisMonth, null));
    GoalProgressResponse progress = progressOf(goal.id());
    assertEquals(50_000, progress.baseCents(), "300.000 de gastos nos 6 meses anteriores");
    assertEquals(300_000, progress.targetCents());
    assertEquals(252_000, progress.realizedCents(), "transferências e o rendimento");
    assertEquals(GoalStatus.BELOW, progress.status());
    // Cresceu 100.000 em 5 meses: 20.000 por mês; faltam 48.000, ou 3 meses.
    assertEquals(thisMonth.plusMonths(3), progress.estimatedCompletion());

    ResponseStatusException repeated = assertThrows(ResponseStatusException.class, () -> goalService.create(owner,
        new SaveGoalRequest(GoalKind.EMERGENCY_RESERVE, null, GoalPeriod.MONTHLY, 500_000, null, null, thisMonth, null)));
    assertEquals(HttpStatus.CONFLICT, repeated.getStatusCode());
    assertThrows(ResponseStatusException.class, () -> goalService.create(owner,
        new SaveGoalRequest(GoalKind.EMERGENCY_RESERVE, food.getId(), GoalPeriod.MONTHLY, null, null, 6, thisMonth.plusMonths(1), null)));
  }

  @Test
  void theReserveGoalInTheProjectionAndTheStatisticsUseTheSameNumbers() {
    goalService.create(owner, new SaveGoalRequest(GoalKind.EMERGENCY_RESERVE, null, GoalPeriod.MONTHLY, null, null, 6, thisMonth, null));
    ProjectionResponse projection = analysisService.projection(owner, thisMonth, 1, TIME_ZONE);
    ProjectionResponse.GoalCheck item = projection.months().getFirst().goals().getFirst();
    assertEquals(252_000, item.actualCents());
    assertEquals(300_000, item.targetCents());

    StatisticsResponse statistics = analysisService.statistics(owner, null, TIME_ZONE);
    assertEquals(thisMonth.toString(), statistics.month());
    assertEquals(50_000, statistics.averageMonthlyExpense6Cents());
    assertEquals(6, statistics.averageMonths6());
    assertEquals(50_000, statistics.averageMonthlyExpense12Cents(), "os meses antes da primeira conta não contam");
    assertEquals(6, statistics.averageMonths12());
    assertEquals(200_000, statistics.averageMonthlyRevenue12Cents());
    assertEquals(75, statistics.averageSavingsRate12Percent());
    assertEquals(252_000, statistics.reserveCents());
    assertTrue(statistics.usesReserveAccounts());
    assertEquals(5.0, statistics.reserveMonths());
    assertEquals(0, statistics.averageMonthlyFixedExpense12Cents(), "gastos lançados à mão não são fixos");
    assertEquals(0, statistics.fixedExpenseRate12Percent());
    assertEquals(0, statistics.essentialCategories());
    assertNull(statistics.essentialReserveMonths());
  }

  @Test
  void withoutReserveAccountsTheReserveIsTheWholeBalance() {
    accountService.update(owner, cdb.id(),
        new UpdateAccountRequest("CDB", "Banco", 0, thisMonth.minusMonths(6).atDay(1), null, null, false, null, null, null));
    StatisticsResponse statistics = analysisService.statistics(owner, null, TIME_ZONE);
    assertFalse(statistics.usesReserveAccounts());
    // 1.200.000 + 500.000 + 2.000 de receitas, menos 300.000 de gastos.
    assertEquals(1_402_000, statistics.reserveCents());
    GoalResponse goal = goalService.create(owner,
        new SaveGoalRequest(GoalKind.SAVINGS, null, GoalPeriod.MONTHLY, 100_000, null, null, thisMonth, null));
    GoalProgressResponse progress = progressOf(goal.id());
    assertFalse(progress.usesReserveAccounts());
    assertEquals(502_000, progress.realizedCents(), "sem contas de reserva, guardar é o que sobra do mês");
    assertNull(progress.estimatedCompletion());
  }

  @Test
  void onlyInvestmentsOutsideTheReserveChooseIfTheyAreAvailable() {
    LocalDate opened = thisMonth.minusMonths(6).atDay(1);
    AccountResponse liquid = accountService.create(owner,
        new CreateAccountRequest("Caixinha", AccountType.INVESTMENT, null, 0, opened, null, null, null, true, null));
    assertTrue(liquid.countsAsAvailable());
    assertFalse(accountService.create(owner,
        new CreateAccountRequest("Tesouro", AccountType.INVESTMENT, null, 0, opened, null, null, null, null, null)).countsAsAvailable());
    assertThrows(ResponseStatusException.class, () -> accountService.create(owner,
        new CreateAccountRequest("Outra", AccountType.BANK, null, 0, opened, null, null, null, true, null)));
    assertThrows(ResponseStatusException.class, () -> accountService.create(owner,
        new CreateAccountRequest("Outra", AccountType.INVESTMENT, null, 0, opened, null, null, true, true, null)));
    // Nulo mantém como está; virar reserva desliga a opção.
    assertTrue(accountService.update(owner, liquid.id(),
        new UpdateAccountRequest("Caixinha", null, 0, opened, null, null, null, null, null, null)).countsAsAvailable());
    AccountResponse reserve = accountService.update(owner, liquid.id(),
        new UpdateAccountRequest("Caixinha", null, 0, opened, null, null, true, null, null, null));
    assertTrue(reserve.emergencyReserve());
    assertFalse(reserve.countsAsAvailable());
  }

  @Test
  void investingCountsForTheSavingsGoalOnlyAfterTheReserveIsComplete() {
    AccountResponse treasury = accountService.create(owner, new CreateAccountRequest("Tesouro", AccountType.INVESTMENT,
        null, 0, thisMonth.minusMonths(6).atDay(1), null, null, null, null, null));
    transferService.create(owner, new SaveTransferRequest(bank.id(), treasury.id(), 40_000, now(), TIME_ZONE, "Investir", null));
    record(TransactionType.ENTRADA, yields, 9_000, treasury, now());
    GoalResponse savings = goalService.create(owner,
        new SaveGoalRequest(GoalKind.SAVINGS, null, GoalPeriod.MONTHLY, null, 40, null, thisMonth, null));
    // 252.000 na reserva: ainda não chega a 6 meses do gasto médio (300.000).
    GoalResponse reserve = goalService.create(owner,
        new SaveGoalRequest(GoalKind.EMERGENCY_RESERVE, null, GoalPeriod.MONTHLY, null, null, 6, thisMonth, null));
    GoalProgressResponse before = progressOf(savings.id());
    assertEquals(500_000, before.baseCents(), "os rendimentos da reserva e do Tesouro ficam fora da base");
    assertEquals(150_000, before.realizedCents());
    assertFalse(before.reserveComplete());

    ProjectionResponse.Month month = analysisService.projection(owner, thisMonth, 1, TIME_ZONE).months().getFirst();
    assertEquals(50_000, month.plannedSavingsCents(), "faltam 50.000 dos 200.000 da meta");
    assertEquals(300_000, month.reserveCents());
    assertEquals(51_000, month.investedCents(), "48.000 completam a reserva e 2.000 vão para o investido");
    // 1.700.000 de salários, menos 300.000 de gastos, 250.000 na reserva, 40.000 no Tesouro e 50.000 previstos.
    assertEquals(1_060_000, month.availableCents());

    goalService.delete(owner, reserve.id(), null, null);
    goalService.create(owner,
        new SaveGoalRequest(GoalKind.EMERGENCY_RESERVE, null, GoalPeriod.MONTHLY, 250_000, null, null, thisMonth, null));
    GoalProgressResponse after = progressOf(savings.id());
    assertTrue(after.reserveComplete());
    assertEquals(190_000, after.realizedCents());
    assertEquals(10_000, analysisService.projection(owner, thisMonth, 1, TIME_ZONE).months().getFirst().plannedSavingsCents(),
        "a previsão e a meta contam o mesmo guardado");
  }

  @Test
  void theSimulatorWarnsWhenThePurchaseNeedsTheReserve() {
    // Disponível: 1.700.000 − 300.000 − 250.000 = 1.150.000; na reserva, 252.000.
    SimulationResponse.Option fits = simulate(1_000_000, bank.id());
    assertFalse(fits.usesReserve());
    assertEquals(150_000, fits.minAvailableCents());
    SimulationResponse.Option drains = simulate(1_200_000, bank.id());
    assertTrue(drains.usesReserve());
    assertEquals(-50_000, drains.minAvailableCents());
    assertTrue(drains.minBalanceCents() > 0, "o patrimônio sozinho não mostrava o problema");
    assertTrue(simulate(1_000, cdb.id()).usesReserve(), "uma compra paga pela conta da reserva");

    goalService.create(owner,
        new SaveGoalRequest(GoalKind.SAVINGS, null, GoalPeriod.MONTHLY, 350_000, null, null, thisMonth, true));
    SimulationResponse.Option cuts = simulate(1_000_000, bank.id());
    assertFalse(cuts.usesReserve());
    assertEquals(50_000, cuts.savingsCutCents(), "faltavam 200.000 da meta e só 150.000 ainda cabem");
  }

  private SimulationResponse.Option simulate(int amountCents, UUID accountId) {
    return analysisService.simulate(owner, new SimulationRequest(null, amountCents, null, accountId, food.getId(),
        LocalDate.now(ZONE), 1), TIME_ZONE).options().getFirst();
  }

  private void record(TransactionType type, CategoryEntity category, int amountCents, AccountResponse account, LocalDateTime at) {
    transactionService.create(owner, new SaveTransactionRequest("Lançamento", type, amountCents, at, TIME_ZONE,
        account.id(), category.getId(), null));
  }

  private LocalDateTime now() {
    return LocalDateTime.now(ZONE).minusMinutes(5).truncatedTo(ChronoUnit.MINUTES);
  }

  private GoalProgressResponse progressOf(UUID goalId) {
    return goalService.progress(owner, thisMonth, TIME_ZONE).stream()
        .filter(row -> row.goalId().equals(goalId)).findFirst().orElseThrow();
  }
}
