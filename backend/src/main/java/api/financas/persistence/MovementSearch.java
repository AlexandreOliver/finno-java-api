package api.financas.persistence;

import api.financas.entity.LedgerEntryEntity;

import java.util.List;

/** Lista unificada de receitas, despesas e transferências (ADR 0021). */
public interface MovementSearch {
  /**
   * Uma página do filtro, mais recentes primeiro; empates de data e hora são ordenados por id.
   * Cada item é uma linha: uma por parcela de receita ou despesa e, numa transferência, a de origem
   * (ADR 0025). A movimentação de cada linha vem com todas as linhas, as contas e a categoria.
   */
  List<LedgerEntryEntity> findPage(MovementFilter filter, int offset, int limit);

  /** Totais do filtro inteiro, sem paginação. */
  MovementTotals summarize(MovementFilter filter);
}
