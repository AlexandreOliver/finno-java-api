package api.financas.dtos.request;

import api.financas.enums.TransactionType;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

public record SaveTransactionRequest(
    @NotBlank @Size(max = 200) String description,
    @NotNull TransactionType type,
    @NotNull
    @Digits(integer = 8, fraction = 2)
    @DecimalMin("0.01")
    @DecimalMax("21474836.47")
    BigDecimal amount,
    @NotNull LocalDate paidAt,
    @NotNull UUID accountId,
    @NotBlank @Size(min = 2, max = 50) String categoryLabel
) { }
