package api.financas.services;

import api.financas.dtos.request.SaveCriterionRequest;
import api.financas.dtos.response.CriterionResponse;
import api.financas.entity.AccountEntity;
import api.financas.entity.CriterionEntity;
import api.financas.entity.UserEntity;
import api.financas.enums.AccountType;
import api.financas.enums.CriterionKind;
import api.financas.persistence.AccountRepository;
import api.financas.persistence.CriterionRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.List;
import java.util.Objects;
import java.util.UUID;

/**
 * Critérios da análise financeira (ADR 0028): um de cada tipo e, no teto da fatura, um por cartão.
 * Cada tipo aceita só os parâmetros dele.
 */
@Service
@RequiredArgsConstructor
public class CriterionService {
  private final CriterionRepository criterionRepository;
  private final AccountRepository accountRepository;

  @Transactional(readOnly = true)
  public List<CriterionResponse> findAll(UserEntity owner) {
    return criterionRepository.findAllOwned(owner.getId()).stream().map(CriterionService::toResponse).toList();
  }

  @Transactional
  public CriterionResponse create(UserEntity owner, SaveCriterionRequest request) {
    AccountEntity card = request.kind() == CriterionKind.CARD_INVOICE_CEILING ? cardOf(owner, request.accountId()) : null;
    if (request.kind() != CriterionKind.CARD_INVOICE_CEILING && request.accountId() != null) {
      throw badRequest("Só o teto da fatura usa um cartão.");
    }
    boolean exists = criterionRepository.findAllOwned(owner.getId()).stream()
        .anyMatch(criterion -> criterion.getKind() == request.kind()
            && Objects.equals(criterion.getAccount() == null ? null : criterion.getAccount().getId(), request.accountId()));
    if (exists) {
      throw new ResponseStatusException(
          HttpStatus.CONFLICT,
          card == null ? "Já existe um critério desse tipo. Edite o que existe." : "Esse cartão já tem um teto de fatura. Edite o que existe."
      );
    }
    CriterionEntity criterion = new CriterionEntity();
    criterion.setOwner(owner);
    criterion.setKind(request.kind());
    criterion.setAccount(card);
    criterion.setCreatedAt(Instant.now());
    apply(criterion, request);
    return toResponse(criterionRepository.save(criterion));
  }

  /** Muda se é obrigatório e os parâmetros. O tipo e o cartão não mudam. */
  @Transactional
  public CriterionResponse update(UserEntity owner, UUID id, SaveCriterionRequest request) {
    CriterionEntity criterion = findOwned(owner, id);
    if (request.kind() != criterion.getKind()) {
      throw badRequest("O tipo do critério não muda. Exclua e crie outro.");
    }
    UUID cardId = criterion.getAccount() == null ? null : criterion.getAccount().getId();
    if (request.accountId() != null && !request.accountId().equals(cardId)) {
      throw badRequest("O cartão do critério não muda. Exclua e crie outro.");
    }
    apply(criterion, request);
    return toResponse(criterionRepository.save(criterion));
  }

  @Transactional
  public void delete(UserEntity owner, UUID id) {
    criterionRepository.delete(findOwned(owner, id));
  }

  private static void apply(CriterionEntity criterion, SaveCriterionRequest request) {
    Long amount = request.amountCents();
    Integer percent = request.percent();
    Integer months = request.months();
    switch (request.kind()) {
      case MIN_SURPLUS -> {
        requireAmount(amount, true);
        requireAbsent(percent, months);
      }
      case MIN_RESERVE -> {
        if ((amount == null) == (months == null)) {
          throw badRequest("Informe a reserva mínima em reais ou em meses de despesa, um dos dois.");
        }
        if (amount != null) {
          requireAmount(amount, true);
        } else if (months < 1 || months > 60) {
          throw badRequest("A reserva em meses vai de 1 a 60.");
        }
        requireAbsent(percent, null);
      }
      case CATEGORY_GOALS, TOTAL_SPENDING_GOALS, REVENUE_GOALS -> {
        if (amount != null || percent != null || months != null) {
          throw badRequest("Esse critério usa as metas e não tem parâmetros.");
        }
      }
      case MIN_SAVINGS_RATE, MAX_INSTALLMENT_LOAD -> {
        if (percent == null || percent < 1 || percent > 100) {
          throw badRequest("Informe a porcentagem, de 1 a 100.");
        }
        if (amount != null || months != null) {
          throw badRequest("Esse critério usa só a porcentagem.");
        }
      }
      case CARD_INVOICE_CEILING -> {
        requireAmount(amount, false);
        requireAbsent(percent, months);
      }
    }
    criterion.setRequired(request.required());
    criterion.setAmountCents(amount);
    criterion.setPercent(percent);
    criterion.setMonths(months);
    criterion.setUpdatedAt(Instant.now());
  }

  private static void requireAmount(Long amount, boolean zeroAllowed) {
    if (amount == null || amount < 0 || (!zeroAllowed && amount == 0)) {
      throw badRequest(zeroAllowed ? "Informe o valor, zero ou mais." : "Informe o valor, maior que zero.");
    }
  }

  private static void requireAbsent(Integer percent, Integer months) {
    if (percent != null || months != null) {
      throw badRequest("Esse critério usa só o valor em reais.");
    }
  }

  private AccountEntity cardOf(UserEntity owner, UUID accountId) {
    if (accountId == null) {
      throw badRequest("Escolha o cartão.");
    }
    AccountEntity account = accountRepository.findById(accountId)
        .filter(found -> found.getOwner().getId().equals(owner.getId()))
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Local não encontrado."));
    if (account.getType() != AccountType.CREDIT_CARD) {
      throw badRequest("O teto da fatura vale só para cartões de crédito.");
    }
    return account;
  }

  private CriterionEntity findOwned(UserEntity owner, UUID id) {
    return criterionRepository.findById(id)
        .filter(criterion -> criterion.getOwner().getId().equals(owner.getId()))
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Critério não encontrado."));
  }

  private static ResponseStatusException badRequest(String message) {
    return new ResponseStatusException(HttpStatus.BAD_REQUEST, message);
  }

  static CriterionResponse toResponse(CriterionEntity criterion) {
    AccountEntity account = criterion.getAccount();
    return new CriterionResponse(
        criterion.getId(),
        criterion.getKind(),
        criterion.getRequired(),
        criterion.getAmountCents(),
        criterion.getPercent(),
        criterion.getMonths(),
        account == null ? null : account.getId(),
        account == null ? null : account.getLabel()
    );
  }
}
