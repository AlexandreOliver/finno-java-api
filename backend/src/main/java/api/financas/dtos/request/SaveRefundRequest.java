package api.financas.dtos.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

import java.time.LocalDateTime;
import java.util.UUID;

/**
 * Reembolso, total ou parcial, de uma compra no cartão (ADR 0042).
 *
 * @param accountId onde o dinheiro entrou: o cartão, num estorno na fatura, ou outra conta
 */
public record SaveRefundRequest(
    @NotNull UUID accountId,
    @NotNull @Positive Integer amountCents,
    @NotNull LocalDateTime receivedAt,
    @NotBlank @Size(max = 64) String timeZone
) { }
