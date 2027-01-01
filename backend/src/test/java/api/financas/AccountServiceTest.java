package api.financas;

import api.financas.dtos.request.CreateAccountRequest;
import api.financas.entity.AccountEntity;
import api.financas.entity.UserEntity;
import api.financas.enums.AccountType;
import api.financas.dtos.request.UpdateAccountRequest;
import api.financas.persistence.AccountRepository;
import api.financas.persistence.PlannedItemRepository;
import api.financas.persistence.LedgerEntryRepository;
import api.financas.services.AccountService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AccountServiceTest {
  private static final LocalDate OPENED_ON = LocalDate.of(2026, 1, 15);

  @Mock
  private AccountRepository accountRepository;

  @Mock
  private LedgerEntryRepository ledgerEntryRepository;

  @Mock
  private PlannedItemRepository plannedItemRepository;

  @InjectMocks
  private AccountService accountService;

  @Test
  void createsBankAccountWithOpeningBalanceAndAuthenticatedOwner() {
    UserEntity owner = new UserEntity();
    owner.setId(UUID.randomUUID());
    CreateAccountRequest request = new CreateAccountRequest(
        "  Conta   corrente  ",
        AccountType.BANK,
        "  Banco Finno  ",
        125_075, OPENED_ON,
        null,
        null
    , null, null, null);
    when(accountRepository.saveAndFlush(any(AccountEntity.class)))
        .thenAnswer(invocation -> invocation.getArgument(0));

    var response = accountService.create(owner, request);

    ArgumentCaptor<AccountEntity> accountCaptor = ArgumentCaptor.forClass(AccountEntity.class);
    verify(accountRepository).saveAndFlush(accountCaptor.capture());
    AccountEntity savedAccount = accountCaptor.getValue();
    assertEquals(owner, savedAccount.getOwner());
    assertEquals("Conta corrente", savedAccount.getLabel());
    assertEquals(AccountType.BANK, savedAccount.getType());
    assertEquals("Banco Finno", savedAccount.getInstitutionName());
    assertEquals(125075, savedAccount.getBalance());
    assertEquals(125_075, savedAccount.getOpeningBalance());
    assertEquals(OPENED_ON, savedAccount.getOpenedOn());
    assertEquals(125_075, response.balanceCents());
    assertEquals(125_075, response.openingBalanceCents());
    assertEquals(OPENED_ON, response.openedOn());
  }

  @Test
  void rejectsFutureOrTooOldOpeningDates() {
    UserEntity owner = owner();
    LocalDate dayAfterTomorrowUtc = LocalDate.now(ZoneOffset.UTC).plusDays(2);

    assertThrows(ResponseStatusException.class, () -> accountService.create(owner, new CreateAccountRequest(
        "Nubank", AccountType.BANK, null, 0, dayAfterTomorrowUtc,
        null,
        null
    , null, null, null)));
    assertThrows(ResponseStatusException.class, () -> accountService.create(owner, new CreateAccountRequest(
        "Nubank", AccountType.BANK, null, 0, LocalDate.of(1969, 12, 31),
        null,
        null
    , null, null, null)));
    verify(accountRepository, never()).saveAndFlush(any());
  }

  @Test
  void acceptsTomorrowInUtcBecauseSomeTimeZonesAreAlreadyThere() {
    UserEntity owner = owner();
    when(accountRepository.saveAndFlush(any(AccountEntity.class)))
        .thenAnswer(invocation -> invocation.getArgument(0));

    var response = accountService.create(owner, new CreateAccountRequest(
        "Nubank", AccountType.BANK, null, 0, LocalDate.now(ZoneOffset.UTC).plusDays(1),
        null,
        null
    , null, null, null));

    assertEquals(LocalDate.now(ZoneOffset.UTC).plusDays(1), response.openedOn());
  }

  @Test
  void createsCashAccountWithoutBankAndAllowsNegativeBalance() {
    UserEntity owner = new UserEntity();
    owner.setId(UUID.randomUUID());
    CreateAccountRequest request = new CreateAccountRequest(
        "Carteira",
        AccountType.CASH,
        null,
        -1550, OPENED_ON,
        null,
        null
    , null, null, null);
    when(accountRepository.saveAndFlush(any(AccountEntity.class)))
        .thenAnswer(invocation -> invocation.getArgument(0));

    var response = accountService.create(owner, request);

    assertNull(response.institutionName());
    assertEquals(-1550, response.balanceCents());
  }

  @Test
  void createsBankAccountWithoutInstitutionWhenLeftBlank() {
    UserEntity owner = owner();
    when(accountRepository.existsWithLabelAndInstitution(owner.getId(), "Nubank", "")).thenReturn(false);
    when(accountRepository.saveAndFlush(any(AccountEntity.class)))
        .thenAnswer(invocation -> invocation.getArgument(0));

    var response = accountService.create(owner, new CreateAccountRequest(
        "Nubank",
        AccountType.BANK,
        " ",
        0, OPENED_ON,
        null,
        null
    , null, null, null));

    assertEquals(AccountType.BANK, response.type());
    assertNull(response.institutionName());
  }

  @Test
  void rejectsInstitutionForCashAccounts() {
    ResponseStatusException exception = assertThrows(
        ResponseStatusException.class,
        () -> accountService.create(owner(), new CreateAccountRequest(
            "Espécie",
            AccountType.CASH,
            "Nubank",
            0, OPENED_ON,
            null,
            null
        , null, null, null))
    );

    assertEquals(400, exception.getStatusCode().value());
    verify(accountRepository, never()).saveAndFlush(any());
  }

  @Test
  void rejectsSameLabelAtTheSameInstitutionWithConflict() {
    UserEntity owner = owner();
    when(accountRepository.existsWithLabelAndInstitution(owner.getId(), "Reserva", "Nubank")).thenReturn(true);

    ResponseStatusException exception = assertThrows(
        ResponseStatusException.class,
        () -> accountService.create(owner, new CreateAccountRequest(
            "  Reserva ",
            AccountType.BANK,
            "  Nubank ",
            0, OPENED_ON,
            null,
            null
        , null, null, null))
    );

    assertEquals(409, exception.getStatusCode().value());
    verify(accountRepository, never()).saveAndFlush(any());
  }

  @Test
  void turnsConcurrentDuplicateIntoConflict() {
    UserEntity owner = owner();
    when(accountRepository.existsWithLabelAndInstitution(owner.getId(), "Espécie", "")).thenReturn(false);
    when(accountRepository.saveAndFlush(any(AccountEntity.class)))
        .thenThrow(new DataIntegrityViolationException("uq_accounts_owner_label_institution"));

    ResponseStatusException exception = assertThrows(
        ResponseStatusException.class,
        () -> accountService.create(owner, new CreateAccountRequest(
            "Espécie",
            AccountType.CASH,
            null,
            0, OPENED_ON,
            null,
            null
        , null, null, null))
    );

    assertEquals(409, exception.getStatusCode().value());
  }

  @Test
  void rejectsLabelThatIsOnlySpaces() {
    ResponseStatusException exception = assertThrows(
        ResponseStatusException.class,
        () -> accountService.create(owner(), new CreateAccountRequest("   ", AccountType.CASH, null, 0, OPENED_ON, null, null, null, null, null))
    );

    assertEquals(400, exception.getStatusCode().value());
  }

  @Test
  void listsOnlyAccountsOwnedByAuthenticatedUser() {
    UserEntity owner = new UserEntity();
    owner.setId(UUID.randomUUID());
    when(accountRepository.findAllByOwner_IdOrderByCreatedAtAsc(owner.getId())).thenReturn(List.of());

    accountService.findAll(owner);

    verify(accountRepository).findAllByOwner_IdOrderByCreatedAtAsc(owner.getId());
  }

  @Test
  void updatesEditableFieldsAndShiftsTheBalanceByTheOpeningBalanceChange() {
    UserEntity owner = owner();
    // Abriu com 1.000,00 e hoje tem 1.250,00: os lançamentos somaram 250,00.
    AccountEntity account = existing(owner, AccountType.BANK, 100_000, 125_000);
    when(accountRepository.findOwnedByIdForUpdate(account.getId(), owner.getId())).thenReturn(Optional.of(account));
    when(accountRepository.saveAndFlush(account)).thenReturn(account);

    var response = accountService.update(owner, account.getId(), new UpdateAccountRequest(
        "  Reserva   de emergência ", " Banco Aurora ", 80_000, LocalDate.of(2025, 3, 1),
        null,
        null
    , null, null, null, null));

    assertEquals("Reserva de emergência", response.label());
    assertEquals("Banco Aurora", response.institutionName());
    assertEquals(80_000, response.openingBalanceCents());
    assertEquals(LocalDate.of(2025, 3, 1), response.openedOn());
    assertEquals(105_000, response.balanceCents(), "os 250,00 dos lançamentos continuam somados");
    assertEquals(AccountType.BANK, response.type());
    verify(accountRepository).existsWithLabelAndInstitutionExcept(
        owner.getId(), account.getId(), "Reserva de emergência", "Banco Aurora"
    );
  }

  @Test
  void rejectsADuplicatedNameFromAnotherAccountWhenEditing() {
    UserEntity owner = owner();
    AccountEntity account = existing(owner, AccountType.BANK, 0, 0);
    when(accountRepository.findOwnedByIdForUpdate(account.getId(), owner.getId())).thenReturn(Optional.of(account));
    when(accountRepository.existsWithLabelAndInstitutionExcept(owner.getId(), account.getId(), "Nubank", ""))
        .thenReturn(true);

    var exception = assertThrows(ResponseStatusException.class, () -> accountService.update(
        owner, account.getId(), new UpdateAccountRequest("Nubank", null, 0, OPENED_ON, null, null, null, null, null, null)
    ));

    assertEquals(409, exception.getStatusCode().value());
    verify(accountRepository, never()).saveAndFlush(any());
  }

  @Test
  void keepsCashAccountsWithoutInstitutionWhenEditing() {
    UserEntity owner = owner();
    AccountEntity account = existing(owner, AccountType.CASH, 0, 0);
    when(accountRepository.findOwnedByIdForUpdate(account.getId(), owner.getId())).thenReturn(Optional.of(account));

    assertThrows(ResponseStatusException.class, () -> accountService.update(
        owner, account.getId(), new UpdateAccountRequest("Carteira", "Banco", 0, OPENED_ON, null, null, null, null, null, null)
    ));
    assertThrows(ResponseStatusException.class, () -> accountService.update(
        owner, account.getId(), new UpdateAccountRequest("Carteira", null, 0, LocalDate.now(ZoneOffset.UTC).plusDays(2), null, null, null, null, null, null)
    ));
    verify(accountRepository, never()).saveAndFlush(any());
  }

  @Test
  void rejectsEditsThatWouldOverflowTheBalance() {
    UserEntity owner = owner();
    AccountEntity account = existing(owner, AccountType.BANK, 0, Integer.MAX_VALUE - 10);
    when(accountRepository.findOwnedByIdForUpdate(account.getId(), owner.getId())).thenReturn(Optional.of(account));

    assertThrows(ResponseStatusException.class, () -> accountService.update(
        owner, account.getId(), new UpdateAccountRequest("Conta", null, 100, OPENED_ON, null, null, null, null, null, null)
    ));
    verify(accountRepository, never()).saveAndFlush(any());
  }

  @Test
  void treatsAnotherUsersAccountAsMissing() {
    UserEntity owner = owner();
    UUID otherAccountId = UUID.randomUUID();
    when(accountRepository.findOwnedByIdForUpdate(otherAccountId, owner.getId())).thenReturn(Optional.empty());

    var onUpdate = assertThrows(ResponseStatusException.class, () -> accountService.update(
        owner, otherAccountId, new UpdateAccountRequest("Conta", null, 0, OPENED_ON, null, null, null, null, null, null)
    ));
    var onDelete = assertThrows(ResponseStatusException.class, () -> accountService.delete(owner, otherAccountId));

    assertEquals(404, onUpdate.getStatusCode().value());
    assertEquals(404, onDelete.getStatusCode().value());
  }

  @Test
  void deletesAnAccountWithZeroBalanceAndNoHistory() {
    UserEntity owner = owner();
    AccountEntity account = existing(owner, AccountType.CASH, 0, 0);
    when(accountRepository.findOwnedByIdForUpdate(account.getId(), owner.getId())).thenReturn(Optional.of(account));

    accountService.delete(owner, account.getId());

    verify(accountRepository).delete(account);
  }

  @Test
  void refusesToDeleteAnAccountWithBalance() {
    UserEntity owner = owner();
    AccountEntity account = existing(owner, AccountType.BANK, 0, -1);
    when(accountRepository.findOwnedByIdForUpdate(account.getId(), owner.getId())).thenReturn(Optional.of(account));

    var exception = assertThrows(ResponseStatusException.class, () -> accountService.delete(owner, account.getId()));

    assertEquals(409, exception.getStatusCode().value());
    verify(accountRepository, never()).delete(any());
  }

  @Test
  void refusesToDeleteAnAccountWithLedgerEntries() {
    UserEntity owner = owner();
    AccountEntity withEntries = existing(owner, AccountType.BANK, 0, 0);
    when(accountRepository.findOwnedByIdForUpdate(withEntries.getId(), owner.getId()))
        .thenReturn(Optional.of(withEntries));
    // Receitas, despesas e transferências deixam linhas no livro-razão (ADR 0020).
    when(ledgerEntryRepository.existsByAccount_Id(withEntries.getId())).thenReturn(true);

    var exception = assertThrows(ResponseStatusException.class, () -> accountService.delete(owner, withEntries.getId()));

    assertEquals(409, exception.getStatusCode().value());
    verify(accountRepository, never()).delete(any());
  }

  private static AccountEntity existing(UserEntity owner, AccountType type, int openingBalance, int balance) {
    AccountEntity account = new AccountEntity();
    account.setId(UUID.randomUUID());
    account.setOwner(owner);
    account.setLabel("Conta");
    account.setType(type);
    account.setOpeningBalance(openingBalance);
    account.setOpenedOn(OPENED_ON);
    account.setBalance(balance);
    return account;
  }

  private static UserEntity owner() {
    UserEntity owner = new UserEntity();
    owner.setId(UUID.randomUUID());
    return owner;
  }
}
