package api.financas.persistence.summary;

import api.financas.enums.MovementKind;

import java.time.LocalDateTime;
import java.util.UUID;

/**
 * Uma linha do livro-razão para a análise financeira (ADR 0028), com o que dela já foi reembolsado (ADR 0042), o total de parcelas da movimentação
 * e se ela veio de um planejado que se repete ({@code recurring} maior que zero; ADR 0040).
 */
public record AnalysisEntry(
    LocalDateTime occurredAt,
    Integer amount,
    Integer refunded,
    UUID accountId,
    MovementKind kind,
    UUID categoryId,
    Long installments,
    Long recurring
) { }
