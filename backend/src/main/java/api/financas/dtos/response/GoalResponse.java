package api.financas.dtos.response;

import api.financas.enums.GoalPeriod;
import api.financas.enums.TransactionType;

import java.util.UUID;

/** Uma meta (ADR 0027). {@code categoryId} e {@code categoryLabel} são nulos na meta do total. */
public record GoalResponse(
    UUID id,
    TransactionType type,
    UUID categoryId,
    String categoryLabel,
    GoalPeriod period,
    int amountCents
) { }
