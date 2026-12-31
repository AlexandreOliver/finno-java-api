package api.financas;

import api.financas.dtos.request.CreateAccountRequest;
import api.financas.dtos.request.LoanRepaymentRequest;
import api.financas.dtos.request.LoanWriteOffRequest;
import api.financas.dtos.request.MovementSearchRequest;
import api.financas.dtos.request.SaveLoanRequest;
import api.financas.dtos.request.SaveTransactionRequest;
import api.financas.dtos.request.SaveTransferRequest;
import api.financas.dtos.request.UpdateAccountRequest;
import api.financas.dtos.response.AccountResponse;
import api.financas.dtos.response.BalanceHistoryResponse;
import api.financas.dtos.response.LoanResponse;
import api.financas.dtos.response.LoanResponse.SettlementType;
import api.financas.dtos.response.MonthlySummaryResponse;
import api.financas.dtos.response.ProjectionResponse;
import api.financas.entity.CategoryEntity;
import api.financas.entity.UserEntity;
import api.financas.enums.AccountType;
import api.financas.enums.TransactionType;
import api.financas.persistence.CategoryRepository;
import api.financas.persistence.UserRepository;
import api.financas.services.AccountService;
import api.financas.services.AnalysisService;
import api.financas.services.LoanService;
import api.financas.services.MovementService;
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
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Empréstimos a outras pessoas (ADR 0041), contra o Postgres. */
@SpringBootTest
@Transactional
class LoanIntegrationTest {
  private static final String TIME_ZONE = "America/Sao_Paulo";
  private static final ZoneId ZONE = ZoneId.of(TIME_ZONE);

  @Autowired private UserRepository userRepository;
  @Autowired private CategoryRepository categoryRepository;
  @Autowired private AccountService accountService;
  @Autowired private TransactionService transactionService;
  @Autowired private TransferService transferService;
  @Autowired private MovementService movementService;
  @Autowired private SummaryService summaryService;
  @Autowired private AnalysisService analysisService;
  @Autowired private LoanService loanService;

  private final YearMonth thisMonth = YearMonth.now(ZONE);
  private final LocalDateTime now = LocalDateTime.now(ZONE).truncatedTo(ChronoUnit.MINUTES);
  private UserEntity owner;
  private AccountResponse bank;
  private CategoryEntity others;

  @BeforeEach
  void seed() {
    owner = user();
    bank = accountService.create(owner, new CreateAccountRequest(
        "Conta", AccountType.BANK, "Banco", 100_000, thisMonth.minusMonths(2).atDay(1), null, null, null, null, null));
    others = categoryRepository.findSystemByLabel("Outros").orElseThrow();
  }

  @Test
  void lendingAndBeingRepaidIsNeitherIncomeNorExpense() {
    LoanResponse loan = lend("João", 1_000);
    assertEquals(99_000, balanceOf(AccountType.BANK));
    assertEquals(1_000, balanceOf(AccountType.RECEIVABLE));

    LoanResponse partial = repay(loan, 400);
    assertEquals(600, partial.outstandingCents());
    assertEquals(SettlementType.REPAYMENT, partial.settlements().getFirst().type());
    assertEquals("Conta", partial.settlements().getFirst().label());
    assertEquals(99_400, balanceOf(AccountType.BANK));

    MonthlySummaryResponse summary = summaryService.monthly(owner, thisMonth);
    assertEquals(0, summary.month().revenueCents());
    assertEquals(0, summary.month().expenseCents());

    BalanceHistoryResponse.Point point = summaryService.balanceHistory(owner, thisMonth.getYear(), TIME_ZONE).points().getLast();
    assertEquals(new BalanceHistoryResponse.Point(thisMonth.toString(), 100_000, 99_400, 0, 0, 600), point);
  }

  @Test
  void onlyWhatIsWrittenOffBecomesAnExpense() {
    LoanResponse loan = lend("João", 1_000);
    repay(loan, 400);
    LoanResponse settled = writeOff(loan, 600);

    assertEquals(0, settled.outstandingCents());
    assertEquals(List.of(SettlementType.REPAYMENT, SettlementType.WRITE_OFF),
        settled.settlements().stream().map(LoanResponse.Settlement::type).toList());
    assertEquals(600, summaryService.monthly(owner, thisMonth).month().expenseCents());
    assertEquals(0, summaryService.monthly(owner, thisMonth).month().revenueCents());
    assertEquals(0, balanceOf(AccountType.RECEIVABLE));
    assertEquals(99_400, balanceOf(AccountType.BANK));
  }

  @Test
  void projectionKeepsLentMoneyOutOfTheAvailableBalanceAndOutOfTheReserve() {
    lend("João", 1_000);
    ProjectionResponse projection = analysisService.projection(owner, thisMonth, 2, TIME_ZONE);
    for (ProjectionResponse.Month month : projection.months()) {
      assertEquals(100_000, month.endBalanceCents());
      assertEquals(99_000, month.availableCents());
      assertEquals(1_000, month.receivableCents());
    }
    assertEquals(99_000, analysisService.reserveStatus(owner, thisMonth, TIME_ZONE).realizedCents());
  }

  @Test
  void allLoansShareOneAccountAndKeepThePerson() {
    lend("João", 1_000);
    lend("  Maria   Clara ", 2_000);

    assertEquals(1, accountService.findAll(owner).stream().filter(account -> account.type() == AccountType.RECEIVABLE).count());
    assertEquals(3_000, balanceOf(AccountType.RECEIVABLE));
    assertEquals(List.of("João", "Maria Clara"), loanService.findAll(owner).stream().map(LoanResponse::person).sorted().toList());
    var found = movementService.findPage(owner, new MovementSearchRequest(null, null, null, null, null, "maria", null, null, false, TIME_ZONE));
    assertEquals(1, found.totalElements());
    assertEquals("Maria Clara", found.items().getFirst().counterparty());
    assertTrue(loanService.findAll(user()).isEmpty(), "outro usuário não vê");
  }

  @Test
  void refusesMoreThanOwedAndDatesBeforeTheLoan() {
    LoanResponse loan = lend("João", 1_000);
    repay(loan, 400);
    assertStatus(HttpStatus.BAD_REQUEST, () -> repay(loan, 601));
    assertStatus(HttpStatus.BAD_REQUEST, () -> writeOff(loan, 601));
    assertStatus(HttpStatus.BAD_REQUEST, () -> loanService.repay(
        owner, loan.id(), new LoanRepaymentRequest(bank.id(), 100, now.minusDays(1), TIME_ZONE)));
    assertStatus(HttpStatus.NOT_FOUND, () -> loanService.repay(
        user(), loan.id(), new LoanRepaymentRequest(bank.id(), 100, now, TIME_ZONE)));
    UUID repaymentId = loanService.findAll(owner).getFirst().settlements().getFirst().id();
    assertStatus(HttpStatus.NOT_FOUND, () -> loanService.repay(
        owner, repaymentId, new LoanRepaymentRequest(bank.id(), 100, now, TIME_ZONE)));
  }

  @Test
  void deletingUndoesTheSettlementsBeforeTheLoan() {
    LoanResponse loan = lend("João", 1_000);
    LoanResponse settled = repay(loan, 400);
    settled = writeOff(settled, 600);
    assertStatus(HttpStatus.CONFLICT, () -> transferService.delete(owner, loan.id()));

    transferService.delete(owner, settled.settlements().get(0).id());
    transactionService.delete(owner, settled.settlements().get(1).id());
    assertEquals(1_000, loanService.findAll(owner).getFirst().outstandingCents());
    assertEquals(1_000, balanceOf(AccountType.RECEIVABLE));

    transferService.delete(owner, loan.id());
    assertTrue(loanService.findAll(owner).isEmpty());
    assertEquals(100_000, balanceOf(AccountType.BANK));
  }

  @Test
  void theReceivableAccountOnlyChangesThroughLoans() {
    LoanResponse settled = writeOff(lend("João", 1_000), 300);
    UUID receivable = accountOf(AccountType.RECEIVABLE).id();
    SaveTransactionRequest expense = new SaveTransactionRequest(
        "Avulsa", TransactionType.SAIDA, 100, now, TIME_ZONE, receivable, others.getId(), null);

    assertStatus(HttpStatus.BAD_REQUEST, () -> transactionService.create(owner, expense));
    assertStatus(HttpStatus.BAD_REQUEST, () -> transactionService.update(owner, settled.settlements().getFirst().id(), expense));
    assertStatus(HttpStatus.BAD_REQUEST, () -> transferService.create(
        owner, new SaveTransferRequest(receivable, bank.id(), 100, now, TIME_ZONE, null, null)));
    assertStatus(HttpStatus.BAD_REQUEST, () -> loanService.create(
        owner, new SaveLoanRequest(receivable, 100, now, TIME_ZONE, "Ana", null)));
    assertStatus(HttpStatus.BAD_REQUEST, () -> accountService.create(owner, new CreateAccountRequest(
        "Outra", AccountType.RECEIVABLE, null, 0, thisMonth.atDay(1), null, null, null, null, null)));
    assertStatus(HttpStatus.BAD_REQUEST, () -> accountService.update(owner, receivable, new UpdateAccountRequest(
        "Outra", null, 500, thisMonth.atDay(1), null, null, null, null, null, null)));
  }

  @Test
  void usesAnotherNameWhenTheUserAlreadyHasAnAccountCalledLikeThat() {
    accountService.create(owner, new CreateAccountRequest(
        "a receber", AccountType.BANK, null, 0, thisMonth.atDay(1), null, null, null, null, null));
    lend("João", 1_000);
    assertEquals("A receber 2", accountOf(AccountType.RECEIVABLE).label());
  }

  private LoanResponse lend(String person, int amount) {
    return loanService.create(owner, new SaveLoanRequest(bank.id(), amount, now, TIME_ZONE, person, null));
  }

  private LoanResponse repay(LoanResponse loan, int amount) {
    return loanService.repay(owner, loan.id(), new LoanRepaymentRequest(bank.id(), amount, now, TIME_ZONE));
  }

  private LoanResponse writeOff(LoanResponse loan, int amount) {
    return loanService.writeOff(owner, loan.id(), new LoanWriteOffRequest(others.getId(), amount, now, TIME_ZONE));
  }

  private AccountResponse accountOf(AccountType type) {
    return accountService.findAll(owner).stream().filter(account -> account.type() == type).findFirst().orElseThrow();
  }

  private int balanceOf(AccountType type) {
    return accountOf(type).balanceCents();
  }

  private UserEntity user() {
    UserEntity user = new UserEntity();
    user.setName("Pessoa");
    user.setEmail("emprestimo-" + UUID.randomUUID() + "@example.com");
    user.setPassword("x");
    user.setCreatedAt(Instant.now());
    user.setUpdatedAt(Instant.now());
    return userRepository.save(user);
  }

  private static void assertStatus(HttpStatus expected, Executable action) {
    assertEquals(expected, assertThrows(ResponseStatusException.class, action).getStatusCode());
  }
}
