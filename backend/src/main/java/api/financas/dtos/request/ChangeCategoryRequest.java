package api.financas.dtos.request;

import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.Set;
import java.util.UUID;

/** Troca a categoria de várias receitas ou despesas de uma vez (ADR 0035). */
public record ChangeCategoryRequest(
    @NotEmpty @Size(max = 1000) Set<@NotNull UUID> transactionIds,
    @NotNull UUID categoryId
) { }
