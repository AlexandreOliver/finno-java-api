package api.financas.persistence.summary;

import api.financas.enums.MovementKind;

import java.time.LocalDateTime;
import java.util.UUID;

/**
 * Uma receita, despesa ou parcela para o calendário (ADR 0036).
 *
 * @param purchasedAt  data da movimentação; numa parcela, a da compra
 * @param accountId    conta da linha
 * @param installments total de linhas da movimentação: mais de uma é uma compra parcelada
 * @param planned      quantas ocorrências de planejados foram lançadas com esta movimentação
 */
public record CalendarEntry(
    LocalDateTime occurredAt,
    LocalDateTime purchasedAt,
    Integer amount,
    MovementKind kind,
    String description,
    String categoryLabel,
    UUID accountId,
    Long installments,
    Long planned
) { }
