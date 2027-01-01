package api.financas.dtos.request;

import api.financas.enums.AccountType;
import api.financas.enums.WealthTreatment;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;

/**
 * Corpo de {@code PUT /api/v1/accounts/{id}}: substitui os campos editáveis (ADR 0015).
 * O saldo atual é recalculado a partir do saldo inicial. Fechamento e vencimento só existem no cartão (ADR 0025).
 *
 * @param openingBalanceCents novo saldo na data de abertura, em centavos; pode ser negativo
 * @param openedOn            nova data local de abertura; não pode ser futura
 * @param emergencyReserve    faz parte da reserva de emergência (ADR 0030); nulo mantém como está
 * @param countsAsAvailable   conta como saldo disponível (ADR 0037); nulo mantém como está, e marcar a
 *                            conta como reserva o desliga
 * @param wealthTreatment     disponível, só patrimônio ou fora dele (ADR 0043); nulo mantém como está e o que
 *                            {@code countsAsAvailable} pedir
 * @param type                nulo mantém o tipo; só {@code CASH} e {@code BANK} mudam, e só para {@code POT} (ADR 0044)
 */
public record UpdateAccountRequest(
    @NotBlank @Size(max = 100) String label,
    @Size(max = 120) String institutionName,
    @NotNull Integer openingBalanceCents,
    @NotNull LocalDate openedOn,
    Integer closingDay,
    Integer dueDay,
    Boolean emergencyReserve,
    Boolean countsAsAvailable,
    WealthTreatment wealthTreatment,
    AccountType type
) { }
