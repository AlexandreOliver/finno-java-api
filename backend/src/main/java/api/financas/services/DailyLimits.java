package api.financas.services;

/** A conta do limite que se ajusta (ADR 0036): o que resta do mês, dividido pelos dias que faltam. */
final class DailyLimits {
  private DailyLimits() {
  }

  /**
   * O limite de cada dia do mês. Até hoje, usa o gasto dos dias anteriores ao próprio dia; os dias
   * futuros têm todos o mesmo limite, com o gasto até hoje. Nunca é negativo.
   *
   * @param freeCents o valor livre para o dia a dia no mês
   * @param spent     o gasto do dia a dia em cada dia do mês
   * @param elapsed   quantos dias do mês já começaram, contando hoje: 0 num mês futuro, todos num passado
   */
  static long[] of(long freeCents, long[] spent, int elapsed) {
    long[] limits = new long[spent.length];
    long left = freeCents;
    for (int day = 0; day < spent.length; day++) {
      if (day <= elapsed) {
        limits[day] = Math.max(0, left) / (spent.length - day);
      } else {
        limits[day] = limits[day - 1];
      }
      if (day < elapsed) {
        left -= spent[day];
      }
    }
    return limits;
  }
}
