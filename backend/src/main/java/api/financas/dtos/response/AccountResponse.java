package api.financas.dtos.response;

import api.financas.enums.AccountType;
import api.financas.enums.WealthTreatment;

import java.time.LocalDate;
import java.util.UUID;

/**
 * @param wealthTreatment     se conta no disponível, só no patrimônio ou em nenhum dos dois (ADR 0043)
 * @param balanceCents        saldo atual em centavos (ADR 0010); pode ser negativo. Não conta as
 *                            parcelas de meses futuros (ADR 0025).
 * @param upcomingCents       soma das parcelas de meses futuros, já lançadas mas ainda não no
 *                            saldo; negativa num cartão com compras parceladas, zero nos outros casos.
 * @param closingDay          dia de fechamento da fatura; só no cartão
 * @param dueDay              dia de vencimento da fatura; só no cartão
 * @param openingBalanceCents saldo na data de abertura (ADR 0014).
 * @param openedOn            data local de abertura, como "2026-01-15".
 * @param emergencyReserve    faz parte da reserva de emergência (ADR 0030).
 * @param countsAsAvailable   um investimento que conta como saldo disponível (ADR 0037).
 */
public record AccountResponse(
    UUID id,
    String label,
    AccountType type,
    String institutionName,
    int balanceCents,
    int upcomingCents,
    int openingBalanceCents,
    LocalDate openedOn,
    Integer closingDay,
    Integer dueDay,
    boolean emergencyReserve,
    boolean countsAsAvailable,
    WealthTreatment wealthTreatment
) { }
