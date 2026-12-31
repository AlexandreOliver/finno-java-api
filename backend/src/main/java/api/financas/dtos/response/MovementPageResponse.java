package api.financas.dtos.response;

import java.util.List;

/**
 * Uma página da lista unificada (ADR 0021). Os totais valem para o filtro inteiro, não só para a
 * página. Transferências não entram em {@code revenueCents} nem em {@code expenseCents}.
 *
 * @param transfersCents soma dos valores das transferências do filtro
 * @param refundsCents   soma dos reembolsos do filtro; {@code expenseCents} já vem sem o reembolsado (ADR 0042)
 */
public record MovementPageResponse(
    List<MovementResponse> items,
    int page,
    int size,
    long totalElements,
    int totalPages,
    long revenueCents,
    long expenseCents,
    long transfersCents,
    long refundsCents
) { }
