package api.financas.dtos.request;

import api.financas.enums.TransactionType;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;
import java.util.UUID;

public record SaveTransactionRequest(
    @NotBlank @Size(max = 200) String description,
    @NotNull TransactionType type,
    /** Valor positivo em centavos (ADR 0010). */
    @NotNull @Positive Integer amountCents,
    @NotNull LocalDate paidAt,
    @NotNull UUID accountId,
    @NotNull UUID categoryId
) { }
