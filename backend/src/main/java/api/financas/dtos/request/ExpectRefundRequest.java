package api.financas.dtos.request;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

/**
 * Marca uma compra como aguardando reembolso (ADR 0042).
 *
 * @param amountCents quanto ainda se espera receber, além do que já foi reembolsado
 */
public record ExpectRefundRequest(@NotNull @Positive Integer amountCents) { }
