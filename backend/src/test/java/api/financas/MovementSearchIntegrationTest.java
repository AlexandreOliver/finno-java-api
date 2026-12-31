package api.financas;

import api.financas.entity.AccountEntity;
import api.financas.entity.CategoryEntity;
import api.financas.entity.LedgerEntryEntity;
import api.financas.entity.MovementEntity;
import api.financas.entity.UserEntity;
import api.financas.enums.AccountType;
import api.financas.enums.MovementKind;
import api.financas.persistence.AccountRepository;
import api.financas.persistence.CategoryRepository;
import api.financas.persistence.LedgerEntryRepository;
import api.financas.persistence.MovementFilter;
import api.financas.persistence.MovementRepository;
import api.financas.persistence.MovementTotals;
import api.financas.persistence.UserRepository;
import api.financas.persistence.summary.AccountMonthTotal;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;

/**
 * Consultas da lista unificada e do saldo por conta (ADR 0021) contra o Postgres. Cada teste roda
 * numa transação desfeita ao final.
 */
@SpringBootTest
@Transactional
class MovementSearchIntegrationTest {
  private static final LocalDateTime FROM = LocalDateTime.of(2026, 1, 1, 0, 0);
  private static final LocalDateTime TO = LocalDateTime.of(2027, 1, 1, 0, 0);

  @Autowired private UserRepository userRepository;
  @Autowired private AccountRepository accountRepository;
  @Autowired private CategoryRepository categoryRepository;
  @Autowired private MovementRepository movementRepository;
  @Autowired private LedgerEntryRepository ledgerEntryRepository;
  @Autowired private EntityManager entityManager;

  private UserEntity owner;
  private AccountEntity bank;
  private AccountEntity wallet;
  private CategoryEntity salary;
  private CategoryEntity food;
  private MovementEntity income;
  private MovementEntity expense;
  private MovementEntity withdrawal;

  @BeforeEach
  void seed() {
    owner = new UserEntity();
    owner.setName("Pessoa");
    owner.setEmail("busca-" + UUID.randomUUID() + "@example.com");
    owner.setPassword("x");
    owner.setCreatedAt(Instant.now());
    owner.setUpdatedAt(Instant.now());
    owner = userRepository.save(owner);
    bank = account("Conta principal", AccountType.BANK);
    wallet = account("Carteira", AccountType.CASH);
    salary = categoryRepository.findSystemByLabel("Salário").orElseThrow();
    food = categoryRepository.findSystemByLabel("Alimentação").orElseThrow();

    income = movement(MovementKind.ENTRADA, "Salário de março", salary, 500_000, LocalDateTime.of(2026, 3, 5, 9, 0));
    income.addEntry(bank, 500_000);
    expense = movement(MovementKind.SAIDA, "Mercado", food, 30_000, LocalDateTime.of(2026, 3, 6, 18, 0));
    expense.addEntry(wallet, -30_000);
    withdrawal = movement(MovementKind.TRANSFERENCIA, null, null, 20_000, LocalDateTime.of(2026, 4, 1, 10, 0));
    withdrawal.addEntry(bank, -20_000);
    withdrawal.addEntry(wallet, 20_000);
    movementRepository.saveAll(List.of(income, expense, withdrawal));
    entityManager.flush();
    entityManager.clear();
  }

  @Test
  void listsEveryKindNewestFirstWithItsEntriesLoaded() {
    List<LedgerEntryEntity> page = movementRepository.findPage(filter(null, null, null, null), 0, 10);

    assertEquals(List.of(withdrawal.getId(), expense.getId(), income.getId()), ids(page));
    // A transferência aparece pela linha de origem, com as duas linhas carregadas.
    assertEquals(-20_000, page.getFirst().getAmount());
    assertEquals(2, page.getFirst().getMovement().getEntries().size());
    assertEquals(new MovementTotals(3, 500_000, 30_000, 20_000, 0), movementRepository.summarize(filter(null, null, null, null)));
  }

  @Test
  void accountFilterFindsTransfersOnEitherSide() {
    assertEquals(List.of(withdrawal.getId(), income.getId()), ids(movementRepository.findPage(filter(null, List.of(bank.getId()), null, null), 0, 10)));
    assertEquals(List.of(withdrawal.getId(), expense.getId()), ids(movementRepository.findPage(filter(null, List.of(wallet.getId()), null, null), 0, 10)));
  }

  @Test
  void accountFilterAcceptsSeveralAccountsAndCountsATransferBetweenThemOnce() {
    AccountEntity savings = account("Poupança", AccountType.BANK);
    MovementEntity interest = movement(MovementKind.ENTRADA, "Juros", salary, 1_000, LocalDateTime.of(2026, 5, 1, 9, 0));
    interest.addEntry(savings, 1_000);
    movementRepository.save(interest);
    entityManager.flush();
    entityManager.clear();

    MovementFilter both = filter(null, List.of(bank.getId(), wallet.getId()), null, null);
    assertEquals(List.of(withdrawal.getId(), expense.getId(), income.getId()), ids(movementRepository.findPage(both, 0, 10)));
    assertEquals(new MovementTotals(3, 500_000, 30_000, 20_000, 0), movementRepository.summarize(both));

    // Sem nenhuma conta, o filtro não se aplica.
    assertEquals(4, movementRepository.summarize(filter(null, List.of(), null, null)).count());
  }

  @Test
  void categoryAndKindFilters() {
    assertEquals(List.of(expense.getId()), ids(movementRepository.findPage(filter(null, null, food.getId(), null), 0, 10)));
    assertEquals(List.of(withdrawal.getId()), ids(movementRepository.findPage(filter(MovementKind.TRANSFERENCIA, null, null, null), 0, 10)));
  }

  @Test
  void searchMatchesAccountNamesOnlyForTransfers() {
    // "principal" está no nome da conta do salário, mas só a transferência é encontrada pelo nome da conta.
    assertEquals(List.of(withdrawal.getId()), ids(movementRepository.findPage(filter(null, null, null, "principal"), 0, 10)));
    assertEquals(List.of(expense.getId()), ids(movementRepository.findPage(filter(null, null, null, "merc"), 0, 10)));
  }

  @Test
  void paginatesByItemCountingATransferOnce() {
    assertEquals(List.of(withdrawal.getId()), ids(movementRepository.findPage(filter(null, null, null, null), 0, 1)));
    assertEquals(List.of(expense.getId()), ids(movementRepository.findPage(filter(null, null, null, null), 1, 1)));
  }

  @Test
  void sumsEachAccountByMonthSplittingRevenueExpenseAndTransfers() {
    List<AccountMonthTotal> rows = ledgerEntryRepository.sumByAccountAndMonthSince(owner.getId(), FROM);

    assertEquals(4, rows.size());
    assertEquals(new AccountMonthTotal(bank.getId(), 2026, 3, 500_000L, 500_000L, 0L, 0L, 0L), find(rows, bank, 3));
    assertEquals(new AccountMonthTotal(wallet.getId(), 2026, 3, -30_000L, 0L, 30_000L, 0L, 0L), find(rows, wallet, 3));
    assertEquals(new AccountMonthTotal(bank.getId(), 2026, 4, -20_000L, 0L, 0L, 0L, 20_000L), find(rows, bank, 4));
    assertEquals(new AccountMonthTotal(wallet.getId(), 2026, 4, 20_000L, 0L, 0L, 20_000L, 0L), find(rows, wallet, 4));
  }

  private static AccountMonthTotal find(List<AccountMonthTotal> rows, AccountEntity account, int month) {
    return rows.stream()
        .filter(row -> row.accountId().equals(account.getId()) && row.month() == month)
        .findFirst()
        .orElseThrow();
  }

  private MovementFilter filter(MovementKind kind, List<UUID> accountIds, UUID categoryId, String search) {
    return new MovementFilter(owner.getId(), FROM, TO, kind, accountIds, categoryId, search, false);
  }

  private static List<UUID> ids(List<LedgerEntryEntity> movements) {
    return movements.stream().map(entry -> entry.getMovement().getId()).toList();
  }

  private AccountEntity account(String label, AccountType type) {
    AccountEntity account = new AccountEntity();
    account.setOwner(owner);
    account.setLabel(label);
    account.setType(type);
    account.setInstitutionName(type == AccountType.BANK ? "Banco Exemplo" : null);
    account.setBalance(0);
    account.setOpeningBalance(0);
    account.setOpenedOn(LocalDate.of(2026, 1, 1));
    account.setCreatedAt(Instant.now());
    account.setUpdatedAt(Instant.now());
    return accountRepository.save(account);
  }

  private MovementEntity movement(MovementKind kind, String description, CategoryEntity category, int amount, LocalDateTime at) {
    MovementEntity movement = new MovementEntity();
    movement.setOwner(owner);
    movement.setKind(kind);
    movement.setDescription(description);
    movement.setCategory(category);
    movement.setAmount(amount);
    movement.setOccurredAt(at);
    movement.setTimeZone("America/Sao_Paulo");
    movement.setCreatedAt(Instant.now());
    return movement;
  }
}
