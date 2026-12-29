package api.financas.dtos.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

import java.time.LocalDateTime;
import java.util.UUID;

/**
 * Dinheiro emprestado a outra pessoa (ADR 0041).
 *
 * @param accountId   de onde o dinheiro saiu
 * @param lentAt      data e hora local, como "2026-12-20T14:35" (ADR 0011)
 * @param person      nome de quem recebeu
 * @param description observação opcional
 */
public record SaveLoanRequest(
    @NotNull UUID accountId,
    @NotNull @Positive Integer amountCents,
    @NotNull LocalDateTime lentAt,
    @NotBlank @Size(max = 64) String timeZone,
    @NotBlank @Size(max = 100) String person,
    @Size(max = 200) String description
) { }
