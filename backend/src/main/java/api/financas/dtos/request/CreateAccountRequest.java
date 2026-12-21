package api.financas.dtos.request;

import api.financas.enums.AccountType;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/**
 * @param openingBalanceCents saldo inicial em centavos (ADR 0010); pode ser negativo.
 */
public record CreateAccountRequest(
    @NotBlank @Size(max = 100) String label,
    @NotNull AccountType type,
    @Size(max = 120) String institutionName,
    @NotNull Integer openingBalanceCents
) { }
