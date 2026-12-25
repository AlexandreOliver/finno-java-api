package api.financas.dtos.request;

import api.financas.enums.GoalPeriod;
import api.financas.enums.TransactionType;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

import java.util.UUID;

/** Cadastro e edição de uma meta (ADR 0027). */
public record SaveGoalRequest(
    /** {@code SAIDA}: meta de gasto (teto); {@code ENTRADA}: meta de receita (mínimo). */
    @NotNull TransactionType type,
    /** Categoria do mesmo tipo; nula para a meta do total. */
    UUID categoryId,
    @NotNull GoalPeriod period,
    /** Valor da meta, positivo, em centavos. */
    @NotNull @Positive Integer amountCents
) { }
