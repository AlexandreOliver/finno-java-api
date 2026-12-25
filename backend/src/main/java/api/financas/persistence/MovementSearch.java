package api.financas.persistence;

import api.financas.entity.MovementEntity;

import java.util.List;

/** Lista unificada de receitas, despesas e transferências (ADR 0021). */
public interface MovementSearch {
  /**
   * Uma página do filtro, mais recentes primeiro; empates de data e hora são ordenados por id.
   * Cada movimentação vem com as linhas, as contas e a categoria carregadas.
   */
  List<MovementEntity> findPage(MovementFilter filter, int offset, int limit);

  /** Totais do filtro inteiro, sem paginação. */
  MovementTotals summarize(MovementFilter filter);
}
