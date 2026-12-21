package api.financas;

import api.financas.entity.AccountEntity;
import api.financas.entity.UserEntity;
import api.financas.enums.AccountType;
import api.financas.enums.TransactionType;
import api.financas.persistence.AccountRepository;
import api.financas.persistence.TransactionRepository;
import api.financas.persistence.TransferRepository;
import api.financas.persistence.summary.SummaryProjections.AccountTotal;
import api.financas.persistence.summary.SummaryProjections.CategoryTotal;
import api.financas.persistence.summary.SummaryProjections.MonthNet;
import api.financas.persistence.summary.SummaryProjections.TypeTotal;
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
  private TransactionRepository transactionRepository;

  @Mock
  private TransferRepository transferRepository;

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
    when(transactionRepository.sumByType(owner.getId(), december, january)).thenReturn(List.of(
        new TypeTotal(TransactionType.ENTRADA, 700_000L),
        new TypeTotal(TransactionType.SAIDA, 250_000L)
    ));
    when(transactionRepository.sumByType(owner.getId(), november, december)).thenReturn(List.of(
        new TypeTotal(TransactionType.SAIDA, 90_000L)
    ));
    when(transactionRepository.sumByCategory(owner.getId(), TransactionType.SAIDA, december, january))
        .thenReturn(List.of(new CategoryTotal(food, "Alimentação", 250_000L)));
    when(transactionRepository.sumNetByAccount(owner.getId(), december, january)).thenReturn(List.of(
        new AccountTotal(bank.getId(), 460_000L),
        new AccountTotal(cash.getId(), -10_000L)
    ));
    when(transferRepository.sumIncomingByAccount(owner.getId(), december, january))
        .thenReturn(List.of(new AccountTotal(cash.getId(), 20_000L)));
    when(transferRepository.sumOutgoingByAccount(owner.getId(), december, january))
        .thenReturn(List.of(new AccountTotal(bank.getId(), 20_000L)));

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
    verifyNoInteractions(transactionRepository, transferRepository, accountRepository);
  }

  @Test
  void doesNotQueryBefore1970ForThePreviousMonthOfJanuary1970() {
    UserEntity owner = owner();
    when(accountRepository.findAllByOwner_IdOrderByCreatedAtAsc(owner.getId())).thenReturn(List.of());

    var result = summaryService.monthly(owner, YearMonth.of(1970, 1));

    assertEquals("1969-12", result.previousMonth().month());
    assertEquals(0, result.previousMonth().resultCents());
    verify(transactionRepository, times(1)).sumByType(any(), any(), any());
  }

  @Test
  void walksBackFromTheCurrentBalanceForAPastYear() {
    UserEntity owner = owner();
    int year = YearMonth.now(ZoneId.of(TIME_ZONE)).getYear() - 1;
    when(accountRepository.findAllByOwner_IdOrderByCreatedAtAsc(owner.getId())).thenReturn(List.of(
        account(owner, "Conta", AccountType.BANK, 100_000),
        account(owner, "Carteira", AccountType.CASH, 5_000)
    ));
    when(transactionRepository.sumNetByMonthSince(owner.getId(), LocalDate.of(year, 1, 1).atStartOfDay()))
        .thenReturn(List.of(
            new MonthNet(year, 3, 20_000L),
            new MonthNet(year, 12, -5_000L),
            new MonthNet(year + 1, 2, 30_000L)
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
    when(transactionRepository.sumNetByMonthSince(any(), any())).thenReturn(List.of());

    var result = summaryService.balanceHistory(owner, year, TIME_ZONE);

    assertEquals(2_000, result.points().get(4).balanceCents(), "maio, antes da abertura");
    assertEquals(102_000, result.points().get(5).balanceCents(), "junho, mês da abertura");
    assertEquals(102_000, result.points().get(11).balanceCents());
  }

  @Test
  void stopsAtTheCurrentMonthForTheCurrentYear() {
    UserEntity owner = owner();
    YearMonth current = YearMonth.now(ZoneId.of(TIME_ZONE));
    when(accountRepository.findAllByOwner_IdOrderByCreatedAtAsc(owner.getId()))
        .thenReturn(List.of(account(owner, "Conta", AccountType.BANK, 42_000)));
    when(transactionRepository.sumNetByMonthSince(any(), any())).thenReturn(List.of());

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
    verifyNoInteractions(transactionRepository, accountRepository);
  }

  @Test
  void rejectsInvalidHistoryParameters() {
    assertThrows(ResponseStatusException.class, () -> summaryService.balanceHistory(owner(), null, TIME_ZONE));
    assertThrows(ResponseStatusException.class, () -> summaryService.balanceHistory(owner(), 1969, TIME_ZONE));
    assertThrows(ResponseStatusException.class, () -> summaryService.balanceHistory(owner(), 2026, null));
    assertThrows(ResponseStatusException.class, () -> summaryService.balanceHistory(owner(), 2026, "-03:00"));
    verifyNoInteractions(transactionRepository, accountRepository);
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
