package api.financas.services;

import api.financas.dtos.request.SaveTransactionRequest;
import api.financas.dtos.request.TransactionSearchRequest;
import api.financas.dtos.response.TransactionPageResponse;
import api.financas.dtos.response.TransactionResponse;
import api.financas.entity.AccountEntity;
import api.financas.entity.CategoryEntity;
import api.financas.entity.LedgerEntryEntity;
import api.financas.entity.MovementEntity;
import api.financas.entity.UserEntity;
import api.financas.enums.MovementKind;
import api.financas.enums.TransactionType;
import api.financas.persistence.AccountRepository;
import api.financas.persistence.CategoryRepository;
import api.financas.persistence.LedgerEntryRepository;
import api.financas.persistence.MovementRepository;
import api.financas.persistence.TransactionFilter;
import api.financas.persistence.TransactionTotals;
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
  private final LedgerEntryRepository ledgerEntryRepository;
  private final AccountRepository accountRepository;
  private final CategoryRepository categoryRepository;

  /**
   * Uma página das movimentações do usuário, mais recentes primeiro. Os filtros são combinados com "e";
   * os totais e as somas de entradas e saídas valem para o filtro inteiro, não só para a página.
   * Conta ou categoria de outro usuário não geram erro: apenas não encontram nada.
   */
  @Transactional(readOnly = true)
  public TransactionPageResponse findPage(UserEntity owner, TransactionSearchRequest request) {
    OccurrenceTime.requireOrderedPeriod(request.from(), request.to());
    int page = pageOf(request.page());
    int size = sizeOf(request.size());
    TransactionFilter filter = new TransactionFilter(
        owner.getId(),
        OccurrenceTime.startOf(request.from()),
        OccurrenceTime.endExclusiveOf(request.to()),
        request.type(),
        request.accountId(),
        request.categoryId(),
        searchOf(request.q())
    );

    TransactionTotals totals = ledgerEntryRepository.summarize(filter);
    long offset = (long) page * size;
    List<TransactionResponse> items = offset >= totals.count()
        ? List.of()
        : ledgerEntryRepository.findPage(filter, (int) offset, size)
            .stream()
            .map(TransactionService::toResponse)
            .toList();

    return new TransactionPageResponse(
        items,
        page,
        size,
        totals.count(),
        (int) ((totals.count() + size - 1) / size),
        totals.revenueCents(),
        totals.expenseCents()
    );
  }

  private static int pageOf(Integer page) {
    if (page == null) {
      return 0;
    }
    if (page < 0) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A página deve ser 0 ou maior.");
    }
    return page;
  }

  private static int sizeOf(Integer size) {
    if (size == null) {
      return TransactionSearchRequest.DEFAULT_SIZE;
    }
    if (size < 1 || size > TransactionSearchRequest.MAX_SIZE) {
      throw new ResponseStatusException(
          HttpStatus.BAD_REQUEST,
          "O tamanho da página deve ficar entre 1 e " + TransactionSearchRequest.MAX_SIZE + "."
      );
    }
    return size;
  }

  /** Busca vazia não filtra; espaços repetidos contam como um só. */
  private static String searchOf(String q) {
    String search = TextNormalizer.normalizeOptional(q);
    if (search != null && search.length() > TransactionSearchRequest.MAX_QUERY_LENGTH) {
      throw new ResponseStatusException(
          HttpStatus.BAD_REQUEST,
          "A busca deve ter no máximo " + TransactionSearchRequest.MAX_QUERY_LENGTH + " caracteres."
      );
    }
    return search;
  }

  @Transactional
  public TransactionResponse create(UserEntity owner, SaveTransactionRequest request) {
    ZoneId zone = validatePaidAt(request);
    Map<UUID, AccountEntity> accounts = findAccountsForUpdate(owner, request.accountId());
    CategoryEntity category = findCategory(owner, request);

    MovementEntity movement = new MovementEntity();
    movement.setOwner(owner);
    movement.setCreatedAt(Instant.now());
    applyRequest(movement, request, zone, category);
    movement.addEntry(accounts.get(request.accountId()), signedAmount(request.type(), request.amountCents()));
    LedgerPosting.post(movement, accounts);
    accountRepository.saveAll(accounts.values());

    return toResponse(movementRepository.save(movement).singleEntry());
  }

  @Transactional
  public TransactionResponse update(UserEntity owner, UUID transactionId, SaveTransactionRequest request) {
    ZoneId zone = validatePaidAt(request);
    MovementEntity movement = findTransactionForUpdate(owner, transactionId);
    LedgerEntryEntity entry = movement.singleEntry();
    Map<UUID, AccountEntity> accounts = findAccountsForUpdate(owner, entry.getAccount().getId(), request.accountId());
    CategoryEntity category = findCategory(owner, request);

    LedgerPosting.reverse(movement, accounts);
    applyRequest(movement, request, zone, category);
    entry.setAccount(accounts.get(request.accountId()));
    entry.setAmount(signedAmount(request.type(), request.amountCents()));
    LedgerPosting.post(movement, accounts);
    accountRepository.saveAll(accounts.values());

    return toResponse(movementRepository.save(movement).singleEntry());
  }

  @Transactional
  public void delete(UserEntity owner, UUID transactionId) {
    MovementEntity movement = findTransactionForUpdate(owner, transactionId);
    Map<UUID, AccountEntity> accounts = findAccountsForUpdate(owner, movement.singleEntry().getAccount().getId());
    LedgerPosting.reverse(movement, accounts);
    accountRepository.saveAll(accounts.values());
    movementRepository.delete(movement);
  }

  private static TransactionResponse toResponse(LedgerEntryEntity entry) {
    MovementEntity movement = entry.getMovement();
    AccountEntity account = entry.getAccount();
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
