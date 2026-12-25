package api.financas.dtos.request;

import api.financas.enums.GoalKind;
import api.financas.enums.GoalPeriod;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import java.time.YearMonth;
import java.util.UUID;

/**
 * Cadastro de uma meta (ADR 0027 e 0030). Vale a partir do mês informado (numa anual, do ano dele),
 * ou só nele quando {@code onlyThisPeriod} é verdadeiro.
 */
public record SaveGoalRequest(
    /**
     * {@code SAIDA}: meta de gasto (teto); {@code ENTRADA}: meta de receita (mínimo);
     * {@code SAVINGS}: poupança do mês; {@code EMERGENCY_RESERVE}: reserva de emergência.
     */
    @NotNull GoalKind type,
    /** Categoria do mesmo tipo (na poupança, de receita: a base do percentual); nula para o total. */
    UUID categoryId,
    /** Mensal ou anual; a poupança e a reserva são mensais. */
    @NotNull GoalPeriod period,
    /** Valor da meta, positivo, em centavos. Na poupança e na reserva, a alternativa a percent e months. */
    @Positive Integer amountCents,
    /** Poupança: percentual das receitas, de 1 a 100. */
    Integer percent,
    /** Reserva: quantos meses do gasto médio, de 1 a 24. */
    Integer months,
    /** Mês em que a meta começa a valer, como "2026-12". */
    @NotNull YearMonth month,
    /** Verdadeiro para valer só neste mês (ou ano); nulo vale falso. */
    Boolean onlyThisPeriod
) { }
