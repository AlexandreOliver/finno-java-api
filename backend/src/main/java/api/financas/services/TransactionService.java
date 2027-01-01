package api.financas.services;

import api.financas.dtos.request.ChangeCategoryRequest;
import api.financas.dtos.request.SaveTransactionRequest;
import api.financas.dtos.response.TransactionResponse;
import api.financas.entity.AccountEntity;
import api.financas.entity.CategoryEntity;
import api.financas.entity.MovementEntity;
import api.financas.entity.UserEntity;
import api.financas.enums.AccountType;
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
import java.time.ZoneId;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Receitas e despesas (ADR 0003), gravadas no livro-razão (ADR 0020): cada uma é um cabeçalho
 * com uma única linha na conta, positiva para receita e negativa para despesa.
 */
@Service
@RequiredArgsConstructor
public class TransactionService {
  private static final List<MovementKind> TRANSACTION_KINDS = List.of(MovementKind.ENTRADA, MovementKind.SAIDA);

  private final MovementRepository movementRepository;
  private final AccountRepository accountRepository;
  private final CategoryRepository categoryRepository;

  @Transactional
  public TransactionResponse create(UserEntity owner, SaveTransactionRequest request) {
    ZoneId zone = validatePaidAt(request);
    Map<UUID, AccountEntity> accounts = findAccountsForUpdate(owner, request.accountId());
    CategoryEntity category = findCategory(owner, request);

    AccountEntity account = accounts.get(request.accountId());
    LoanService.requireNotReceivable(account);
    requireRevenueAllowed(request.type(), account);
    int installments = Installments.countOf(request.installments(), request.type(), account, request.amountCents());

    MovementEntity movement = new MovementEntity();
    movement.setOwner(owner);
    movement.setCreatedAt(Instant.now());
    applyRequest(movement, request, zone, category);
    Installments.addEntries(movement, account, signedAmount(request.type(), request.amountCents()), installments);
    LedgerPosting.post(movement, accounts);
    accountRepository.saveAll(accounts.values());

    return toResponse(movementRepository.save(movement));
  }

  @Transactional
  public TransactionResponse update(UserEntity owner, UUID transactionId, SaveTransactionRequest request) {
    ZoneId zone = validatePaidAt(request);
    MovementEntity movement = findTransactionForUpdate(owner, transactionId);
    Map<UUID, AccountEntity> accounts =
        findAccountsForUpdate(owner, movement.firstEntry().getAccount().getId(), request.accountId());
    if (movement.getLoan() != null) {
      throw new ResponseStatusException(
          HttpStatus.BAD_REQUEST, "A baixa de um empréstimo não pode ser editada. Exclua-a e registre de novo.");
    }
    AccountEntity account = accounts.get(request.accountId());
    LoanService.requireNotReceivable(account);
    requireRevenueAllowed(request.type(), account);
    List<MovementEntity> refunds = movementRepository.findAllByRefundOf_IdOrderByOccurredAt(transactionId);
    int refunded = movement.refundedAmount();
    boolean refundable = request.type() == TransactionType.SAIDA && account.getType() == AccountType.CREDIT_CARD;
    if (!refunds.isEmpty()) {
      requireFitsRefunds(request, refundable, refunded, refunds.getFirst());
    }
    CategoryEntity category = findCategory(owner, request);
    int installments = Installments.countOf(request.installments(), request.type(), account, request.amountCents());

    // As linhas são refeitas: o número de parcelas, a conta, o valor ou a data podem ter mudado.
    LedgerPosting.reverse(movement, accounts);
    movement.getEntries().clear();
    // Uma espera por reembolso não passa do valor novo, e some se a compra deixa de ser do cartão (ADR 0042).
    if (movement.getRefundExpected() != null) {
      movement.setRefundExpected(refundable ? Math.min(movement.getRefundExpected(), request.amountCents()) : null);
    }
    movementRepository.flush();
    applyRequest(movement, request, zone, category);
    Installments.addEntries(movement, account, signedAmount(request.type(), request.amountCents()), installments);
    if (refunded > 0) {
      RefundService.distribute(movement, refunded);
    }
    refunds.forEach(refund -> refund.setDescription(movement.getDescription()));
    LedgerPosting.post(movement, accounts);
    accountRepository.saveAll(accounts.values());

    return toResponse(movementRepository.save(movement));
  }

  /**
   * Troca só a categoria de várias movimentações do mesmo tipo (ADR 0035). As linhas e os saldos não
   * mudam. Se uma não for encontrada ou for de outro tipo, nenhuma muda.
   */
  @Transactional
  public void changeCategory(UserEntity owner, ChangeCategoryRequest request) {
    List<MovementEntity> movements =
        movementRepository.findAllOwnedByIdForUpdate(request.transactionIds(), owner.getId(), TRANSACTION_KINDS);
    if (movements.size() != request.transactionIds().size()) {
      throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Movimentação não encontrada.");
    }
    CategoryEntity category = findVisibleCategory(owner, request.categoryId());
    movements.forEach(movement -> requireSameType(category, movement.getKind().transactionType()));
    movements.forEach(movement -> movement.setCategory(category));
  }

  @Transactional
  public void delete(UserEntity owner, UUID transactionId) {
    MovementEntity movement = findTransactionForUpdate(owner, transactionId);
    if (!movementRepository.findAllByRefundOf_IdOrderByOccurredAt(transactionId).isEmpty()) {
      throw new ResponseStatusException(
          HttpStatus.CONFLICT, "Esta compra já tem reembolsos. Exclua-os antes de excluir a compra.");
    }
    Map<UUID, AccountEntity> accounts = findAccountsForUpdate(owner, movement.firstEntry().getAccount().getId());
    LedgerPosting.reverse(movement, accounts);
    accountRepository.saveAll(accounts.values());
    movementRepository.delete(movement);
  }

  /**
   * Fora do patrimônio, o dinheiro só entra pela recarga, que sai de outra conta (ADR 0043). As receitas lançadas
   * antes desta regra continuam e podem ser excluídas, movidas para outra conta ou viradas em despesa.
   */
  private static void requireRevenueAllowed(TransactionType type, AccountEntity account) {
    if (type == TransactionType.ENTRADA && account.getWealthTreatment() == WealthTreatment.OUTSIDE) {
      throw new ResponseStatusException(
          HttpStatus.BAD_REQUEST, "Numa conta fora do patrimônio, o dinheiro só entra por transferência.");
    }
  }

  /** Uma compra com reembolsos continua no cartão, vale pelo menos o reembolsado e é anterior a eles (ADR 0042). */
  private static void requireFitsRefunds(
      SaveTransactionRequest request, boolean refundable, int refunded, MovementEntity firstRefund) {
    if (!refundable) {
      throw new ResponseStatusException(
          HttpStatus.BAD_REQUEST, "Uma compra com reembolsos precisa continuar como despesa no cartão de crédito.");
    }
    if (request.amountCents() < refunded) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "O valor não pode ser menor do que o já reembolsado.");
    }
    if (OccurrenceTime.toMinutes(request.paidAt()).isAfter(firstRefund.getOccurredAt())) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A data não pode ser posterior à do reembolso.");
    }
  }

  private static TransactionResponse toResponse(MovementEntity movement) {
    AccountEntity account = movement.firstEntry().getAccount();
    CategoryEntity category = movement.getCategory();
    return new TransactionResponse(
        movement.getId(),
        movement.getDescription(),
        movement.getKind().transactionType(),
        movement.getAmount(),
        movement.getOccurredAt(),
        movement.getTimeZone(),
        account.getId(),
        account.getLabel(),
        account.getType(),
        category.getId(),
        category.getLabel(),
        movement.installmentCount()
    );
  }

  private AccountEntity findAccountForUpdate(UserEntity owner, UUID accountId) {
    return accountRepository.findOwnedByIdForUpdate(accountId, owner.getId())
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Carteira não encontrada."));
  }

  private Map<UUID, AccountEntity> findAccountsForUpdate(UserEntity owner, UUID... accountIds) {
    return Arrays.stream(accountIds)
        .distinct()
        .sorted()
        .map(accountId -> findAccountForUpdate(owner, accountId))
        .collect(Collectors.toMap(AccountEntity::getId, Function.identity()));
  }

  /** Só receitas e despesas: o id de uma transferência não é encontrado aqui. */
  private MovementEntity findTransactionForUpdate(UserEntity owner, UUID transactionId) {
    return movementRepository.findOwnedByIdForUpdate(transactionId, owner.getId(), TRANSACTION_KINDS)
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Movimentação não encontrada."));
  }

  /**
   * A categoria deve ser do sistema ou do usuário, e do mesmo tipo da movimentação (ADR 0008).
   * Categoria de outro usuário é tratada como inexistente.
   */
  private CategoryEntity findCategory(UserEntity owner, SaveTransactionRequest request) {
    CategoryEntity category = findVisibleCategory(owner, request.categoryId());
    requireSameType(category, request.type());
    return category;
  }

  private CategoryEntity findVisibleCategory(UserEntity owner, UUID categoryId) {
    return categoryRepository.findVisibleById(categoryId, owner.getId())
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Categoria não encontrada."));
  }

  private static void requireSameType(CategoryEntity category, TransactionType type) {
    if (category.getAppliesTo() != type) {
      throw new ResponseStatusException(
          HttpStatus.BAD_REQUEST,
          type == TransactionType.ENTRADA
              ? "Escolha uma categoria de receita."
              : "Escolha uma categoria de despesa."
      );
    }
  }

  private static void applyRequest(
      MovementEntity movement,
      SaveTransactionRequest request,
      ZoneId zone,
      CategoryEntity category
  ) {
    movement.setKind(MovementKind.of(request.type()));
    movement.setDescription(request.description().trim());
    movement.setAmount(request.amountCents());
    movement.setOccurredAt(OccurrenceTime.toMinutes(request.paidAt()));
    movement.setTimeZone(zone.getId());
    movement.setCategory(category);
  }

  private static ZoneId validatePaidAt(SaveTransactionRequest request) {
    ZoneId zone = OccurrenceTime.zone(request.timeZone());
    OccurrenceTime.requireNotFuture(request.paidAt(), zone, "A data e a hora da movimentação não podem ser futuras.");
    return zone;
  }

  private static int signedAmount(TransactionType type, int amount) {
    return type == TransactionType.ENTRADA ? amount : -amount;
  }
}
