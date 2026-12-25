package api.financas.dtos.response;

import api.financas.enums.GoalKind;
import api.financas.enums.GoalPeriod;
import java.time.YearMonth;
import java.util.UUID;

/**
 * Uma meta (ADR 0027 e 0030). {@code categoryId} e {@code categoryLabel} são nulos na meta do total.
 *
 * @param amountCents valor da meta; nulo na poupança em percentual e na reserva em meses
 * @param percent     poupança: percentual das receitas
 * @param months      reserva: meses do gasto médio
 * @param startsOn    primeiro mês em que vale (numa anual, janeiro do primeiro ano)
 * @param endsOn      último mês em que vale (numa anual, janeiro do último ano); nulo quando não tem fim
 */
public record GoalResponse(
    UUID id,
    GoalKind type,
    UUID categoryId,
    String categoryLabel,
    GoalPeriod period,
    Integer amountCents,
    Integer percent,
    Integer months,
    YearMonth startsOn,
    YearMonth endsOn
) { }
