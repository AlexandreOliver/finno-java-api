package api.financas.dtos.request;

import api.financas.enums.AccountType;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;

/**
 * @param openingBalanceCents saldo na data de abertura, em centavos (ADR 0010); pode ser negativo.
 * @param openedOn            data local de abertura, como "2026-01-15": o dia a partir do qual o
 *                            saldo inicial existe (ADR 0014). Não pode ser futura.
 */
public record CreateAccountRequest(
    @NotBlank @Size(max = 100) String label,
    @NotNull AccountType type,
    @Size(max = 120) String institutionName,
    @NotNull Integer openingBalanceCents,
    @NotNull LocalDate openedOn
) { }
