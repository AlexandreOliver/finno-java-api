package api.financas.dtos.response;

import api.financas.enums.AccountType;
import api.financas.enums.TransactionType;

import com.fasterxml.jackson.annotation.JsonFormat;

import java.time.LocalDateTime;
import java.util.UUID;

public record TransactionResponse(
    UUID id,
    String description,
    TransactionType type,
    int amountCents,
    /** Data e hora local com minutos, como "2026-12-20T14:35" (ADR 0011). */
    @JsonFormat(pattern = "yyyy-MM-dd'T'HH:mm")
    LocalDateTime paidAt,
    String timeZone,
    UUID accountId,
    String accountLabel,
    AccountType accountType,
    UUID categoryId,
    String categoryLabel,
    /** Número de parcelas; 1 quando não é parcelada (ADR 0025). */
    int installments
) { }
