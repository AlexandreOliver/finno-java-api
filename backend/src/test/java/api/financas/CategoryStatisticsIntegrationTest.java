package api.financas;

import api.financas.dtos.request.CreateAccountRequest;
import api.financas.dtos.request.SaveTransactionRequest;
import api.financas.dtos.request.SaveTransferRequest;
import api.financas.dtos.response.AccountResponse;
import api.financas.dtos.response.CategoryStatisticsResponse;
import api.financas.entity.CategoryEntity;
import api.financas.entity.UserEntity;
import api.financas.enums.AccountType;
import api.financas.enums.TransactionType;
import api.financas.persistence.CategoryRepository;
import api.financas.persistence.UserRepository;
import api.financas.services.AccountService;
import api.financas.services.CategoryStatisticsService;
import api.financas.services.TransactionService;
import api.financas.services.TransferService;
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

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

/** Somas mês a mês por categoria para a tela de Categorias (ADR 0031), contra o Postgres. */
@SpringBootTest
@Transactional
class CategoryStatisticsIntegrationTest {
  private static final String TIME_ZONE = "America/Sao_Paulo";

  @Autowired private UserRepository userRepository;
  @Autowired private CategoryRepository categoryRepository;
  @Autowired private AccountService accountService;
  @Autowired private TransactionService transactionService;
  @Autowired private TransferService transferService;
  @Autowired private CategoryStatisticsService service;

  /** Um ano inteiro no passado, para nenhum lançamento cair no futuro. */
  private final int year = YearMonth.now(ZoneId.of(TIME_ZONE)).getYear() - 1;
  private UserEntity owner;
  private AccountResponse bank;
  private AccountResponse card;
  private CategoryEntity food;
  private CategoryEntity health;
  private CategoryEntity salary;

  @BeforeEach
  void seed() {
    owner = new UserEntity();
    owner.setName("Categorias");
    owner.setEmail("categorias-" + System.nanoTime() + "@example.com");
    owner.setPassword("x");
    owner.setCreatedAt(Instant.now());
    owner.setUpdatedAt(Instant.now());
    owner = userRepository.save(owner);
    LocalDate openedOn = LocalDate.of(year - 1, 6, 1);
    bank = accountService.create(owner, new CreateAccountRequest("Conta", AccountType.BANK, null, 0, openedOn, null, null, null, null, null));
    card = accountService.create(owner, new CreateAccountRequest("Cartão", AccountType.CREDIT_CARD, null, 0, openedOn, 6, 13, null, null, null));
    food = categoryRepository.findSystemByLabel("Alimentação").orElseThrow();
    health = categoryRepository.findSystemByLabel("Saúde").orElseThrow();
    salary = categoryRepository.findSystemByLabel("Salário").orElseThrow();
  }

  @Test
  void sumsEachCategoryByMonthWithEachInstallmentInItsMonth() {
    record(TransactionType.SAIDA, food, 10_000, bank, LocalDate.of(year - 1, 7, 10), null);
    record(TransactionType.SAIDA, food, 20_000, bank, LocalDate.of(year, 3, 5), null);
    record(TransactionType.SAIDA, food, 5_000, bank, LocalDate.of(year, 3, 20), null);
    // 3 parcelas de 10.000 a partir de novembro: novembro e dezembro no ano, janeiro fica fora.
    record(TransactionType.SAIDA, health, 30_000, card, LocalDate.of(year, 11, 15), 3);
    record(TransactionType.ENTRADA, salary, 400_000, bank, LocalDate.of(year, 3, 1), null);
    // Transferências não são receita nem despesa.
    transferService.create(owner, new SaveTransferRequest(bank.id(), card.id(), 7_000,
        LocalDate.of(year, 3, 25).atTime(12, 0), TIME_ZONE, "Fatura", null));

    CategoryStatisticsResponse expenses = service.byCategory(owner, year, TransactionType.SAIDA, TIME_ZONE);
    assertEquals(year, expenses.year());
    assertEquals(year - 1 + "-06", expenses.firstMonth());
    assertEquals(List.of("Alimentação", "Saúde"),
        expenses.categories().stream().map(CategoryStatisticsResponse.Item::categoryLabel).toList(),
        "da maior soma no ano para a menor");

    List<Long> foodMonths = expenses.categories().get(0).months();
    assertEquals(24, foodMonths.size());
    assertEquals(10_000L, foodMonths.get(6), "julho do ano anterior");
    assertEquals(25_000L, foodMonths.get(12 + 2), "março, as duas compras");
    List<Long> healthMonths = expenses.categories().get(1).months();
    assertEquals(10_000L, healthMonths.get(12 + 10));
    assertEquals(10_000L, healthMonths.get(12 + 11));
    assertEquals(20_000L, healthMonths.stream().mapToLong(Long::longValue).sum());

    CategoryStatisticsResponse revenues = service.byCategory(owner, year, TransactionType.ENTRADA, TIME_ZONE);
    assertEquals(1, revenues.categories().size());
    assertEquals(400_000L, revenues.categories().get(0).months().get(12 + 2));
  }

  @Test
  void rejectsYearsOutOfRangeAndInvalidTimeZones() {
    assertEquals(HttpStatus.BAD_REQUEST,
        assertThrows(ResponseStatusException.class, () -> service.byCategory(owner, 1999, null, TIME_ZONE)).getStatusCode());
    assertEquals(HttpStatus.BAD_REQUEST,
        assertThrows(ResponseStatusException.class, () -> service.byCategory(owner, year, null, "-03:00")).getStatusCode());
  }

  private void record(TransactionType type, CategoryEntity category, int amountCents, AccountResponse account,
      LocalDate day, Integer installments) {
    transactionService.create(owner, new SaveTransactionRequest("Lançamento", type, amountCents, day.atTime(12, 0),
        TIME_ZONE, account.id(), category.getId(), installments));
  }
}
