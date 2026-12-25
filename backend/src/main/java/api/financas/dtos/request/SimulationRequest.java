package api.financas.dtos.request;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

import java.time.LocalDate;
import java.util.UUID;

/**
 * Compra hipotética a simular (ADR 0028): o valor total, onde e em que categoria, a data da compra
 * e até quantas parcelas testar. {@code cashAmountCents}, quando há desconto à vista, é o preço da
 * opção em 1x.
 */
public record SimulationRequest(
    String description,
    @NotNull @Positive Integer amountCents,
    @Positive Integer cashAmountCents,
    @NotNull UUID accountId,
    @NotNull UUID categoryId,
    @NotNull LocalDate date,
    Integer maxInstallments
) { }
