package api.financas.persistence;

import api.financas.enums.TransactionType;

import java.time.LocalDateTime;
import java.util.UUID;

/**
 * Critérios da listagem de movimentações. Só {@code ownerId}, {@code fromAt} e {@code toExclusive}
 * são obrigatórios; os demais, quando nulos, não filtram.
 *
 * @param search trecho procurado na descrição, sem diferenciar maiúsculas de minúsculas
 */
public record TransactionFilter(
    UUID ownerId,
    LocalDateTime fromAt,
    LocalDateTime toExclusive,
    TransactionType type,
    UUID accountId,
    UUID categoryId,
    String search
) { }
