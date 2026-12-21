package api.financas.dtos.request;

import api.financas.enums.TransactionType;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record CreateCategoryRequest(
    @NotBlank @Size(max = 50) String label,
    @NotBlank @Size(max = 200) String description,
    @NotNull TransactionType appliesTo
) { }
