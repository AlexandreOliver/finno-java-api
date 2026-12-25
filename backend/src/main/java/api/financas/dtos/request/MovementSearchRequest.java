package api.financas.dtos.request;

import api.financas.enums.MovementKind;

import java.time.LocalDate;
import java.util.UUID;

/**
 * Parâmetros de {@code GET /api/v1/movements} (ADR 0021). Todos são opcionais; limites de página,
 * tamanho e busca são os de {@link TransactionSearchRequest}.
 *
 * @param accountId movimentações com alguma linha nessa conta; numa transferência, origem ou destino
 * @param q         trecho da descrição; em transferências, também do nome das contas
 */
public record MovementSearchRequest(
    LocalDate from,
    LocalDate to,
    MovementKind type,
    UUID accountId,
    UUID categoryId,
    String q,
    Integer page,
    Integer size
) { }
