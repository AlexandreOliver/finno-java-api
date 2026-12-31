package api.financas.services;

import api.financas.dtos.request.SaveRefundRequest;
import api.financas.entity.AccountEntity;
import api.financas.entity.LedgerEntryEntity;
import api.financas.entity.MovementEntity;
import api.financas.entity.UserEntity;
import api.financas.enums.AccountType;
import api.financas.enums.MovementKind;
import api.financas.persistence.AccountRepository;
import api.financas.persistence.MovementRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Reembolsos de compras no cartão (ADR 0042). O reembolso é uma movimentação própria, que não é receita: o
 * dinheiro entra na conta na data dele, e o valor sai da despesa da compra, no mês da compra. Numa compra
 * parcelada, o valor se divide entre as parcelas na proporção de cada uma.
 */
@Service
@RequiredArgsConstructor
public class RefundService {
  private final MovementRepository movementRepository;
  private final AccountRepository accountRepository;

  @Transactional
  public void create(UserEntity owner, UUID purchaseId, SaveRefundRequest request) {
    ZoneId zone = OccurrenceTime.zone(request.timeZone());
    OccurrenceTime.requireNotFuture(request.receivedAt(), zone, "A data e a hora do reembolso não podem ser futuras.");
    MovementEntity purchase = findPurchaseForUpdate(owner, purchaseId);
    requireRefundable(purchase, request.amountCents());
    if (OccurrenceTime.toMinutes(request.receivedAt()).isBefore(purchase.getOccurredAt())) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A data não pode ser anterior à da compra.");
    }
    AccountEntity account = lockAccount(owner, request.accountId());
    LoanService.requireNotReceivable(account);
    AccountService.requireInNetWorth(account);

    MovementEntity refund = new MovementEntity();
    refund.setOwner(owner);
    refund.setKind(MovementKind.REEMBOLSO);
    refund.setRefundOf(purchase);
    refund.setDescription(purchase.getDescription());
    refund.setAmount(request.amountCents());
    refund.setOccurredAt(OccurrenceTime.toMinutes(request.receivedAt()));
    refund.setTimeZone(zone.getId());
    refund.setCreatedAt(Instant.now());
    refund.addEntry(account, request.amountCents());
    LedgerPosting.post(refund, Map.of(account.getId(), account));
    accountRepository.save(account);
    movementRepository.save(refund);
    distribute(purchase, purchase.refundedAmount() + request.amountCents());
  }

  /** Exclui o reembolso: o dinheiro sai da conta, e a despesa da compra volta. */
  @Transactional
  public void delete(UserEntity owner, UUID refundId) {
    // A compra é travada antes do reembolso, na mesma ordem do cadastro e da edição dela.
    MovementEntity purchase = movementRepository.findRefundedPurchaseId(refundId, owner.getId())
        .map(purchaseId -> findPurchaseForUpdate(owner, purchaseId))
        .orElseThrow(RefundService::refundNotFound);
    MovementEntity refund = movementRepository
        .findOwnedByIdForUpdate(refundId, owner.getId(), List.of(MovementKind.REEMBOLSO))
        .orElseThrow(RefundService::refundNotFound);
    AccountEntity account = lockAccount(owner, refund.firstEntry().getAccount().getId());
    LedgerPosting.reverse(refund, Map.of(account.getId(), account));
    accountRepository.save(account);
    movementRepository.delete(refund);
    distribute(purchase, purchase.refundedAmount() - refund.getAmount());
  }

  /** Marca a compra como aguardando {@code amountCents} a mais do que já foi reembolsado. */
  @Transactional
  public void expect(UserEntity owner, UUID purchaseId, int amountCents) {
    MovementEntity purchase = findPurchaseForUpdate(owner, purchaseId);
    requireRefundable(purchase, amountCents);
    purchase.setRefundExpected(purchase.refundedAmount() + amountCents);
  }

  @Transactional
  public void stopExpecting(UserEntity owner, UUID purchaseId) {
    findPurchaseForUpdate(owner, purchaseId).setRefundExpected(null);
  }

  /**
   * Divide o total reembolsado entre as linhas da compra, na proporção de cada uma. Os centavos que sobram do
   * arredondamento vão um a um para as primeiras. Refaz a divisão toda, para o resultado não depender da ordem
   * dos reembolsos.
   */
  static void distribute(MovementEntity purchase, int refunded) {
    int left = refunded;
    for (LedgerEntryEntity entry : purchase.getEntries()) {
      int share = (int) ((long) refunded * -entry.getAmount() / purchase.getAmount());
      entry.setRefunded(share);
      left -= share;
    }
    for (LedgerEntryEntity entry : purchase.getEntries()) {
      if (left == 0) {
        break;
      }
      entry.setRefunded(entry.getRefunded() + 1);
      left--;
    }
  }

  private static void requireRefundable(MovementEntity purchase, int amountCents) {
    int refundable = purchase.getAmount() - purchase.refundedAmount();
    if (amountCents > refundable) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, refundable == 0
          ? "Esta compra já foi reembolsada por inteiro."
          : "O valor é maior do que o que falta reembolsar desta compra.");
    }
  }

  /** Trava a compra, para dois reembolsos simultâneos não passarem do valor dela. */
  private MovementEntity findPurchaseForUpdate(UserEntity owner, UUID purchaseId) {
    MovementEntity purchase = movementRepository
        .findOwnedByIdForUpdate(purchaseId, owner.getId(), List.of(MovementKind.SAIDA))
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Compra não encontrada."));
    if (purchase.firstEntry().getAccount().getType() != AccountType.CREDIT_CARD) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Só compras no cartão de crédito têm reembolso.");
    }
    return purchase;
  }

  private AccountEntity lockAccount(UserEntity owner, UUID accountId) {
    return accountRepository.findOwnedByIdForUpdate(accountId, owner.getId())
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Carteira não encontrada."));
  }

  private static ResponseStatusException refundNotFound() {
    return new ResponseStatusException(HttpStatus.NOT_FOUND, "Reembolso não encontrado.");
  }
}
