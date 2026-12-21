package api.financas.dtos.request;

import api.financas.enums.TransactionType;

import java.time.LocalDate;
import java.util.UUID;

/**
 * Parâmetros de {@code GET /api/v1/transactions}. Todos são opcionais.
 *
 * @param from       primeiro dia, inclusivo, comparado com a data local de cada movimentação
 * @param to         último dia, inclusivo
 * @param q          trecho da descrição; maiúsculas e minúsculas são iguais
 * @param page       página, a partir de 0
 * @param size       itens por página, de 1 a {@value #MAX_SIZE}
 */
public record TransactionSearchRequest(
    LocalDate from,
    LocalDate to,
    TransactionType type,
    UUID accountId,
    UUID categoryId,
    String q,
    Integer page,
    Integer size
) {
  public static final int DEFAULT_SIZE = 50;
  public static final int MAX_SIZE = 100;
  public static final int MAX_QUERY_LENGTH = 200;
}
