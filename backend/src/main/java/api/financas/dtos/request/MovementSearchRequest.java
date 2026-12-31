package api.financas.dtos.request;

import api.financas.enums.MovementKind;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * Parâmetros de {@code GET /api/v1/movements} (ADR 0021). Todos são opcionais. A página começa em 0;
 * o tamanho vai de 1 a {@link #MAX_SIZE}, com {@link #DEFAULT_SIZE} quando não informado; a busca tem
 * no máximo {@link #MAX_QUERY_LENGTH} caracteres (ADR 0012).
 *
 * @param accountIds movimentações com alguma linha numa dessas contas; numa transferência, origem ou destino
 * @param q          trecho da descrição; em transferências, também do nome das contas
 * @param awaitingRefund só compras que aguardam reembolso (ADR 0042)
 * @param timeZone   fuso IANA de quem consulta, para saber qual é o mês corrente: a lista não passa do fim dele
 */
public record MovementSearchRequest(
    LocalDate from,
    LocalDate to,
    MovementKind type,
    List<UUID> accountIds,
    UUID categoryId,
    String q,
    Integer page,
    Integer size,
    boolean awaitingRefund,
    String timeZone
) {
  public static final int DEFAULT_SIZE = 50;
  public static final int MAX_SIZE = 100;
  public static final int MAX_QUERY_LENGTH = 200;
}
