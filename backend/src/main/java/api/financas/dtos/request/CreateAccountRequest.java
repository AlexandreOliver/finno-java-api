package api.financas.dtos.request;

import api.financas.enums.AccountType;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;

public record CreateAccountRequest(
    @NotBlank @Size(max = 100) String label,
    @NotNull AccountType type,
    @Size(max = 120) String institutionName,
    @NotNull
    @Digits(integer = 8, fraction = 2)
    @DecimalMin("-21474836.48")
    @DecimalMax("21474836.47")
    BigDecimal openingBalance
) { }
