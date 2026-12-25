package api.financas.dtos.request;

import api.financas.enums.TransactionType;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

import java.time.LocalDateTime;
import java.util.UUID;

public record SaveTransactionRequest(
    @NotBlank @Size(max = 200) String description,
    @NotNull TransactionType type,
    /** Valor positivo em centavos (ADR 0010). */
    @NotNull @Positive Integer amountCents,
    /** Data e hora local, como "2026-12-20T14:35" (ADR 0011). */
    @NotNull LocalDateTime paidAt,
    /** Fuso IANA de quem registra, como "America/Sao_Paulo". */
    @NotBlank @Size(max = 64) String timeZone,
    @NotNull UUID accountId,
    @NotNull UUID categoryId,
    /** Parcelas de uma despesa no cartão, de 1 a 48; nulo vale 1 (ADR 0025). */
    Integer installments
) { }
