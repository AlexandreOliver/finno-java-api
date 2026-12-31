package api.financas;

import api.financas.dtos.request.CreateAccountRequest;
import api.financas.dtos.request.CreateCategoryRequest;
import api.financas.dtos.request.SavePlannedItemRequest;
import api.financas.dtos.request.SaveTransactionRequest;
import api.financas.dtos.response.AccountResponse;
import api.financas.dtos.response.CategoryResponse;
import api.financas.dtos.response.PlannedItemResponse;
import api.financas.dtos.response.StatisticsResponse;
import api.financas.entity.CategoryEntity;
import api.financas.entity.UserEntity;
import api.financas.enums.AccountType;
import api.financas.enums.PlannedFrequency;
import api.financas.enums.TransactionType;
import api.financas.persistence.CategoryRepository;
import api.financas.persistence.UserRepository;
import api.financas.services.AccountService;
import api.financas.services.AnalysisService;
import api.financas.services.CategoryService;
import api.financas.services.PlannedItemService;
import api.financas.services.TransactionService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.ZoneId;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Categorias essenciais, custo mínimo e custo fixo (ADR 0040), contra o Postgres. */
@SpringBootTest
@Transactional
class EssentialAndFixedCostIntegrationTest {
  private static final String TIME_ZONE = "America/Sao_Paulo";

  @Autowired private UserRepository userRepository;
  @Autowired private CategoryRepository categoryRepository;
  @Autowired private CategoryService categoryService;
  @Autowired private AccountService accountService;
  @Autowired private TransactionService transactionService;
  @Autowired private PlannedItemService plannedItemService;
  @Autowired private AnalysisService analysisService;

  private final YearMonth thisMonth = YearMonth.now(ZoneId.of(TIME_ZONE));
  private UserEntity owner;
  private CategoryEntity salary;
  private CategoryEntity home;
  private CategoryEntity food;
  private CategoryEntity fun;

  @BeforeEach
  void seed() {
    owner = user();
    salary = categoryRepository.findSystemByLabel("Salário").orElseThrow();
    home = categoryRepository.findSystemByLabel("Moradia").orElseThrow();
    food = categoryRepository.findSystemByLabel("Alimentação").orElseThrow();
    fun = categoryRepository.findSystemByLabel("Lazer").orElseThrow();
  }

  @Test
  void eachUserChoosesTheirEssentialExpenseCategories() {
    UserEntity other = user();
    assertTrue(categoryService.setEssential(owner, home.getId(), true).essential());
    categoryService.setEssential(owner, home.getId(), true);
    assertTrue(essential(owner, home.getId()));
    assertFalse(essential(owner, food.getId()));
    assertFalse(essential(other, home.getId()), "a categoria do sistema é a mesma, a escolha não");

    assertFalse(categoryService.setEssential(owner, home.getId(), false).essential());
    assertFalse(essential(owner, home.getId()));

    CategoryResponse pet = categoryService.create(owner, new CreateCategoryRequest("Pet", "Ração", TransactionType.SAIDA));
    assertFalse(pet.essential());
    categoryService.setEssential(owner, pet.id(), true);
    assertEquals(HttpStatus.NOT_FOUND, assertThrows(ResponseStatusException.class,
        () -> categoryService.setEssential(other, pet.id(), true)).getStatusCode());
    assertEquals(HttpStatus.BAD_REQUEST, assertThrows(ResponseStatusException.class,
        () -> categoryService.setEssential(owner, salary.getId(), true)).getStatusCode());
    // A marca não impede de excluir uma categoria sem uso.
    categoryService.delete(owner, pet.id());
    categoryRepository.flush();
    assertEquals(0, categoryRepository.findEssentialIds(owner.getId()).size());
  }

  @Test
  void fixedCostIsInstallmentsAndRepeatingPlannedItemsAndMinimumCostIsTheEssentialCategories() {
    LocalDate openedOn = thisMonth.minusMonths(2).atDay(1);
    AccountResponse bank = accountService.create(owner,
        new CreateAccountRequest("Conta", AccountType.BANK, "Banco", 0, openedOn, null, null, true, null, null));
    AccountResponse card = accountService.create(owner,
        new CreateAccountRequest("Cartão", AccountType.CREDIT_CARD, "Banco", 0, openedOn, 6, 13, null, null, null));
    LocalDate day = openedOn.plusDays(4);
    transactionService.create(owner, expense(TransactionType.ENTRADA, 1_000_000, bank, salary, day, null));
    // Fixos: aluguel mensal, seguro anual e as duas parcelas que caem nos dois meses encerrados.
    realize(planned("Aluguel", 200_000, bank, home, PlannedFrequency.MONTHLY, day), bank, home);
    realize(planned("Seguro", 60_000, bank, home, PlannedFrequency.YEARLY, day), bank, home);
    transactionService.create(owner, expense(TransactionType.SAIDA, 90_000, card, fun, day, 3));
    // Não são fixos: um planejado de uma vez e um gasto lançado à mão.
    realize(planned("Festa", 40_000, bank, fun, PlannedFrequency.ONCE, day), bank, fun);
    transactionService.create(owner, expense(TransactionType.SAIDA, 100_000, bank, food, day, null));

    categoryService.setEssential(owner, home.getId(), true);
    categoryService.setEssential(owner, food.getId(), true);
    StatisticsResponse statistics = analysisService.statistics(owner, null, TIME_ZONE);

    assertEquals(500_000, statistics.averageMonthlyRevenue12Cents());
    // (200.000 + 60.000 + 2 × 30.000) / 2 meses.
    assertEquals(160_000, statistics.averageMonthlyFixedExpense12Cents());
    assertEquals(32, statistics.fixedExpenseRate12Percent());
    assertEquals(2, statistics.essentialCategories());
    // (200.000 + 60.000 + 100.000) / 2 meses.
    assertEquals(180_000, statistics.averageMonthlyEssentialExpense6Cents());
    // 1.000.000 − 400.000 na conta da reserva.
    assertEquals(600_000, statistics.reserveCents());
    assertEquals(3.3, statistics.essentialReserveMonths());
  }

  private boolean essential(UserEntity user, UUID categoryId) {
    List<CategoryResponse> categories = categoryService.findAll(user);
    return categories.stream().filter(category -> category.id().equals(categoryId)).findFirst().orElseThrow().essential();
  }

  private PlannedItemResponse planned(String description, int amountCents, AccountResponse account, CategoryEntity category,
                                      PlannedFrequency frequency, LocalDate startsOn) {
    return plannedItemService.create(owner, new SavePlannedItemRequest(description, TransactionType.SAIDA, amountCents,
        account.id(), category.getId(), frequency, startsOn, null, null, true));
  }

  private void realize(PlannedItemResponse item, AccountResponse account, CategoryEntity category) {
    plannedItemService.realize(owner, item.id(), item.startsOn(), TIME_ZONE,
        expense(TransactionType.SAIDA, item.amountCents(), account, category, item.startsOn(), null));
  }

  private static SaveTransactionRequest expense(TransactionType type, int amountCents, AccountResponse account,
                                                CategoryEntity category, LocalDate day, Integer installments) {
    return new SaveTransactionRequest("Lançamento", type, amountCents, day.atTime(12, 0), TIME_ZONE, account.id(),
        category.getId(), installments);
  }

  private UserEntity user() {
    UserEntity user = new UserEntity();
    user.setName("Pessoa");
    user.setEmail("essencial-" + UUID.randomUUID() + "@example.com");
    user.setPassword("x");
    user.setCreatedAt(Instant.now());
    user.setUpdatedAt(Instant.now());
    return userRepository.save(user);
  }
}
