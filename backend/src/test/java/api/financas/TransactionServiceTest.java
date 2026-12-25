package api.financas;

import api.financas.dtos.request.SaveTransactionRequest;
import api.financas.entity.AccountEntity;
import api.financas.entity.CategoryEntity;
import api.financas.entity.LedgerEntryEntity;
import api.financas.entity.MovementEntity;
import api.financas.entity.UserEntity;
import api.financas.enums.AccountType;
import api.financas.enums.MovementKind;
import api.financas.enums.TransactionType;
import api.financas.persistence.AccountRepository;
import api.financas.persistence.CategoryRepository;
import api.financas.persistence.MovementRepository;
import api.financas.services.TransactionService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class TransactionServiceTest {
  private static final String TIME_ZONE = "America/Sao_Paulo";
  private static final ZoneId ZONE = ZoneId.of(TIME_ZONE);
  private static final List<MovementKind> TRANSACTION_KINDS = List.of(MovementKind.ENTRADA, MovementKind.SAIDA);

  @Mock
  private MovementRepository movementRepository;

  @Mock
  private AccountRepository accountRepository;

  @Mock
  private CategoryRepository categoryRepository;

  @InjectMocks
  private TransactionService transactionService;

  @Test
  void createsExpenseAndDecreasesTheOwnedAccountBalance() {
    UserEntity owner = owner();
    AccountEntity account = account(owner, 100_000);
    CategoryEntity category = category("Alimentação", TransactionType.SAIDA);
    when(accountRepository.findOwnedByIdForUpdate(account.getId(), owner.getId()))
        .thenReturn(Optional.of(account));
    when(categoryRepository.findVisibleById(category.getId(), owner.getId())).thenReturn(Optional.of(category));
    when(movementRepository.save(any(MovementEntity.class)))
        .thenAnswer(invocation -> invocation.getArgument(0));

    var response = transactionService.create(owner, request(
        TransactionType.SAIDA,
        2350,
        account.getId(),
        category.getId()
    ));

    assertEquals("Compra", response.description());
    assertEquals(2350, response.amountCents());
    assertEquals(category.getId(), response.categoryId());
    assertEquals("Alimentação", response.categoryLabel());
    assertEquals(97_650, account.getBalance());
    verify(accountRepository).saveAll(any());
  }

  @Test
  void createsIncomeWithUserCategoryAndIncreasesBalance() {
    UserEntity owner = owner();
    AccountEntity account = account(owner, 50_000);
    CategoryEntity category = category("Freelas", TransactionType.ENTRADA);
    category.setOwner(owner);
    when(accountRepository.findOwnedByIdForUpdate(account.getId(), owner.getId()))
        .thenReturn(Optional.of(account));
    when(categoryRepository.findVisibleById(category.getId(), owner.getId())).thenReturn(Optional.of(category));
    when(movementRepository.save(any(MovementEntity.class)))
        .thenAnswer(invocation -> invocation.getArgument(0));

    var response = transactionService.create(owner, request(
        TransactionType.ENTRADA,
        18_000,
        account.getId(),
        category.getId()
    ));

    assertEquals(68_000, account.getBalance());
    assertEquals("Freelas", response.categoryLabel());
    verify(categoryRepository, never()).save(any());
  }

  @Test
  void createsOneLedgerEntryWithTheSignOfTheType() {
    UserEntity owner = owner();
    AccountEntity account = account(owner, 0);
    CategoryEntity category = category("Alimentação", TransactionType.SAIDA);
    when(accountRepository.findOwnedByIdForUpdate(account.getId(), owner.getId()))
        .thenReturn(Optional.of(account));
    when(categoryRepository.findVisibleById(category.getId(), owner.getId())).thenReturn(Optional.of(category));
    when(movementRepository.save(any(MovementEntity.class)))
        .thenAnswer(invocation -> invocation.getArgument(0));

    transactionService.create(owner, request(TransactionType.SAIDA, 2350, account.getId(), category.getId()));

    var captor = org.mockito.ArgumentCaptor.forClass(MovementEntity.class);
    verify(movementRepository).save(captor.capture());
    MovementEntity movement = captor.getValue();
    assertEquals(MovementKind.SAIDA, movement.getKind());
    assertEquals(owner, movement.getOwner());
    assertEquals(2350, movement.getAmount());
    assertEquals(1, movement.getEntries().size());
    assertEquals(account, movement.firstEntry().getAccount());
    assertEquals(-2350, movement.firstEntry().getAmount());
    assertEquals(movement.getOccurredAt(), movement.firstEntry().getOccurredAt());
  }

  @Test
  void updatesTransactionAndReconcilesBothAccountBalances() {
    UserEntity owner = owner();
    AccountEntity previousAccount = account(owner, 5_000);
    AccountEntity nextAccount = account(owner, 10_000);
    CategoryEntity category = category("Salário", TransactionType.ENTRADA);
    MovementEntity transaction = transaction(previousAccount, TransactionType.SAIDA, 1_000);
    when(movementRepository.findOwnedByIdForUpdate(transaction.getId(), owner.getId(), TRANSACTION_KINDS))
        .thenReturn(Optional.of(transaction));
    when(accountRepository.findOwnedByIdForUpdate(previousAccount.getId(), owner.getId()))
        .thenReturn(Optional.of(previousAccount));
    when(accountRepository.findOwnedByIdForUpdate(nextAccount.getId(), owner.getId()))
        .thenReturn(Optional.of(nextAccount));
    when(categoryRepository.findVisibleById(category.getId(), owner.getId())).thenReturn(Optional.of(category));
    when(movementRepository.save(transaction)).thenReturn(transaction);

    var response = transactionService.update(owner, transaction.getId(), request(
        TransactionType.ENTRADA,
        2025,
        nextAccount.getId(),
        category.getId()
    ));

    assertEquals(6_000, previousAccount.getBalance());
    assertEquals(12_025, nextAccount.getBalance());
    assertEquals(TransactionType.ENTRADA, response.type());
    assertEquals(nextAccount.getId(), response.accountId());
    assertEquals(category.getId(), response.categoryId());
    assertEquals(2_025, transaction.getAmount());
    // A única linha passa para a conta nova, com o sinal e a data novos.
    assertEquals(nextAccount, transaction.firstEntry().getAccount());
    assertEquals(2_025, transaction.firstEntry().getAmount());
    assertEquals(transaction.getOccurredAt(), transaction.firstEntry().getOccurredAt());
    verify(accountRepository).saveAll(any());
  }

  @Test
  void deletesTransactionAndReversesItsBalanceImpact() {
    UserEntity owner = owner();
    AccountEntity account = account(owner, 9_000);
    MovementEntity transaction = transaction(account, TransactionType.SAIDA, 1_000);
    when(movementRepository.findOwnedByIdForUpdate(transaction.getId(), owner.getId(), TRANSACTION_KINDS))
        .thenReturn(Optional.of(transaction));
    when(accountRepository.findOwnedByIdForUpdate(account.getId(), owner.getId()))
        .thenReturn(Optional.of(account));

    transactionService.delete(owner, transaction.getId());

    assertEquals(10_000, account.getBalance());
    verify(movementRepository).delete(transaction);
    verify(accountRepository).saveAll(any());
  }

  @Test
  void doesNotFindTransfersThroughTheTransactionRoutes() {
    UserEntity owner = owner();
    UUID transferId = UUID.randomUUID();
    // A busca exige receita ou despesa; o id de uma transferência não é encontrado.
    when(movementRepository.findOwnedByIdForUpdate(transferId, owner.getId(), TRANSACTION_KINDS))
        .thenReturn(Optional.empty());

    var exception = assertThrows(ResponseStatusException.class, () -> transactionService.delete(owner, transferId));

    assertEquals(404, exception.getStatusCode().value());
    verifyNoInteractions(accountRepository);
  }

  @Test
  void rejectsTransactionsForAnotherUsersAccount() {
    UserEntity owner = owner();
    UUID accountId = UUID.randomUUID();
    when(accountRepository.findOwnedByIdForUpdate(accountId, owner.getId())).thenReturn(Optional.empty());

    ResponseStatusException exception = assertThrows(
        ResponseStatusException.class,
        () -> transactionService.create(owner, request(
            TransactionType.SAIDA,
            1000,
            accountId,
            UUID.randomUUID()
        ))
    );

    assertEquals(404, exception.getStatusCode().value());
    verifyNoInteractions(categoryRepository);
    verify(movementRepository, never()).save(any());
  }

  @Test
  void rejectsFutureTransactionDates() {
    UserEntity owner = owner();
    SaveTransactionRequest request = new SaveTransactionRequest(
        "Compra",
        TransactionType.SAIDA,
        1000,
        LocalDateTime.now(ZONE).plusDays(1),
        TIME_ZONE,
        UUID.randomUUID(),
        UUID.randomUUID(),
        null
    );

    assertThrows(ResponseStatusException.class, () -> transactionService.create(owner, request));
    verifyNoInteractions(accountRepository, categoryRepository, movementRepository);
  }

  @Test
  void storesLocalTimeToTheMinuteWithItsTimeZone() {
    UserEntity owner = owner();
    AccountEntity account = account(owner, 0);
    CategoryEntity category = category("Alimentação", TransactionType.SAIDA);
    LocalDateTime paidAt = LocalDateTime.now(ZONE).minusHours(2).withSecond(42).withNano(123);
    when(accountRepository.findOwnedByIdForUpdate(account.getId(), owner.getId()))
        .thenReturn(Optional.of(account));
    when(categoryRepository.findVisibleById(category.getId(), owner.getId())).thenReturn(Optional.of(category));
    when(movementRepository.save(any(MovementEntity.class)))
        .thenAnswer(invocation -> invocation.getArgument(0));

    var response = transactionService.create(owner, requestAt(paidAt, TIME_ZONE, account.getId(), category.getId()));

    assertEquals(paidAt.withSecond(0).withNano(0), response.paidAt());
    assertEquals(TIME_ZONE, response.timeZone());
  }

  @Test
  void comparesWithNowUsingTheInformedTimeZone() {
    UserEntity owner = owner();
    AccountEntity account = account(owner, 0);
    CategoryEntity category = category("Alimentação", TransactionType.SAIDA);
    // Kiritimati está em UTC+14: a hora de lá ainda não chegou em São Paulo (UTC-3).
    LocalDateTime nowInKiritimati = LocalDateTime.now(ZoneId.of("Pacific/Kiritimati"));

    assertThrows(
        ResponseStatusException.class,
        () -> transactionService.create(owner, requestAt(nowInKiritimati, TIME_ZONE, account.getId(), category.getId()))
    );

    when(accountRepository.findOwnedByIdForUpdate(account.getId(), owner.getId()))
        .thenReturn(Optional.of(account));
    when(categoryRepository.findVisibleById(category.getId(), owner.getId())).thenReturn(Optional.of(category));
    when(movementRepository.save(any(MovementEntity.class)))
        .thenAnswer(invocation -> invocation.getArgument(0));

    var response = transactionService.create(
        owner,
        requestAt(nowInKiritimati, "Pacific/Kiritimati", account.getId(), category.getId())
    );
    assertEquals("Pacific/Kiritimati", response.timeZone());
  }

  @Test
  void acceptsSmallClockDifferencesButNotLaterTimes() {
    UserEntity owner = owner();
    AccountEntity account = account(owner, 0);
    CategoryEntity category = category("Alimentação", TransactionType.SAIDA);
    when(accountRepository.findOwnedByIdForUpdate(account.getId(), owner.getId()))
        .thenReturn(Optional.of(account));
    when(categoryRepository.findVisibleById(category.getId(), owner.getId())).thenReturn(Optional.of(category));
    when(movementRepository.save(any(MovementEntity.class)))
        .thenAnswer(invocation -> invocation.getArgument(0));

    transactionService.create(
        owner,
        requestAt(LocalDateTime.now(ZONE).plusMinutes(2), TIME_ZONE, account.getId(), category.getId())
    );

    assertThrows(
        ResponseStatusException.class,
        () -> transactionService.create(
            owner,
            requestAt(LocalDateTime.now(ZONE).plusMinutes(10), TIME_ZONE, account.getId(), category.getId())
        )
    );
  }

  @Test
  void rejectsTimeZonesThatAreNotIanaNames() {
    UserEntity owner = owner();

    for (String timeZone : new String[] {"-03:00", "GMT-3", "Brasil/Sao_Paulo", ""}) {
      ResponseStatusException exception = assertThrows(
          ResponseStatusException.class,
          () -> transactionService.create(
              owner,
              requestAt(LocalDateTime.now(ZONE).minusHours(1), timeZone, UUID.randomUUID(), UUID.randomUUID())
          ),
          timeZone
      );
      assertEquals(400, exception.getStatusCode().value());
    }
    verifyNoInteractions(accountRepository, categoryRepository, movementRepository);
  }

  @Test
  void treatsAnotherUsersCategoryAsMissing() {
    UserEntity owner = owner();
    AccountEntity account = account(owner, 0);
    UUID foreignCategoryId = UUID.randomUUID();
    when(accountRepository.findOwnedByIdForUpdate(account.getId(), owner.getId()))
        .thenReturn(Optional.of(account));
    when(categoryRepository.findVisibleById(foreignCategoryId, owner.getId())).thenReturn(Optional.empty());

    ResponseStatusException exception = assertThrows(
        ResponseStatusException.class,
        () -> transactionService.create(owner, request(
            TransactionType.SAIDA,
            1000,
            account.getId(),
            foreignCategoryId
        ))
    );

    assertEquals(404, exception.getStatusCode().value());
    assertEquals(0, account.getBalance());
    verify(movementRepository, never()).save(any());
  }

  @Test
  void rejectsCategoryOfTheOtherTransactionType() {
    UserEntity owner = owner();
    AccountEntity account = account(owner, 0);
    CategoryEntity incomeCategory = category("Salário", TransactionType.ENTRADA);
    when(accountRepository.findOwnedByIdForUpdate(account.getId(), owner.getId()))
        .thenReturn(Optional.of(account));
    when(categoryRepository.findVisibleById(incomeCategory.getId(), owner.getId()))
        .thenReturn(Optional.of(incomeCategory));

    ResponseStatusException exception = assertThrows(
        ResponseStatusException.class,
        () -> transactionService.create(owner, request(
            TransactionType.SAIDA,
            1000,
            account.getId(),
            incomeCategory.getId()
        ))
    );

    assertEquals(400, exception.getStatusCode().value());
    assertEquals(0, account.getBalance());
    verify(movementRepository, never()).save(any());
  }

  @Test
  void splitsACardPurchaseIntoOneEntryPerMonthWithTheRemainderInTheFirst() {
    UserEntity owner = owner();
    AccountEntity card = card(owner);
    CategoryEntity category = category("Eletrônicos", TransactionType.SAIDA);
    when(accountRepository.findOwnedByIdForUpdate(card.getId(), owner.getId())).thenReturn(Optional.of(card));
    when(categoryRepository.findVisibleById(category.getId(), owner.getId())).thenReturn(Optional.of(category));
    when(movementRepository.save(any(MovementEntity.class))).thenAnswer(invocation -> invocation.getArgument(0));
    LocalDateTime purchasedAt = LocalDateTime.of(2026, 10, 31, 20, 15);

    var response = transactionService.create(owner, installmentPurchase(card.getId(), category.getId(), 60_001, 3, purchasedAt));

    var captor = org.mockito.ArgumentCaptor.forClass(MovementEntity.class);
    verify(movementRepository).save(captor.capture());
    MovementEntity movement = captor.getValue();
    assertEquals(60_001, movement.getAmount());
    assertEquals(List.of(-20_001, -20_000, -20_000), movement.getEntries().stream().map(LedgerEntryEntity::getAmount).toList());
    // 31 de outubro + 1 mês = 30 de novembro; + 2 meses = 31 de dezembro.
    assertEquals(
        List.of(purchasedAt, LocalDateTime.of(2026, 11, 30, 20, 15), LocalDateTime.of(2026, 12, 31, 20, 15)),
        movement.getEntries().stream().map(LedgerEntryEntity::getOccurredAt).toList()
    );
    // O saldo guardado conta todas as parcelas (ADR 0020); o mostrado desconta as futuras (ADR 0025).
    assertEquals(-60_001, card.getBalance());
    assertEquals(3, response.installments());
  }

  @Test
  void onlyCardExpensesCanBeSplit() {
    UserEntity owner = owner();
    AccountEntity bank = account(owner, 0);
    AccountEntity card = card(owner);
    CategoryEntity expense = category("Eletrônicos", TransactionType.SAIDA);
    CategoryEntity income = category("Reembolso", TransactionType.ENTRADA);
    when(accountRepository.findOwnedByIdForUpdate(bank.getId(), owner.getId())).thenReturn(Optional.of(bank));
    when(accountRepository.findOwnedByIdForUpdate(card.getId(), owner.getId())).thenReturn(Optional.of(card));
    when(categoryRepository.findVisibleById(expense.getId(), owner.getId())).thenReturn(Optional.of(expense));
    when(categoryRepository.findVisibleById(income.getId(), owner.getId())).thenReturn(Optional.of(income));
    LocalDateTime at = LocalDateTime.now(ZONE).minusHours(1);

    assertThrows(ResponseStatusException.class,
        () -> transactionService.create(owner, installmentPurchase(bank.getId(), expense.getId(), 30_000, 3, at)));
    assertThrows(ResponseStatusException.class, () -> transactionService.create(owner, new SaveTransactionRequest(
        "Estorno", TransactionType.ENTRADA, 30_000, at, TIME_ZONE, card.getId(), income.getId(), 2)));
    assertThrows(ResponseStatusException.class,
        () -> transactionService.create(owner, installmentPurchase(card.getId(), expense.getId(), 2, 3, at)));
    assertThrows(ResponseStatusException.class,
        () -> transactionService.create(owner, installmentPurchase(card.getId(), expense.getId(), 30_000, 49, at)));
    verify(movementRepository, never()).save(any());
    assertEquals(0, card.getBalance());
  }

  @Test
  void editingAPurchaseRebuildsTheInstallmentsAndTheBalance() {
    UserEntity owner = owner();
    AccountEntity card = card(owner);
    CategoryEntity category = category("Eletrônicos", TransactionType.SAIDA);
    when(accountRepository.findOwnedByIdForUpdate(card.getId(), owner.getId())).thenReturn(Optional.of(card));
    when(categoryRepository.findVisibleById(category.getId(), owner.getId())).thenReturn(Optional.of(category));
    when(movementRepository.save(any(MovementEntity.class))).thenAnswer(invocation -> invocation.getArgument(0));
    LocalDateTime purchasedAt = LocalDateTime.of(2026, 9, 10, 12, 0);
    transactionService.create(owner, installmentPurchase(card.getId(), category.getId(), 90_000, 3, purchasedAt));
    var captor = org.mockito.ArgumentCaptor.forClass(MovementEntity.class);
    verify(movementRepository).save(captor.capture());
    MovementEntity movement = captor.getValue();
    movement.setId(UUID.randomUUID());
    when(movementRepository.findOwnedByIdForUpdate(movement.getId(), owner.getId(), TRANSACTION_KINDS))
        .thenReturn(Optional.of(movement));

    var response = transactionService.update(owner, movement.getId(),
        installmentPurchase(card.getId(), category.getId(), 50_000, 2, purchasedAt));

    assertEquals(List.of(-25_000, -25_000), movement.getEntries().stream().map(LedgerEntryEntity::getAmount).toList());
    assertEquals(-50_000, card.getBalance());
    assertEquals(2, response.installments());

    transactionService.delete(owner, movement.getId());
    assertEquals(0, card.getBalance());
  }

  private static SaveTransactionRequest request(
      TransactionType type,
      int amountCents,
      UUID accountId,
      UUID categoryId
  ) {
    return new SaveTransactionRequest(
        "Compra",
        type,
        amountCents,
        LocalDateTime.now(ZONE).minusHours(1),
        TIME_ZONE,
        accountId,
        categoryId,
        null
    );
  }

  private static SaveTransactionRequest requestAt(LocalDateTime paidAt, String timeZone, UUID accountId, UUID categoryId) {
    return new SaveTransactionRequest("Compra", TransactionType.SAIDA, 1000, paidAt, timeZone, accountId, categoryId, null);
  }

  private static SaveTransactionRequest installmentPurchase(
      UUID accountId, UUID categoryId, int amountCents, int installments, LocalDateTime paidAt) {
    return new SaveTransactionRequest("Fone", TransactionType.SAIDA, amountCents, paidAt, TIME_ZONE, accountId, categoryId, installments);
  }

  private static AccountEntity card(UserEntity owner) {
    AccountEntity card = new AccountEntity();
    card.setId(UUID.randomUUID());
    card.setLabel("Cartão Nubank");
    card.setType(AccountType.CREDIT_CARD);
    card.setClosingDay(6);
    card.setDueDay(13);
    card.setBalance(0);
    card.setOwner(owner);
    return card;
  }

  private static UserEntity owner() {
    UserEntity owner = new UserEntity();
    owner.setId(UUID.randomUUID());
    return owner;
  }

  private static AccountEntity account(UserEntity owner, int balance) {
    AccountEntity account = new AccountEntity();
    account.setId(UUID.randomUUID());
    account.setLabel("Conta principal");
    account.setType(AccountType.BANK);
    account.setBalance(balance);
    account.setOwner(owner);
    return account;
  }

  private static CategoryEntity category(String label, TransactionType appliesTo) {
    CategoryEntity category = new CategoryEntity();
    category.setId(UUID.randomUUID());
    category.setLabel(label);
    category.setAppliesTo(appliesTo);
    return category;
  }

  /** Receita ou despesa como o banco a devolve: cabeçalho com uma linha na conta. */
  private static MovementEntity transaction(AccountEntity account, TransactionType type, int amount) {
    CategoryEntity category = new CategoryEntity();
    category.setId(UUID.randomUUID());
    category.setLabel("Alimentação");
    category.setAppliesTo(type);

    MovementEntity transaction = new MovementEntity();
    transaction.setId(UUID.randomUUID());
    transaction.setOwner(account.getOwner());
    transaction.setKind(MovementKind.of(type));
    transaction.setDescription("Mercado");
    transaction.setAmount(amount);
    transaction.setOccurredAt(LocalDateTime.of(2026, 12, 20, 14, 35));
    transaction.setTimeZone(TIME_ZONE);
    transaction.setCategory(category);
    transaction.addEntry(account, type == TransactionType.ENTRADA ? amount : -amount);
    return transaction;
  }

  private static MovementEntity transaction() {
    UserEntity owner = new UserEntity();
    owner.setId(UUID.randomUUID());

    AccountEntity account = new AccountEntity();
    account.setId(UUID.randomUUID());
    account.setLabel("Conta principal");
    account.setType(AccountType.BANK);
    account.setOwner(owner);

    return transaction(account, TransactionType.SAIDA, 42350);
  }
}
