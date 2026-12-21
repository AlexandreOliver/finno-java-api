package api.financas.services;

/** Normalização de nomes digitados pelo usuário (categorias e locais de dinheiro). */
final class TextNormalizer {
  private TextNormalizer() {
  }

  /** Remove espaços nas pontas e junta espaços repetidos: " Pet  shop " vira "Pet shop". */
  static String normalize(String text) {
    return text.trim().replaceAll("\\s+", " ");
  }

  /** Como {@link #normalize(String)}, mas devolve {@code null} para texto nulo ou em branco. */
  static String normalizeOptional(String text) {
    if (text == null || text.isBlank()) {
      return null;
    }
    return normalize(text);
  }
}
