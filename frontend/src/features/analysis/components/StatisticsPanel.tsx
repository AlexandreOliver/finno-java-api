import { ErrorNote, LoadingNote } from '../../../shared/components/Status';
import { formatBRL } from '../../../shared/lib/format';
import { changeText, changeTone } from '../../categories/model/categoryStatistics';
import type { Statistics } from '../model/analysis';

type StatisticsPanelProps = {
  statistics: Statistics | null;
  loading: boolean;
  error: string;
  onRetry: () => void;
  /** Abre a tela em que se marca o que é essencial. */
  onChooseEssential?: () => void;
};

type Kpi = { label: string; value: string; note: string; action?: { label: string; onClick?: () => void } };

const monthsText = (count: number) => (count === 1 ? '1 mês' : `${count} meses`);
const decimal = (value: number) => value.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
const coveredText = (months: number) => `${decimal(months)} ${months >= 2 ? 'meses' : 'mês'}`;

/** O gasto médio de 6 meses e para onde ele vai, comparado com o de 12 (ADR 0040). */
function averageNote(statistics: Statistics): string {
  const { averageMonths6, averageMonths12, averageMonthlyExpense6Cents: recent, averageMonthlyExpense12Cents: longer } = statistics;
  if (averageMonths6 === 0) {
    return 'ainda sem meses completos';
  }
  // Com até 6 meses de uso, as duas médias são a mesma: não há tendência.
  if (averageMonths12 <= averageMonths6 || longer === 0) {
    return averageMonths6 < 6
      ? `média de ${monthsText(averageMonths6)}, ainda sem tendência`
      : 'últimos 6 meses, ainda sem tendência';
  }
  const base = `média de ${averageMonths12} meses (${formatBRL(longer)})`;
  const tone = changeTone('SAIDA', recent, longer);
  return tone === 'neutral'
    ? `últimos 6 meses, estável: perto da ${base}`
    : `últimos 6 meses, ${tone === 'bad' ? 'subindo' : 'caindo'}: ${changeText(recent, longer)} contra a ${base}`;
}

/** O gasto só com o essencial e quantos meses a reserva aguenta assim (ADR 0040). */
function minimumCost(statistics: Statistics, onChooseEssential?: () => void): Kpi {
  const label = 'Custo mínimo mensal';
  if (statistics.essentialCategories === 0) {
    return { label, value: '—', note: 'Marque quais categorias são essenciais.', action: { label: 'Escolher categorias', onClick: onChooseEssential } };
  }
  if (statistics.essentialReserveMonths === null) {
    return { label, value: formatBRL(0), note: 'sem gasto nas categorias essenciais nos últimos 6 meses' };
  }
  const source = statistics.usesReserveAccounts ? 'a reserva' : 'o patrimônio';
  return {
    label,
    value: formatBRL(statistics.averageMonthlyEssentialExpense6Cents),
    note: `só o essencial; ${source} cobre ${coveredText(statistics.essentialReserveMonths)} assim`,
  };
}

/** Os indicadores, com o recorte de cada um na linha de baixo. */
function kpis(statistics: Statistics, onChooseEssential?: () => void): Kpi[] {
  const year = Number(statistics.month.slice(0, 4));
  const reserveMonths = statistics.reserveMonths === null
    ? 'sem gasto para comparar'
    : `cobre ${coveredText(statistics.reserveMonths)} de gasto`;
  return [
    {
      label: 'Gasto médio mensal',
      value: formatBRL(statistics.averageMonthlyExpense6Cents),
      note: averageNote(statistics),
    },
    {
      label: 'Custo fixo sobre a renda',
      value: statistics.fixedExpenseRate12Percent === null ? '—' : `${statistics.fixedExpenseRate12Percent}%`,
      note: `${formatBRL(statistics.averageMonthlyFixedExpense12Cents)} por mês em contas planejadas que se repetem e parcelas, 12 meses`,
    },
    minimumCost(statistics, onChooseEssential),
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
    {
      label: `Gasto em ${year}`,
      value: formatBRL(statistics.yearToDateExpenseCents),
      note: `${formatBRL(statistics.previousYearExpenseCents)} em ${year - 1}`,
    },
  ];
}

/**
 * Indicadores da análise financeira (ADRs 0030 e 0040). As médias usam só o que foi lançado nos meses
 * completos antes do atual; o gasto do ano inclui o mês atual.
 */
export default function StatisticsPanel({ statistics, loading, error, onRetry, onChooseEssential }: StatisticsPanelProps) {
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
          {kpis(statistics, onChooseEssential).map(kpi => (
            <div className="min-w-0 rounded-lg border border-finno-line bg-finno-field px-3 py-2.5" key={kpi.label}>
              <dt className="text-xs text-finno-muted">{kpi.label}</dt>
              <dd className="num mt-0.5 text-base font-semibold sm:text-lg">{kpi.value}</dd>
              <dd className="text-[11px] leading-snug text-finno-muted">
                {kpi.note}
                {kpi.action?.onClick && (
                  <button className="mt-1 block font-semibold text-finno-green hover:underline" onClick={kpi.action.onClick} type="button">
                    {kpi.action.label}
                  </button>
                )}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}
