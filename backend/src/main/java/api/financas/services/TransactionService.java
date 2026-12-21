package api.financas.services;

import api.financas.domain.valueobject.Money;
import api.financas.dtos.request.SaveTransactionRequest;
import api.financas.dtos.response.TransactionResponse;
import api.financas.entity.AccountEntity;
import api.financas.entity.CategoryEntity;
import api.financas.entity.TransactionEntity;
import api.financas.entity.UserEntity;
import api.financas.enums.TransactionType;
import api.financas.persistence.AccountRepository;
import api.financas.persistence.CategoryRepository;
import api.financas.persistence.TransactionRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class TransactionService {
  private static final ZoneId FINANCIAL_ZONE = ZoneId.of("America/Sao_Paulo");

  private final TransactionRepository transactionRepository;
  private final AccountRepository accountRepository;
  private final CategoryRepository categoryRepository;

  @Transactional(readOnly = true)
  public List<TransactionResponse> findAll(UserEntity owner, LocalDate from, LocalDate to) {
    if (from != null && to != null && from.isAfter(to)) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A data inicial deve ser anterior à data final.");
    }

    Instant fromAt = from == null ? null : from.atStartOfDay(FINANCIAL_ZONE).toInstant();
    Instant toExclusive = to == null || to.equals(LocalDate.MAX)
        ? null
        : to.plusDays(1).atStartOfDay(FINANCIAL_ZONE).toInstant();

    return transactionRepository.findAllForOwnerAndPeriod(owner.getId(), fromAt, toExclusive)
        .stream()
        .map(TransactionService::toResponse)
        .toList();
  }

  @Transactional
  public TransactionResponse create(UserEntity owner, SaveTransactionRequest request) {
    validatePaidAt(request.paidAt());
    int amountInCents = toCents(request.amount());
    AccountEntity account = findAccountForUpdate(owner, request.accountId());
    CategoryEntity category = findCategory(owner, request);

    TransactionEntity transaction = new TransactionEntity();
    applyRequest(transaction, request, account, category, amountInCents);
    applyBalanceChange(account, signedAmount(request.type(), amountInCents));
    accountRepository.save(account);

    return toResponse(transactionRepository.save(transaction));
  }

  @Transactional
  public TransactionResponse update(UserEntity owner, UUID transactionId, SaveTransactionRequest request) {
    validatePaidAt(request.paidAt());
    int amountInCents = toCents(request.amount());
    TransactionEntity transaction = findTransactionForUpdate(owner, transactionId);
    UUID previousAccountId = transaction.getAccount().getId();
    Map<UUID, AccountEntity> accounts = findAccountsForUpdate(owner, previousAccountId, request.accountId());
    AccountEntity previousAccount = accounts.get(previousAccountId);
    AccountEntity nextAccount = accounts.get(request.accountId());
    CategoryEntity category = findCategory(owner, request);

    applyBalanceChange(previousAccount, -signedAmount(transaction.getType(), transaction.getAmount()));
    applyBalanceChange(nextAccount, signedAmount(request.type(), amountInCents));
    accountRepository.saveAll(accounts.values());
    applyRequest(transaction, request, nextAccount, category, amountInCents);

    return toResponse(transactionRepository.save(transaction));
  }

  @Transactional
  public void delete(UserEntity owner, UUID transactionId) {
    TransactionEntity transaction = findTransactionForUpdate(owner, transactionId);
    AccountEntity account = findAccountForUpdate(owner, transaction.getAccount().getId());
    applyBalanceChange(account, -signedAmount(transaction.getType(), transaction.getAmount()));
    accountRepository.save(account);
    transactionRepository.delete(transaction);
  }

  private static TransactionResponse toResponse(TransactionEntity transaction) {
    var account = transaction.getAccount();
    var category = transaction.getCategory();
    return new TransactionResponse(
        transaction.getId(),
        transaction.getDescription(),
        transaction.getType(),
        Money.fromDb(transaction.getAmount()).value(),
        transaction.getPaidAt(),
        account.getId(),
        account.getLabel(),
        account.getType(),
        category.getId(),
        category.getLabel()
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

  private TransactionEntity findTransactionForUpdate(UserEntity owner, UUID transactionId) {
    return transactionRepository.findOwnedByIdForUpdate(transactionId, owner.getId())
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Movimentação não encontrada."));
  }

  /**
   * A categoria deve ser do sistema ou do usuário, e do mesmo tipo da movimentação (ADR 0008).
   * Categoria de outro usuário é tratada como inexistente.
   */
  private CategoryEntity findCategory(UserEntity owner, SaveTransactionRequest request) {
    CategoryEntity category = categoryRepository.findVisibleById(request.categoryId(), owner.getId())
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Categoria não encontrada."));
    if (category.getAppliesTo() != request.type()) {
      throw new ResponseStatusException(
          HttpStatus.BAD_REQUEST,
          request.type() == TransactionType.ENTRADA
              ? "Escolha uma categoria de receita."
              : "Escolha uma categoria de despesa."
      );
    }
    return category;
  }

  private static void applyRequest(
      TransactionEntity transaction,
      SaveTransactionRequest request,
      AccountEntity account,
      CategoryEntity category,
      int amountInCents
  ) {
    transaction.setDescription(request.description().trim());
    transaction.setType(request.type());
    transaction.setAmount(amountInCents);
    transaction.setPaidAt(request.paidAt().atStartOfDay(FINANCIAL_ZONE).toInstant());
    transaction.setAccount(account);
    transaction.setCategory(category);
  }

  private static void validatePaidAt(LocalDate paidAt) {
    if (paidAt.isAfter(LocalDate.now(FINANCIAL_ZONE))) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A data da movimentação não pode ser futura.");
    }
  }

  private static int toCents(java.math.BigDecimal amount) {
    try {
      return amount.movePointRight(2).intValueExact();
    } catch (ArithmeticException exception) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "O valor excede o limite suportado.");
    }
  }

  private static int signedAmount(TransactionType type, int amount) {
    return type == TransactionType.ENTRADA ? amount : -amount;
  }

  private static void applyBalanceChange(AccountEntity account, int delta) {
    try {
      account.setBalance(Math.addExact(account.getBalance(), delta));
    } catch (ArithmeticException exception) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "O saldo excede o limite suportado.");
    }
    account.setUpdatedAt(Instant.now());
  }
}
