package api.financas.dtos.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

import java.time.LocalDateTime;
import java.util.UUID;

/**
 * A parte de um empréstimo que não vai voltar e passa a contar como despesa (ADR 0041).
 *
 * @param categoryId categoria de despesa em que a perda entra
 */
public record LoanWriteOffRequest(
    @NotNull UUID categoryId,
    @NotNull @Positive Integer amountCents,
    @NotNull LocalDateTime writtenOffAt,
    @NotBlank @Size(max = 64) String timeZone
) { }
