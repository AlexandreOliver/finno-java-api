package api.financas.dtos.request;

import api.financas.enums.PlannedFrequency;
import api.financas.enums.TransactionType;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;
import java.util.UUID;

/** Cadastro e edição de uma receita ou despesa planejada (ADR 0026). */
public record SavePlannedItemRequest(
    @NotBlank @Size(max = 200) String description,
    @NotNull TransactionType type,
    /** Valor previsto, positivo, em centavos; numa compra parcelada, o total. */
    @NotNull @Positive Integer amountCents,
    @NotNull UUID accountId,
    @NotNull UUID categoryId,
    @NotNull PlannedFrequency frequency,
    /** Data da única ocorrência, ou da primeira de uma que se repete, como "2027-01-05". */
    @NotNull LocalDate startsOn,
    /** Última data possível de uma que se repete; nula quando não tem fim. Proibida em ONCE. */
    LocalDate endsOn,
    /** Parcelas de uma despesa de uma vez no cartão, de 1 a 48; nulo vale 1. */
    Integer installments,
    /**
     * Se as ocorrências entre a data de início e o dia do cadastro aparecem, para lançar
     * retroativamente; falso conta só a partir do cadastro. Nulo vale verdadeiro.
     */
    Boolean includePast
) { }
