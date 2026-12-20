package api.financas;

import api.financas.entity.AccountEntity;
import api.financas.entity.CategoryEntity;
import api.financas.entity.TransactionEntity;
import api.financas.entity.UserEntity;
import api.financas.enums.AccountType;
import api.financas.enums.TransactionType;
import api.financas.persistence.TransactionRepository;
import api.financas.services.TransactionService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class TransactionServiceTest {
  private static final ZoneId FINANCIAL_ZONE = ZoneId.of("America/Sao_Paulo");

  @Mock
  private TransactionRepository transactionRepository;

  @InjectMocks
  private TransactionService transactionService;

  @Test
  void returnsTransactionDetailsForOwnerAndInclusiveDateRange() {
    UserEntity owner = new UserEntity();
    UUID ownerId = UUID.randomUUID();
    owner.setId(ownerId);
    LocalDate from = LocalDate.of(2026, 12, 1);
    LocalDate to = LocalDate.of(2026, 12, 31);

    when(transactionRepository.findAllForOwnerAndPeriod(
        ownerId,
        from.atStartOfDay(FINANCIAL_ZONE).toInstant(),
        to.plusDays(1).atStartOfDay(FINANCIAL_ZONE).toInstant()
    )).thenReturn(List.of(transaction()));

    var result = transactionService.findAll(owner, from, to);

    assertEquals(1, result.size());
    assertEquals("Mercado", result.getFirst().description());
    assertEquals(TransactionType.SAIDA, result.getFirst().type());
    assertEquals(new BigDecimal("423.50"), result.getFirst().amount());
    assertEquals("Conta principal", result.getFirst().accountLabel());
    assertEquals("Alimentação", result.getFirst().categoryLabel());
    verify(transactionRepository).findAllForOwnerAndPeriod(
        ownerId,
        from.atStartOfDay(FINANCIAL_ZONE).toInstant(),
        to.plusDays(1).atStartOfDay(FINANCIAL_ZONE).toInstant()
    );
  }

  @Test
  void rejectsInvertedDateRange() {
    UserEntity owner = new UserEntity();

    assertThrows(
        ResponseStatusException.class,
        () -> transactionService.findAll(owner, LocalDate.of(2026, 12, 31), LocalDate.of(2026, 12, 1))
    );
    verifyNoInteractions(transactionRepository);
  }

  private static TransactionEntity transaction() {
    UserEntity owner = new UserEntity();
    owner.setId(UUID.randomUUID());

    AccountEntity account = new AccountEntity();
    account.setId(UUID.randomUUID());
    account.setLabel("Conta principal");
    account.setType(AccountType.BANK);
    account.setOwner(owner);

    CategoryEntity category = new CategoryEntity();
    category.setId(UUID.randomUUID());
    category.setLabel("Alimentação");

    TransactionEntity transaction = new TransactionEntity();
    transaction.setId(UUID.randomUUID());
    transaction.setDescription("Mercado");
    transaction.setType(TransactionType.SAIDA);
    transaction.setAmount(42350);
    transaction.setPaidAt(Instant.parse("2026-12-20T03:00:00Z"));
    transaction.setAccount(account);
    transaction.setCategory(category);
    return transaction;
  }
}
