package api.financas.persistence;

import api.financas.entity.LedgerEntryEntity;

import java.util.List;

/**
 * Listagem de receitas e despesas (ADR 0012) sobre o livro-razão (ADR 0020). Cada receita ou
 * despesa tem exatamente uma linha, então a busca percorre as linhas delas, com o cabeçalho junto.
 */
public interface TransactionSearch {
  /** Uma página do filtro, mais recentes primeiro; empates de data e hora são ordenados por id. */
  List<LedgerEntryEntity> findPage(TransactionFilter filter, int offset, int limit);

  /** Totais do filtro inteiro, sem paginação. */
  TransactionTotals summarize(TransactionFilter filter);
}
