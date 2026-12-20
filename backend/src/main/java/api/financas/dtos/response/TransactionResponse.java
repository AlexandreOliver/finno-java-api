package api.financas.dtos.response;

import api.financas.enums.AccountType;
import api.financas.enums.TransactionType;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

public record TransactionResponse(
    UUID id,
    String description,
    TransactionType type,
    BigDecimal amount,
    Instant paidAt,
    UUID accountId,
    String accountLabel,
    AccountType accountType,
    UUID categoryId,
    String categoryLabel
) { }
