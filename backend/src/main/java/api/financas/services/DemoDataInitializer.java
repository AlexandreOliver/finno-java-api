package api.financas.services;

import api.financas.dtos.UserCreateDTO;
import api.financas.entity.AccountEntity;
import api.financas.entity.CategoryEntity;
import api.financas.entity.CriterionEntity;
import api.financas.entity.MovementEntity;
import api.financas.entity.UserEntity;
import api.financas.enums.AccountType;
import api.financas.enums.CriterionKind;
import api.financas.enums.MovementKind;
import api.financas.enums.TransactionType;
import api.financas.persistence.AccountRepository;
import api.financas.persistence.CategoryRepository;
import api.financas.persistence.CriterionRepository;
import api.financas.persistence.MovementRepository;
import api.financas.persistence.UserRepository;
import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Component
@Profile("demo")
@RequiredArgsConstructor
public class DemoDataInitializer implements ApplicationRunner {
  public static final String DEMO_EMAIL = "demo@finno.local";
  public static final String DEMO_PASSWORD = "FinnoDemo123!";

  private static final Logger logger = LoggerFactory.getLogger(DemoDataInitializer.class);
  /** Os dados de demonstração são de uma pessoa no Brasil (ADR 0011: cada lançamento guarda seu fuso). */
  private static final ZoneId DEMO_ZONE = ZoneId.of("America/Sao_Paulo");

  private final RegistrationUseCase registrationUseCase;
  private final UserRepository userRepository;
  private final AccountRepository accountRepository;
  private final CategoryRepository categoryRepository;
  private final MovementRepository movementRepository;
  private final CriterionRepository criterionRepository;

  @Override
  @Transactional
  public void run(ApplicationArguments args) {
    if (userRepository.existsByEmail(DEMO_EMAIL)) {
      logger.info("Demo user already exists; demo data was not modified.");
      return;
    }

    registrationUseCase.execute(new UserCreateDTO("Finno Demo", DEMO_EMAIL, DEMO_PASSWORD));
    UserEntity owner = userRepository.findByEmail(DEMO_EMAIL)
        .orElseThrow(() -> new IllegalStateException("Demo user was not persisted."));

    List<AccountEntity> accounts = accountRepository.findAllByOwner_IdOrderByCreatedAtAsc(owner.getId());
    AccountEntity wallet = accounts.stream()
        .filter(account -> account.getType() == AccountType.CASH)
        .findFirst()
        .orElseThrow(() -> new IllegalStateException("Demo user's default wallet was not created."));
    wallet.setLabel("Carteira");

    Instant now = Instant.now();
    AccountEntity bankAccount = new AccountEntity();
    bankAccount.setLabel("Conta principal");
    bankAccount.setType(AccountType.BANK);
    bankAccount.setInstitutionName("Banco Aurora");
    bankAccount.setOwner(owner);
    bankAccount.setBalance(0);
    bankAccount.setOpeningBalance(0);
    bankAccount.setOpenedOn(LocalDate.now(DEMO_ZONE));
    bankAccount.setCreatedAt(now);
    bankAccount.setUpdatedAt(now);
    accountRepository.save(bankAccount);

    Map<String, CategoryEntity> categories = categories();
    List<DemoTransaction> demoTransactions = transactions(wallet, bankAccount, categories);
    // As duas contas abrem com saldo zero no dia do lançamento mais antigo (ADR 0014).
    LocalDate openedOn = demoTransactions.stream()
        .map(demoTransaction -> paidAt(demoTransaction.daysAgo()).toLocalDate())
        .min(LocalDate::compareTo)
        .orElseGet(() -> LocalDate.now(DEMO_ZONE));
    wallet.setOpenedOn(openedOn);
    bankAccount.setOpenedOn(openedOn);
    List<MovementEntity> transactions = new ArrayList<>();
    Map<AccountEntity, Integer> balances = new HashMap<>();

    // Cada receita ou despesa é um cabeçalho com uma linha na conta (ADR 0020).
    for (DemoTransaction demoTransaction : demoTransactions) {
      int signedAmount = demoTransaction.type() == TransactionType.ENTRADA
          ? demoTransaction.amountInCents()
          : -demoTransaction.amountInCents();
      MovementEntity transaction = new MovementEntity();
      transaction.setOwner(owner);
      transaction.setKind(MovementKind.of(demoTransaction.type()));
      transaction.setDescription(demoTransaction.description());
      transaction.setAmount(demoTransaction.amountInCents());
      transaction.setOccurredAt(paidAt(demoTransaction.daysAgo()));
      transaction.setTimeZone(DEMO_ZONE.getId());
      transaction.setCreatedAt(now);
      transaction.setCategory(demoTransaction.category());
      transaction.addEntry(demoTransaction.account(), signedAmount);
      transactions.add(transaction);
      balances.merge(demoTransaction.account(), signedAmount, Integer::sum);
    }

    movementRepository.saveAll(transactions);
    balances.forEach((account, balance) -> account.setBalance(balance));
    accountRepository.saveAll(balances.keySet());
    seedCriteria(owner, now);
    logger.info("Seeded demo user, accounts, and {} transactions.", transactions.size());
  }

  /** Usa as categorias do sistema criadas pela migração V8 (ADR 0008). */
  /** Critérios de exemplo da análise financeira (ADR 0028). */
  private void seedCriteria(UserEntity owner, Instant now) {
    record Seed(CriterionKind kind, boolean required, Long amountCents, Integer percent, Integer months) { }
    List<Seed> seeds = List.of(
        new Seed(CriterionKind.MIN_SURPLUS, true, 0L, null, null),
        new Seed(CriterionKind.MIN_RESERVE, false, null, null, 3),
        new Seed(CriterionKind.MIN_SAVINGS_RATE, false, null, 10, null),
        new Seed(CriterionKind.MAX_INSTALLMENT_LOAD, true, null, 30, null),
        new Seed(CriterionKind.CATEGORY_GOALS, false, null, null, null),
        new Seed(CriterionKind.TOTAL_SPENDING_GOALS, true, null, null, null)
    );
    for (int index = 0; index < seeds.size(); index++) {
      Seed seed = seeds.get(index);
      CriterionEntity criterion = new CriterionEntity();
      criterion.setOwner(owner);
      criterion.setKind(seed.kind());
      criterion.setRequired(seed.required());
      criterion.setAmountCents(seed.amountCents());
      criterion.setPercent(seed.percent());
      criterion.setMonths(seed.months());
      criterion.setCreatedAt(now.plusMillis(index));
      criterion.setUpdatedAt(now);
      criterionRepository.save(criterion);
    }
  }

  private Map<String, CategoryEntity> categories() {
    Map<String, CategoryEntity> categories = new HashMap<>();
    for (String label : List.of("Salário", "Moradia", "Alimentação", "Contas", "Renda extra", "Lazer")) {
      categories.put(label, categoryRepository.findSystemByLabel(label)
          .orElseThrow(() -> new IllegalStateException("System category not found: " + label)));
    }
    return categories;
  }

  private static List<DemoTransaction> transactions(
      AccountEntity wallet,
      AccountEntity bankAccount,
      Map<String, CategoryEntity> categories
  ) {
    int currentMonthRecent = Math.min(2, LocalDate.now(DEMO_ZONE).getDayOfMonth() - 1);
    int currentMonthYesterday = Math.min(1, LocalDate.now(DEMO_ZONE).getDayOfMonth() - 1);

    return List.of(
        entry("Salário", "Salário", bankAccount, categories, 480000, currentMonthRecent),
        expense("Aluguel", "Moradia", bankAccount, categories, 165000, currentMonthYesterday),
        expense("Mercado", "Alimentação", bankAccount, categories, 42350, currentMonthRecent),
        expense("Conta de energia", "Contas", bankAccount, categories, 13780, currentMonthYesterday),
        entry("Salário", "Salário", bankAccount, categories, 480000, 32),
        expense("Aluguel", "Moradia", bankAccount, categories, 165000, 33),
        expense("Compras do mês", "Alimentação", bankAccount, categories, 51720, 38),
        expense("Internet", "Contas", bankAccount, categories, 8990, 40),
        entry("Salário", "Salário", bankAccount, categories, 480000, 63),
        expense("Aluguel", "Moradia", bankAccount, categories, 165000, 64),
        expense("Mercado", "Alimentação", bankAccount, categories, 46820, 69),
        expense("Conta de água", "Contas", bankAccount, categories, 7120, 71),
        entry("Serviço avulso", "Renda extra", wallet, categories, 65000, currentMonthYesterday),
        expense("Feira", "Alimentação", wallet, categories, 3280, currentMonthRecent),
        expense("Café", "Lazer", wallet, categories, 2190, currentMonthYesterday),
        entry("Venda de item usado", "Renda extra", wallet, categories, 28000, 25),
        expense("Almoço", "Alimentação", wallet, categories, 2450, 23),
        expense("Cinema", "Lazer", wallet, categories, 4200, 27)
    );
  }

  private static DemoTransaction entry(
      String description,
      String category,
      AccountEntity account,
      Map<String, CategoryEntity> categories,
      int amountInCents,
      int daysAgo
  ) {
    return new DemoTransaction(description, TransactionType.ENTRADA, categories.get(category), account, amountInCents, daysAgo);
  }

  private static DemoTransaction expense(
      String description,
      String category,
      AccountEntity account,
      Map<String, CategoryEntity> categories,
      int amountInCents,
      int daysAgo
  ) {
    return new DemoTransaction(description, TransactionType.SAIDA, categories.get(category), account, amountInCents, daysAgo);
  }

  /** 9h30 do dia, ou agora se esse horário de hoje ainda não chegou. */
  private static LocalDateTime paidAt(int daysAgo) {
    LocalDateTime now = LocalDateTime.now(DEMO_ZONE).truncatedTo(ChronoUnit.MINUTES);
    LocalDateTime candidate = now.toLocalDate().minusDays(daysAgo).atTime(9, 30);
    return candidate.isAfter(now) ? now : candidate;
  }

  private record DemoTransaction(
      String description,
      TransactionType type,
      CategoryEntity category,
      AccountEntity account,
      int amountInCents,
      int daysAgo
  ) { }
}
