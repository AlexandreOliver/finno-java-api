package api.financas.dtos.request;

import api.financas.enums.AccountType;
import api.financas.enums.WealthTreatment;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;

/**
 * @param openingBalanceCents saldo na data de abertura, em centavos (ADR 0010); pode ser negativo.
 * @param openedOn            data local de abertura, como "2026-01-15": o dia a partir do qual o
 *                            saldo inicial existe (ADR 0014). Não pode ser futura.
 * @param closingDay          dia de fechamento da fatura, de 1 a 31; obrigatório no cartão e
 *                            proibido nos outros tipos (ADR 0025)
 * @param dueDay              dia de vencimento da fatura, de 1 a 31; como {@code closingDay}
 * @param emergencyReserve    faz parte da reserva de emergência (ADR 0030); opcional, falso por
 *                            padrão, e proibido no cartão
 * @param countsAsAvailable   conta como saldo disponível (ADR 0037); opcional, falso por padrão, e só
 *                            aceito num investimento que não é reserva
 * @param wealthTreatment     disponível, só patrimônio ou fora dele (ADR 0043); nulo usa o padrão do tipo e o que
 *                            {@code countsAsAvailable} pedir
 */
public record CreateAccountRequest(
    @NotBlank @Size(max = 100) String label,
    @NotNull AccountType type,
    @Size(max = 120) String institutionName,
    @NotNull Integer openingBalanceCents,
    @NotNull LocalDate openedOn,
    Integer closingDay,
    Integer dueDay,
    Boolean emergencyReserve,
    Boolean countsAsAvailable,
    WealthTreatment wealthTreatment
) { }
