package api.financas;

import api.financas.entity.AccountEntity;
import api.financas.entity.CategoryEntity;
import api.financas.entity.TransactionEntity;
import api.financas.entity.UserEntity;
import api.financas.enums.AccountType;
import api.financas.persistence.AccountRepository;
import api.financas.persistence.CategoryRepository;
import api.financas.persistence.TransactionRepository;
import api.financas.persistence.UserRepository;
import api.financas.services.DemoDataInitializer;
import api.financas.services.RegistrationUseCase;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.boot.DefaultApplicationArguments;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class DemoDataInitializerTest {
  @Mock
  private RegistrationUseCase registrationUseCase;

  @Mock
  private UserRepository userRepository;

  @Mock
  private AccountRepository accountRepository;

  @Mock
  private CategoryRepository categoryRepository;

  @Mock
  private TransactionRepository transactionRepository;

  @InjectMocks
  private DemoDataInitializer initializer;

  @Test
  void leavesExistingDemoDataUntouched() {
    when(userRepository.existsByEmail(DemoDataInitializer.DEMO_EMAIL)).thenReturn(true);

    initializer.run(new DefaultApplicationArguments(new String[0]));

    verify(registrationUseCase, never()).execute(any());
    verify(userRepository, never()).findByEmail(anyString());
    verify(accountRepository, never()).save(any(AccountEntity.class));
    verify(categoryRepository, never()).findSystemByLabel(anyString());
    verify(transactionRepository, never()).saveAll(any());
  }

  @Test
  @SuppressWarnings("unchecked")
  void createsDemoTransactionsAndCalculatesAccountBalances() {
    UserEntity owner = new UserEntity();
    owner.setId(UUID.randomUUID());
    AccountEntity wallet = new AccountEntity();
    wallet.setType(AccountType.CASH);
    wallet.setBalance(0);
    wallet.setOwner(owner);

    when(userRepository.existsByEmail(DemoDataInitializer.DEMO_EMAIL)).thenReturn(false);
    when(userRepository.findByEmail(DemoDataInitializer.DEMO_EMAIL)).thenReturn(Optional.of(owner));
    when(accountRepository.findAllByOwner_IdOrderByCreatedAtAsc(owner.getId())).thenReturn(List.of(wallet));
    when(accountRepository.save(any(AccountEntity.class)))
        .thenAnswer(invocation -> invocation.getArgument(0));
    when(categoryRepository.findSystemByLabel(anyString()))
        .thenAnswer(invocation -> Optional.of(systemCategory(invocation.getArgument(0))));

    initializer.run(new DefaultApplicationArguments(new String[0]));

    ArgumentCaptor<List<TransactionEntity>> transactionsCaptor = ArgumentCaptor.forClass(List.class);
    verify(transactionRepository).saveAll(transactionsCaptor.capture());
    List<TransactionEntity> transactions = transactionsCaptor.getValue();
    assertEquals(18, transactions.size());
    assertEquals(80880, wallet.getBalance());

    ArgumentCaptor<AccountEntity> bankAccountCaptor = ArgumentCaptor.forClass(AccountEntity.class);
    verify(accountRepository).save(bankAccountCaptor.capture());
    AccountEntity bankAccount = bankAccountCaptor.getValue();
    assertEquals(774220, bankAccount.getBalance());
  }

  private static CategoryEntity systemCategory(String label) {
    CategoryEntity category = new CategoryEntity();
    category.setId(UUID.randomUUID());
    category.setLabel(label);
    return category;
  }
}
