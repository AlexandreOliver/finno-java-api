package api.financas.persistence.summary;

import java.util.UUID;

/**
 * Somas das linhas de uma conta num mês do calendário local (ADR 0020), em centavos.
 *
 * @param netCents          variação do saldo no mês, somando todas as linhas
 * @param revenueCents      receitas lançadas na conta
 * @param expenseCents      despesas lançadas na conta, como valor positivo
 * @param transfersInCents  transferências recebidas
 * @param transfersOutCents transferências enviadas, como valor positivo
 */
public record AccountMonthTotal(
    UUID accountId,
    Integer year,
    Integer month,
    Long netCents,
    Long revenueCents,
    Long expenseCents,
    Long transfersInCents,
    Long transfersOutCents
) { }
