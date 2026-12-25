package api.financas.dtos.request;

import api.financas.enums.CriterionKind;
import jakarta.validation.constraints.NotNull;

import java.util.UUID;

/**
 * Criação ou edição de um critério (ADR 0028). Os parâmetros dependem do tipo: valor em centavos
 * (sobra, reserva, teto da fatura), porcentagem (poupança, parcelas), meses (reserva) e o cartão
 * (teto da fatura). Na edição, o tipo e o cartão não mudam.
 */
public record SaveCriterionRequest(
    @NotNull CriterionKind kind,
    @NotNull Boolean required,
    Long amountCents,
    Integer percent,
    Integer months,
    UUID accountId
) { }
