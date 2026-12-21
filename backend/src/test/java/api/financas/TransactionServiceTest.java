package api.financas;

import api.financas.dtos.request.SaveTransactionRequest;
import api.financas.entity.AccountEntity;
import api.financas.entity.CategoryEntity;
import api.financas.entity.TransactionEntity;
import api.financas.entity.UserEntity;
import api.financas.enums.AccountType;
import api.financas.enums.TransactionType;
import api.financas.persistence.AccountRepository;
import api.financas.persistence.CategoryRepository;
import api.financas.persistence.TransactionRepository;
import api.financas.services.TransactionService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class TransactionServiceTest {
  private static final String TIME_ZONE = "America/Sao_Paulo";
  private static final ZoneId ZONE = ZoneId.of(TIME_ZONE);

  @Mock
  private TransactionRepository transactionRepository;

  @Mock
  private AccountRepository accountRepository;

  @Mock
  private CategoryRepository categoryRepository;

  @InjectMocks
  private TransactionService transactionService;

  @Test
  void returnsTransactionDetailsForOwnerAndInclusiveDateRange() {
    UserEntity owner = new UserEntity();
    UUID ownerId = UUID.randomUUID();
    owner.setId(ownerId);
    LocalDate from = LocalDate.of(2026, 12, 1);
    LocalDate to = LocalDate.of(2026, 12, 31);

    when(transactionRepository.findAllForOwnerAndPeriod(
        ownerId,
        from.atStartOfDay(),
        to.plusDays(1).atStartOfDay()
    )).thenReturn(List.of(transaction()));

    var result = transactionService.findAll(owner, from, to);

    assertEquals(1, result.size());
    assertEquals("Mercado", result.getFirst().description());
    assertEquals(TransactionType.SAIDA, result.getFirst().type());
    assertEquals(42_350, result.getFirst().amountCents());
    assertEquals("Conta principal", result.getFirst().accountLabel());
    assertEquals("Alimentação", result.getFirst().categoryLabel());
    assertEquals(LocalDateTime.of(2026, 12, 20, 14, 35), result.getFirst().paidAt());
    assertEquals(TIME_ZONE, result.getFirst().timeZone());
    verify(transactionRepository).findAllForOwnerAndPeriod(
        ownerId,
        from.atStartOfDay(),
        to.plusDays(1).atStartOfDay()
    );
  }

  @Test
  void rejectsInvertedDateRange() {
    UserEntity owner = new UserEntity();

    assertThrows(
        ResponseStatusException.class,
        () -> transactionService.findAll(owner, LocalDate.of(2026, 12, 31), LocalDate.of(2026, 12, 1))
    );
    verifyNoInteractions(transactionRepository);
  }

  @Test
  void createsExpenseAndDecreasesTheOwnedAccountBalance() {
    UserEntity owner = owner();
    AccountEntity account = account(owner, 100_000);
    CategoryEntity category = category("Alimentação", TransactionType.SAIDA);
    when(accountRepository.findOwnedByIdForUpdate(account.getId(), owner.getId()))
        .thenReturn(Optional.of(account));
    when(categoryRepository.findVisibleById(category.getId(), owner.getId())).thenReturn(Optional.of(category));
    when(transactionRepository.save(any(TransactionEntity.class)))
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
    verify(accountRepository).save(account);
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
    when(transactionRepository.save(any(TransactionEntity.class)))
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
  void updatesTransactionAndReconcilesBothAccountBalances() {
    UserEntity owner = owner();
    AccountEntity previousAccount = account(owner, 5_000);
    AccountEntity nextAccount = account(owner, 10_000);
    CategoryEntity category = category("Salário", TransactionType.ENTRADA);
    TransactionEntity transaction = transaction();
    transaction.setId(UUID.randomUUID());
    transaction.setType(TransactionType.SAIDA);
    transaction.setAmount(1_000);
    transaction.setAccount(previousAccount);
    when(transactionRepository.findOwnedByIdForUpdate(transaction.getId(), owner.getId()))
        .thenReturn(Optional.of(transaction));
    when(accountRepository.findOwnedByIdForUpdate(previousAccount.getId(), owner.getId()))
        .thenReturn(Optional.of(previousAccount));
    when(accountRepository.findOwnedByIdForUpdate(nextAccount.getId(), owner.getId()))
        .thenReturn(Optional.of(nextAccount));
    when(categoryRepository.findVisibleById(category.getId(), owner.getId())).thenReturn(Optional.of(category));
    when(transactionRepository.save(transaction)).thenReturn(transaction);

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
    verify(accountRepository).saveAll(any());
  }

  @Test
  void deletesTransactionAndReversesItsBalanceImpact() {
    UserEntity owner = owner();
    AccountEntity account = account(owner, 9_000);
    TransactionEntity transaction = transaction();
    transaction.setId(UUID.randomUUID());
    transaction.setType(TransactionType.SAIDA);
    transaction.setAmount(1_000);
    transaction.setAccount(account);
    when(transactionRepository.findOwnedByIdForUpdate(transaction.getId(), owner.getId()))
        .thenReturn(Optional.of(transaction));
    when(accountRepository.findOwnedByIdForUpdate(account.getId(), owner.getId()))
        .thenReturn(Optional.of(account));

    transactionService.delete(owner, transaction.getId());

    assertEquals(10_000, account.getBalance());
    verify(transactionRepository).delete(transaction);
    verify(accountRepository).save(account);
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
    verify(transactionRepository, never()).save(any());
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
        UUID.randomUUID()
    );

    assertThrows(ResponseStatusException.class, () -> transactionService.create(owner, request));
    verifyNoInteractions(accountRepository, categoryRepository, transactionRepository);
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
    when(transactionRepository.save(any(TransactionEntity.class)))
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
    when(transactionRepository.save(any(TransactionEntity.class)))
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
    when(transactionRepository.save(any(TransactionEntity.class)))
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
    verifyNoInteractions(accountRepository, categoryRepository, transactionRepository);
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
    verify(transactionRepository, never()).save(any());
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
    verify(transactionRepository, never()).save(any());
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
        categoryId
    );
  }

  private static SaveTransactionRequest requestAt(LocalDateTime paidAt, String timeZone, UUID accountId, UUID categoryId) {
    return new SaveTransactionRequest("Compra", TransactionType.SAIDA, 1000, paidAt, timeZone, accountId, categoryId);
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

  private static TransactionEntity transaction() {
    UserEntity owner = new UserEntity();
    owner.setId(UUID.randomUUID());

    AccountEntity account = new AccountEntity();
    account.setId(UUID.randomUUID());
    account.setLabel("Conta principal");
    account.setType(AccountType.BANK);
    account.setOwner(owner);

    CategoryEntity category = new CategoryEntity();
    category.setId(UUID.randomUUID());
    category.setLabel("Alimentação");
    category.setAppliesTo(TransactionType.SAIDA);

    TransactionEntity transaction = new TransactionEntity();
    transaction.setId(UUID.randomUUID());
    transaction.setDescription("Mercado");
    transaction.setType(TransactionType.SAIDA);
    transaction.setAmount(42350);
    transaction.setPaidAt(LocalDateTime.of(2026, 12, 20, 14, 35));
    transaction.setTimeZone(TIME_ZONE);
    transaction.setAccount(account);
    transaction.setCategory(category);
    return transaction;
  }
}
