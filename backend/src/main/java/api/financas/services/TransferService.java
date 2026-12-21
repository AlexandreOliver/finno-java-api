package api.financas.services;

import api.financas.domain.valueobject.Money;
import api.financas.dtos.request.SaveTransferRequest;
import api.financas.dtos.response.TransferResponse;
import api.financas.entity.AccountEntity;
import api.financas.entity.TransferEntity;
import api.financas.entity.UserEntity;
import api.financas.persistence.AccountRepository;
import api.financas.persistence.TransferRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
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
 * receita ou despesa.</p>
 */
@Service
@RequiredArgsConstructor
public class TransferService {
  private static final ZoneId FINANCIAL_ZONE = ZoneId.of("America/Sao_Paulo");
  private static final Instant EARLIEST = Instant.parse("1970-01-01T00:00:00Z");

  private final TransferRepository transferRepository;
  private final AccountRepository accountRepository;

  @Transactional(readOnly = true)
  public List<TransferResponse> findAll(UserEntity owner, LocalDate from, LocalDate to) {
    if (from != null && to != null && from.isAfter(to)) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A data inicial deve ser anterior à data final.");
    }

    // Transferências não podem ter data futura, então "amanhã" é um limite superior seguro.
    Instant fromAt = from == null ? EARLIEST : from.atStartOfDay(FINANCIAL_ZONE).toInstant();
    LocalDate lastDay = to == null ? LocalDate.now(FINANCIAL_ZONE) : to;
    Instant toExclusive = lastDay.plusDays(1).atStartOfDay(FINANCIAL_ZONE).toInstant();

    return transferRepository.findAllForOwnerAndPeriod(owner.getId(), fromAt, toExclusive)
        .stream()
        .map(TransferService::toResponse)
        .toList();
  }

  @Transactional
  public TransferResponse create(UserEntity owner, SaveTransferRequest request) {
    if (request.sourceAccountId().equals(request.targetAccountId())) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Escolha locais de origem e destino diferentes.");
    }
    if (request.executedAt().isAfter(LocalDate.now(FINANCIAL_ZONE))) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A data da transferência não pode ser futura.");
    }
    int amountInCents = toCents(request.amount());

    Map<UUID, AccountEntity> accounts = lockAccounts(owner, request.sourceAccountId(), request.targetAccountId());
    AccountEntity source = accounts.get(request.sourceAccountId());
    AccountEntity target = accounts.get(request.targetAccountId());

    applyBalanceChange(source, -amountInCents);
    applyBalanceChange(target, amountInCents);
    accountRepository.saveAll(List.of(source, target));

    TransferEntity transfer = new TransferEntity();
    transfer.setSourceAccount(source);
    transfer.setTargetAccount(target);
    transfer.setAmount(amountInCents);
    transfer.setDescription(normalizeDescription(request.description()));
    transfer.setExecutedAt(request.executedAt().atStartOfDay(FINANCIAL_ZONE).toInstant());
    transfer.setCreatedAt(Instant.now());

    return toResponse(transferRepository.save(transfer));
  }

  @Transactional
  public void delete(UserEntity owner, UUID transferId) {
    TransferEntity transfer = transferRepository.findOwnedByIdForUpdate(transferId, owner.getId())
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Transferência não encontrada."));
    UUID sourceId = transfer.getSourceAccount().getId();
    UUID targetId = transfer.getTargetAccount().getId();

    Map<UUID, AccountEntity> accounts = lockAccounts(owner, sourceId, targetId);
    AccountEntity source = accounts.get(sourceId);
    AccountEntity target = accounts.get(targetId);

    applyBalanceChange(source, transfer.getAmount());
    applyBalanceChange(target, -transfer.getAmount());
    accountRepository.saveAll(List.of(source, target));
    transferRepository.delete(transfer);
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

  private static int toCents(BigDecimal amount) {
    try {
      return amount.movePointRight(2).intValueExact();
    } catch (ArithmeticException exception) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "O valor excede o limite suportado.");
    }
  }

  private static void applyBalanceChange(AccountEntity account, int delta) {
    try {
      account.setBalance(Math.addExact(account.getBalance(), delta));
    } catch (ArithmeticException exception) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "O saldo excede o limite suportado.");
    }
    account.setUpdatedAt(Instant.now());
  }

  private static TransferResponse toResponse(TransferEntity transfer) {
    AccountEntity source = transfer.getSourceAccount();
    AccountEntity target = transfer.getTargetAccount();
    return new TransferResponse(
        transfer.getId(),
        source.getId(),
        source.getLabel(),
        source.getType(),
        target.getId(),
        target.getLabel(),
        target.getType(),
        Money.fromDb(transfer.getAmount()).value(),
        transfer.getDescription(),
        transfer.getExecutedAt()
    );
  }
}
