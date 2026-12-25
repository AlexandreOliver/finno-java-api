package api.financas.dtos.response;

import api.financas.enums.AccountType;
import api.financas.enums.PlannedFrequency;
import api.financas.enums.TransactionType;

import java.time.LocalDate;
import java.util.UUID;

/** Uma receita ou despesa planejada (ADR 0026). */
public record PlannedItemResponse(
    UUID id,
    String description,
    TransactionType type,
    int amountCents,
    UUID accountId,
    String accountLabel,
    AccountType accountType,
    UUID categoryId,
    String categoryLabel,
    PlannedFrequency frequency,
    LocalDate startsOn,
    LocalDate endsOn,
    int installments,
    boolean includePast
) { }
