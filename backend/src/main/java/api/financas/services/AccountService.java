package api.financas.services;

import api.financas.domain.valueobject.Money;
import api.financas.dtos.request.CreateAccountRequest;
import api.financas.dtos.response.AccountResponse;
import api.financas.entity.AccountEntity;
import api.financas.entity.UserEntity;
import api.financas.enums.AccountType;
import api.financas.persistence.AccountRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.List;

@Service
@RequiredArgsConstructor
public class AccountService {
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
    String institutionName = normalizeInstitutionName(request);
    Instant now = Instant.now();

    AccountEntity account = new AccountEntity();
    account.setLabel(request.label().trim());
    account.setType(request.type());
    account.setInstitutionName(institutionName);
    account.setBalance(request.openingBalance().movePointRight(2).intValueExact());
    account.setCreatedAt(now);
    account.setUpdatedAt(now);
    account.setOwner(owner);

    return toResponse(accountRepository.save(account));
  }

  private static String normalizeInstitutionName(CreateAccountRequest request) {
    String institutionName = request.institutionName();
    if (request.type() == AccountType.BANK) {
      if (institutionName == null || institutionName.isBlank()) {
        throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Informe o nome do banco.");
      }
      return institutionName.trim();
    }

    if (institutionName != null && !institutionName.isBlank()) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Carteiras de dinheiro físico não possuem banco.");
    }
    return null;
  }

  private static AccountResponse toResponse(AccountEntity account) {
    return new AccountResponse(
        account.getId(),
        account.getLabel(),
        account.getType(),
        account.getInstitutionName(),
        Money.fromDb(account.getBalance()).value()
    );
  }
}
