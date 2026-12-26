import { nowLocalDateTime } from '../../../shared/lib/dateTime';
import GoalsOverview from '../../goals/components/GoalsOverview';
import SimulatorPanel from '../components/SimulatorPanel';

type SimulatorPageProps = {
  /** Data e hora local de agora; injetável para testes. */
  now?: string;
  timeZone: string;
  /** Abre o Planejamento, onde as metas são criadas e editadas. */
  onManageGoals?: () => void;
};

/**
 * Simulador de parcelas (ADRs 0028 e 0038): testa uma compra em 1x, 2x, 3x... à esquerda; à direita,
 * as metas que decidem a recomendação.
 */
export default function SimulatorPage({ now, timeZone, onManageGoals }: SimulatorPageProps) {
  const today = (now ?? nowLocalDateTime()).slice(0, 10);

  return (
    <>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Simulador de parcelas</h1>
        <p className="mt-0.5 text-xs text-finno-muted">
          Em quantas vezes uma compra cabe nas suas contas, testada contra as suas metas. Nada é gravado.
        </p>
      </div>
      <div className="flex flex-wrap items-start gap-3.5">
        <div className="flex min-w-0 flex-[999_1_520px] flex-col gap-3.5">
          <SimulatorPanel timeZone={timeZone} today={today} />
        </div>
        <div className="flex min-w-0 flex-[1_1_300px] flex-col gap-3.5 lg:max-w-[400px]">
          <GoalsOverview
            emptyNote="Você ainda não tem metas neste mês. Sem elas, o simulador só confere se a compra cabe no saldo disponível."
            month={today.slice(0, 7)}
            onManage={onManageGoals}
            timeZone={timeZone}
          />
        </div>
      </div>
    </>
  );
}
