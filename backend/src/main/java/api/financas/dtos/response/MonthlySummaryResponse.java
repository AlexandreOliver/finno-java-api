package api.financas.dtos.response;

import api.financas.enums.AccountType;

import java.util.List;
import java.util.UUID;

/**
 * Resumo de um mês do calendário local (ADR 0013). Valores em centavos (ADR 0010).
 *
 * @param month              totais do mês pedido
 * @param previousMonth      totais do mês anterior, para comparar
 * @param expensesByCategory despesas do mês por categoria, da maior para a menor; categorias sem despesa não aparecem
 * @param accounts           todas as contas do usuário, em ordem de criação, com a variação no mês
 */
public record MonthlySummaryResponse(
    MonthTotals month,
    MonthTotals previousMonth,
    List<CategoryAmount> expensesByCategory,
    List<AccountChange> accounts
) {
  /**
   * @param month         mês como {@code "2026-12"}
   * @param resultCents   receitas menos despesas
   */
  public record MonthTotals(String month, long revenueCents, long expenseCents, long resultCents) { }

  public record CategoryAmount(UUID categoryId, String categoryLabel, long amountCents) { }

  /**
   * @param balanceCents       saldo atual da conta
   * @param changeCents        variação do saldo no mês: receitas menos despesas, mais transferências recebidas,
   *                           menos transferências enviadas
   * @param transfersInCents   transferências recebidas no mês
   * @param transfersOutCents  transferências enviadas no mês
   */
  public record AccountChange(
      UUID accountId,
      String label,
      AccountType type,
      String institutionName,
      int balanceCents,
      long changeCents,
      long transfersInCents,
      long transfersOutCents
  ) { }
}
