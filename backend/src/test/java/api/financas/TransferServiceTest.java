package api.financas;

import api.financas.dtos.request.SaveTransferRequest;
import api.financas.entity.AccountEntity;
import api.financas.entity.MovementEntity;
import api.financas.entity.UserEntity;
import api.financas.enums.AccountType;
import api.financas.enums.MovementKind;
import api.financas.persistence.AccountRepository;
import api.financas.persistence.CategoryRepository;
import api.financas.persistence.MovementRepository;
import api.financas.services.TransferService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class TransferServiceTest {
  private static final String TIME_ZONE = "America/Sao_Paulo";
  private static final ZoneId ZONE = ZoneId.of(TIME_ZONE);
  private static final List<MovementKind> TRANSFER_KIND = List.of(MovementKind.TRANSFERENCIA);

  @Mock
  private MovementRepository movementRepository;

  @Mock
  private AccountRepository accountRepository;

  @Mock
  private CategoryRepository categoryRepository;

  @InjectMocks
  private TransferService transferService;

  @Test
  void movesMoneyFromCashToBankWithoutChangingTheTotal() {
    UserEntity owner = owner();
    AccountEntity wallet = account(owner, AccountType.CASH, 30_000);
    AccountEntity bank = account(owner, AccountType.BANK, 100_000);
    stubOwned(owner, wallet, bank);
    when(movementRepository.save(any(MovementEntity.class))).thenAnswer(invocation -> invocation.getArgument(0));
    int totalBefore = wallet.getBalance() + bank.getBalance();

    var response = transferService.create(owner, request(wallet.getId(), bank.getId(), 12_050, " Depósito "));

    assertEquals(17_950, wallet.getBalance());
    assertEquals(112_050, bank.getBalance());
    assertEquals(totalBefore, wallet.getBalance() + bank.getBalance());
    assertEquals(12_050, response.amountCents());
    assertEquals("Depósito", response.description());
    assertEquals(AccountType.CASH, response.sourceAccountType());
    assertEquals(AccountType.BANK, response.targetAccountType());
    verify(accountRepository).saveAll(any());
  }

  @Test
  void recordsTwoLedgerEntriesThatAddUpToZero() {
    UserEntity owner = owner();
    AccountEntity wallet = account(owner, AccountType.CASH, 30_000);
    AccountEntity bank = account(owner, AccountType.BANK, 100_000);
    stubOwned(owner, wallet, bank);
    when(movementRepository.save(any(MovementEntity.class))).thenAnswer(invocation -> invocation.getArgument(0));

    transferService.create(owner, request(wallet.getId(), bank.getId(), 12_050, null));

    var captor = org.mockito.ArgumentCaptor.forClass(MovementEntity.class);
    verify(movementRepository).save(captor.capture());
    MovementEntity transfer = captor.getValue();
    assertEquals(MovementKind.TRANSFERENCIA, transfer.getKind());
    assertEquals(owner, transfer.getOwner());
    assertNull(transfer.getCategory());
    assertEquals(2, transfer.getEntries().size());
    assertEquals(wallet, transfer.getEntries().get(0).getAccount());
    assertEquals(-12_050, transfer.getEntries().get(0).getAmount());
    assertEquals(bank, transfer.getEntries().get(1).getAccount());
    assertEquals(12_050, transfer.getEntries().get(1).getAmount());
    transfer.getEntries().forEach(entry -> assertEquals(transfer.getOccurredAt(), entry.getOccurredAt()));
  }

  @Test
  void allowsTheSourceBalanceToBecomeNegative() {
    UserEntity owner = owner();
    AccountEntity bank = account(owner, AccountType.BANK, 1_000);
    AccountEntity wallet = account(owner, AccountType.CASH, 0);
    stubOwned(owner, bank, wallet);
    when(movementRepository.save(any(MovementEntity.class))).thenAnswer(invocation -> invocation.getArgument(0));

    var response = transferService.create(owner, request(bank.getId(), wallet.getId(), 5_000, "  "));

    assertEquals(-4_000, bank.getBalance());
    assertEquals(5_000, wallet.getBalance());
    assertNull(response.description());
  }

  @Test
  void rejectsTransfersToTheSameAccount() {
    UserEntity owner = owner();
    UUID accountId = UUID.randomUUID();

    ResponseStatusException exception = assertThrows(
        ResponseStatusException.class,
        () -> transferService.create(owner, request(accountId, accountId, 1_000, null))
    );

    assertEquals(400, exception.getStatusCode().value());
    verifyNoInteractions(accountRepository, movementRepository);
  }

  @Test
  void rejectsFutureDates() {
    UserEntity owner = owner();
    SaveTransferRequest request = new SaveTransferRequest(
        UUID.randomUUID(),
        UUID.randomUUID(),
        1000,
        LocalDateTime.now(ZONE).plusDays(1),
        TIME_ZONE,
        null, null
    );

    ResponseStatusException exception = assertThrows(
        ResponseStatusException.class,
        () -> transferService.create(owner, request)
    );

    assertEquals(400, exception.getStatusCode().value());
    verifyNoInteractions(accountRepository, movementRepository);
  }

  @Test
  void treatsAnotherUsersAccountAsMissing() {
    UserEntity owner = owner();
    AccountEntity wallet = account(owner, AccountType.CASH, 10_000);
    UUID foreignAccountId = UUID.randomUUID();
    // As contas são travadas em ordem de id; a busca da carteira só ocorre se ela vier primeiro.
    lenient().when(accountRepository.findOwnedByIdForUpdate(wallet.getId(), owner.getId())).thenReturn(Optional.of(wallet));
    when(accountRepository.findOwnedByIdForUpdate(foreignAccountId, owner.getId())).thenReturn(Optional.empty());

    ResponseStatusException exception = assertThrows(
        ResponseStatusException.class,
        () -> transferService.create(owner, request(wallet.getId(), foreignAccountId, 1_000, null))
    );

    assertEquals(404, exception.getStatusCode().value());
    assertEquals(10_000, wallet.getBalance());
    verify(movementRepository, never()).save(any());
  }

  @Test
  void deletingATransferRestoresBothBalances() {
    UserEntity owner = owner();
    AccountEntity wallet = account(owner, AccountType.CASH, 5_000);
    AccountEntity bank = account(owner, AccountType.BANK, 25_000);
    MovementEntity transfer = transfer(wallet, bank, 5_000, LocalDateTime.of(2026, 12, 10, 18, 5));
    when(movementRepository.findOwnedByIdForUpdate(transfer.getId(), owner.getId(), TRANSFER_KIND))
        .thenReturn(Optional.of(transfer));
    stubOwned(owner, wallet, bank);

    transferService.delete(owner, transfer.getId());

    assertEquals(10_000, wallet.getBalance());
    assertEquals(20_000, bank.getBalance());
    verify(movementRepository).delete(transfer);
  }

  @Test
  void deletingAMissingTransferReturnsNotFound() {
    UserEntity owner = owner();
    UUID transferId = UUID.randomUUID();
    // Um id de receita ou despesa também não é encontrado, porque a busca exige o tipo transferência.
    when(movementRepository.findOwnedByIdForUpdate(transferId, owner.getId(), TRANSFER_KIND)).thenReturn(Optional.empty());

    ResponseStatusException exception = assertThrows(
        ResponseStatusException.class,
        () -> transferService.delete(owner, transferId)
    );

    assertEquals(404, exception.getStatusCode().value());
    verifyNoInteractions(accountRepository);
  }

  @Test
  void listsTransfersForTheOwnerInTheInclusivePeriod() {
    UserEntity owner = owner();
    AccountEntity wallet = account(owner, AccountType.CASH, 0);
    AccountEntity bank = account(owner, AccountType.BANK, 0);
    MovementEntity transfer = transfer(bank, wallet, 20_000, LocalDateTime.of(2026, 12, 10, 18, 5));
    LocalDate from = LocalDate.of(2026, 12, 1);
    LocalDate to = LocalDate.of(2026, 12, 31);
    when(movementRepository.findTransfers(
        owner.getId(),
        from.atStartOfDay(),
        to.plusDays(1).atStartOfDay()
    )).thenReturn(List.of(transfer));

    var result = transferService.findAll(owner, from, to);

    assertEquals(1, result.size());
    assertEquals(20_000, result.getFirst().amountCents());
    assertEquals(bank.getId(), result.getFirst().sourceAccountId());
    assertEquals(wallet.getId(), result.getFirst().targetAccountId());
    assertEquals(LocalDateTime.of(2026, 12, 10, 18, 5), result.getFirst().executedAt());
    assertEquals(TIME_ZONE, result.getFirst().timeZone());
  }

  @Test
  void rejectsInvertedPeriod() {
    assertThrows(
        ResponseStatusException.class,
        () -> transferService.findAll(owner(), LocalDate.of(2026, 12, 31), LocalDate.of(2026, 12, 1))
    );
    verifyNoInteractions(movementRepository);
  }

  private void stubOwned(UserEntity owner, AccountEntity... accounts) {
    for (AccountEntity account : accounts) {
      when(accountRepository.findOwnedByIdForUpdate(account.getId(), owner.getId())).thenReturn(Optional.of(account));
    }
  }

  private static SaveTransferRequest request(UUID sourceId, UUID targetId, int amountCents, String description) {
    return new SaveTransferRequest(
        sourceId, targetId, amountCents, LocalDateTime.now(ZONE).minusHours(1), TIME_ZONE, description, null
    );
  }

  /** Transferência como o banco a devolve: as linhas ordenadas pelo valor, a negativa primeiro. */
  private static MovementEntity transfer(AccountEntity source, AccountEntity target, int amount, LocalDateTime at) {
    MovementEntity transfer = new MovementEntity();
    transfer.setId(UUID.randomUUID());
    transfer.setOwner(source.getOwner());
    transfer.setKind(MovementKind.TRANSFERENCIA);
    transfer.setAmount(amount);
    transfer.setOccurredAt(at);
    transfer.setTimeZone(TIME_ZONE);
    transfer.addEntry(source, -amount);
    transfer.addEntry(target, amount);
    return transfer;
  }

  private static UserEntity owner() {
    UserEntity owner = new UserEntity();
    owner.setId(UUID.randomUUID());
    return owner;
  }

  private static AccountEntity account(UserEntity owner, AccountType type, int balance) {
    AccountEntity account = new AccountEntity();
    account.setId(UUID.randomUUID());
    account.setLabel(type == AccountType.CASH ? "Carteira" : "Banco");
    account.setType(type);
    account.setInstitutionName(type == AccountType.BANK ? "Banco Exemplo" : null);
    account.setBalance(balance);
    account.setOwner(owner);
    return account;
  }
}
