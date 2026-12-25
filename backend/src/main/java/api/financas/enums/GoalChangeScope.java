package api.financas.enums;

/**
 * Até onde vai uma mudança numa meta (ADR 0027): só no mês (ou ano) escolhido, dele em diante,
 * ou, na exclusão, em todos os períodos.
 */
public enum GoalChangeScope {
  ONLY_THIS,
  FROM_THIS,
  ALL
}
