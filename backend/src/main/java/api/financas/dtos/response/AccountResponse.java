package api.financas.dtos.response;

import api.financas.enums.AccountType;

import java.math.BigDecimal;
import java.util.UUID;

public record AccountResponse(
    UUID id,
    String label,
    AccountType type,
    String institutionName,
    BigDecimal balance
) { }
