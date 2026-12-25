package api.financas.dtos.request;

import api.financas.enums.GoalChangeScope;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import java.time.YearMonth;

/**
 * Novo valor de uma meta (ADR 0027), só no mês (ou ano) informado ou dele em diante. Os períodos
 * anteriores continuam com o valor que tinham. Na poupança e na reserva (ADR 0030), o novo alvo é
 * um valor ou, respectivamente, um percentual ou um número de meses.
 */
public record UpdateGoalRequest(
    @Positive Integer amountCents,
    /** Poupança: percentual das receitas, de 1 a 100. */
    Integer percent,
    /** Reserva: quantos meses do gasto médio, de 1 a 24. */
    Integer months,
    /** Mês da mudança, como "2026-12"; numa meta anual, conta o ano dele. */
    @NotNull YearMonth month,
    /** {@code ONLY_THIS} ou {@code FROM_THIS}. */
    @NotNull GoalChangeScope scope
) { }
