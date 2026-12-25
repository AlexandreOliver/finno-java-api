package api.financas.enums;

/**
 * Situação de uma meta no período (ADR 0027). Numa meta de gasto (teto): {@code WITHIN} dentro do
 * teto, {@code AT_RISK} quando o gasto mais os planejados pendentes passam do teto, {@code EXCEEDED}
 * quando o gasto já passou. Numa meta de receita (mínimo): {@code REACHED} atingida,
 * {@code ON_TRACK} quando a receita mais os planejados pendentes alcançam a meta, {@code BELOW} quando
 * nem com eles alcança.
 */
public enum GoalStatus {
  WITHIN,
  AT_RISK,
  EXCEEDED,
  REACHED,
  ON_TRACK,
  BELOW
}
