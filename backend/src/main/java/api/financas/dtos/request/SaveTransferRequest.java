package api.financas.dtos.request;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;
import java.util.UUID;

public record SaveTransferRequest(
    @NotNull UUID sourceAccountId,
    @NotNull UUID targetAccountId,
    /** Valor positivo em centavos (ADR 0010). */
    @NotNull @Positive Integer amountCents,
    @NotNull LocalDate executedAt,
    @Size(max = 200) String description
) { }
