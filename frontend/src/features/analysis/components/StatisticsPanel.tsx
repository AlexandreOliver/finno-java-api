import { ErrorNote, LoadingNote } from '../../../shared/components/Status';
import { formatBRL } from '../../../shared/lib/format';
import type { Statistics } from '../model/analysis';

type StatisticsPanelProps = {
  statistics: Statistics | null;
  loading: boolean;
  error: string;
  onRetry: () => void;
};

type Kpi = { label: string; value: string; note: string };

const monthsText = (count: number) => (count === 1 ? '1 mês' : `${count} meses`);

/** Os indicadores, com o recorte de cada um na linha de baixo. */
function kpis(statistics: Statistics): Kpi[] {
  const year = Number(statistics.month.slice(0, 4));
  const reserveMonths = statistics.reserveMonths === null
    ? 'sem gasto para comparar'
    : `cobre ${statistics.reserveMonths.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} meses de gasto`;
  return [
    {
      label: 'Gasto médio (6 meses)',
      value: formatBRL(statistics.averageMonthlyExpense6Cents),
      note: statistics.averageMonths6 === 0 ? 'ainda sem meses completos' : statistics.averageMonths6 < 6 ? `só ${monthsText(statistics.averageMonths6)} completos até agora` : 'os 6 meses anteriores',
    },
    {
      label: 'Gasto médio (12 meses)',
      value: formatBRL(statistics.averageMonthlyExpense12Cents),
      note: statistics.averageMonths12 === 0 ? 'ainda sem meses completos' : statistics.averageMonths12 < 12 ? `só ${monthsText(statistics.averageMonths12)} completos até agora` : 'os 12 meses anteriores',
    },
    {
      label: 'Gasto em 12 meses',
      value: formatBRL(statistics.last12MonthsExpenseCents),
      note: 'soma dos 12 meses anteriores',
    },
    {
      label: `Gasto em ${year}`,
      value: formatBRL(statistics.yearToDateExpenseCents),
      note: `${formatBRL(statistics.previousYearExpenseCents)} em ${year - 1}`,
    },
    {
      label: 'Receita média mensal',
      value: formatBRL(statistics.averageMonthlyRevenue12Cents),
      note: 'últimos 12 meses',
    },
    {
      label: 'Taxa de poupança',
      value: statistics.averageSavingsRate12Percent === null ? '—' : `${statistics.averageSavingsRate12Percent}%`,
      note: 'sobra sobre a receita, 12 meses',
    },
    {
      label: statistics.usesReserveAccounts ? 'Reserva de emergência' : 'Patrimônio',
      value: formatBRL(statistics.reserveCents),
      note: statistics.usesReserveAccounts ? reserveMonths : `${reserveMonths} · sem contas de reserva`,
    },
  ];
}

/**
 * Indicadores da análise financeira (ADR 0030). As médias usam só o que foi lançado nos meses
 * completos antes do atual; o gasto do ano inclui o mês atual.
 */
export default function StatisticsPanel({ statistics, loading, error, onRetry }: StatisticsPanelProps) {
  return (
    <section aria-labelledby="statistics-title" className="panel flex min-w-0 flex-col gap-3">
      <div className="flex flex-wrap items-baseline gap-x-2.5">
        <h2 className="text-sm font-semibold" id="statistics-title">Indicadores</h2>
        <span className="text-xs text-finno-muted">médias dos meses completos, só com o que já foi lançado</span>
      </div>
      {error && <ErrorNote message={error} onRetry={onRetry} />}
      {!statistics && loading && <LoadingNote>Calculando os indicadores...</LoadingNote>}
      {statistics && (
        <dl className="grid grid-cols-2 gap-2 sm:grid-cols-[repeat(auto-fit,minmax(170px,1fr))]">
          {kpis(statistics).map(kpi => (
            <div className="min-w-0 rounded-lg border border-finno-line bg-finno-field px-3 py-2.5" key={kpi.label}>
              <dt className="text-xs text-finno-muted">{kpi.label}</dt>
              <dd className="num mt-0.5 text-base font-semibold sm:text-lg">{kpi.value}</dd>
              <dd className="text-[11px] leading-snug text-finno-muted">{kpi.note}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}
