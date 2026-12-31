package api.financas.persistence;

import api.financas.enums.MovementKind;

import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

/**
 * Critérios da lista unificada (ADR 0021). Só {@code ownerId}, {@code fromAt} e {@code toExclusive}
 * são obrigatórios; os demais, quando nulos (ou sem nenhuma conta), não filtram.
 *
 * @param accountIds movimentações com alguma linha numa dessas contas; numa transferência, origem ou destino
 * @param search     trecho da descrição; em transferências, também do nome da conta de origem ou de destino
 * @param awaitingRefund só compras que aguardam reembolso (ADR 0042)
 */
public record MovementFilter(
    UUID ownerId,
    LocalDateTime fromAt,
    LocalDateTime toExclusive,
    MovementKind kind,
    List<UUID> accountIds,
    UUID categoryId,
    String search,
    boolean awaitingRefund
) { }
