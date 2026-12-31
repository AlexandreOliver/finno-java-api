package api.financas.dtos.response;

import api.financas.enums.AccountType;

import com.fasterxml.jackson.annotation.JsonFormat;

import java.time.LocalDateTime;
import java.util.UUID;

public record TransferResponse(
    UUID id,
    UUID sourceAccountId,
    String sourceAccountLabel,
    AccountType sourceAccountType,
    UUID targetAccountId,
    String targetAccountLabel,
    AccountType targetAccountType,
    int amountCents,
    String description,
    /** Data e hora local com minutos, como "2026-12-20T14:35" (ADR 0011). */
    @JsonFormat(pattern = "yyyy-MM-dd'T'HH:mm")
    LocalDateTime executedAt,
    String timeZone,
    /** A categoria da despesa, numa recarga; nula nas demais (ADR 0043). */
    UUID categoryId,
    String categoryLabel
) { }
