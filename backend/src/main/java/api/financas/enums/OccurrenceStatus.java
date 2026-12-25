package api.financas.enums;

/** O que se fez com uma ocorrência de um planejado (ADR 0026). */
public enum OccurrenceStatus {
  /** Ainda não foi lançada nem pulada. Não é guardado: é a falta de registro. */
  PENDING,
  /** Virou um lançamento. */
  REALIZED,
  /** Não vai acontecer. */
  SKIPPED
}
