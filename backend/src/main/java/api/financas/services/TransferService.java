package api.financas.services;

import api.financas.dtos.request.SaveTransferRequest;
import api.financas.dtos.response.TransferResponse;
import api.financas.entity.AccountEntity;
import api.financas.entity.CategoryEntity;
import api.financas.entity.LedgerEntryEntity;
import api.financas.entity.MovementEntity;
import api.financas.entity.UserEntity;
import api.financas.enums.MovementKind;
import api.financas.enums.TransactionType;
import api.financas.enums.WealthTreatment;
import api.financas.persistence.AccountRepository;
import api.financas.persistence.CategoryRepository;
import api.financas.persistence.MovementRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import java.util.stream.Stream;

/**
 * Transferências entre locais de dinheiro do mesmo usuário (ADR 0007).
 *
 * <p>Uma transferência debita a origem e credita o destino pelo mesmo valor, na mesma
 * transação de banco. A soma dos saldos do usuário não muda, e nada é registrado como
 * receita ou despesa. A exceção é a recarga, para uma conta fora do patrimônio: tem categoria e conta como
 * despesa (ADR 0043).</p>
 *
 * <p>No livro-razão (ADR 0020), é um cabeçalho do tipo {@code TRANSFERENCIA} com duas linhas:
 * negativa na origem e positiva no destino, que somam zero.</p>
 */
@Service
@RequiredArgsConstructor
public class TransferService {

  private static final List<MovementKind> TRANSFER_KIND = List.of(MovementKind.TRANSFERENCIA);

  private final MovementRepository movementRepository;
  private final AccountRepository accountRepository;
  private final CategoryRepository categoryRepository;

  /** {@code from} e {@code to} são datas locais inclusivas, comparadas com a data local de cada transferência. */
  @Transactional(readOnly = true)
  public List<TransferResponse> findAll(UserEntity owner, LocalDate from, LocalDate to) {
    OccurrenceTime.requireOrderedPeriod(from, to);
    return movementRepository.findTransfers(
            owner.getId(),
            OccurrenceTime.startOf(from),
            OccurrenceTime.endExclusiveOf(to)
        )
        .stream()
        .map(TransferService::toResponse)
        .toList();
  }

  @Transactional
  public TransferResponse create(UserEntity owner, SaveTransferRequest request) {
    if (request.sourceAccountId().equals(request.targetAccountId())) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Escolha locais de origem e destino diferentes.");
    }
    ZoneId zone = OccurrenceTime.zone(request.timeZone());
    OccurrenceTime.requireNotFuture(request.executedAt(), zone, "A data e a hora da transferência não podem ser futuras.");
    int amountInCents = request.amountCents();

    Map<UUID, AccountEntity> accounts = lockAccounts(owner, request.sourceAccountId(), request.targetAccountId());
    accounts.values().forEach(LoanService::requireNotReceivable);
    if (accounts.get(request.sourceAccountId()).getWealthTreatment() == WealthTreatment.OUTSIDE) {
      throw new ResponseStatusException(
          HttpStatus.BAD_REQUEST, "O dinheiro de uma conta fora do patrimônio não volta. Se a recarga foi um engano, exclua-a.");
    }
    CategoryEntity category = topUpCategory(owner, accounts.get(request.targetAccountId()), request.categoryId());

    MovementEntity transfer = new MovementEntity();
    transfer.setOwner(owner);
    transfer.setKind(MovementKind.TRANSFERENCIA);
    transfer.setAmount(amountInCents);
    transfer.setCategory(category);
    transfer.setDescription(normalizeDescription(request.description()));
    transfer.setOccurredAt(OccurrenceTime.toMinutes(request.executedAt()));
    transfer.setTimeZone(zone.getId());
    transfer.setCreatedAt(Instant.now());
    transfer.addEntry(accounts.get(request.sourceAccountId()), -amountInCents);
    transfer.addEntry(accounts.get(request.targetAccountId()), amountInCents);
    LedgerPosting.post(transfer, accounts);
    accountRepository.saveAll(accounts.values());

    return toResponse(movementRepository.save(transfer));
  }

  @Transactional
  public void delete(UserEntity owner, UUID transferId) {
    MovementEntity transfer = movementRepository.findOwnedByIdForUpdate(transferId, owner.getId(), TRANSFER_KIND)
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Transferência não encontrada."));
    if (movementRepository.existsByLoan_Id(transferId)) {
      throw new ResponseStatusException(
          HttpStatus.CONFLICT, "Este empréstimo já tem devoluções ou baixas. Exclua-as antes de excluir o empréstimo.");
    }
    Map<UUID, AccountEntity> accounts = lockAccounts(
        owner, source(transfer).getAccount().getId(), target(transfer).getAccount().getId()
    );
    LedgerPosting.reverse(transfer, accounts);
    accountRepository.saveAll(accounts.values());
    movementRepository.delete(transfer);
  }

  /**
   * A categoria da despesa, numa recarga: a transferência para uma conta fora do patrimônio (ADR 0043). Nas
   * outras, nula, porque o dinheiro continua sendo do usuário.
   */
  private CategoryEntity topUpCategory(UserEntity owner, AccountEntity target, UUID categoryId) {
    if (target.getWealthTreatment() != WealthTreatment.OUTSIDE) {
      if (categoryId != null) {
        throw new ResponseStatusException(
            HttpStatus.BAD_REQUEST, "Só uma transferência para uma conta fora do patrimônio tem categoria.");
      }
      return null;
    }
    if (categoryId == null) {
      throw new ResponseStatusException(
          HttpStatus.BAD_REQUEST, "Transferir para esta conta é uma despesa. Escolha uma categoria.");
    }
    CategoryEntity category = categoryRepository.findVisibleById(categoryId, owner.getId())
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Categoria não encontrada."));
    if (category.getAppliesTo() != TransactionType.SAIDA) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Escolha uma categoria de despesa.");
    }
    return category;
  }

  /**
   * Trava as duas contas sempre na mesma ordem (por id) para que transferências
   * simultâneas em sentidos opostos não entrem em deadlock.
   */
  private Map<UUID, AccountEntity> lockAccounts(UserEntity owner, UUID firstId, UUID secondId) {
    return Stream.of(firstId, secondId)
        .sorted()
        .map(accountId -> findAccountForUpdate(owner, accountId))
        .collect(Collectors.toMap(AccountEntity::getId, Function.identity()));
  }

  private AccountEntity findAccountForUpdate(UserEntity owner, UUID accountId) {
    return accountRepository.findOwnedByIdForUpdate(accountId, owner.getId())
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Carteira não encontrada."));
  }

  private static String normalizeDescription(String description) {
    if (description == null || description.isBlank()) {
      return null;
    }
    return description.trim();
  }

  private static LedgerEntryEntity source(MovementEntity transfer) {
    return transfer.getEntries().stream()
        .filter(entry -> entry.getAmount() < 0)
        .findFirst()
        .orElseThrow(() -> new IllegalStateException("Transferência " + transfer.getId() + " sem linha de origem."));
  }

  private static LedgerEntryEntity target(MovementEntity transfer) {
    return transfer.getEntries().stream()
        .filter(entry -> entry.getAmount() > 0)
        .findFirst()
        .orElseThrow(() -> new IllegalStateException("Transferência " + transfer.getId() + " sem linha de destino."));
  }

  private static TransferResponse toResponse(MovementEntity transfer) {
    AccountEntity source = source(transfer).getAccount();
    AccountEntity target = target(transfer).getAccount();
    return new TransferResponse(
        transfer.getId(),
        source.getId(),
        source.getLabel(),
        source.getType(),
        target.getId(),
        target.getLabel(),
        target.getType(),
        transfer.getAmount(),
        transfer.getDescription(),
        transfer.getOccurredAt(),
        transfer.getTimeZone(),
        transfer.getCategory() == null ? null : transfer.getCategory().getId(),
        transfer.getCategory() == null ? null : transfer.getCategory().getLabel()
    );
  }
}
