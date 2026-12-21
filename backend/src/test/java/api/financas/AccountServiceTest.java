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

import java.math.BigDecimal;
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
        new BigDecimal("1250.75")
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
    assertEquals(new BigDecimal("1250.75"), response.balance());
  }

  @Test
  void createsCashAccountWithoutBankAndAllowsNegativeBalance() {
    UserEntity owner = new UserEntity();
    owner.setId(UUID.randomUUID());
    CreateAccountRequest request = new CreateAccountRequest(
        "Carteira",
        AccountType.CASH,
        null,
        new BigDecimal("-15.50")
    );
    when(accountRepository.saveAndFlush(any(AccountEntity.class)))
        .thenAnswer(invocation -> invocation.getArgument(0));

    var response = accountService.create(owner, request);

    assertNull(response.institutionName());
    assertEquals(new BigDecimal("-15.50"), response.balance());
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
        BigDecimal.ZERO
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
            BigDecimal.ZERO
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
            BigDecimal.ZERO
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
            BigDecimal.ZERO
        ))
    );

    assertEquals(409, exception.getStatusCode().value());
  }

  @Test
  void rejectsLabelThatIsOnlySpaces() {
    ResponseStatusException exception = assertThrows(
        ResponseStatusException.class,
        () -> accountService.create(owner(), new CreateAccountRequest("   ", AccountType.CASH, null, BigDecimal.ZERO))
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
