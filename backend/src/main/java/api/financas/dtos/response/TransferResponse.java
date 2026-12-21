package api.financas.dtos.response;

import api.financas.enums.AccountType;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

public record TransferResponse(
    UUID id,
    UUID sourceAccountId,
    String sourceAccountLabel,
    AccountType sourceAccountType,
    UUID targetAccountId,
    String targetAccountLabel,
    AccountType targetAccountType,
    BigDecimal amount,
    String description,
    Instant executedAt
) { }
