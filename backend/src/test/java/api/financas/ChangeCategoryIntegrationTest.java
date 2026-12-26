package api.financas;

import api.financas.dtos.request.ChangeCategoryRequest;
import api.financas.entity.AccountEntity;
import api.financas.entity.CategoryEntity;
import api.financas.entity.MovementEntity;
import api.financas.entity.UserEntity;
import api.financas.enums.AccountType;
import api.financas.enums.MovementKind;
import api.financas.persistence.AccountRepository;
import api.financas.persistence.CategoryRepository;
import api.financas.persistence.MovementRepository;
import api.financas.persistence.UserRepository;
import api.financas.services.TransactionService;
import jakarta.persistence.EntityManager;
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
import java.util.Set;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

/** Troca de categoria em lote (ADR 0035) contra o Postgres; cada teste é desfeito ao final. */
@SpringBootTest
@Transactional
class ChangeCategoryIntegrationTest {
  private static final LocalDateTime PURCHASED_AT = LocalDateTime.of(2026, 3, 6, 18, 0);

  @Autowired private UserRepository userRepository;
  @Autowired private AccountRepository accountRepository;
  @Autowired private CategoryRepository categoryRepository;
  @Autowired private MovementRepository movementRepository;
  @Autowired private TransactionService transactionService;
  @Autowired private EntityManager entityManager;

  private UserEntity owner;
  private AccountEntity bank;
  private CategoryEntity food;
  private CategoryEntity leisure;
  private UUID market;
  private UUID installments;
  private UUID income;
  private UUID transfer;

  @BeforeEach
  void seed() {
    owner = user();
    bank = account(owner);
    AccountEntity wallet = account(owner);
    food = categoryRepository.findSystemByLabel("Alimentação").orElseThrow();
    leisure = categoryRepository.findSystemByLabel("Lazer").orElseThrow();
    CategoryEntity salary = categoryRepository.findSystemByLabel("Salário").orElseThrow();

    market = expense(owner, bank, 1);
    installments = expense(owner, bank, 3);
    MovementEntity salaryMovement = movement(owner, MovementKind.ENTRADA, salary);
    salaryMovement.addEntry(bank, 30_000);
    income = movementRepository.save(salaryMovement).getId();
    MovementEntity transferMovement = movement(owner, MovementKind.TRANSFERENCIA, null);
    transferMovement.addEntry(bank, -30_000);
    transferMovement.addEntry(wallet, 30_000);
    transfer = movementRepository.save(transferMovement).getId();
    entityManager.flush();
    entityManager.clear();
  }

  @Test
  void changesOnlyTheCategoryOfEveryTransaction() {
    transactionService.changeCategory(owner, new ChangeCategoryRequest(Set.of(market, installments), leisure.getId()));
    entityManager.flush();
    entityManager.clear();

    assertEquals(leisure.getId(), categoryOf(market));
    assertEquals(leisure.getId(), categoryOf(installments));
    MovementEntity purchase = movementRepository.findById(installments).orElseThrow();
    assertEquals(3, purchase.installmentCount());
    assertEquals(PURCHASED_AT, purchase.getOccurredAt());
    assertEquals(100_000, accountRepository.findById(bank.getId()).orElseThrow().getBalance());
  }

  @Test
  void refusesACategoryOfTheOtherTypeWithoutChangingAny() {
    assertRefused(HttpStatus.BAD_REQUEST, Set.of(market, income), leisure.getId());
  }

  @Test
  void refusesTransfers() {
    assertRefused(HttpStatus.NOT_FOUND, Set.of(market, transfer), leisure.getId());
  }

  @Test
  void refusesTransactionsAndCategoriesOfAnotherUser() {
    UserEntity other = user();
    UUID foreign = expense(other, account(other), 1);
    CategoryEntity foreignCategory = new CategoryEntity();
    foreignCategory.setLabel("Roupas");
    foreignCategory.setDescription("Roupas e calçados");
    foreignCategory.setAppliesTo(leisure.getAppliesTo());
    foreignCategory.setOwner(other);
    foreignCategory = categoryRepository.save(foreignCategory);

    assertRefused(HttpStatus.NOT_FOUND, Set.of(market, foreign), leisure.getId());
    assertRefused(HttpStatus.NOT_FOUND, Set.of(market), foreignCategory.getId());
  }

  private void assertRefused(HttpStatus status, Set<UUID> ids, UUID categoryId) {
    var request = new ChangeCategoryRequest(ids, categoryId);
    var error = assertThrows(ResponseStatusException.class, () -> transactionService.changeCategory(owner, request));
    assertEquals(status, error.getStatusCode());
    entityManager.flush();
    entityManager.clear();
    assertEquals(food.getId(), categoryOf(market));
  }

  private UUID categoryOf(UUID movementId) {
    return movementRepository.findById(movementId).orElseThrow().getCategory().getId();
  }

  private UUID expense(UserEntity user, AccountEntity account, int count) {
    MovementEntity movement = movement(user, MovementKind.SAIDA, food);
    for (int k = 0; k < count; k++) {
      movement.addEntry(account, -30_000 / count, PURCHASED_AT.plusMonths(k));
    }
    return movementRepository.save(movement).getId();
  }

  private MovementEntity movement(UserEntity user, MovementKind kind, CategoryEntity category) {
    MovementEntity movement = new MovementEntity();
    movement.setOwner(user);
    movement.setKind(kind);
    movement.setDescription("Lançamento");
    movement.setCategory(category);
    movement.setAmount(30_000);
    movement.setOccurredAt(PURCHASED_AT);
    movement.setTimeZone("America/Sao_Paulo");
    movement.setCreatedAt(Instant.now());
    return movement;
  }

  private UserEntity user() {
    UserEntity user = new UserEntity();
    user.setName("Pessoa");
    user.setEmail("categoria-" + UUID.randomUUID() + "@example.com");
    user.setPassword("x");
    user.setCreatedAt(Instant.now());
    user.setUpdatedAt(Instant.now());
    return userRepository.save(user);
  }

  private AccountEntity account(UserEntity user) {
    AccountEntity account = new AccountEntity();
    account.setOwner(user);
    account.setLabel("Conta " + UUID.randomUUID());
    account.setType(AccountType.BANK);
    account.setInstitutionName("Banco");
    account.setOpeningBalance(100_000);
    account.setBalance(100_000);
    account.setOpenedOn(LocalDate.of(2026, 1, 1));
    account.setCreatedAt(Instant.now());
    account.setUpdatedAt(Instant.now());
    return accountRepository.save(account);
  }
}
