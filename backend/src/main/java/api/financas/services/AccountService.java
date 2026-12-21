package api.financas.services;

import api.financas.dtos.request.CreateAccountRequest;
import api.financas.dtos.response.AccountResponse;
import api.financas.entity.AccountEntity;
import api.financas.entity.UserEntity;
import api.financas.enums.AccountType;
import api.financas.persistence.AccountRepository;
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

@Service
@RequiredArgsConstructor
public class AccountService {
  private static final LocalDate EARLIEST_OPENING = LocalDate.of(1970, 1, 1);
  private static final String DUPLICATED_ACCOUNT = "Você já tem um local com esse nome nessa instituição.";

  private final AccountRepository accountRepository;

  @Transactional(readOnly = true)
  public List<AccountResponse> findAll(UserEntity owner) {
    return accountRepository.findAllByOwner_IdOrderByCreatedAtAsc(owner.getId())
        .stream()
        .map(AccountService::toResponse)
        .toList();
  }

  @Transactional
  public AccountResponse create(UserEntity owner, CreateAccountRequest request) {
    String label = TextNormalizer.normalize(request.label());
    if (label.isEmpty()) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Informe o nome do local.");
    }
    String institutionName = normalizeInstitutionName(request);
    requireValidOpeningDate(request.openedOn());
    if (accountRepository.existsWithLabelAndInstitution(
        owner.getId(), label, institutionName == null ? "" : institutionName)) {
      throw new ResponseStatusException(HttpStatus.CONFLICT, DUPLICATED_ACCOUNT);
    }
    Instant now = Instant.now();

    AccountEntity account = new AccountEntity();
    account.setLabel(label);
    account.setType(request.type());
    account.setInstitutionName(institutionName);
    account.setBalance(request.openingBalanceCents());
    account.setOpeningBalance(request.openingBalanceCents());
    account.setOpenedOn(request.openedOn());
    account.setCreatedAt(now);
    account.setUpdatedAt(now);
    account.setOwner(owner);

    try {
      // saveAndFlush faz o índice único agir aqui, caso outra requisição crie o mesmo local.
      return toResponse(accountRepository.saveAndFlush(account));
    } catch (DataIntegrityViolationException exception) {
      throw new ResponseStatusException(HttpStatus.CONFLICT, DUPLICATED_ACCOUNT);
    }
  }

  /**
   * A instituição é opcional para contas bancárias e proibida para dinheiro em espécie
   * (ADR 0009). Em branco vira {@code null}.
   */
  private static String normalizeInstitutionName(CreateAccountRequest request) {
    String institutionName = TextNormalizer.normalizeOptional(request.institutionName());
    if (request.type() == AccountType.CASH && institutionName != null) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Dinheiro em espécie não tem instituição.");
    }
    return institutionName;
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

  private static AccountResponse toResponse(AccountEntity account) {
    return new AccountResponse(
        account.getId(),
        account.getLabel(),
        account.getType(),
        account.getInstitutionName(),
        account.getBalance(),
        account.getOpeningBalance(),
        account.getOpenedOn()
    );
  }
}
