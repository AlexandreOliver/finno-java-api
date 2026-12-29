import { useRef, useState, type ReactNode } from 'react';
import {
  ArrowLeftRight, CalendarClock, CalendarDays, ChartNoAxesCombined, LayoutDashboard, LogOut, Menu, SquarePercent, Tags, Wallet, X,
} from 'lucide-react';
import { formatBRL } from '../../shared/lib/format';
import type { BalanceParts } from '../accounts/model/account';
import Logo from '../../shared/components/Logo';
import { useModalFocus } from '../../shared/lib/useModalFocus';

export type WorkspacePage = 'overview' | 'transactions' | 'accounts' | 'calendar' | 'planning' | 'simulator' | 'analysis' | 'categories';

type AppShellProps = {
  current: WorkspacePage;
  onNavigate: (page: WorkspacePage) => void;
  onSignOut: () => void;
  /** O saldo de hoje, dividido em disponível, reserva, investido e a receber (ADRs 0037 e 0041). */
  balance: BalanceParts;
  signOutError?: string;
  /** Nome de quem está logado, quando já carregado. */
  userName?: string;
  children: ReactNode;
};

const navItems: { page: WorkspacePage; label: string; icon: ReactNode }[] = [
  { page: 'overview', label: 'Visão geral', icon: <LayoutDashboard aria-hidden="true" size={17} /> },
  { page: 'transactions', label: 'Transações', icon: <ArrowLeftRight aria-hidden="true" size={17} /> },
  { page: 'accounts', label: 'Contas', icon: <Wallet aria-hidden="true" size={17} /> },
  { page: 'calendar', label: 'Calendário', icon: <CalendarDays aria-hidden="true" size={17} /> },
  { page: 'planning', label: 'Planejamento', icon: <CalendarClock aria-hidden="true" size={17} /> },
  { page: 'simulator', label: 'Simulador', icon: <SquarePercent aria-hidden="true" size={17} /> },
  { page: 'analysis', label: 'Análise financeira', icon: <ChartNoAxesCombined aria-hidden="true" size={17} /> },
  { page: 'categories', label: 'Categorias', icon: <Tags aria-hidden="true" size={17} /> },
];

type SidebarProps = Pick<AppShellProps, 'current' | 'onNavigate' | 'onSignOut' | 'balance' | 'userName'>;

/** O conteúdo do menu: as seções, quem entrou, o saldo disponível e o botão de sair. */
function Sidebar({ current, onNavigate, onSignOut, balance, userName }: SidebarProps) {
  const others = [
    { label: 'Reserva', cents: balance.reserveCents },
    { label: 'Investido', cents: balance.investedCents },
    { label: 'A receber', cents: balance.receivableCents },
  ].filter(part => part.cents !== 0);
  return (
    <>
      <nav aria-label="Principal" className="flex flex-col gap-1">
        {navItems.map(item => {
          const active = item.page === current;
          return (
            <button
              aria-current={active ? 'page' : undefined}
              className={`flex h-10 items-center gap-2.5 rounded-lg px-3 text-left ${
                active ? 'bg-finno-raised font-semibold text-finno-ink' : 'text-finno-muted hover:bg-finno-raised/60 hover:text-finno-ink'
              }`}
              key={item.page}
              onClick={() => onNavigate(item.page)}
              type="button"
            >
              {item.icon}
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>
      {userName && <p className="truncate px-3 pt-3 text-xs text-finno-muted">Olá, <span className="text-finno-ink">{userName}</span></p>}
      <div className="mt-4 rounded-[10px] border border-finno-line p-3">
        <p className="text-xs text-finno-muted">Saldo disponível</p>
        <p className={`num mt-0.5 text-base font-semibold ${balance.availableCents < 0 ? 'text-finno-red' : ''}`}>{formatBRL(balance.availableCents)}</p>
        {others.length > 0 && (
          <dl className="mt-2 flex flex-col gap-0.5 border-t border-finno-line-soft pt-2 text-[11px]">
            {[...others, { label: 'Patrimônio', cents: balance.totalCents }].map(part => (
              <div className="flex justify-between gap-2" key={part.label}>
                <dt className="text-finno-muted">{part.label}</dt>
                <dd className="num">{formatBRL(part.cents)}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
      <button
        className="mt-auto flex h-10 items-center gap-2.5 rounded-lg px-3 text-finno-muted hover:bg-finno-raised/60 hover:text-finno-ink"
        onClick={onSignOut}
        type="button"
      >
        <LogOut aria-hidden="true" size={17} />
        Sair
      </button>
    </>
  );
}

/** No celular, o mesmo menu num painel que entra pela esquerda. Fecha com Esc, com o "×" ou clicando fora. */
function MobileMenu({ onClose, ...props }: SidebarProps & { onClose: () => void }) {
  const panelRef = useRef<HTMLDivElement>(null);
  useModalFocus(panelRef, onClose, '[aria-current="page"]');

  return (
    <div className="fixed inset-0 z-40 lg:hidden">
      <div aria-hidden="true" className="absolute inset-0 bg-[rgba(5,8,7,0.62)]" data-testid="menu-backdrop" onClick={onClose} />
      <div
        aria-label="Menu"
        aria-modal="true"
        className="absolute inset-y-0 left-0 flex w-[min(280px,85vw)] flex-col gap-1 overflow-y-auto border-r border-finno-line bg-finno-panel px-3 py-4 shadow-[24px_0_48px_rgba(0,0,0,0.4)] outline-none"
        ref={panelRef}
        role="dialog"
        tabIndex={-1}
      >
        <div className="flex items-center justify-between px-3 pb-4">
          <Logo />
          <button
            aria-label="Fechar o menu"
            className="grid size-9 place-items-center rounded-lg bg-finno-raised text-finno-muted hover:text-finno-ink"
            onClick={onClose}
            type="button"
          >
            <X aria-hidden="true" size={18} />
          </button>
        </div>
        <Sidebar {...props} />
      </div>
    </div>
  );
}

export default function AppShell({ current, onNavigate, onSignOut, balance, signOutError, userName, children }: AppShellProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const currentLabel = navItems.find(item => item.page === current)?.label ?? '';
  const sidebar = { current, onSignOut, balance, userName };

  return (
    <div className="flex min-h-screen flex-col bg-finno-bg text-sm lg:flex-row">
      {/* No computador, o menu fica sempre à esquerda. */}
      <aside className="hidden w-56 shrink-0 flex-col gap-1 border-r border-finno-line-soft px-3 py-4 lg:sticky lg:top-0 lg:flex lg:h-screen">
        <div className="px-3 pb-4"><Logo /></div>
        <Sidebar {...sidebar} onNavigate={onNavigate} />
      </aside>

      {/* No celular, uma barra com o botão do menu, a marca e a seção atual. */}
      <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-finno-line-soft bg-finno-bg/95 px-3 backdrop-blur lg:hidden">
        <button
          aria-expanded={menuOpen}
          aria-label="Abrir o menu"
          className="grid size-10 place-items-center rounded-lg text-finno-ink hover:bg-finno-raised"
          onClick={() => setMenuOpen(true)}
          type="button"
        >
          <Menu aria-hidden="true" size={20} />
        </button>
        <Logo />
        <span className="ml-auto truncate text-xs text-finno-muted">{currentLabel}</span>
      </header>
      {menuOpen && (
        <MobileMenu
          {...sidebar}
          onClose={() => setMenuOpen(false)}
          onNavigate={page => {
            setMenuOpen(false);
            onNavigate(page);
          }}
        />
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        {signOutError && (
          <p className="px-4 pt-3 text-sm text-finno-red sm:px-6" role="alert">{signOutError}</p>
        )}
        <main className="flex flex-col gap-3.5 px-4 py-5 sm:px-6">{children}</main>
      </div>
    </div>
  );
}
