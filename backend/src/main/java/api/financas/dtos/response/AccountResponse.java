package api.financas.dtos.response;

import api.financas.enums.AccountType;

import java.time.LocalDate;
import java.util.UUID;

/**
 * @param balanceCents        saldo atual em centavos (ADR 0010); pode ser negativo.
 * @param openingBalanceCents saldo na data de abertura (ADR 0014).
 * @param openedOn            data local de abertura, como "2026-01-15".
 */
public record AccountResponse(
    UUID id,
    String label,
    AccountType type,
    String institutionName,
    int balanceCents,
    int openingBalanceCents,
    LocalDate openedOn
) { }
