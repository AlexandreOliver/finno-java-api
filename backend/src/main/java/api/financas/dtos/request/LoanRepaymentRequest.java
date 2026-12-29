package api.financas.dtos.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

import java.time.LocalDateTime;
import java.util.UUID;

/**
 * Devolução, total ou parcial, de um empréstimo (ADR 0041).
 *
 * @param accountId onde o dinheiro entrou
 */
public record LoanRepaymentRequest(
    @NotNull UUID accountId,
    @NotNull @Positive Integer amountCents,
    @NotNull LocalDateTime receivedAt,
    @NotBlank @Size(max = 64) String timeZone
) { }
