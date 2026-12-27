import { formatBRL } from '../../../shared/lib/format';
import { describeGoal, statusLabel, type GoalProgress, type GoalStatus } from '../model/goal';
import { details, periodSuffix, remainder } from '../model/goalText';

const tone: Record<GoalStatus, { ring: string; chip: string }> = {
  WITHIN: { ring: 'text-finno-green', chip: 'border-finno-green/40 text-finno-green' },
  REACHED: { ring: 'text-finno-green', chip: 'border-finno-green/40 text-finno-green' },
  ON_TRACK: { ring: 'text-finno-green', chip: 'border-finno-line text-finno-muted' },
  AT_RISK: { ring: 'text-finno-yellow', chip: 'border-finno-yellow/40 text-finno-yellow' },
  BELOW: { ring: 'text-finno-yellow', chip: 'border-finno-yellow/40 text-finno-yellow' },
  EXCEEDED: { ring: 'text-finno-red', chip: 'border-finno-red/40 text-finno-red' },
};

/** Percentual do alvo, arredondado para baixo: 100% só com a meta alcançada. Sem alvo a atingir, conta como completo. */
function percentOf(cents: number, targetCents: number): number {
  return targetCents > 0 ? Math.floor((Math.max(cents, 0) / targetCents) * 100) : 100;
}

/** O lançado em cor cheia e, em seguida, os planejados pendentes em cor clara; acima do alvo, o aro fica cheio. */
function Ring({ goal }: { goal: GoalProgress }) {
  const percent = percentOf(goal.realizedCents, goal.targetCents);
  const realized = Math.min(percent, 100);
  const total = Math.min(percentOf(goal.realizedCents + Math.max(goal.pendingCents, 0), goal.targetCents), 100);
  const summary = [
    `${percent}% da meta: ${formatBRL(goal.realizedCents)} de ${formatBRL(goal.targetCents)}`,
    ...(goal.pendingCents > 0 ? [`mais ${formatBRL(goal.pendingCents)} planejado`] : []),
  ].join(', ');
  const arc = { cx: 32, cy: 32, r: 27, fill: 'none', strokeWidth: 7, pathLength: 100 };
  // Cheio, o círculo vai sem tracejado: com ele, sobra um risco na emenda.
  const dash = (value: number) => (value >= 100 ? undefined : `${value} 100`);
  return (
    <div aria-label={summary} className={`relative size-16 ${tone[goal.status].ring}`} role="img" title={summary}>
      <svg aria-hidden="true" className="size-full -rotate-90" viewBox="0 0 64 64">
        <circle {...arc} className="stroke-finno-raised" />
        {total > realized && <circle {...arc} opacity={0.35} stroke="currentColor" strokeDasharray={dash(total)} />}
        {realized > 0 && <circle {...arc} stroke="currentColor" strokeDasharray={dash(realized)} />}
      </svg>
      <span aria-hidden="true" className="num absolute inset-0 grid place-items-center text-xs font-semibold text-finno-ink">
        {percent > 999 ? '>999%' : `${percent}%`}
      </span>
    </div>
  );
}

type GoalRingListProps = {
  goals: GoalProgress[];
  label: string;
  /** Omite o "no mês" das metas mensais; "no ano" fica, para distinguir as anuais. */
  hideMonthly?: boolean;
};

/**
 * Metas em aro (ADR 0027), na visão geral e no Simulador: o progresso no aro e, abaixo dele, o que falta;
 * ao lado, o nome, o valor da meta e a situação.
 */
export default function GoalRingList({ goals, label, hideMonthly = false }: GoalRingListProps) {
  return (
    <ul aria-label={label} className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,260px),1fr))] gap-x-8 gap-y-5">
      {goals.map(goal => {
        const period = hideMonthly && goal.period === 'MONTHLY' ? '' : periodSuffix(goal);
        const extra = details(goal, false);
        // "faltam R$ 500,00" em duas linhas: o verbo e o valor.
        const rest = remainder(goal);
        const [verb, amount] = rest ? [rest.slice(0, rest.indexOf(' ')), rest.slice(rest.indexOf(' ') + 1)] : ['cumprida', null];
        return (
          <li className="flex items-start gap-3" key={goal.goalId}>
            <div className="flex min-w-24 shrink-0 flex-col items-center text-center">
              <Ring goal={goal} />
              <span className="mt-1.5 text-[11px] leading-tight text-finno-muted">{verb}</span>{' '}
              {amount && <span className="num whitespace-nowrap text-xs">{amount}</span>}
            </div>
            <div className="min-w-0 flex-1 pt-1">
              <p className="break-words">
                <span className="font-medium">{describeGoal(goal)}</span>
                {period && <>{' '}<span className="whitespace-nowrap text-xs text-finno-muted">{period}</span></>}
              </p>
              <p className="num mt-0.5 text-xs text-finno-muted">Meta: {formatBRL(goal.targetCents)}</p>
              <span className={`mt-1.5 inline-block whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] ${tone[goal.status].chip}`}>
                {statusLabel[goal.status]}
              </span>
              {extra.length > 0 && <p className="mt-1 text-[11px] text-finno-muted">{extra.join(' · ')}</p>}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
