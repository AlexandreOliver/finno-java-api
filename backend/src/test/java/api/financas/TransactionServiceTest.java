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

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class TransactionServiceTest {
  private static final ZoneId FINANCIAL_ZONE = ZoneId.of("America/Sao_Paulo");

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
        from.atStartOfDay(FINANCIAL_ZONE).toInstant(),
        to.plusDays(1).atStartOfDay(FINANCIAL_ZONE).toInstant()
    )).thenReturn(List.of(transaction()));

    var result = transactionService.findAll(owner, from, to);

    assertEquals(1, result.size());
    assertEquals("Mercado", result.getFirst().description());
    assertEquals(TransactionType.SAIDA, result.getFirst().type());
    assertEquals(new BigDecimal("423.50"), result.getFirst().amount());
    assertEquals("Conta principal", result.getFirst().accountLabel());
    assertEquals("Alimentação", result.getFirst().categoryLabel());
    verify(transactionRepository).findAllForOwnerAndPeriod(
        ownerId,
        from.atStartOfDay(FINANCIAL_ZONE).toInstant(),
        to.plusDays(1).atStartOfDay(FINANCIAL_ZONE).toInstant()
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
    CategoryEntity category = category("Alimentação");
    when(accountRepository.findOwnedByIdForUpdate(account.getId(), owner.getId()))
        .thenReturn(Optional.of(account));
    when(categoryRepository.findByLabel("Alimentação")).thenReturn(Optional.of(category));
    when(transactionRepository.save(any(TransactionEntity.class)))
        .thenAnswer(invocation -> invocation.getArgument(0));

    var response = transactionService.create(owner, request(
        TransactionType.SAIDA,
        new BigDecimal("23.50"),
        account.getId(),
        " Alimentação "
    ));

    assertEquals("Compra", response.description());
    assertEquals(new BigDecimal("23.50"), response.amount());
    assertEquals("Alimentação", response.categoryLabel());
    assertEquals(97_650, account.getBalance());
    verify(accountRepository).save(account);
  }

  @Test
  void createsMissingCategoryAndIncreasesBalanceForIncome() {
    UserEntity owner = owner();
    AccountEntity account = account(owner, 50_000);
    when(accountRepository.findOwnedByIdForUpdate(account.getId(), owner.getId()))
        .thenReturn(Optional.of(account));
    when(categoryRepository.findByLabel("Renda extra")).thenReturn(Optional.empty());
    when(categoryRepository.save(any(CategoryEntity.class)))
        .thenAnswer(invocation -> {
          CategoryEntity category = invocation.getArgument(0);
          category.setId(UUID.randomUUID());
          return category;
        });
    when(transactionRepository.save(any(TransactionEntity.class)))
        .thenAnswer(invocation -> invocation.getArgument(0));

    var response = transactionService.create(owner, request(
        TransactionType.ENTRADA,
        new BigDecimal("180.00"),
        account.getId(),
        "Renda extra"
    ));

    assertEquals(68_000, account.getBalance());
    assertEquals("Renda extra", response.categoryLabel());
    verify(categoryRepository).save(any(CategoryEntity.class));
  }

  @Test
  void updatesTransactionAndReconcilesBothAccountBalances() {
    UserEntity owner = owner();
    AccountEntity previousAccount = account(owner, 5_000);
    AccountEntity nextAccount = account(owner, 10_000);
    CategoryEntity category = category("Salário");
    TransactionEntity transaction = transaction();
    transaction.setId(UUID.randomUUID());
    transaction.setType(TransactionType.SAIDA);
    transaction.setAmount(1_000);
    transaction.setAccount(previousAccount);
    transaction.setCategory(category);
    when(transactionRepository.findOwnedByIdForUpdate(transaction.getId(), owner.getId()))
        .thenReturn(Optional.of(transaction));
    when(accountRepository.findOwnedByIdForUpdate(previousAccount.getId(), owner.getId()))
        .thenReturn(Optional.of(previousAccount));
    when(accountRepository.findOwnedByIdForUpdate(nextAccount.getId(), owner.getId()))
        .thenReturn(Optional.of(nextAccount));
    when(categoryRepository.findByLabel("Salário")).thenReturn(Optional.of(category));
    when(transactionRepository.save(transaction)).thenReturn(transaction);

    var response = transactionService.update(owner, transaction.getId(), request(
        TransactionType.ENTRADA,
        new BigDecimal("20.25"),
        nextAccount.getId(),
        "Salário"
    ));

    assertEquals(6_000, previousAccount.getBalance());
    assertEquals(12_025, nextAccount.getBalance());
    assertEquals(TransactionType.ENTRADA, response.type());
    assertEquals(nextAccount.getId(), response.accountId());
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
            new BigDecimal("10.00"),
            accountId,
            "Alimentação"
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
        new BigDecimal("10.00"),
        LocalDate.now(FINANCIAL_ZONE).plusDays(1),
        UUID.randomUUID(),
        "Alimentação"
    );

    assertThrows(ResponseStatusException.class, () -> transactionService.create(owner, request));
    verifyNoInteractions(accountRepository, categoryRepository, transactionRepository);
  }

  @Test
  void rejectsCategoryNamesThatBecomeTooShortAfterTrimming() {
    UserEntity owner = owner();
    AccountEntity account = account(owner, 0);
    when(accountRepository.findOwnedByIdForUpdate(account.getId(), owner.getId()))
        .thenReturn(Optional.of(account));

    ResponseStatusException exception = assertThrows(
        ResponseStatusException.class,
        () -> transactionService.create(owner, request(
            TransactionType.SAIDA,
            new BigDecimal("10.00"),
            account.getId(),
            " a "
        ))
    );

    assertEquals(400, exception.getStatusCode().value());
    verify(categoryRepository, never()).save(any());
    verify(transactionRepository, never()).save(any());
  }

  private static SaveTransactionRequest request(
      TransactionType type,
      BigDecimal amount,
      UUID accountId,
      String categoryLabel
  ) {
    return new SaveTransactionRequest(
        "Compra",
        type,
        amount,
        LocalDate.now(FINANCIAL_ZONE),
        accountId,
        categoryLabel
    );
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

  private static CategoryEntity category(String label) {
    CategoryEntity category = new CategoryEntity();
    category.setId(UUID.randomUUID());
    category.setLabel(label);
    category.setDescription(label);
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

    TransactionEntity transaction = new TransactionEntity();
    transaction.setId(UUID.randomUUID());
    transaction.setDescription("Mercado");
    transaction.setType(TransactionType.SAIDA);
    transaction.setAmount(42350);
    transaction.setPaidAt(Instant.parse("2026-12-20T03:00:00Z"));
    transaction.setAccount(account);
    transaction.setCategory(category);
    return transaction;
  }
}
