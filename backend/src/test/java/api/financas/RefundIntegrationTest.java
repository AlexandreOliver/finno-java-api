package api.financas;

import api.financas.dtos.request.CreateAccountRequest;
import api.financas.dtos.request.MovementSearchRequest;
import api.financas.dtos.request.SaveRefundRequest;
import api.financas.dtos.request.SaveTransactionRequest;
import api.financas.dtos.response.AccountResponse;
import api.financas.dtos.response.CardInvoicesResponse.Invoice;
import api.financas.dtos.response.MonthlySummaryResponse;
import api.financas.dtos.response.MovementPageResponse;
import api.financas.dtos.response.MovementResponse;
import api.financas.entity.CategoryEntity;
import api.financas.entity.UserEntity;
import api.financas.enums.AccountType;
import api.financas.enums.MovementKind;
import api.financas.enums.TransactionType;
import api.financas.persistence.CategoryRepository;
import api.financas.persistence.UserRepository;
import api.financas.services.AccountService;
import api.financas.services.AnalysisService;
import api.financas.services.CardInvoiceService;
import api.financas.services.CategoryStatisticsService;
import api.financas.services.DailyBudgetService;
import api.financas.services.MovementService;
import api.financas.services.RefundService;
import api.financas.services.SummaryService;
import api.financas.services.TransactionService;
import jakarta.persistence.EntityManager;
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

/** Reembolsos de compras no cartão (ADR 0042), contra o Postgres. A compra é do mês passado, e o reembolso, de agora. */
@SpringBootTest
@Transactional
class RefundIntegrationTest {
  private static final String TIME_ZONE = "America/Sao_Paulo";
  private static final ZoneId ZONE = ZoneId.of(TIME_ZONE);

  @Autowired private EntityManager entityManager;
  @Autowired private UserRepository userRepository;
  @Autowired private CategoryRepository categoryRepository;
  @Autowired private AccountService accountService;
  @Autowired private TransactionService transactionService;
  @Autowired private RefundService refundService;
  @Autowired private MovementService movementService;
  @Autowired private SummaryService summaryService;
  @Autowired private AnalysisService analysisService;
  @Autowired private CategoryStatisticsService categoryStatisticsService;
  @Autowired private DailyBudgetService dailyBudgetService;
  @Autowired private CardInvoiceService cardInvoiceService;

  private final YearMonth thisMonth = YearMonth.now(ZONE);
  private final YearMonth lastMonth = thisMonth.minusMonths(1);
  private final LocalDateTime now = LocalDateTime.now(ZONE).truncatedTo(ChronoUnit.MINUTES);
  private final LocalDateTime purchasedAt = lastMonth.atDay(10).atTime(12, 0);
  private UserEntity owner;
  private AccountResponse bank;
  private AccountResponse card;
  private CategoryEntity food;

  @BeforeEach
  void seed() {
    owner = user();
    bank = accountService.create(owner, new CreateAccountRequest(
        "Conta", AccountType.BANK, "Banco", 100_000, thisMonth.minusMonths(6).atDay(1), null, null, null, null, null));
    card = accountService.create(owner, new CreateAccountRequest(
        "Cartão", AccountType.CREDIT_CARD, "Banco", 0, thisMonth.minusMonths(6).atDay(1), 6, 13, null, null, null));
    food = categoryRepository.findSystemByLabel("Alimentação").orElseThrow();
  }

  @Test
  void aPartialRefundLeavesOnlyTheRestAsExpenseInThePurchaseMonth() {
    UUID purchase = buy(20_000, 1);
    refund(purchase, bank, 5_000);

    MonthlySummaryResponse summary = summaryService.monthly(owner, thisMonth);
    assertEquals(0, summary.month().revenueCents());
    assertEquals(0, summary.month().expenseCents());
    assertEquals(0, summary.previousMonth().revenueCents());
    assertEquals(15_000, summary.previousMonth().expenseCents());
    assertEquals(15_000, summaryService.monthly(owner, lastMonth).expensesByCategory().getFirst().amountCents());
    assertEquals(105_000, balanceOf(bank));
    assertEquals(-20_000, balanceOf(card));

    assertEquals(15_000, analysisService.projection(owner, lastMonth, 1, TIME_ZONE).months().getFirst().expenseCents());
    assertEquals(15_000, dailyBudgetService.monthly(owner, lastMonth, TIME_ZONE).days().get(9).spentCents());
    assertEquals(15_000, categoryStatisticsService.byCategory(owner, lastMonth.getYear(), TransactionType.SAIDA, TIME_ZONE)
        .categories().getFirst().months().get(11 + lastMonth.getMonthValue()));

    MovementPageResponse page = list(false);
    assertEquals(0, page.revenueCents());
    assertEquals(15_000, page.expenseCents());
    assertEquals(5_000, page.refundsCents());
    MovementResponse refund = page.items().getFirst();
    assertEquals(MovementKind.REEMBOLSO, refund.type());
    assertEquals("Compra", refund.description());
    assertEquals(bank.id(), refund.accountId());
    assertEquals(20_000, page.items().getLast().amountCents());
    assertEquals(5_000, page.items().getLast().refundedCents());
  }

  @Test
  void aFullRefundRemovesTheExpenseEverywhere() {
    UUID purchase = buy(20_000, 1);
    refund(purchase, card, 12_000);
    refund(purchase, card, 8_000);

    assertEquals(0, summaryService.monthly(owner, lastMonth).month().expenseCents());
    assertTrue(summaryService.monthly(owner, lastMonth).expensesByCategory().isEmpty());
    assertTrue(categoryStatisticsService.byCategory(owner, lastMonth.getYear(), TransactionType.SAIDA, TIME_ZONE).categories().isEmpty());
    assertTrue(dailyBudgetService.monthly(owner, lastMonth, TIME_ZONE).days().get(9).entries().isEmpty());
    assertEquals(0, balanceOf(card));
    assertStatus(HttpStatus.BAD_REQUEST, () -> refund(purchase, card, 1));
  }

  @Test
  void aRefundIsSplitAmongTheInstallments() {
    UUID purchase = buy(30_000, 3);
    refund(purchase, bank, 9_000);
    assertEquals(7_000, summaryService.monthly(owner, lastMonth).month().expenseCents());
    assertEquals(7_000, summaryService.monthly(owner, thisMonth).month().expenseCents());

    // R$ 100,00 não se divide por 3: o centavo que sobra fica na primeira parcela.
    refund(purchase, bank, 1_000);
    assertEquals(6_666, summaryService.monthly(owner, lastMonth).month().expenseCents());
    assertEquals(6_667, summaryService.monthly(owner, thisMonth).month().expenseCents());
  }

  @Test
  void creditLeftInAnInvoicePaysTheNextOnes() {
    UUID purchase = buy(30_000, 3);
    refund(purchase, card, 30_000);

    List<Invoice> invoices = cardInvoiceService.invoices(owner, card.id(), TIME_ZONE).invoices();
    long owed = invoices.stream().filter(invoice -> invoice.totalCents() > 0)
        .filter(invoice -> invoice.month().compareTo(refundInvoice(invoices).month()) > 0)
        .mapToLong(invoice -> invoice.totalCents() - invoice.paidCents()).sum();
    assertEquals(0, owed);
    assertTrue(refundInvoice(invoices).totalCents() < 0);
  }

  @Test
  void aPurchaseAwaitsUntilTheExpectedAmountArrives() {
    UUID purchase = buy(20_000, 1);
    refund(purchase, bank, 2_000);
    refundService.expect(owner, purchase, 5_000);
    assertEquals(5_000, list(true).items().getFirst().awaitingRefundCents());
    assertEquals(18_000, summaryService.monthly(owner, lastMonth).month().expenseCents());

    refund(purchase, bank, 3_000);
    assertEquals(2_000, list(true).items().getFirst().awaitingRefundCents());
    refund(purchase, bank, 2_000);
    assertEquals(0, list(true).totalElements());

    // Excluir um reembolso lançado por engano volta a esperar por ele.
    refundService.delete(owner, list(false).items().stream()
        .filter(item -> item.type() == MovementKind.REEMBOLSO && item.amountCents() == 3_000).findFirst().orElseThrow().id());
    assertEquals(3_000, list(true).items().getFirst().awaitingRefundCents());
    refundService.stopExpecting(owner, purchase);
    assertEquals(0, list(true).totalElements());
    assertStatus(HttpStatus.BAD_REQUEST, () -> refundService.expect(owner, purchase, 16_001));
  }

  @Test
  void deletingTheRefundBringsTheExpenseBackAndFreesThePurchase() {
    UUID purchase = buy(20_000, 1);
    refund(purchase, bank, 5_000);
    assertStatus(HttpStatus.CONFLICT, () -> transactionService.delete(owner, purchase));

    UUID refundId = list(false).items().getFirst().id();
    assertStatus(HttpStatus.NOT_FOUND, () -> refundService.delete(user(), refundId));
    assertStatus(HttpStatus.NOT_FOUND, () -> transactionService.delete(owner, refundId));
    refundService.delete(owner, refundId);
    assertEquals(20_000, summaryService.monthly(owner, lastMonth).month().expenseCents());
    assertEquals(100_000, balanceOf(bank));
    transactionService.delete(owner, purchase);
    assertEquals(0, list(false).totalElements());
  }

  @Test
  void editingThePurchaseKeepsTheRefund() {
    UUID purchase = buy(20_000, 1);
    refund(purchase, bank, 5_000);
    entityManager.flush();
    entityManager.clear();
    transactionService.update(owner, purchase, request("Outro nome", 10_000, 2, card, purchasedAt));
    entityManager.flush();
    entityManager.clear();

    assertEquals(2_500, summaryService.monthly(owner, lastMonth).month().expenseCents());
    assertEquals(2_500, summaryService.monthly(owner, thisMonth).month().expenseCents());
    assertEquals("Outro nome", list(false).items().getFirst().description());
    assertStatus(HttpStatus.BAD_REQUEST, () -> transactionService.update(
        owner, purchase, request("Compra", 4_999, 1, card, purchasedAt)));
    assertStatus(HttpStatus.BAD_REQUEST, () -> transactionService.update(
        owner, purchase, request("Compra", 10_000, 1, bank, purchasedAt)));
  }

  @Test
  void onlyCardPurchasesAreRefundedAndNeverBeforeThem() {
    UUID debit = transactionService.create(owner, request("Débito", 1_000, 1, bank, purchasedAt)).id();
    UUID purchase = buy(20_000, 1);
    assertStatus(HttpStatus.BAD_REQUEST, () -> refund(debit, bank, 100));
    assertStatus(HttpStatus.BAD_REQUEST, () -> refund(purchase, bank, 20_001));
    assertStatus(HttpStatus.BAD_REQUEST, () -> refundService.create(
        owner, purchase, new SaveRefundRequest(bank.id(), 100, purchasedAt.minusDays(1), TIME_ZONE)));
    assertStatus(HttpStatus.NOT_FOUND, () -> refundService.create(
        user(), purchase, new SaveRefundRequest(bank.id(), 100, now, TIME_ZONE)));
  }

  private static Invoice refundInvoice(List<Invoice> invoices) {
    return invoices.stream().filter(invoice -> invoice.items().stream().anyMatch(item -> item.amountCents() < 0))
        .findFirst().orElseThrow();
  }

  private UUID buy(int amount, int installments) {
    return transactionService.create(owner, request("Compra", amount, installments, card, purchasedAt)).id();
  }

  private SaveTransactionRequest request(String name, int amount, int installments, AccountResponse account, LocalDateTime at) {
    return new SaveTransactionRequest(name, TransactionType.SAIDA, amount, at, TIME_ZONE, account.id(), food.getId(), installments);
  }

  private void refund(UUID purchase, AccountResponse account, int amount) {
    refundService.create(owner, purchase, new SaveRefundRequest(account.id(), amount, now, TIME_ZONE));
  }

  private MovementPageResponse list(boolean awaitingRefund) {
    return movementService.findPage(owner, new MovementSearchRequest(null, null, null, null, null, null, null, null, awaitingRefund, TIME_ZONE));
  }

  private int balanceOf(AccountResponse account) {
    return accountService.findAll(owner).stream().filter(found -> found.id().equals(account.id())).findFirst().orElseThrow().balanceCents();
  }

  private UserEntity user() {
    UserEntity user = new UserEntity();
    user.setName("Pessoa");
    user.setEmail("reembolso-" + UUID.randomUUID() + "@example.com");
    user.setPassword("x");
    user.setCreatedAt(Instant.now());
    user.setUpdatedAt(Instant.now());
    return userRepository.save(user);
  }

  private static void assertStatus(HttpStatus expected, Executable action) {
    assertEquals(expected, assertThrows(ResponseStatusException.class, action).getStatusCode());
  }
}
