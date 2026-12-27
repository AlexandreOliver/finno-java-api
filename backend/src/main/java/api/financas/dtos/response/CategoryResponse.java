package api.financas.dtos.response;

import api.financas.enums.TransactionType;

import java.util.UUID;

/**
 * @param custom {@code true} para categorias criadas pelo usuário, que ele pode excluir
 *               enquanto não tiverem uso; {@code false} para as do sistema.
 * @param essential se o usuário a marcou como essencial (ADR 0040); sempre falso nas de receita.
 */
public record CategoryResponse(
    UUID id,
    String label,
    String description,
    TransactionType appliesTo,
    boolean custom,
    boolean essential
) { }
