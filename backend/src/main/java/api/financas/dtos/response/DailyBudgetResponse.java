package api.financas.dtos.response;

import api.financas.enums.CalendarEntryKind;

import java.time.LocalDate;
import java.util.List;

/**
 * O calendário de um mês (ADR 0036), em centavos.
 *
 * @param today                 hoje, no fuso de quem consulta
 * @param incomeCents           receitas lançadas e planejadas pendentes
 * @param hasSavingsGoal        se há meta de poupança no mês; sem ela, {@code savingsCents} é zero
 * @param savingsCents          quanto a meta de poupança pede para guardar
 * @param savingsPercent        o percentual, quando vem de uma única meta sobre todas as receitas
 * @param committedCents        contas planejadas (lançadas ou pendentes) e parcelas do mês
 * @param freeCents             o que resta para o dia a dia; negativo quando o mês não fecha
 * @param baseLimitCents        {@code freeCents} dividido pelos dias do mês, nunca negativo
 * @param averageIncomeCents    receita dividida pelos dias do mês
 * @param averageSpentCents     gasto do dia a dia por dia já passado; nulo num mês futuro
 * @param projectedSavingsCents quanto sobra no mês se o gasto médio continuar; nulo num mês futuro
 */
public record DailyBudgetResponse(
    String month,
    LocalDate today,
    long incomeCents,
    boolean hasSavingsGoal,
    long savingsCents,
    Integer savingsPercent,
    long committedCents,
    long freeCents,
    long baseLimitCents,
    long averageIncomeCents,
    Long averageSpentCents,
    Long projectedSavingsCents,
    List<Day> days
) {
  /** Um dia, com o limite que valia nele (num dia futuro, o que vale a partir de amanhã). */
  public record Day(LocalDate date, long limitCents, long spentCents, long committedCents, List<Entry> entries) { }

  /**
   * @param pending      planejado que ainda não foi lançado
   * @param installment  número da parcela, a partir de 1
   * @param installments total de parcelas; 1 quando não é parcelada
   */
  public record Entry(
      CalendarEntryKind kind,
      String description,
      String categoryLabel,
      long amountCents,
      boolean pending,
      int installment,
      int installments
  ) { }
}
