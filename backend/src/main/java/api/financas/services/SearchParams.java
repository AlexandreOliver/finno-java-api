package api.financas.services;

import api.financas.dtos.request.TransactionSearchRequest;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

/** Validação dos parâmetros comuns às listagens paginadas (ADR 0012 e 0021). */
final class SearchParams {
  private SearchParams() {
  }

  static int pageOf(Integer page) {
    if (page == null) {
      return 0;
    }
    if (page < 0) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A página deve ser 0 ou maior.");
    }
    return page;
  }

  static int sizeOf(Integer size) {
    if (size == null) {
      return TransactionSearchRequest.DEFAULT_SIZE;
    }
    if (size < 1 || size > TransactionSearchRequest.MAX_SIZE) {
      throw new ResponseStatusException(
          HttpStatus.BAD_REQUEST,
          "O tamanho da página deve ficar entre 1 e " + TransactionSearchRequest.MAX_SIZE + "."
      );
    }
    return size;
  }

  /** Busca vazia não filtra; espaços repetidos contam como um só. */
  static String searchOf(String q) {
    String search = TextNormalizer.normalizeOptional(q);
    if (search != null && search.length() > TransactionSearchRequest.MAX_QUERY_LENGTH) {
      throw new ResponseStatusException(
          HttpStatus.BAD_REQUEST,
          "A busca deve ter no máximo " + TransactionSearchRequest.MAX_QUERY_LENGTH + " caracteres."
      );
    }
    return search;
  }
}
