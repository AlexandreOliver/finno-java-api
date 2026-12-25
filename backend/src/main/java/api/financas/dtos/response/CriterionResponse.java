package api.financas.dtos.response;

import api.financas.enums.CriterionKind;

import java.util.UUID;

/** Critério da análise financeira (ADR 0028). */
public record CriterionResponse(
    UUID id,
    CriterionKind kind,
    boolean required,
    Long amountCents,
    Integer percent,
    Integer months,
    UUID accountId,
    String accountLabel
) { }
