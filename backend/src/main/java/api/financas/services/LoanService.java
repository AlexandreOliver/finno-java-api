package api.financas.services;

import api.financas.dtos.request.LoanRepaymentRequest;
import api.financas.dtos.request.LoanWriteOffRequest;
import api.financas.dtos.request.SaveLoanRequest;
import api.financas.dtos.response.LoanResponse;
import api.financas.dtos.response.LoanResponse.Settlement;
import api.financas.dtos.response.LoanResponse.SettlementType;
import api.financas.entity.AccountEntity;
import api.financas.entity.CategoryEntity;
import api.financas.entity.LedgerEntryEntity;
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
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import java.util.stream.Stream;

/**
 * Empréstimos a outras pessoas (ADR 0041). O dinheiro emprestado continua sendo do usuário: emprestar é
 * uma transferência para a conta "A receber", e a devolução, uma transferência de volta; nenhuma das duas
 * é receita ou despesa. Só o que não vai voltar vira despesa, na própria conta "A receber".
 *
 * <p>O empréstimo é a transferência, sem tabela própria; as devoluções e baixas apontam para ela.</p>
 */
@Service
@RequiredArgsConstructor
public class LoanService {
  static final String RECEIVABLE_LABEL = "A receber";

  private final MovementRepository movementRepository;
  private final AccountRepository accountRepository;
  private final CategoryRepository categoryRepository;

  /** A conta "A receber" só muda por aqui: um lançamento avulso nela não teria empréstimo a que pertencer. */
  static void requireNotReceivable(AccountEntity account) {
    if (account.getType() == AccountType.RECEIVABLE) {
      throw new ResponseStatusException(
          HttpStatus.BAD_REQUEST, "A conta de empréstimos só muda ao emprestar, receber de volta ou dar baixa.");
    }
  }

  @Transactional(readOnly = true)
  public List<LoanResponse> findAll(UserEntity owner) {
    Map<UUID, List<MovementEntity>> settlements = movementRepository.findLoanSettlements(owner.getId()).stream()
        .collect(Collectors.groupingBy(settlement -> settlement.getLoan().getId()));
    return movementRepository.findLoans(owner.getId()).stream()
        .map(loan -> toResponse(loan, settlements.getOrDefault(loan.getId(), List.of())))
        .toList();
  }

  @Transactional
  public LoanResponse create(UserEntity owner, SaveLoanRequest request) {
    ZoneId zone = validateMoment(request.lentAt(), request.timeZone());
    UUID receivableId = receivableAccountId(owner, request.accountId());
    Map<UUID, AccountEntity> accounts = lockAccounts(owner, request.accountId(), receivableId);
    AccountEntity source = accounts.get(request.accountId());
    requireNotReceivable(source);
    AccountService.requireInNetWorth(source);

    MovementEntity loan = movement(
        owner, MovementKind.TRANSFERENCIA, request.amountCents(), request.description(), request.lentAt(), zone);
    loan.setCounterparty(TextNormalizer.normalize(request.person()));
    loan.addEntry(source, -request.amountCents());
    loan.addEntry(accounts.get(receivableId), request.amountCents());
    return toResponse(post(loan, accounts), List.of());
  }

  @Transactional
  public LoanResponse repay(UserEntity owner, UUID loanId, LoanRepaymentRequest request) {
    ZoneId zone = validateMoment(request.receivedAt(), request.timeZone());
    MovementEntity loan = findLoanForUpdate(owner, loanId);
    requireSettles(loan, request.amountCents(), request.receivedAt());
    UUID receivableId = receivableEntry(loan).getAccount().getId();
    Map<UUID, AccountEntity> accounts = lockAccounts(owner, request.accountId(), receivableId);
    AccountEntity target = accounts.get(request.accountId());
    requireNotReceivable(target);
    AccountService.requireInNetWorth(target);

    MovementEntity repayment = movement(owner, MovementKind.TRANSFERENCIA, request.amountCents(),
        loan.getDescription(), request.receivedAt(), zone);
    repayment.setLoan(loan);
    repayment.setCounterparty(loan.getCounterparty());
    repayment.addEntry(accounts.get(receivableId), -request.amountCents());
    repayment.addEntry(target, request.amountCents());
    post(repayment, accounts);
    return withSettlements(owner, loan);
  }

  @Transactional
  public LoanResponse writeOff(UserEntity owner, UUID loanId, LoanWriteOffRequest request) {
    ZoneId zone = validateMoment(request.writtenOffAt(), request.timeZone());
    MovementEntity loan = findLoanForUpdate(owner, loanId);
    requireSettles(loan, request.amountCents(), request.writtenOffAt());
    CategoryEntity category = categoryRepository.findVisibleById(request.categoryId(), owner.getId())
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Categoria não encontrada."));
    if (category.getAppliesTo() != TransactionType.SAIDA) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Escolha uma categoria de despesa.");
    }
    UUID receivableId = receivableEntry(loan).getAccount().getId();
    Map<UUID, AccountEntity> accounts = lockAccounts(owner, receivableId);

    MovementEntity writeOff = movement(owner, MovementKind.SAIDA, request.amountCents(),
        "Não recebido de " + loan.getCounterparty(), request.writtenOffAt(), zone);
    writeOff.setLoan(loan);
    writeOff.setCounterparty(loan.getCounterparty());
    writeOff.setCategory(category);
    writeOff.addEntry(accounts.get(receivableId), -request.amountCents());
    post(writeOff, accounts);
    return withSettlements(owner, loan);
  }

  /** A conta "A receber" do usuário, criada no primeiro empréstimo. */
  private UUID receivableAccountId(UserEntity owner, UUID sourceId) {
    List<UUID> existing = accountRepository.findIdsByType(owner.getId(), AccountType.RECEIVABLE);
    if (!existing.isEmpty()) {
      return existing.getFirst();
    }
    AccountEntity source = lockAccounts(owner, sourceId).get(sourceId);
    Instant now = Instant.now();
    AccountEntity account = new AccountEntity();
    account.setOwner(owner);
    account.setLabel(availableLabel(owner));
    account.setType(AccountType.RECEIVABLE);
    account.setWealthTreatment(WealthTreatment.NET_WORTH_ONLY);
    account.setBalance(0);
    account.setOpeningBalance(0);
    // A mesma abertura da conta de origem, para não mudar o primeiro mês do gasto médio (ADR 0030).
    account.setOpenedOn(source.getOpenedOn());
    account.setCreatedAt(now);
    account.setUpdatedAt(now);
    try {
      return accountRepository.saveAndFlush(account).getId();
    } catch (DataIntegrityViolationException exception) {
      throw new ResponseStatusException(HttpStatus.CONFLICT, "Outro empréstimo foi registrado agora. Tente de novo.");
    }
  }

  /** "A receber", ou "A receber 2" e assim por diante se o usuário já usa o nome noutra conta. */
  private String availableLabel(UserEntity owner) {
    String label = RECEIVABLE_LABEL;
    for (int number = 2; accountRepository.existsWithLabelAndInstitution(owner.getId(), label, ""); number++) {
      label = RECEIVABLE_LABEL + " " + number;
    }
    return label;
  }

  /** Trava o empréstimo, para duas devoluções simultâneas não abaterem mais do que ele. */
  private MovementEntity findLoanForUpdate(UserEntity owner, UUID loanId) {
    return movementRepository.findOwnedByIdForUpdate(loanId, owner.getId(), List.of(MovementKind.TRANSFERENCIA))
        .filter(LoanService::isLoan)
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Empréstimo não encontrado."));
  }

  private static boolean isLoan(MovementEntity transfer) {
    return transfer.getLoan() == null && receivableEntry(transfer).getAccount().getType() == AccountType.RECEIVABLE;
  }

  /** A linha de entrada: num empréstimo, a da conta "A receber". */
  private static LedgerEntryEntity receivableEntry(MovementEntity transfer) {
    return entryWithSign(transfer, 1);
  }

  private static LedgerEntryEntity entryWithSign(MovementEntity transfer, int sign) {
    return transfer.getEntries().stream()
        .filter(entry -> Integer.signum(entry.getAmount()) == sign)
        .findFirst()
        .orElseThrow(() -> new IllegalStateException("Transferência " + transfer.getId() + " sem as duas linhas."));
  }

  private void requireSettles(MovementEntity loan, int amountCents, LocalDateTime occurredAt) {
    long outstanding = loan.getAmount() - movementRepository.sumSettled(loan.getId());
    if (amountCents > outstanding) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, outstanding == 0
          ? "Este empréstimo já está quitado."
          : "O valor é maior do que o que falta deste empréstimo. Se você recebeu a mais, lance a diferença como receita.");
    }
    if (OccurrenceTime.toMinutes(occurredAt).isBefore(loan.getOccurredAt())) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A data não pode ser anterior à do empréstimo.");
    }
  }

  private static ZoneId validateMoment(LocalDateTime occurredAt, String timeZone) {
    ZoneId zone = OccurrenceTime.zone(timeZone);
    OccurrenceTime.requireNotFuture(occurredAt, zone, "A data e a hora não podem ser futuras.");
    return zone;
  }

  private static MovementEntity movement(
      UserEntity owner, MovementKind kind, int amountCents, String description, LocalDateTime occurredAt, ZoneId zone) {
    MovementEntity movement = new MovementEntity();
    movement.setOwner(owner);
    movement.setKind(kind);
    movement.setAmount(amountCents);
    movement.setDescription(TextNormalizer.normalizeOptional(description));
    movement.setOccurredAt(OccurrenceTime.toMinutes(occurredAt));
    movement.setTimeZone(zone.getId());
    movement.setCreatedAt(Instant.now());
    return movement;
  }

  private MovementEntity post(MovementEntity movement, Map<UUID, AccountEntity> accounts) {
    LedgerPosting.post(movement, accounts);
    accountRepository.saveAll(accounts.values());
    return movementRepository.save(movement);
  }

  /** Sempre na ordem do id, como nas transferências, para não haver deadlock. */
  private Map<UUID, AccountEntity> lockAccounts(UserEntity owner, UUID... accountIds) {
    return Stream.of(accountIds)
        .distinct()
        .sorted()
        .map(accountId -> accountRepository.findOwnedByIdForUpdate(accountId, owner.getId())
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Carteira não encontrada.")))
        .collect(Collectors.toMap(AccountEntity::getId, Function.identity()));
  }

  private LoanResponse withSettlements(UserEntity owner, MovementEntity loan) {
    return toResponse(loan, movementRepository.findLoanSettlements(owner.getId()).stream()
        .filter(settlement -> settlement.getLoan().getId().equals(loan.getId()))
        .toList());
  }

  private static LoanResponse toResponse(MovementEntity loan, List<MovementEntity> settlements) {
    AccountEntity source = entryWithSign(loan, -1).getAccount();
    int settled = settlements.stream().mapToInt(MovementEntity::getAmount).sum();
    return new LoanResponse(
        loan.getId(), loan.getCounterparty(), loan.getDescription(), loan.getAmount(), loan.getAmount() - settled,
        loan.getOccurredAt(), loan.getTimeZone(), source.getId(), source.getLabel(),
        settlements.stream().map(LoanService::toSettlement).toList());
  }

  private static Settlement toSettlement(MovementEntity movement) {
    boolean repayment = movement.getKind() == MovementKind.TRANSFERENCIA;
    return new Settlement(
        movement.getId(),
        repayment ? SettlementType.REPAYMENT : SettlementType.WRITE_OFF,
        movement.getAmount(),
        movement.getOccurredAt(),
        repayment ? entryWithSign(movement, 1).getAccount().getLabel() : movement.getCategory().getLabel());
  }
}
