package api.financas.dtos.response;

import java.util.List;

/**
 * Uma página de movimentações. {@code totalElements}, {@code revenueCents} e {@code expenseCents}
 * valem para o filtro inteiro, não só para a página.
 */
public record TransactionPageResponse(
    List<TransactionResponse> items,
    int page,
    int size,
    long totalElements,
    int totalPages,
    long revenueCents,
    long expenseCents
) { }
