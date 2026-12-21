package api.financas.persistence;

import api.financas.entity.TransactionEntity;

import java.util.List;

public interface TransactionRepositoryCustom {
  /** Uma página do filtro, mais recentes primeiro; empates de data e hora são ordenados por id. */
  List<TransactionEntity> findPage(TransactionFilter filter, int offset, int limit);

  /** Totais do filtro inteiro, sem paginação. */
  TransactionTotals summarize(TransactionFilter filter);
}
