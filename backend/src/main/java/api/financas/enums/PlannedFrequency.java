package api.financas.enums;

/** Com que frequência um planejado acontece (ADR 0026). */
public enum PlannedFrequency {
  /** Uma vez, na data de início. */
  ONCE,
  /** Todo mês, no dia da data de início (no último dia, em meses mais curtos). */
  MONTHLY,
  /** Todo ano, no dia e no mês da data de início (29/02 vira 28/02 nos anos comuns). */
  YEARLY
}
