package api.financas;

import api.financas.dtos.response.BalanceHistoryResponse;
import api.financas.entity.AccountEntity;
import api.financas.entity.UserEntity;
import api.financas.enums.AccountType;
import api.financas.enums.MovementKind;
import api.financas.enums.WealthTreatment;
import api.financas.persistence.AccountRepository;
import api.financas.persistence.LedgerEntryRepository;
import api.financas.persistence.MovementRepository;
import api.financas.persistence.summary.AccountMonthTotal;
import api.financas.persistence.summary.SummaryProjections.AccountChangeTotal;
import api.financas.persistence.summary.SummaryProjections.CategoryTotal;
import api.financas.persistence.summary.SummaryProjections.KindTotal;
import api.financas.services.SummaryService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.time.ZoneId;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class SummaryServiceTest {
  private static final String TIME_ZONE = "America/Sao_Paulo";

  @Mock
  private AccountRepository accountRepository;

  @Mock
  private MovementRepository movementRepository;

  @Mock
  private LedgerEntryRepository ledgerEntryRepository;

  @InjectMocks
  private SummaryService summaryService;

  @Test
  void summarizesTheMonthThePreviousMonthCategoriesAndAccounts() {
    UserEntity owner = owner();
    AccountEntity bank = account(owner, "Conta principal", AccountType.BANK, 500_000);
    AccountEntity cash = account(owner, "Carteira", AccountType.CASH, 10_000);
    AccountEntity idle = account(owner, "Reserva", AccountType.BANK, 300_000);
    UUID food = UUID.randomUUID();
    LocalDateTime december = LocalDateTime.of(2026, 12, 1, 0, 0);
    LocalDateTime january = LocalDateTime.of(2027, 1, 1, 0, 0);
    LocalDateTime november = LocalDateTime.of(2026, 11, 1, 0, 0);

    when(accountRepository.findAllByOwner_IdOrderByCreatedAtAsc(owner.getId())).thenReturn(List.of(bank, cash, idle));
    when(movementRepository.sumRevenueAndExpense(owner.getId(), december, january)).thenReturn(List.of(
        new KindTotal(MovementKind.ENTRADA, 700_000L),
        new KindTotal(MovementKind.SAIDA, 250_000L)
    ));
    when(movementRepository.sumRevenueAndExpense(owner.getId(), november, december)).thenReturn(List.of(
        new KindTotal(MovementKind.SAIDA, 90_000L)
    ));
    when(movementRepository.sumByCategory(owner.getId(), MovementKind.SAIDA, december, january))
        .thenReturn(List.of(new CategoryTotal(food, "Alimentação", 250_000L)));
    // O banco teve +460.000 em lançamentos e enviou 20.000; a carteira teve -10.000 e recebeu 20.000.
    when(ledgerEntryRepository.sumChangesByAccount(owner.getId(), december, january)).thenReturn(List.of(
        new AccountChangeTotal(bank.getId(), 440_000L, 0L, 20_000L),
        new AccountChangeTotal(cash.getId(), 10_000L, 20_000L, 0L)
    ));

    var result = summaryService.monthly(owner, YearMonth.of(2026, 12));

    assertEquals("2026-12", result.month().month());
    assertEquals(700_000, result.month().revenueCents());
    assertEquals(250_000, result.month().expenseCents());
    assertEquals(450_000, result.month().resultCents());
    assertEquals("2026-11", result.previousMonth().month());
    assertEquals(0, result.previousMonth().revenueCents());
    assertEquals(-90_000, result.previousMonth().resultCents());
    assertEquals(1, result.expensesByCategory().size());
    assertEquals(food, result.expensesByCategory().getFirst().categoryId());
    assertEquals(250_000, result.expensesByCategory().getFirst().amountCents());

    assertEquals(3, result.accounts().size());
    var bankChange = result.accounts().get(0);
    assertEquals(440_000, bankChange.changeCents());
    assertEquals(20_000, bankChange.transfersOutCents());
    assertEquals(500_000, bankChange.balanceCents());
    var cashChange = result.accounts().get(1);
    assertEquals(10_000, cashChange.changeCents());
    assertEquals(20_000, cashChange.transfersInCents());
    var idleChange = result.accounts().get(2);
    assertEquals(0, idleChange.changeCents());
    assertEquals("Reserva", idleChange.label());
  }

  @Test
  void rejectsMissingOrOutOfRangeMonth() {
    assertThrows(ResponseStatusException.class, () -> summaryService.monthly(owner(), null));
    assertThrows(ResponseStatusException.class, () -> summaryService.monthly(owner(), YearMonth.of(1969, 12)));
    assertThrows(ResponseStatusException.class, () -> summaryService.monthly(owner(), YearMonth.of(9999, 1)));
    verifyNoInteractions(movementRepository, ledgerEntryRepository, accountRepository);
  }

  @Test
  void doesNotQueryBefore1970ForThePreviousMonthOfJanuary1970() {
    UserEntity owner = owner();
    when(accountRepository.findAllByOwner_IdOrderByCreatedAtAsc(owner.getId())).thenReturn(List.of());

    var result = summaryService.monthly(owner, YearMonth.of(1970, 1));

    assertEquals("1969-12", result.previousMonth().month());
    assertEquals(0, result.previousMonth().resultCents());
    verify(movementRepository, times(1)).sumRevenueAndExpense(any(), any(), any());
  }

  @Test
  void walksBackFromTheCurrentBalanceForAPastYear() {
    UserEntity owner = owner();
    int year = YearMonth.now(ZoneId.of(TIME_ZONE)).getYear() - 1;
    AccountEntity bank = account(owner, "Conta", AccountType.BANK, 100_000);
    when(accountRepository.findAllByOwner_IdOrderByCreatedAtAsc(owner.getId())).thenReturn(List.of(
        bank,
        account(owner, "Carteira", AccountType.CASH, 5_000)
    ));
    when(ledgerEntryRepository.sumByAccountAndMonthSince(owner.getId(), LocalDate.of(year, 1, 1).atStartOfDay()))
        .thenReturn(List.of(
            new AccountMonthTotal(bank.getId(), year, 3, 20_000L, 20_000L, 0L, 0L, 0L),
            new AccountMonthTotal(bank.getId(), year, 12, -5_000L, 0L, 5_000L, 0L, 0L),
            new AccountMonthTotal(bank.getId(), year + 1, 2, 30_000L, 30_000L, 0L, 0L, 0L)
        ));

    var result = summaryService.balanceHistory(owner, year, TIME_ZONE);

    assertEquals(year, result.year());
    assertEquals(12, result.points().size());
    // Saldo atual 105.000; depois de dezembro entraram 30.000, então dezembro fecha em 75.000.
    assertEquals(year + "-12", result.points().get(11).month());
    assertEquals(75_000, result.points().get(11).balanceCents());
    // Dezembro teve -5.000, então novembro fecha em 80.000, e assim até março.
    assertEquals(80_000, result.points().get(10).balanceCents());
    assertEquals(80_000, result.points().get(2).balanceCents());
    // Março teve +20.000: fevereiro e janeiro fecham em 60.000.
    assertEquals(60_000, result.points().get(1).balanceCents());
    assertEquals(year + "-01", result.points().get(0).month());
    assertEquals(60_000, result.points().get(0).balanceCents());
  }

  @Test
  void leavesOutTheOpeningBalanceBeforeTheAccountWasOpened() {
    UserEntity owner = owner();
    int year = YearMonth.now(ZoneId.of(TIME_ZONE)).getYear() - 1;
    // Conta aberta em 15 de junho com R$ 1.000, sem movimentações: saldo atual R$ 1.000.
    when(accountRepository.findAllByOwner_IdOrderByCreatedAtAsc(owner.getId())).thenReturn(List.of(
        account(owner, "Reserva", AccountType.BANK, 100_000, 100_000, LocalDate.of(year, 6, 15)),
        account(owner, "Carteira", AccountType.CASH, 2_000)
    ));
    when(ledgerEntryRepository.sumByAccountAndMonthSince(any(), any())).thenReturn(List.of());

    var result = summaryService.balanceHistory(owner, year, TIME_ZONE);

    assertEquals(2_000, result.points().get(4).balanceCents(), "maio, antes da abertura");
    assertEquals(102_000, result.points().get(5).balanceCents(), "junho, mês da abertura");
    assertEquals(102_000, result.points().get(11).balanceCents());
  }

  @Test
  void splitsTheBalanceIntoAvailableReserveAndInvested() {
    UserEntity owner = owner();
    int year = YearMonth.now(ZoneId.of(TIME_ZONE)).getYear() - 1;
    AccountEntity bank = account(owner, "Conta", AccountType.BANK, 60_000);
    AccountEntity reserve = account(owner, "CDB", AccountType.INVESTMENT, 40_000);
    reserve.setEmergencyReserve(true);
    AccountEntity liquid = account(owner, "Caixinha", AccountType.INVESTMENT, 5_000);
    liquid.setWealthTreatment(WealthTreatment.AVAILABLE);
    AccountEntity invested = account(owner, "Tesouro", AccountType.INVESTMENT, 30_000);
    invested.setWealthTreatment(WealthTreatment.NET_WORTH_ONLY);
    AccountEntity card = account(owner, "Cartão", AccountType.CREDIT_CARD, -10_000);
    when(accountRepository.findAllByOwner_IdOrderByCreatedAtAsc(owner.getId()))
        .thenReturn(List.of(bank, reserve, liquid, invested, card));
    // Em dezembro, 40.000 foram do banco para a reserva.
    when(ledgerEntryRepository.sumByAccountAndMonthSince(any(), any())).thenReturn(List.of(
        new AccountMonthTotal(bank.getId(), year, 12, -40_000L, 0L, 0L, 0L, 40_000L),
        new AccountMonthTotal(reserve.getId(), year, 12, 40_000L, 0L, 0L, 40_000L, 0L)
    ));

    var points = summaryService.balanceHistory(owner, year, TIME_ZONE).points();

    assertEquals(new BalanceHistoryResponse.Point(year + "-11", 125_000, 95_000, 0, 30_000, 0), points.get(10));
    assertEquals(new BalanceHistoryResponse.Point(year + "-12", 125_000, 55_000, 40_000, 30_000, 0), points.get(11),
        "guardar muda a divisão, não o patrimônio");
  }

  @Test
  void stopsAtTheCurrentMonthForTheCurrentYear() {
    UserEntity owner = owner();
    YearMonth current = YearMonth.now(ZoneId.of(TIME_ZONE));
    when(accountRepository.findAllByOwner_IdOrderByCreatedAtAsc(owner.getId()))
        .thenReturn(List.of(account(owner, "Conta", AccountType.BANK, 42_000)));
    when(ledgerEntryRepository.sumByAccountAndMonthSince(any(), any())).thenReturn(List.of());

    var result = summaryService.balanceHistory(owner, current.getYear(), TIME_ZONE);

    assertEquals(current.getMonthValue(), result.points().size());
    assertEquals(current.toString(), result.points().getLast().month());
    assertEquals(42_000, result.points().getLast().balanceCents());
  }

  @Test
  void returnsNoPointsForAFutureYear() {
    int nextYear = YearMonth.now(ZoneId.of(TIME_ZONE)).getYear() + 1;

    var result = summaryService.balanceHistory(owner(), nextYear, TIME_ZONE);

    assertTrue(result.points().isEmpty());
    verifyNoInteractions(ledgerEntryRepository, accountRepository);
  }

  @Test
  void rejectsInvalidHistoryParameters() {
    assertThrows(ResponseStatusException.class, () -> summaryService.balanceHistory(owner(), null, TIME_ZONE));
    assertThrows(ResponseStatusException.class, () -> summaryService.balanceHistory(owner(), 1969, TIME_ZONE));
    assertThrows(ResponseStatusException.class, () -> summaryService.balanceHistory(owner(), 2026, null));
    assertThrows(ResponseStatusException.class, () -> summaryService.balanceHistory(owner(), 2026, "-03:00"));
    verifyNoInteractions(ledgerEntryRepository, accountRepository);
  }

  @Test
  void walksBackEachAccountAndAddsUpToTheTotalHistory() {
    UserEntity owner = owner();
    int year = YearMonth.now(ZoneId.of(TIME_ZONE)).getYear() - 1;
    // Banco aberto em 15 de junho com 1.000: salário de 5.000 em julho, transferência de 2.000 para a
    // carteira em agosto e +3.000 em fevereiro do ano seguinte. Carteira: gasto de 500 em agosto.
    AccountEntity bank = account(owner, "Conta", AccountType.BANK, 700_000, 100_000, LocalDate.of(year, 6, 15));
    AccountEntity cash = account(owner, "Carteira", AccountType.CASH, 150_000);
    when(accountRepository.findAllByOwner_IdOrderByCreatedAtAsc(owner.getId())).thenReturn(List.of(bank, cash));
    when(ledgerEntryRepository.sumByAccountAndMonthSince(owner.getId(), LocalDate.of(year, 1, 1).atStartOfDay()))
        .thenReturn(List.of(
            new AccountMonthTotal(bank.getId(), year, 7, 500_000L, 500_000L, 0L, 0L, 0L),
            new AccountMonthTotal(bank.getId(), year, 8, -200_000L, 0L, 0L, 0L, 200_000L),
            new AccountMonthTotal(cash.getId(), year, 8, 150_000L, 0L, 50_000L, 200_000L, 0L),
            new AccountMonthTotal(bank.getId(), year + 1, 2, 300_000L, 300_000L, 0L, 0L, 0L)
        ));

    var result = summaryService.accountBalanceHistory(owner, year, TIME_ZONE);
    var total = summaryService.balanceHistory(owner, year, TIME_ZONE);

    var bankPoints = result.accounts().get(0).points();
    var cashPoints = result.accounts().get(1).points();
    assertEquals(12, bankPoints.size());
    assertEquals(400_000, bankPoints.get(11).balanceCents(), "dezembro: 7.000 de agora menos 3.000 de fevereiro");
    assertEquals(400_000, bankPoints.get(7).balanceCents(), "agosto");
    assertEquals(200_000, bankPoints.get(7).transfersOutCents());
    assertEquals(600_000, bankPoints.get(6).balanceCents(), "julho");
    assertEquals(500_000, bankPoints.get(6).revenueCents());
    assertEquals(100_000, bankPoints.get(5).balanceCents(), "junho, mês da abertura");
    assertEquals(0, bankPoints.get(4).balanceCents(), "maio, antes da abertura, sem o saldo inicial");
    assertEquals(150_000, cashPoints.get(7).balanceCents());
    assertEquals(50_000, cashPoints.get(7).expenseCents());
    assertEquals(200_000, cashPoints.get(7).transfersInCents());
    assertEquals(0, cashPoints.get(6).balanceCents());
    assertEquals(LocalDate.of(year, 6, 15), result.accounts().get(0).openedOn());
    for (int month = 0; month < 12; month++) {
      assertEquals(
          total.points().get(month).balanceCents(),
          bankPoints.get(month).balanceCents() + cashPoints.get(month).balanceCents(),
          "a soma das contas é o saldo total em " + total.points().get(month).month()
      );
    }
  }

  @Test
  void accountHistoryStopsAtTheCurrentMonthAndIsEmptyForAFutureYear() {
    UserEntity owner = owner();
    YearMonth current = YearMonth.now(ZoneId.of(TIME_ZONE));
    when(accountRepository.findAllByOwner_IdOrderByCreatedAtAsc(owner.getId()))
        .thenReturn(List.of(account(owner, "Conta", AccountType.BANK, 42_000)));
    when(ledgerEntryRepository.sumByAccountAndMonthSince(any(), any())).thenReturn(List.of());

    var result = summaryService.accountBalanceHistory(owner, current.getYear(), TIME_ZONE);

    assertEquals(current.getMonthValue(), result.accounts().getFirst().points().size());
    assertEquals(42_000, result.accounts().getFirst().points().getLast().balanceCents());
    assertTrue(summaryService.accountBalanceHistory(owner, current.getYear() + 1, TIME_ZONE).accounts().isEmpty());
    assertThrows(ResponseStatusException.class, () -> summaryService.accountBalanceHistory(owner, null, TIME_ZONE));
    assertThrows(ResponseStatusException.class, () -> summaryService.accountBalanceHistory(owner, 2026, "-03:00"));
  }

  private static UserEntity owner() {
    UserEntity owner = new UserEntity();
    owner.setId(UUID.randomUUID());
    return owner;
  }

  private static AccountEntity account(UserEntity owner, String label, AccountType type, int balance) {
    return account(owner, label, type, balance, 0, LocalDate.of(1970, 1, 1));
  }

  private static AccountEntity account(
      UserEntity owner,
      String label,
      AccountType type,
      int balance,
      int openingBalance,
      LocalDate openedOn
  ) {
    AccountEntity account = new AccountEntity();
    account.setOpeningBalance(openingBalance);
    account.setOpenedOn(openedOn);
    account.setId(UUID.randomUUID());
    account.setLabel(label);
    account.setType(type);
    account.setOwner(owner);
    account.setBalance(balance);
    return account;
  }
}
