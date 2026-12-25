package api.financas;

import api.financas.entity.AccountEntity;
import api.financas.entity.CategoryEntity;
import api.financas.entity.MovementEntity;
import api.financas.entity.UserEntity;
import api.financas.enums.AccountType;
import api.financas.persistence.AccountRepository;
import api.financas.persistence.CategoryRepository;
import api.financas.persistence.MovementRepository;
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
  private MovementRepository movementRepository;

  @Mock
  private api.financas.persistence.CriterionRepository criterionRepository;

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
    verify(movementRepository, never()).saveAll(any());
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

    ArgumentCaptor<List<MovementEntity>> transactionsCaptor = ArgumentCaptor.forClass(List.class);
    verify(movementRepository).saveAll(transactionsCaptor.capture());
    List<MovementEntity> transactions = transactionsCaptor.getValue();
    assertEquals(18, transactions.size());
    assertEquals(80880, wallet.getBalance());
    // Cada receita ou despesa tem uma linha, e o saldo de cada conta é a soma das suas linhas (ADR 0020).
    transactions.forEach(transaction -> {
      assertEquals(owner, transaction.getOwner());
      assertEquals(1, transaction.getEntries().size());
      assertEquals(transaction.getOccurredAt(), transaction.firstEntry().getOccurredAt());
    });
    assertEquals(80880, sumOfEntries(transactions, wallet));

    ArgumentCaptor<AccountEntity> bankAccountCaptor = ArgumentCaptor.forClass(AccountEntity.class);
    verify(accountRepository).save(bankAccountCaptor.capture());
    AccountEntity bankAccount = bankAccountCaptor.getValue();
    assertEquals(774220, bankAccount.getBalance());
    assertEquals(774220, sumOfEntries(transactions, bankAccount));
  }

  private static int sumOfEntries(List<MovementEntity> movements, AccountEntity account) {
    return movements.stream()
        .flatMap(movement -> movement.getEntries().stream())
        .filter(entry -> entry.getAccount() == account)
        .mapToInt(entry -> entry.getAmount())
        .sum();
  }

  private static CategoryEntity systemCategory(String label) {
    CategoryEntity category = new CategoryEntity();
    category.setId(UUID.randomUUID());
    category.setLabel(label);
    return category;
  }
}
