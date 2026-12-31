package api.financas;

import api.financas.dtos.request.MovementSearchRequest;
import api.financas.entity.AccountEntity;
import api.financas.entity.CategoryEntity;
import api.financas.entity.MovementEntity;
import api.financas.entity.UserEntity;
import api.financas.enums.AccountType;
import api.financas.enums.MovementKind;
import api.financas.enums.TransactionType;
import api.financas.persistence.MovementFilter;
import api.financas.persistence.MovementRepository;
import api.financas.persistence.MovementTotals;
import api.financas.services.MovementService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDate;
import java.time.ZoneId;
import java.time.YearMonth;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.Mockito.atLeastOnce;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class MovementServiceTest {
  private static final String TIME_ZONE = "America/Sao_Paulo";

  @Mock
  private MovementRepository movementRepository;

  @InjectMocks
  private MovementService movementService;

  @Test
  void mapsTransactionsAndTransfersAndPassesTheFilter() {
    UserEntity owner = owner();
    AccountEntity bank = account(owner, "Conta principal", AccountType.BANK);
    AccountEntity wallet = account(owner, "Carteira", AccountType.CASH);
    MovementEntity expense = movement(owner, MovementKind.SAIDA, 4_200, LocalDateTime.of(2026, 12, 20, 14, 35));
    expense.setDescription("Mercado");
    expense.setCategory(category("Alimentação"));
    expense.addEntry(wallet, -4_200);
    MovementEntity transfer = movement(owner, MovementKind.TRANSFERENCIA, 15_000, LocalDateTime.of(2026, 12, 19, 10, 30));
    transfer.addEntry(bank, -15_000);
    transfer.addEntry(wallet, 15_000);

    LocalDate from = LocalDate.of(2026, 12, 1);
    LocalDate to = LocalDate.of(2026, 12, 31);
    MovementFilter filter = new MovementFilter(
        owner.getId(), from.atStartOfDay(), to.plusDays(1).atStartOfDay(), null, List.of(wallet.getId()), null, "a b"
    , false);
    when(movementRepository.summarize(filter)).thenReturn(new MovementTotals(2, 0, 4_200, 15_000, 0));
    when(movementRepository.findPage(filter, 0, 50)).thenReturn(List.of(expense.firstEntry(), transfer.firstEntry()));

    var result = movementService.findPage(owner, new MovementSearchRequest(from, to, null, List.of(wallet.getId()), null, "  a   b ", null, null, false, TIME_ZONE));

    assertEquals(2, result.totalElements());
    assertEquals(1, result.totalPages());
    assertEquals(4_200, result.expenseCents());
    assertEquals(15_000, result.transfersCents());

    var first = result.items().get(0);
    assertEquals(MovementKind.SAIDA, first.type());
    assertEquals(wallet.getId(), first.accountId());
    assertEquals("Alimentação", first.categoryLabel());
    assertNull(first.sourceAccountId());
    assertEquals(LocalDateTime.of(2026, 12, 20, 14, 35), first.occurredAt());

    var second = result.items().get(1);
    assertEquals(MovementKind.TRANSFERENCIA, second.type());
    assertNull(second.accountId());
    assertNull(second.categoryId());
    assertEquals(bank.getId(), second.sourceAccountId());
    assertEquals("Carteira", second.targetAccountLabel());
    assertEquals(15_000, second.amountCents());
  }

  @Test
  void keepsTotalsButSkipsTheQueryForPagesPastTheEnd() {
    when(movementRepository.summarize(any())).thenReturn(new MovementTotals(3, 1, 2, 3, 0));

    var result = movementService.findPage(owner(), new MovementSearchRequest(null, null, null, null, null, null, 1, 3, false, TIME_ZONE));

    assertTrue(result.items().isEmpty());
    assertEquals(3, result.totalElements());
    verify(movementRepository, never()).findPage(any(), anyInt(), anyInt());
  }

  @Test
  void passesTheKindFilter() {
    when(movementRepository.summarize(any())).thenReturn(MovementTotals.EMPTY);

    movementService.findPage(owner(), new MovementSearchRequest(null, null, MovementKind.TRANSFERENCIA, null, null, null, null, null, false, TIME_ZONE));

    verify(movementRepository).summarize(argThat(filter -> filter.kind() == MovementKind.TRANSFERENCIA));
  }

  @Test
  void theListEndsWithTheCurrentMonthOfWhoAsks() {
    when(movementRepository.summarize(any())).thenReturn(MovementTotals.EMPTY);
    for (String timeZone : List.of("Pacific/Kiritimati", "Etc/GMT+12")) {
      movementService.findPage(owner(), new MovementSearchRequest(null, null, null, null, null, null, null, null, false, timeZone));
      LocalDateTime nextMonth = YearMonth.now(ZoneId.of(timeZone)).plusMonths(1).atDay(1).atStartOfDay();
      verify(movementRepository, atLeastOnce()).summarize(argThat(filter -> filter.toExclusive().equals(nextMonth)));
    }
  }

  @Test
  void rejectsInvalidParameters() {
    UserEntity owner = owner();
    assertThrows(ResponseStatusException.class, () -> movementService.findPage(owner,
        new MovementSearchRequest(LocalDate.of(2026, 12, 31), LocalDate.of(2026, 12, 1), null, null, null, null, null, null, false, TIME_ZONE)));
    assertThrows(ResponseStatusException.class, () -> movementService.findPage(owner,
        new MovementSearchRequest(null, null, null, null, null, null, -1, null, false, TIME_ZONE)));
    assertThrows(ResponseStatusException.class, () -> movementService.findPage(owner,
        new MovementSearchRequest(null, null, null, null, null, null, null, null, false, "-03:00")));
    assertThrows(ResponseStatusException.class, () -> movementService.findPage(owner,
        new MovementSearchRequest(null, null, null, null, null, null, null, 101, false, TIME_ZONE)));
    assertThrows(ResponseStatusException.class, () -> movementService.findPage(owner,
        new MovementSearchRequest(null, null, null, null, null, "x".repeat(201), null, null, false, TIME_ZONE)));
    verifyNoInteractions(movementRepository);
  }

  private static MovementEntity movement(UserEntity owner, MovementKind kind, int amount, LocalDateTime at) {
    MovementEntity movement = new MovementEntity();
    movement.setId(UUID.randomUUID());
    movement.setOwner(owner);
    movement.setKind(kind);
    movement.setAmount(amount);
    movement.setOccurredAt(at);
    movement.setTimeZone(TIME_ZONE);
    return movement;
  }

  private static CategoryEntity category(String label) {
    CategoryEntity category = new CategoryEntity();
    category.setId(UUID.randomUUID());
    category.setLabel(label);
    category.setAppliesTo(TransactionType.SAIDA);
    return category;
  }

  private static AccountEntity account(UserEntity owner, String label, AccountType type) {
    AccountEntity account = new AccountEntity();
    account.setId(UUID.randomUUID());
    account.setOwner(owner);
    account.setLabel(label);
    account.setType(type);
    return account;
  }

  private static UserEntity owner() {
    UserEntity owner = new UserEntity();
    owner.setId(UUID.randomUUID());
    return owner;
  }
}
