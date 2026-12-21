package api.financas.dtos.request;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

public record SaveTransferRequest(
    @NotNull UUID sourceAccountId,
    @NotNull UUID targetAccountId,
    @NotNull
    @Digits(integer = 8, fraction = 2)
    @DecimalMin("0.01")
    @DecimalMax("21474836.47")
    BigDecimal amount,
    @NotNull LocalDate executedAt,
    @Size(max = 200) String description
) { }
