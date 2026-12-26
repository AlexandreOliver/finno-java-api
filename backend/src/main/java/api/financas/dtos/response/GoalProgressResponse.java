package api.financas.dtos.response;

import api.financas.enums.GoalKind;
import api.financas.enums.GoalPeriod;
import api.financas.enums.GoalStatus;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.UUID;

/**
 * Progresso de uma meta no período que contém o mês pedido (ADR 0027): o mês, numa meta mensal; o
 * ano, numa anual.
 *
 * @param targetCents          o alvo em centavos: o valor da meta ou, na poupança em percentual e
 *                             na reserva em meses, o calculado a partir de {@code baseCents}
 * @param baseCents            poupança: as receitas do mês (lançadas e planejadas) da base do
 *                             percentual; reserva: o gasto médio mensal dos 6 meses anteriores;
 *                             nulo nas outras metas (ADR 0030)
 * @param periodStart          primeiro dia do período
 * @param periodEnd            último dia do período
 * @param realizedCents        gasto e receita: o lançado no período, cada parcela no mês dela;
 *                             poupança: o que foi transferido para a reserva no mês (ou a sobra do
 *                             mês, sem contas de reserva); reserva: o saldo das contas de reserva
 *                             (ou o patrimônio total, sem elas) no fim do mês
 * @param pendingCents         planejados pendentes com data no período (atrasados inclusive)
 * @param status               situação: veja {@link GoalStatus}
 * @param usesReserveAccounts  poupança e reserva: verdadeiro quando há contas marcadas como reserva
 * @param reserveComplete      poupança e reserva: há contas de reserva e o saldo delas alcança a meta de
 *                             reserva do mês; então a poupança conta também o que vai para investimentos
 *                             fora do disponível (ADR 0037)
 * @param estimatedCompletion  reserva: o mês em que o alvo é alcançado no ritmo dos últimos 6 meses;
 *                             nulo quando já foi alcançado ou quando a reserva não cresceu
 */
public record GoalProgressResponse(
    UUID goalId,
    GoalKind type,
    UUID categoryId,
    String categoryLabel,
    GoalPeriod period,
    Integer amountCents,
    Integer percent,
    Integer months,
    long targetCents,
    Long baseCents,
    LocalDate periodStart,
    LocalDate periodEnd,
    long realizedCents,
    long pendingCents,
    GoalStatus status,
    boolean usesReserveAccounts,
    boolean reserveComplete,
    YearMonth estimatedCompletion
) { }
