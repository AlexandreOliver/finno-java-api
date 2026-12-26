import { useState } from 'react';
import { Check, Pencil, Plus, Trash2, X } from 'lucide-react';
import MonthNavigator from '../../../shared/components/MonthNavigator';
import SidePanel from '../../../shared/components/SidePanel';
import { ErrorNote, LoadingNote } from '../../../shared/components/Status';
import { nowLocalDateTime } from '../../../shared/lib/dateTime';
import { formatBRL, formatMonthLabel } from '../../../shared/lib/format';
import { errorMessage, useAsync } from '../../../shared/lib/useAsync';
import { splitBalance } from '../../accounts/model/account';
import { useFinanceData } from '../../finance/FinanceDataContext';
import { fetchProjection } from '../../analysis/api/analysisApi';
import { noIncomeMonths } from '../../analysis/model/analysis';
import { createPlannedItem, deletePlannedItem, fetchOccurrences, fetchPlannedItems, updatePlannedItem } from '../api/plannedApi';
import GoalsPanel from '../../goals/components/GoalsPanel';
import MonthBalanceChart from '../components/MonthBalanceChart';
import NetWorthChart from '../components/NetWorthChart';
import OccurrenceList from '../components/OccurrenceList';
import OverdueGroup from '../components/OverdueGroup';
import PlannedChart from '../components/PlannedChart';
import PlannedItemForm from '../components/PlannedItemForm';
import { useOccurrenceActions } from '../components/useOccurrenceActions';
import { describeFrequency, sumPlanned, type PlannedItem, type PlannedOccurrence, type SavePlannedItemInput } from '../model/planned';

type PlanningPageProps = {
  /** Data e hora local de agora; injetável para testes. */
  now?: string;
  timeZone: string;
};

type Panel = { kind: 'create' } | { kind: 'edit'; item: PlannedItem };

/** Quantos meses, a partir do atual, a tela mostra. */
const MONTHS_AHEAD = 12;
/** Até quantos meses para trás as atrasadas aparecem. */
const MONTHS_BACK = 12;

/** "2026-12" + 2 → "2027-02". */
export function addMonths(yearMonth: string, months: number): string {
  const [year, month] = yearMonth.split('-').map(Number);
  const index = year * 12 + (month - 1) + months;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`;
}

/**
 * Receitas e despesas planejadas (ADR 0026 e 0034): a evolução do patrimônio, o planejado e o
 * saldo dos próximos meses, a lista do mês escolhido nos gráficos, com lançar e pular, os planejados, que se criam e editam no painel lateral, e as
 * metas. Nada aqui muda saldo até ser lançado.
 */
export default function PlanningPage({ now, timeZone }: PlanningPageProps) {
  const { accounts, categories, status, version, runWrite } = useFinanceData();
  const current = now ?? nowLocalDateTime();
  const today = current.slice(0, 10);
  const month = current.slice(0, 7);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [actionError, setActionError] = useState('');
  const items = useAsync(fetchPlannedItems, [version], 'Não foi possível carregar os planejados.');
  const occurrences = useAsync(
    () => fetchOccurrences(addMonths(month, -MONTHS_BACK), addMonths(month, MONTHS_AHEAD - 1), timeZone),
    [month, timeZone, version],
    'Não foi possível carregar as ocorrências dos planejados.',
  );
  const projection = useAsync(
    () => fetchProjection(month, MONTHS_AHEAD, timeZone),
    [month, timeZone, version],
    'Não foi possível calcular a evolução do patrimônio.',
  );
  const actions = useOccurrenceActions({ now, timeZone });
  const [selectedMonth, setSelectedMonth] = useState(month);

  async function save(input: SavePlannedItemInput): Promise<string> {
    const editing = panel?.kind === 'edit' ? panel.item : null;
    try {
      await runWrite(() => (editing ? updatePlannedItem(editing.id, input) : createPlannedItem(input)));
      setPanel(null);
      setActionError('');
      setNotice(editing ? 'Planejado atualizado.' : `"${input.description}" foi planejado.`);
      return '';
    } catch (reason) {
      return errorMessage(reason, 'Não foi possível salvar o planejado.');
    }
  }

  async function remove(item: PlannedItem) {
    setConfirmingId(null);
    try {
      await runWrite(() => deletePlannedItem(item.id));
      setActionError('');
      setNotice(`"${item.description}" foi excluído. Os lançamentos já feitos continuam.`);
    } catch (reason) {
      setNotice('');
      setActionError(errorMessage(reason, 'Não foi possível excluir o planejado.'));
    }
  }

  const list = occurrences.data ?? [];
  const overdue = list.filter(occurrence => occurrence.overdue && occurrence.dueOn.slice(0, 7) < month);
  const months = Array.from({ length: MONTHS_AHEAD }, (_, index) => addMonths(month, index));
  const inMonth = (target: string) => list.filter(occurrence => occurrence.dueOn.slice(0, 7) === target);
  const totals = months.map(target => ({
    month: target,
    revenueCents: sumPlanned(inMonth(target), 'ENTRADA'),
    expenseCents: sumPlanned(inMonth(target), 'SAIDA'),
  }));
  const selected = inMonth(selectedMonth);
  const revenueCents = sumPlanned(selected, 'ENTRADA');
  const expenseCents = sumPlanned(selected, 'SAIDA');
  const balance = revenueCents - expenseCents;
  const summary = [
    { label: 'Receitas', value: formatBRL(revenueCents), tone: 'text-finno-green' },
    { label: 'Despesas', value: formatBRL(expenseCents), tone: 'text-finno-red' },
    { label: 'Saldo planejado', value: formatBRL(balance, { signed: balance !== 0 }), tone: balance < 0 ? 'text-finno-red' : '' },
  ];
  const listProps = {
    busyKey: actions.busyKey,
    onRealize: actions.realize,
    onReopen: (occurrence: PlannedOccurrence) => void actions.reopen(occurrence),
    onSkip: (occurrence: PlannedOccurrence) => void actions.skip(occurrence),
  };
  const message = actions.notice || notice;
  const error = actions.error || actionError;

  const groups = [
    { title: 'Receitas', type: 'ENTRADA' as const },
    { title: 'Despesas', type: 'SAIDA' as const },
  ];

  return (
    <>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        <h1 className="text-[22px] font-semibold">Planejamento</h1>
        <button
          className="ml-auto inline-flex h-10 items-center gap-2 rounded-lg bg-finno-green px-3.5 font-bold text-finno-green-ink hover:brightness-110"
          onClick={() => {
            setNotice('');
            setPanel({ kind: 'create' });
          }}
          type="button"
        >
          <Plus aria-hidden="true" size={16} />
          Novo planejado
        </button>
      </div>

      {error && <ErrorNote message={error} />}
      <p aria-live="polite" className={message ? 'text-xs text-finno-green' : 'sr-only'}>{message}</p>

      <section aria-labelledby="planning-worth-title" className="panel flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline gap-x-2.5">
          <h2 className="text-sm font-semibold" id="planning-worth-title">Evolução do patrimônio e do disponível</h2>
          <span className="text-xs text-finno-muted">
            no fim de cada mês, com o já lançado, os planejados e a meta de poupança guardada nos meses com renda; gastos que você não planejou ficam de fora
          </span>
        </div>
        {projection.error && <ErrorNote message={projection.error} onRetry={projection.reload} />}
        {!projection.data && projection.loading && <LoadingNote>Calculando a evolução...</LoadingNote>}
        {projection.data && status === 'ready' && (
          <NetWorthChart
            months={projection.data.months}
            onSelect={setSelectedMonth}
            selectedMonth={selectedMonth}
            today={splitBalance(accounts)}
          />
        )}
      </section>

      <div className="grid gap-3.5 xl:grid-cols-2">
        <section aria-labelledby="planning-chart-title" className="panel flex flex-col gap-2">
          <div>
            <h2 className="text-sm font-semibold" id="planning-chart-title">Planejado por mês</h2>
            <p className="text-xs text-finno-muted">clique num mês para ver a lista dele</p>
          </div>
          {occurrences.error && <ErrorNote message={occurrences.error} onRetry={occurrences.reload} />}
          {!occurrences.data && occurrences.loading && <LoadingNote>Carregando os planejados por mês...</LoadingNote>}
          {occurrences.data && <PlannedChart months={totals} noIncome={projection.data ? noIncomeMonths(projection.data.months) : undefined} onSelect={setSelectedMonth} selectedMonth={selectedMonth} />}
        </section>

        <section aria-labelledby="planning-balance-title" className="panel flex flex-col gap-2">
          <div>
            <h2 className="text-sm font-semibold" id="planning-balance-title">Saldo de cada mês</h2>
            <p className="text-xs text-finno-muted">receitas menos despesas, com o já lançado e os planejados</p>
          </div>
          {!projection.data && projection.loading && <LoadingNote>Calculando o saldo...</LoadingNote>}
          {projection.data && (
            <MonthBalanceChart months={projection.data.months} onSelect={setSelectedMonth} selectedMonth={selectedMonth} />
          )}
        </section>
      </div>

      <div className="flex flex-wrap items-start gap-3.5">
        <div className="flex min-w-0 flex-[999_1_480px] flex-col gap-3.5">
        <section aria-labelledby="planning-month-title" className="panel flex min-w-0 flex-col gap-3">
          <div className="flex flex-wrap items-center gap-x-2.5">
            <h2 className="text-sm font-semibold" id="planning-month-title">Planejados do mês</h2>
            <div aria-label="Mês da lista" className="-mr-2 ml-auto flex items-center" role="group">
              <MonthNavigator max={months[months.length - 1]} min={month} month={selectedMonth} onChange={setSelectedMonth} />
            </div>
          </div>
          {occurrences.data && (
            <>
              {overdue.length > 0 && (
                <OverdueGroup count={overdue.length} expenseCents={sumPlanned(overdue, 'SAIDA')} revenueCents={sumPlanned(overdue, 'ENTRADA')}>
                  <OccurrenceList label="Planejados atrasados" occurrences={overdue} {...listProps} />
                </OverdueGroup>
              )}
              <dl aria-label="Totais do mês" className="grid grid-cols-1 gap-2 min-[360px]:grid-cols-3">
                {summary.map(item => (
                  <div className="min-w-0 rounded-lg border border-finno-line bg-finno-field px-2 py-2 sm:px-3" key={item.label}>
                    <dt className="text-[11px] text-finno-muted">{item.label}</dt>
                    <dd className={`num mt-0.5 text-[11px] font-semibold sm:text-[15px] ${item.tone}`}>{item.value}</dd>
                  </div>
                ))}
              </dl>
              {selected.length === 0 ? (
                <p className="py-2 text-sm text-finno-muted">Nada planejado neste mês.</p>
              ) : (
                <OccurrenceList label={`Planejados de ${formatMonthLabel(selectedMonth).toLowerCase()}`} occurrences={selected} {...listProps} />
              )}
            </>
          )}
        </section>
          <GoalsPanel initialMonth={month} timeZone={timeZone} />
        </div>

        <section aria-labelledby="planning-items-title" className="panel flex min-w-0 flex-[1_1_300px] flex-col gap-3 lg:max-w-[400px]">
          <h2 className="text-sm font-semibold" id="planning-items-title">Planejados</h2>
          {items.error && <ErrorNote message={items.error} onRetry={items.reload} />}
          {!items.data && items.loading && <LoadingNote>Carregando os planejados...</LoadingNote>}
          {items.data && items.data.length === 0 && (
            <p className="text-sm text-finno-muted">
              Cadastre o que você espera receber e gastar, como salário, aluguel e assinaturas. Use <strong className="text-finno-ink">Novo planejado</strong>.
            </p>
          )}
          {items.data && groups.map(group => {
            const groupItems = items.data?.filter(item => item.type === group.type) ?? [];
            if (groupItems.length === 0) {
              return null;
            }
            return (
              <div key={group.type}>
                <h3 className="text-xs font-semibold uppercase tracking-wide text-finno-muted">{group.title}</h3>
                <ul aria-label={`${group.title} planejadas`} className="flex flex-col divide-y divide-finno-line-soft">
                  {groupItems.map(item => (
                    <li className="flex items-center gap-2 py-2" key={item.id}>
                      <span className="min-w-0 flex-1">
                        <span className="block font-medium">{item.description}</span>
                        <span className="block text-xs text-finno-muted">
                          {describeFrequency(item)}{item.installments > 1 ? ` · ${item.installments}x` : ''} · {item.accountLabel}
                        </span>
                      </span>
                      <span className={`num font-medium ${item.type === 'ENTRADA' ? 'text-finno-green' : ''}`}>{formatBRL(item.amountCents)}</span>
                      {confirmingId === item.id ? (
                        <span className="inline-flex items-center gap-1">
                          <button
                            aria-label={`Confirmar exclusão de ${item.description}`}
                            className="grid size-8 place-items-center rounded-md text-finno-red hover:bg-finno-red/15"
                            onClick={() => void remove(item)}
                            type="button"
                          >
                            <Check aria-hidden="true" size={15} />
                          </button>
                          <button
                            aria-label="Cancelar exclusão"
                            className="grid size-8 place-items-center rounded-md text-finno-muted hover:bg-finno-raised"
                            onClick={() => setConfirmingId(null)}
                            type="button"
                          >
                            <X aria-hidden="true" size={15} />
                          </button>
                        </span>
                      ) : (
                        <span className="inline-flex items-center">
                          <button
                            aria-label={`Editar ${item.description}`}
                            className="grid size-8 place-items-center rounded-md text-finno-muted hover:bg-finno-raised hover:text-finno-ink"
                            onClick={() => {
                              setNotice('');
                              setPanel({ kind: 'edit', item });
                            }}
                            type="button"
                          >
                            <Pencil aria-hidden="true" size={14} />
                          </button>
                          <button
                            aria-label={`Excluir ${item.description}`}
                            className="grid size-8 place-items-center rounded-md text-finno-muted hover:bg-finno-raised hover:text-finno-red"
                            onClick={() => setConfirmingId(item.id)}
                            type="button"
                          >
                            <Trash2 aria-hidden="true" size={14} />
                          </button>
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </section>
      </div>

      {panel && (
        <SidePanel
          description="Uma expectativa: não muda saldo nenhum até você lançar cada ocorrência."
          onClose={() => setPanel(null)}
          title={panel.kind === 'edit' ? 'Editar planejado' : 'Novo planejado'}
        >
          <PlannedItemForm
            accounts={accounts}
            categories={categories}
            editing={panel.kind === 'edit' ? panel.item : null}
            key={panel.kind === 'edit' ? panel.item.id : 'new'}
            onCancel={() => setPanel(null)}
            onSubmit={save}
            today={today}
          />
        </SidePanel>
      )}
      {actions.panel}
    </>
  );
}
