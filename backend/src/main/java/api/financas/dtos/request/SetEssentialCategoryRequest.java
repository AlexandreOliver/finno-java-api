package api.financas.dtos.request;

import jakarta.validation.constraints.NotNull;

/** Se a categoria de despesa é essencial para o usuário (ADR 0040). */
public record SetEssentialCategoryRequest(@NotNull Boolean essential) { }
