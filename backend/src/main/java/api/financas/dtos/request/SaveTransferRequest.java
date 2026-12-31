package api.financas.dtos.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

import java.time.LocalDateTime;
import java.util.UUID;

public record SaveTransferRequest(
    @NotNull UUID sourceAccountId,
    @NotNull UUID targetAccountId,
    /** Valor positivo em centavos (ADR 0010). */
    @NotNull @Positive Integer amountCents,
    /** Data e hora local, como "2026-12-20T14:35" (ADR 0011). */
    @NotNull LocalDateTime executedAt,
    /** Fuso IANA de quem registra, como "America/Sao_Paulo". */
    @NotBlank @Size(max = 64) String timeZone,
    @Size(max = 200) String description,
    /** Categoria de despesa; obrigatória quando o destino está fora do patrimônio e proibida nos outros (ADR 0043). */
    UUID categoryId
) { }
