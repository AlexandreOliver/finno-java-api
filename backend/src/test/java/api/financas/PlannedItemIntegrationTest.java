package api.financas;

import api.financas.dtos.request.CreateAccountRequest;
import api.financas.dtos.request.SavePlannedItemRequest;
import api.financas.dtos.request.SaveTransactionRequest;
import api.financas.dtos.response.AccountResponse;
import api.financas.dtos.response.PlannedItemResponse;
import api.financas.dtos.response.PlannedOccurrenceResponse;
import api.financas.entity.CategoryEntity;
import api.financas.entity.UserEntity;
import api.financas.enums.AccountType;
import api.financas.enums.OccurrenceStatus;
import api.financas.enums.PlannedFrequency;
import api.financas.enums.TransactionType;
import api.financas.persistence.CategoryRepository;
import api.financas.persistence.PlannedItemRepository;
import api.financas.persistence.UserRepository;
import api.financas.services.AccountService;
import api.financas.services.PlannedItemService;
import api.financas.services.TransactionService;
import jakarta.persistence.EntityManager;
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
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Receitas e despesas planejadas (ADR 0026), de ponta a ponta contra o Postgres. */
@SpringBootTest
@Transactional
class PlannedItemIntegrationTest {
  private static final String TIME_ZONE = "America/Sao_Paulo";
  private static final ZoneId ZONE = ZoneId.of(TIME_ZONE);

  @Autowired private UserRepository userRepository;
  @Autowired private CategoryRepository categoryRepository;
  @Autowired private PlannedItemRepository plannedItemRepository;
  @Autowired private AccountService accountService;
  @Autowired private TransactionService transactionService;
  @Autowired private PlannedItemService plannedItemService;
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
    owner.setEmail("planejado-" + UUID.randomUUID() + "@example.com");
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
  void monthlyItemsHaveOneOccurrencePerMonthAndRealizingCreatesATransaction() {
    PlannedItemResponse item = plannedItemService.create(owner, monthlySalary(today));

    List<PlannedOccurrenceResponse> occurrences = occurrences(thisMonth, thisMonth.plusMonths(2));
    assertEquals(3, occurrences.size());
    PlannedOccurrenceResponse first = occurrences.getFirst();
    assertEquals(today, first.dueOn());
    assertEquals(OccurrenceStatus.PENDING, first.status());
    assertFalse(first.overdue());

    // O valor real pode ser outro: o lançamento usa o que foi enviado.
    PlannedOccurrenceResponse realized = plannedItemService.realize(
        owner, item.id(), today, TIME_ZONE, salaryTransaction(480_500));
    assertEquals(OccurrenceStatus.REALIZED, realized.status());
    assertEquals(480_500, realized.realizedAmountCents());
    assertEquals(480_500, balanceOf(bank.id()));
    assertThrows(ResponseStatusException.class,
        () -> plannedItemService.realize(owner, item.id(), today, TIME_ZONE, salaryTransaction(1)));

    // Excluir o lançamento devolve a ocorrência para pendente.
    entityManager.flush();
    entityManager.clear();
    transactionService.delete(owner, realized.movementId());
    entityManager.flush();
    entityManager.clear();
    assertEquals(OccurrenceStatus.PENDING, occurrences(thisMonth, thisMonth).getFirst().status());
    assertEquals(0, balanceOf(bank.id()));
  }

  @Test
  void skippingAndReopeningAnOccurrence() {
    PlannedItemResponse item = plannedItemService.create(owner, monthlySalary(today));
    LocalDate next = occurrences(thisMonth.plusMonths(1), thisMonth.plusMonths(1)).getFirst().dueOn();

    assertEquals(OccurrenceStatus.SKIPPED, plannedItemService.skip(owner, item.id(), next, TIME_ZONE).status());
    assertEquals(OccurrenceStatus.SKIPPED, occurrences(thisMonth.plusMonths(1), thisMonth.plusMonths(1)).getFirst().status());
    assertThrows(ResponseStatusException.class, () -> plannedItemService.skip(owner, item.id(), next, TIME_ZONE));
    assertThrows(ResponseStatusException.class, () -> plannedItemService.skip(owner, item.id(), next.plusDays(1), TIME_ZONE));

    plannedItemService.reopen(owner, item.id(), next);
    assertEquals(OccurrenceStatus.PENDING, occurrences(thisMonth.plusMonths(1), thisMonth.plusMonths(1)).getFirst().status());
    assertThrows(ResponseStatusException.class, () -> plannedItemService.reopen(owner, item.id(), next));
  }

  @Test
  void aRetroactiveItemShowsItsPastOccurrencesAsOverdueAndTheyCanBeRealized() {
    // Cadastrado hoje com início no passado: as ocorrências desde o início aparecem, atrasadas.
    LocalDate start = thisMonth.minusMonths(4).atDay(1);
    PlannedItemResponse item = plannedItemService.create(owner, monthlySalary(start));
    assertTrue(occurrences(thisMonth.minusMonths(6), thisMonth.minusMonths(5)).isEmpty());

    List<PlannedOccurrenceResponse> past = occurrences(thisMonth.minusMonths(4), thisMonth.minusMonths(1));
    assertEquals(4, past.size());
    assertEquals(start, past.getFirst().dueOn());
    assertTrue(past.stream().allMatch(PlannedOccurrenceResponse::overdue));

    PlannedOccurrenceResponse realized = plannedItemService.realize(
        owner, item.id(), start, TIME_ZONE, salaryTransaction(480_000));
    assertEquals(OccurrenceStatus.REALIZED, realized.status());
    assertFalse(realized.overdue());
  }

  @Test
  void anItemCanCountOnlyFromTheDayItWasCreated() {
    PlannedItemResponse item = plannedItemService.create(owner, monthlySalary(thisMonth.minusMonths(4).atDay(1), false));
    assertFalse(item.includePast());
    assertTrue(occurrences(thisMonth.minusMonths(4), thisMonth.minusMonths(1)).isEmpty());
    assertThrows(ResponseStatusException.class, () -> plannedItemService.skip(
        owner, item.id(), thisMonth.minusMonths(4).atDay(1), TIME_ZONE));

    // Como se tivesse sido cadastrado três meses atrás: aparecem as de depois do cadastro.
    plannedItemRepository.findById(item.id()).orElseThrow()
        .setCreatedAt(thisMonth.minusMonths(3).atDay(1).atStartOfDay(ZONE).toInstant());
    entityManager.flush();
    List<PlannedOccurrenceResponse> past = occurrences(thisMonth.minusMonths(4), thisMonth.minusMonths(1));
    assertEquals(3, past.size());
    assertTrue(past.stream().allMatch(PlannedOccurrenceResponse::overdue));
  }

  @Test
  void aCardPurchaseCanBePlannedInInstallments() {
    LocalDate inTenDays = today.plusDays(10);
    PlannedItemResponse item = plannedItemService.create(owner, new SavePlannedItemRequest(
        "Relógio", TransactionType.SAIDA, 50_000, card.id(), food.getId(), PlannedFrequency.ONCE, inTenDays, null, 5, null));
    assertEquals(5, item.installments());

    // Lançar antes da data planejada: a compra é registrada agora, em 5x.
    var realized = plannedItemService.realize(owner, item.id(), inTenDays, TIME_ZONE, new SaveTransactionRequest(
        "Relógio", TransactionType.SAIDA, 50_000, LocalDateTime.now(ZONE).minusMinutes(5).truncatedTo(ChronoUnit.MINUTES),
        TIME_ZONE, card.id(), food.getId(), 5));
    assertEquals(OccurrenceStatus.REALIZED, realized.status());
    assertEquals(-10_000, accountService.findAll(owner).stream()
        .filter(account -> account.id().equals(card.id())).findFirst().orElseThrow().balanceCents());
  }

  @Test
  void validatesTheRule() {
    assertThrows(ResponseStatusException.class, () -> plannedItemService.create(owner, new SavePlannedItemRequest(
        "Mercado", TransactionType.SAIDA, 50_000, card.id(), food.getId(), PlannedFrequency.MONTHLY, today, null, 3, null)));
    assertThrows(ResponseStatusException.class, () -> plannedItemService.create(owner, new SavePlannedItemRequest(
        "Mercado", TransactionType.SAIDA, 50_000, bank.id(), food.getId(), PlannedFrequency.ONCE, today, null, 3, null)));
    assertThrows(ResponseStatusException.class, () -> plannedItemService.create(owner, new SavePlannedItemRequest(
        "IPVA", TransactionType.SAIDA, 50_000, bank.id(), food.getId(), PlannedFrequency.ONCE, today, today.plusMonths(1), null, null)));
    assertThrows(ResponseStatusException.class, () -> plannedItemService.create(owner, new SavePlannedItemRequest(
        "Salário", TransactionType.ENTRADA, 50_000, bank.id(), food.getId(), PlannedFrequency.MONTHLY, today, null, null, null)));
    assertThrows(ResponseStatusException.class, () -> plannedItemService.occurrences(owner, thisMonth, thisMonth.plusMonths(24), TIME_ZONE));
  }

  @Test
  void accountsWithPlannedItemsCannotBeDeletedAndDeletingTheItemKeepsItsTransactions() {
    PlannedItemResponse item = plannedItemService.create(owner, monthlySalary(today));
    var realized = plannedItemService.realize(owner, item.id(), today, TIME_ZONE, salaryTransaction(500_000));

    assertThrows(ResponseStatusException.class, () -> accountService.delete(owner, bank.id()));

    plannedItemService.delete(owner, item.id());
    entityManager.flush();
    assertTrue(plannedItemService.findAll(owner).isEmpty());
    assertEquals(500_000, balanceOf(bank.id()));
    assertNull(entityManager.find(api.financas.entity.PlannedItemEntity.class, item.id()));
    assertEquals(realized.movementId(), entityManager.find(api.financas.entity.MovementEntity.class, realized.movementId()).getId());
  }

  private SavePlannedItemRequest monthlySalary(LocalDate startsOn) {
    return monthlySalary(startsOn, null);
  }

  private SavePlannedItemRequest monthlySalary(LocalDate startsOn, Boolean includePast) {
    return new SavePlannedItemRequest(
        "Salário", TransactionType.ENTRADA, 480_000, bank.id(), salary.getId(), PlannedFrequency.MONTHLY, startsOn, null, null,
        includePast);
  }

  private SaveTransactionRequest salaryTransaction(int amountCents) {
    return new SaveTransactionRequest(
        "Salário", TransactionType.ENTRADA, amountCents,
        LocalDateTime.now(ZONE).minusMinutes(5).truncatedTo(ChronoUnit.MINUTES), TIME_ZONE, bank.id(), salary.getId(), null);
  }

  private List<PlannedOccurrenceResponse> occurrences(YearMonth from, YearMonth to) {
    return plannedItemService.occurrences(owner, from, to, TIME_ZONE);
  }

  private int balanceOf(UUID accountId) {
    return accountService.findAll(owner).stream()
        .filter(account -> account.id().equals(accountId)).findFirst().orElseThrow().balanceCents();
  }
}
