package api.financas.dtos.request;

import api.financas.enums.GoalChangeScope;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

import java.time.YearMonth;

/**
 * Novo valor de uma meta (ADR 0027), só no mês (ou ano) informado ou dele em diante. Os períodos
 * anteriores continuam com o valor que tinham.
 */
public record UpdateGoalRequest(
    @NotNull @Positive Integer amountCents,
    /** Mês da mudança, como "2026-12"; numa meta anual, conta o ano dele. */
    @NotNull YearMonth month,
    /** {@code ONLY_THIS} ou {@code FROM_THIS}. */
    @NotNull GoalChangeScope scope
) { }
