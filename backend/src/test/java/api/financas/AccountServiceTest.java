package api.financas;

import api.financas.dtos.request.CreateAccountRequest;
import api.financas.entity.AccountEntity;
import api.financas.entity.UserEntity;
import api.financas.enums.AccountType;
import api.financas.persistence.AccountRepository;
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
        125_075, OPENED_ON
    );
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
        "Nubank", AccountType.BANK, null, 0, dayAfterTomorrowUtc
    )));
    assertThrows(ResponseStatusException.class, () -> accountService.create(owner, new CreateAccountRequest(
        "Nubank", AccountType.BANK, null, 0, LocalDate.of(1969, 12, 31)
    )));
    verify(accountRepository, never()).saveAndFlush(any());
  }

  @Test
  void acceptsTomorrowInUtcBecauseSomeTimeZonesAreAlreadyThere() {
    UserEntity owner = owner();
    when(accountRepository.saveAndFlush(any(AccountEntity.class)))
        .thenAnswer(invocation -> invocation.getArgument(0));

    var response = accountService.create(owner, new CreateAccountRequest(
        "Nubank", AccountType.BANK, null, 0, LocalDate.now(ZoneOffset.UTC).plusDays(1)
    ));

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
        -1550, OPENED_ON
    );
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
        0, OPENED_ON
    ));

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
            0, OPENED_ON
        ))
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
            0, OPENED_ON
        ))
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
            0, OPENED_ON
        ))
    );

    assertEquals(409, exception.getStatusCode().value());
  }

  @Test
  void rejectsLabelThatIsOnlySpaces() {
    ResponseStatusException exception = assertThrows(
        ResponseStatusException.class,
        () -> accountService.create(owner(), new CreateAccountRequest("   ", AccountType.CASH, null, 0, OPENED_ON))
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

  private static UserEntity owner() {
    UserEntity owner = new UserEntity();
    owner.setId(UUID.randomUUID());
    return owner;
  }
}
