package api.financas.services;

import api.financas.dtos.request.CreateAccountRequest;
import api.financas.dtos.request.UpdateAccountRequest;
import api.financas.dtos.response.AccountResponse;
import api.financas.entity.AccountEntity;
import api.financas.entity.UserEntity;
import api.financas.enums.AccountType;
import api.financas.enums.WealthTreatment;
import api.financas.persistence.AccountRepository;
import api.financas.persistence.LedgerEntryRepository;
import api.financas.persistence.PlannedItemRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class AccountService {
  private static final LocalDate EARLIEST_OPENING = LocalDate.of(1970, 1, 1);
  private static final String DUPLICATED_ACCOUNT = "Você já tem um local com esse nome nessa instituição.";

  private final AccountRepository accountRepository;
  private final LedgerEntryRepository ledgerEntryRepository;
  private final PlannedItemRepository plannedItemRepository;

  @Transactional(readOnly = true)
  public List<AccountResponse> findAll(UserEntity owner) {
    Map<UUID, Long> upcoming = upcomingByAccount(owner.getId());
    return accountRepository.findAllByOwner_IdOrderByCreatedAtAsc(owner.getId())
        .stream()
        .map(account -> toResponse(account, upcoming.getOrDefault(account.getId(), 0L)))
        .toList();
  }

  /**
   * Parcelas de meses futuros por conta (ADR 0025). O saldo guardado conta todas as linhas, para a
   * regra do livro-razão continuar valendo (ADR 0020); o saldo mostrado desconta estas.
   */
  Map<UUID, Long> upcomingByAccount(UUID ownerId) {
    return ledgerEntryRepository.sumUpcomingByAccount(ownerId)
        .stream()
        .collect(Collectors.toMap(
            LedgerEntryRepository.AccountUpcomingTotal::getAccountId,
            LedgerEntryRepository.AccountUpcomingTotal::getTotalCents
        ));
  }

  @Transactional
  public AccountResponse create(UserEntity owner, CreateAccountRequest request) {
    String label = TextNormalizer.normalize(request.label());
    if (label.isEmpty()) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Informe o nome do local.");
    }
    if (request.type() == AccountType.RECEIVABLE) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A conta de empréstimos é criada no primeiro empréstimo.");
    }
    String institutionName = normalizeInstitutionName(request.type(), request.institutionName());
    requireValidOpeningDate(request.openedOn());
    requireCardDays(request.type(), request.closingDay(), request.dueDay());
    boolean reserve = Boolean.TRUE.equals(request.emergencyReserve());
    requireReserveAllowed(request.type(), reserve);
    boolean available = Boolean.TRUE.equals(request.countsAsAvailable());
    requireAvailableAllowed(request.type(), reserve, available);
    WealthTreatment treatment = request.wealthTreatment() == null
        ? defaultTreatment(request.type(), reserve, available) : request.wealthTreatment();
    requireTreatmentAllowed(request.type(), reserve, treatment);
    if (accountRepository.existsWithLabelAndInstitution(
        owner.getId(), label, institutionName == null ? "" : institutionName)) {
      throw new ResponseStatusException(HttpStatus.CONFLICT, DUPLICATED_ACCOUNT);
    }
    Instant now = Instant.now();

    AccountEntity account = new AccountEntity();
    account.setLabel(label);
    account.setType(request.type());
    account.setWealthTreatment(treatment);
    account.setInstitutionName(institutionName);
    account.setBalance(request.openingBalanceCents());
    account.setOpeningBalance(request.openingBalanceCents());
    account.setOpenedOn(request.openedOn());
    account.setClosingDay(request.closingDay());
    account.setDueDay(request.dueDay());
    account.setEmergencyReserve(reserve);
    account.setCreatedAt(now);
    account.setUpdatedAt(now);
    account.setOwner(owner);

    try {
      // saveAndFlush faz o índice único agir aqui, caso outra requisição crie o mesmo local.
      return toResponse(accountRepository.saveAndFlush(account), 0);
    } catch (DataIntegrityViolationException exception) {
      throw new ResponseStatusException(HttpStatus.CONFLICT, DUPLICATED_ACCOUNT);
    }
  }

  /**
   * Substitui nome, instituição, saldo inicial e data de abertura (ADR 0015). O tipo só muda para
   * caixinha, mantendo os lançamentos (ADR 0044).
   * O saldo atual muda pela mesma diferença do saldo inicial, porque é o saldo inicial mais os
   * lançamentos, que não mudam aqui.
   */
  @Transactional
  public AccountResponse update(UserEntity owner, UUID accountId, UpdateAccountRequest request) {
    AccountEntity account = findForUpdate(owner, accountId);
    if (account.getType() == AccountType.RECEIVABLE) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A conta de empréstimos não pode ser editada.");
    }
    AccountType type = request.type() == null ? account.getType() : request.type();
    requireTypeChangeAllowed(account.getType(), type);
    String label = TextNormalizer.normalize(request.label());
    if (label.isEmpty()) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Informe o nome do local.");
    }
    String institutionName = normalizeInstitutionName(type, request.institutionName());
    requireValidOpeningDate(request.openedOn());
    requireCardDays(type, request.closingDay(), request.dueDay());
    boolean reserve = request.emergencyReserve() == null ? account.isEmergencyReserve() : request.emergencyReserve();
    requireReserveAllowed(type, reserve);
    requireAvailableAllowed(type, reserve, Boolean.TRUE.equals(request.countsAsAvailable()));
    WealthTreatment treatment = treatmentAfter(account, request, reserve);
    requireTreatmentAllowed(type, reserve, treatment);
    requireTreatmentChangeAllowed(account, treatment);
    if (accountRepository.existsWithLabelAndInstitutionExcept(
        owner.getId(), accountId, label, institutionName == null ? "" : institutionName)) {
      throw new ResponseStatusException(HttpStatus.CONFLICT, DUPLICATED_ACCOUNT);
    }

    int balance;
    try {
      long openingChange = (long) request.openingBalanceCents() - account.getOpeningBalance();
      balance = Math.toIntExact(account.getBalance() + openingChange);
    } catch (ArithmeticException exception) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "O saldo excede o limite suportado.");
    }

    account.setLabel(label);
    account.setType(type);
    account.setInstitutionName(institutionName);
    account.setOpeningBalance(request.openingBalanceCents());
    account.setOpenedOn(request.openedOn());
    account.setClosingDay(request.closingDay());
    account.setDueDay(request.dueDay());
    account.setEmergencyReserve(reserve);
    account.setWealthTreatment(treatment);
    account.setBalance(balance);
    account.setUpdatedAt(Instant.now());

    try {
      AccountEntity saved = accountRepository.saveAndFlush(account);
      return toResponse(saved, upcomingByAccount(owner.getId()).getOrDefault(saved.getId(), 0L));
    } catch (DataIntegrityViolationException exception) {
      throw new ResponseStatusException(HttpStatus.CONFLICT, DUPLICATED_ACCOUNT);
    }
  }

  /**
   * Exclui o local só se o saldo for zero e não houver movimentações nem transferências nele
   * (ADR 0015). A conta fica travada durante a verificação, como nos lançamentos, então nenhum
   * lançamento novo entra entre a verificação e a exclusão.
   */
  @Transactional
  public void delete(UserEntity owner, UUID accountId) {
    AccountEntity account = findForUpdate(owner, accountId);
    if (account.getBalance() != 0) {
      throw new ResponseStatusException(
          HttpStatus.CONFLICT,
          "Só é possível excluir um local com saldo zero. Transfira ou registre o que ainda há nele antes."
      );
    }
    if (ledgerEntryRepository.existsByAccount_Id(accountId)) {
      throw new ResponseStatusException(
          HttpStatus.CONFLICT,
          "Este local tem movimentações ou transferências registradas e não pode ser excluído."
      );
    }
    if (plannedItemRepository.existsByAccount_Id(accountId)) {
      throw new ResponseStatusException(
          HttpStatus.CONFLICT,
          "Este local é usado por receitas ou despesas planejadas. Exclua ou mude os planejados antes."
      );
    }
    accountRepository.delete(account);
  }

  private AccountEntity findForUpdate(UserEntity owner, UUID accountId) {
    return accountRepository.findOwnedByIdForUpdate(accountId, owner.getId())
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Local não encontrado."));
  }

  /**
   * A instituição é opcional para contas bancárias e investimentos e proibida para dinheiro em espécie
   * (ADR 0009). Em branco vira {@code null}.
   */
  private static String normalizeInstitutionName(AccountType type, String rawInstitutionName) {
    String institutionName = TextNormalizer.normalizeOptional(rawInstitutionName);
    if (type == AccountType.CASH && institutionName != null) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Dinheiro em espécie não tem instituição.");
    }
    return institutionName;
  }

  /** O cartão é uma dívida, não dinheiro guardado: não pode ser reserva de emergência (ADR 0030). */
  private static void requireReserveAllowed(AccountType type, boolean reserve) {
    if (reserve && type == AccountType.CREDIT_CARD) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "O cartão de crédito não pode ser reserva de emergência.");
    }
  }

  /**
   * Só um investimento escolhe se é disponível (ADR 0037): a reserva nunca é, e as outras contas
   * sempre são.
   */
  private static void requireAvailableAllowed(AccountType type, boolean reserve, boolean available) {
    if (available && (type != AccountType.INVESTMENT || reserve)) {
      throw new ResponseStatusException(
          HttpStatus.BAD_REQUEST, "Só um investimento que não é reserva pode ser marcado como saldo disponível.");
    }
  }

  /** Sem uma escolha, só os investimentos e a reserva ficam fora do disponível (ADR 0043). */
  private static WealthTreatment defaultTreatment(AccountType type, boolean reserve, boolean available) {
    return reserve || (type == AccountType.INVESTMENT && !available)
        ? WealthTreatment.NET_WORTH_ONLY : WealthTreatment.AVAILABLE;
  }

  /**
   * O tratamento depois da edição. Sem um explícito, mantém o atual, mas a reserva vai para só patrimônio, a
   * conta que deixa de ser reserva volta ao padrão do tipo, e {@code countsAsAvailable} ainda decide num investimento.
   */
  private static WealthTreatment treatmentAfter(AccountEntity account, UpdateAccountRequest request, boolean reserve) {
    if (request.wealthTreatment() != null) {
      return request.wealthTreatment();
    }
    boolean reserveChanged = reserve != account.isEmergencyReserve();
    boolean chosen = account.getType() == AccountType.INVESTMENT && request.countsAsAvailable() != null
        && account.getWealthTreatment() != WealthTreatment.OUTSIDE;
    return reserve || reserveChanged || chosen
        ? defaultTreatment(account.getType(), reserve, Boolean.TRUE.equals(request.countsAsAvailable()))
        : account.getWealthTreatment();
  }

  /** Banco e espécie viram caixinha; nenhum outro tipo muda, nem a caixinha volta (ADR 0044). */
  private static void requireTypeChangeAllowed(AccountType current, AccountType next) {
    boolean becomesPot = next == AccountType.POT && (current == AccountType.BANK || current == AccountType.CASH);
    if (next != current && !becomesPot) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Só uma conta de banco ou espécie muda de tipo, e só para caixinha.");
    }
  }

  /**
   * A dívida do cartão sempre desconta do disponível, a reserva conta só no patrimônio (ADR 0043), e a caixinha
   * nunca é disponível (ADR 0044).
   */
  private static void requireTreatmentAllowed(AccountType type, boolean reserve, WealthTreatment treatment) {
    if (type == AccountType.CREDIT_CARD && treatment != WealthTreatment.AVAILABLE) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "O cartão de crédito sempre conta no saldo disponível.");
    }
    if (type == AccountType.POT && treatment == WealthTreatment.AVAILABLE) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Escolha se a caixinha conta só no patrimônio ou fica fora dele.");
    }
    if (reserve && treatment != WealthTreatment.NET_WORTH_ONLY) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A reserva de emergência conta só no patrimônio.");
    }
  }

  /**
   * Entrar ou sair de fora do patrimônio muda o que é despesa: com lançamentos ou planejados na conta, os meses
   * passados deixariam de bater (ADR 0043). A conta está travada, então nenhum lançamento entra no meio.
   */
  private void requireTreatmentChangeAllowed(AccountEntity account, WealthTreatment treatment) {
    boolean crosses = (account.getWealthTreatment() == WealthTreatment.OUTSIDE) != (treatment == WealthTreatment.OUTSIDE);
    if (crosses && (ledgerEntryRepository.existsByAccount_Id(account.getId())
        || plannedItemRepository.existsByAccount_Id(account.getId()))) {
      throw new ResponseStatusException(
          HttpStatus.CONFLICT, "Esta conta já tem lançamentos ou planejados e não pode entrar no patrimônio nem sair dele.");
    }
  }

  /** Empréstimos, reembolsos, planejados e o simulador só usam dinheiro que está no patrimônio (ADR 0043). */
  static void requireInNetWorth(AccountEntity account) {
    if (account.getWealthTreatment() == WealthTreatment.OUTSIDE) {
      throw new ResponseStatusException(
          HttpStatus.BAD_REQUEST, "Uma conta fora do patrimônio só recebe recargas e os lançamentos dela.");
    }
  }

  /** O cartão precisa dos dias de fechamento e de vencimento, de 1 a 31; os outros tipos, não os têm (ADR 0025). */
  private static void requireCardDays(AccountType type, Integer closingDay, Integer dueDay) {
    if (type != AccountType.CREDIT_CARD) {
      if (closingDay != null || dueDay != null) {
        throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Só o cartão de crédito tem fechamento e vencimento.");
      }
      return;
    }
    if (closingDay == null || dueDay == null) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Informe os dias de fechamento e de vencimento do cartão.");
    }
    if (closingDay < 1 || closingDay > 31 || dueDay < 1 || dueDay > 31) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Os dias de fechamento e de vencimento vão de 1 a 31.");
    }
  }

  /**
   * A abertura não pode ser futura. Sem o fuso de quem cadastra, o limite é o dia seguinte em UTC,
   * que é a data mais adiantada possível em qualquer fuso.
   */
  private static void requireValidOpeningDate(LocalDate openedOn) {
    if (openedOn.isBefore(EARLIEST_OPENING)) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A data de abertura deve ser a partir de 1970.");
    }
    if (openedOn.isAfter(LocalDate.now(ZoneOffset.UTC).plusDays(1))) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A data de abertura não pode ser futura.");
    }
  }

  private static AccountResponse toResponse(AccountEntity account, long upcomingCents) {
    return new AccountResponse(
        account.getId(),
        account.getLabel(),
        account.getType(),
        account.getInstitutionName(),
        (int) (account.getBalance() - upcomingCents),
        (int) upcomingCents,
        account.getOpeningBalance(),
        account.getOpenedOn(),
        account.getClosingDay(),
        account.getDueDay(),
        account.isEmergencyReserve(),
        account.isCountsAsAvailable(),
        account.getWealthTreatment()
    );
  }
}
