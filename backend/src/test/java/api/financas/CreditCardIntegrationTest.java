package api.financas;

import api.financas.dtos.request.CreateAccountRequest;
import api.financas.dtos.request.MovementSearchRequest;
import api.financas.dtos.request.SaveTransactionRequest;
import api.financas.dtos.request.SaveTransferRequest;
import api.financas.dtos.response.AccountResponse;
import api.financas.dtos.response.CardInvoicesResponse;
import api.financas.entity.CategoryEntity;
import api.financas.entity.UserEntity;
import api.financas.enums.AccountType;
import api.financas.enums.TransactionType;
import api.financas.persistence.CategoryRepository;
import api.financas.persistence.UserRepository;
import api.financas.services.AccountService;
import api.financas.services.CardInvoiceService;
import api.financas.services.MovementService;
import api.financas.services.SummaryService;
import api.financas.services.TransactionService;
import api.financas.services.TransferService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.time.ZoneId;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

/**
 * Cartão de crédito e compras parceladas (ADR 0025) de ponta a ponta, contra o Postgres. As datas
 * partem do mês corrente: uma compra de 3x feita no dia 10 do mês passado tem uma parcela no mês
 * passado, uma neste mês e uma no próximo, que ainda não entra no saldo nem na lista.
 */
@SpringBootTest
@Transactional
class CreditCardIntegrationTest {
  private static final String TIME_ZONE = "America/Sao_Paulo";

  @Autowired private UserRepository userRepository;
  @Autowired private CategoryRepository categoryRepository;
  @Autowired private AccountService accountService;
  @Autowired private TransactionService transactionService;
  @Autowired private TransferService transferService;
  @Autowired private MovementService movementService;
  @Autowired private SummaryService summaryService;
  @Autowired private CardInvoiceService cardInvoiceService;

  private final YearMonth thisMonth = YearMonth.now(ZoneId.of(TIME_ZONE));
  private UserEntity owner;
  private AccountResponse bank;
  private AccountResponse card;
  private CategoryEntity food;

  @BeforeEach
  void seed() {
    owner = new UserEntity();
    owner.setName("Pessoa");
    owner.setEmail("cartao-" + UUID.randomUUID() + "@example.com");
    owner.setPassword("x");
    owner.setCreatedAt(Instant.now());
    owner.setUpdatedAt(Instant.now());
    owner = userRepository.save(owner);
    LocalDate openedOn = thisMonth.minusMonths(6).atDay(1);
    bank = accountService.create(owner, new CreateAccountRequest("Conta", AccountType.BANK, "Nubank", 100_000, openedOn, null, null, null, null, null));
    card = accountService.create(owner, new CreateAccountRequest("Cartão", AccountType.CREDIT_CARD, "Nubank", 0, openedOn, 6, 13, null, null, null));
    food = categoryRepository.findSystemByLabel("Alimentação").orElseThrow();

    LocalDateTime purchasedAt = thisMonth.minusMonths(1).atDay(10).atTime(12, 0);
    transactionService.create(owner, new SaveTransactionRequest(
        "Fone", TransactionType.SAIDA, 30_000, purchasedAt, TIME_ZONE, card.id(), food.getId(), 3));
  }

  @Test
  void theCardBalanceCountsOnlyInstallmentsUpToThisMonth() {
    AccountResponse found = accountService.findAll(owner).stream()
        .filter(account -> account.id().equals(card.id()))
        .findFirst()
        .orElseThrow();

    assertEquals(-20_000, found.balanceCents());
    assertEquals(-10_000, found.upcomingCents());
    assertEquals(6, found.closingDay());
    assertEquals(13, found.dueDay());
    var monthly = summaryService.monthly(owner, thisMonth);
    assertEquals(10_000, monthly.month().expenseCents());
    assertEquals(10_000, monthly.previousMonth().expenseCents());
    assertEquals(-20_000, monthly.accounts().stream().filter(account -> account.accountId().equals(card.id()))
        .findFirst().orElseThrow().balanceCents());
  }

  @Test
  void theListShowsEachInstallmentInItsMonthAndNoneFromFutureMonths() {
    var all = movementService.findPage(owner, new MovementSearchRequest(null, null, null, List.of(card.id()), null, null, null, null, false, TIME_ZONE));
    assertEquals(2, all.totalElements());
    assertEquals(List.of(2, 1), all.items().stream().map(item -> item.installment().number()).toList());
    assertEquals(20_000, all.expenseCents());

    var current = movementService.findPage(owner, new MovementSearchRequest(
        thisMonth.atDay(1), thisMonth.atEndOfMonth(), null, null, null, null, null, null, false, TIME_ZONE));
    var item = current.items().getFirst();
    assertEquals(10_000, item.amountCents());
    assertEquals(3, item.installment().count());
    assertEquals(30_000, item.installment().totalAmountCents());
    assertEquals(thisMonth.atDay(10).atTime(12, 0), item.occurredAt());
    assertEquals(10_000, current.expenseCents());
  }

  @Test
  void eachInstallmentFallsInTheInvoiceAfterItAndPaymentsSettleTheOldestFirst() {
    // Dia 10 é depois do fechamento (dia 6): cada parcela cai na fatura do mês seguinte ao dela.
    CardInvoicesResponse invoices = cardInvoiceService.invoices(owner, card.id(), TIME_ZONE);
    var withItems = invoices.invoices().stream().filter(invoice -> !invoice.items().isEmpty()).toList();
    assertEquals(
        List.of(thisMonth.toString(), thisMonth.plusMonths(1).toString(), thisMonth.plusMonths(2).toString()),
        withItems.stream().map(CardInvoicesResponse.Invoice::month).toList()
    );
    var first = withItems.getFirst();
    assertEquals(thisMonth.atDay(6), first.closingOn());
    assertEquals(thisMonth.atDay(13), first.dueOn());
    assertEquals(10_000, first.totalCents());
    assertEquals(0, first.paidCents());

    transferService.create(owner, new SaveTransferRequest(
        bank.id(), card.id(), 10_000, LocalDateTime.now(ZoneId.of(TIME_ZONE)).minusMinutes(5), TIME_ZONE, "Fatura", null));

    var paid = cardInvoiceService.invoices(owner, card.id(), TIME_ZONE).invoices().stream()
        .filter(invoice -> invoice.month().equals(thisMonth.toString()))
        .findFirst()
        .orElseThrow();
    assertEquals(10_000, paid.paidCents());
  }

  @Test
  void onlyCardsHaveInvoicesAndDays() {
    assertThrows(ResponseStatusException.class, () -> cardInvoiceService.invoices(owner, bank.id(), TIME_ZONE));
    assertThrows(ResponseStatusException.class, () -> accountService.create(owner, new CreateAccountRequest(
        "Outro", AccountType.CREDIT_CARD, null, 0, LocalDate.now(), null, 13, null, null, null)));
    assertThrows(ResponseStatusException.class, () -> accountService.create(owner, new CreateAccountRequest(
        "Outro", AccountType.BANK, null, 0, LocalDate.now(), 6, 13, null, null, null)));
  }
}
