import { useState } from 'react';
import { ArrowDownLeft, ArrowLeft, ArrowRight, ArrowUpRight, Wallet } from 'lucide-react';

const previews = [
  {
    title: 'Visão geral',
    description: 'Receitas, despesas e saldo em uma leitura rápida.',
  },
  {
    title: 'Transações',
    description: 'Acompanhe cada movimentação com clareza.',
  },
  {
    title: 'Contas',
    description: 'Veja seus saldos organizados por conta.',
  },
];

function OverviewPreview() {
  return (
    <div className="grid gap-4 md:grid-cols-[1.1fr_0.9fr]">
      <div className="rounded-md bg-finno-canvas p-4 sm:p-5">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-finno-muted">Saldo disponível</p>
            <p className="mt-1 font-display text-2xl text-finno-green-deep sm:text-3xl">R$ 8.420,00</p>
          </div>
          <span className="grid size-10 place-items-center rounded-md bg-finno-green-soft text-finno-green">
            <Wallet aria-hidden="true" size={20} />
          </span>
        </div>
        <div className="mt-6 grid grid-cols-2 gap-3">
          <div className="rounded-md border border-finno-border bg-white p-3">
            <p className="flex items-center gap-1 text-xs font-semibold text-finno-muted"><ArrowDownLeft aria-hidden="true" size={14} className="text-finno-positive" /> Receitas</p>
            <p className="mt-2 text-sm font-bold text-finno-positive">R$ 5.800,00</p>
          </div>
          <div className="rounded-md border border-finno-border bg-white p-3">
            <p className="flex items-center gap-1 text-xs font-semibold text-finno-muted"><ArrowUpRight aria-hidden="true" size={14} className="text-finno-negative" /> Despesas</p>
            <p className="mt-2 text-sm font-bold text-finno-negative">R$ 2.150,00</p>
          </div>
        </div>
      </div>
      <div className="rounded-md bg-finno-canvas p-4 sm:p-5">
        <div className="flex items-center justify-between">
          <p className="text-xs font-semibold text-finno-muted">Fluxo do mês</p>
          <span className="text-xs text-finno-muted">Outubro</span>
        </div>
        <div className="mt-5 flex h-24 items-end justify-between gap-2" aria-label="Gráfico demonstrativo de fluxo mensal">
          {[42, 66, 50, 78, 58, 88, 70].map((height, index) => (
            <span
              aria-hidden="true"
              className={`w-full rounded-t-sm ${index === 5 ? 'bg-finno-yellow' : 'bg-finno-green/25'}`}
              key={index}
              style={{ height: `${height}%` }}
            />
          ))}
        </div>
        <div className="mt-2 flex justify-between text-[10px] text-finno-muted">
          <span>Seg</span><span>Ter</span><span>Qua</span><span>Qui</span><span>Sex</span><span>Sáb</span><span>Dom</span>
        </div>
      </div>
    </div>
  );
}

function TransactionsPreview() {
  const transactions = [
    { name: 'Salário', category: 'Renda', amount: '+ R$ 4.500,00', positive: true, icon: <ArrowDownLeft size={17} /> },
    { name: 'Mercado', category: 'Alimentação', amount: '− R$ 284,90', positive: false, icon: <ArrowUpRight size={17} /> },
    { name: 'Internet', category: 'Casa', amount: '− R$ 119,90', positive: false, icon: <ArrowUpRight size={17} /> },
  ];

  return (
    <div className="divide-y divide-finno-border rounded-md bg-finno-canvas px-4 sm:px-5">
      {transactions.map(transaction => (
        <div className="flex items-center gap-3 py-4" key={transaction.name}>
          <span className={`grid size-9 shrink-0 place-items-center rounded-full ${transaction.positive ? 'bg-finno-green-soft text-finno-positive' : 'bg-white text-finno-muted'}`}>
            {transaction.icon}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold text-finno-ink">{transaction.name}</p>
            <p className="mt-0.5 text-xs text-finno-muted">{transaction.category}</p>
          </div>
          <span className={`text-right text-sm font-bold ${transaction.positive ? 'text-finno-positive' : 'text-finno-ink'}`}>
            {transaction.amount}
          </span>
        </div>
      ))}
    </div>
  );
}

function AccountsPreview() {
  const accounts = [
    { name: 'Conta principal', type: 'Conta corrente', amount: 'R$ 6.840,00', mark: 'CP', tone: 'bg-finno-green text-white' },
    { name: 'Reserva', type: 'Poupança', amount: 'R$ 1.250,00', mark: 'RE', tone: 'bg-finno-yellow text-finno-green-deep' },
    { name: 'Carteira', type: 'Dinheiro', amount: 'R$ 330,00', mark: 'CA', tone: 'bg-finno-green-soft text-finno-green' },
  ];

  return (
    <div className="grid gap-3 sm:grid-cols-3">
      {accounts.map(account => (
        <div className="rounded-md bg-finno-canvas p-4 sm:p-5" key={account.name}>
          <span className={`grid size-9 place-items-center rounded-full text-xs font-bold ${account.tone}`}>
            {account.mark}
          </span>
          <p className="mt-4 text-sm font-bold text-finno-ink">{account.name}</p>
          <p className="mt-1 text-xs text-finno-muted">{account.type}</p>
          <p className="mt-5 font-display text-xl text-finno-green-deep">{account.amount}</p>
        </div>
      ))}
    </div>
  );
}

export default function DashboardCarousel() {
  const [activeIndex, setActiveIndex] = useState(0);
  const activePreview = previews[activeIndex];

  function showPrevious() {
    setActiveIndex(current => (current - 1 + previews.length) % previews.length);
  }

  function showNext() {
    setActiveIndex(current => (current + 1) % previews.length);
  }

  return (
    <section aria-labelledby="showcase-title" className="bg-finno-green-deep px-5 py-16 text-white sm:px-8 sm:py-20 lg:px-12 lg:py-24">
      <div className="mx-auto max-w-7xl">
        <div className="mx-auto mb-9 max-w-xl text-center sm:mb-12">
          <p className="mb-3 text-xs font-bold uppercase text-finno-yellow">Um lugar para cada detalhe</p>
          <h2 className="font-display text-3xl sm:text-4xl" id="showcase-title">Conheça o Finno</h2>
        </div>

        <div aria-label={`${activePreview.title}, prévia ${activeIndex + 1} de ${previews.length}`} aria-live="polite" className="mx-auto max-w-5xl overflow-hidden rounded-lg border border-white/15 bg-white p-3 text-finno-ink shadow-[0_24px_70px_-30px_rgba(0,0,0,0.5)] sm:p-5">
          <div className="mb-4 flex items-center justify-between border-b border-finno-border pb-3">
            <div className="flex items-center gap-2">
              <span className="grid size-7 place-items-center rounded-md bg-finno-green text-white"><LandmarkIcon /></span>
              <span className="text-sm font-bold text-finno-green-deep">Finno</span>
            </div>
            <span className="rounded-full bg-finno-yellow/30 px-2.5 py-1 text-[10px] font-bold uppercase text-finno-green-deep sm:text-xs">Exemplo fictício</span>
          </div>
          <div className="min-h-48 sm:min-h-52">
            {activeIndex === 0 && <OverviewPreview />}
            {activeIndex === 1 && <TransactionsPreview />}
            {activeIndex === 2 && <AccountsPreview />}
          </div>
        </div>

        <div className="mx-auto mt-6 flex max-w-5xl flex-col items-center justify-between gap-5 sm:flex-row">
          <div className="text-center sm:text-left">
            <h3 className="font-display text-2xl">{activePreview.title}</h3>
            <p className="mt-1 max-w-md text-sm leading-6 text-white/75">{activePreview.description}</p>
          </div>
          <div className="flex items-center gap-3">
            <button aria-label="Prévia anterior" className="grid size-10 place-items-center rounded-full border border-white/30 text-white transition-colors hover:bg-white/10" onClick={showPrevious} type="button">
              <ArrowLeft aria-hidden="true" size={18} />
            </button>
            <div className="flex items-center gap-2" aria-label="Selecionar prévia">
              {previews.map((preview, index) => (
                <button
                  aria-current={index === activeIndex ? 'true' : undefined}
                  aria-label={`Mostrar prévia: ${preview.title}`}
                  className={`h-2.5 rounded-full transition-all ${index === activeIndex ? 'w-7 bg-finno-yellow' : 'w-2.5 bg-white/40 hover:bg-white/70'}`}
                  key={preview.title}
                  onClick={() => setActiveIndex(index)}
                  type="button"
                />
              ))}
            </div>
            <button aria-label="Próxima prévia" className="grid size-10 place-items-center rounded-full border border-white/30 text-white transition-colors hover:bg-white/10" onClick={showNext} type="button">
              <ArrowRight aria-hidden="true" size={18} />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

function LandmarkIcon() {
  return <Wallet aria-hidden="true" size={15} />;
}