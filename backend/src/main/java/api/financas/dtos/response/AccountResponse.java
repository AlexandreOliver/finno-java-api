package api.financas.dtos.response;

import api.financas.enums.AccountType;

import java.util.UUID;

/**
 * @param balanceCents saldo atual em centavos (ADR 0010); pode ser negativo.
 */
public record AccountResponse(
    UUID id,
    String label,
    AccountType type,
    String institutionName,
    int balanceCents
) { }
