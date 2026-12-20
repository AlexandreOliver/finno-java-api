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
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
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
        "  Conta corrente  ",
        AccountType.BANK,
        "  Banco Finno  ",
        new BigDecimal("1250.75")
    );
    when(accountRepository.save(any(AccountEntity.class)))
        .thenAnswer(invocation -> invocation.getArgument(0));

    var response = accountService.create(owner, request);

    ArgumentCaptor<AccountEntity> accountCaptor = ArgumentCaptor.forClass(AccountEntity.class);
    verify(accountRepository).save(accountCaptor.capture());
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
    when(accountRepository.save(any(AccountEntity.class)))
        .thenAnswer(invocation -> invocation.getArgument(0));

    var response = accountService.create(owner, request);

    assertNull(response.institutionName());
    assertEquals(new BigDecimal("-15.50"), response.balance());
  }

  @Test
  void requiresInstitutionForBankAccounts() {
    CreateAccountRequest request = new CreateAccountRequest(
        "Conta corrente",
        AccountType.BANK,
        " ",
        BigDecimal.ZERO
    );

    assertThrows(ResponseStatusException.class, () -> accountService.create(new UserEntity(), request));
  }

  @Test
  void listsOnlyAccountsOwnedByAuthenticatedUser() {
    UserEntity owner = new UserEntity();
    owner.setId(UUID.randomUUID());
    when(accountRepository.findAllByOwner_IdOrderByCreatedAtAsc(owner.getId())).thenReturn(List.of());

    accountService.findAll(owner);

    verify(accountRepository).findAllByOwner_IdOrderByCreatedAtAsc(owner.getId());
  }
}
