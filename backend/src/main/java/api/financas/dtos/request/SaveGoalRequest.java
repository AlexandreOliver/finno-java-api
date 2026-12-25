package api.financas.dtos.request;

import api.financas.enums.GoalPeriod;
import api.financas.enums.TransactionType;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

import java.time.YearMonth;
import java.util.UUID;

/**
 * Cadastro de uma meta (ADR 0027). Vale a partir do mês informado (numa anual, do ano dele), ou só
 * nele quando {@code onlyThisPeriod} é verdadeiro.
 */
public record SaveGoalRequest(
    /** {@code SAIDA}: meta de gasto (teto); {@code ENTRADA}: meta de receita (mínimo). */
    @NotNull TransactionType type,
    /** Categoria do mesmo tipo; nula para a meta do total. */
    UUID categoryId,
    @NotNull GoalPeriod period,
    /** Valor da meta, positivo, em centavos. */
    @NotNull @Positive Integer amountCents,
    /** Mês em que a meta começa a valer, como "2026-12". */
    @NotNull YearMonth month,
    /** Verdadeiro para valer só neste mês (ou ano); nulo vale falso. */
    Boolean onlyThisPeriod
) { }
