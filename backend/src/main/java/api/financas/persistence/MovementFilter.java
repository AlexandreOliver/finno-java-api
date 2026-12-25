package api.financas.persistence;

import api.financas.enums.MovementKind;

import java.time.LocalDateTime;
import java.util.UUID;

/**
 * Critérios da lista unificada (ADR 0021). Só {@code ownerId}, {@code fromAt} e {@code toExclusive}
 * são obrigatórios; os demais, quando nulos, não filtram.
 *
 * @param accountId movimentações com alguma linha nessa conta; numa transferência, origem ou destino
 * @param search    trecho da descrição; em transferências, também do nome da conta de origem ou de destino
 */
public record MovementFilter(
    UUID ownerId,
    LocalDateTime fromAt,
    LocalDateTime toExclusive,
    MovementKind kind,
    UUID accountId,
    UUID categoryId,
    String search
) { }
