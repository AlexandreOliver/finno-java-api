package api.financas.services;

import api.financas.domain.valueobject.Money;
import api.financas.dtos.response.TransactionResponse;
import api.financas.entity.TransactionEntity;
import api.financas.entity.UserEntity;
import api.financas.persistence.TransactionRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;

@Service
@RequiredArgsConstructor
public class TransactionService {
  private static final ZoneId FINANCIAL_ZONE = ZoneId.of("America/Sao_Paulo");

  private final TransactionRepository transactionRepository;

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
}
