import { render, screen, fireEvent, within, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, vi } from 'vitest';
import App from './App';

const NOW = '2026-12-21T10:00';
const TIME_ZONE = 'America/Sao_Paulo';

function json(body, status = 200) {
  return { ok: status < 400, status, json: async () => body };
}

function empty(status = 204) {
  return { ok: status < 400, status, json: async () => { throw new Error('sem corpo'); } };
}

const CATEGORIES = [
  { id: 'cat-food', label: 'Alimentação', description: '', appliesTo: 'SAIDA', custom: false, essential: false },
  { id: 'cat-transport', label: 'Transporte', description: '', appliesTo: 'SAIDA', custom: false, essential: false },
  { id: 'cat-income', label: 'Renda', description: '', appliesTo: 'ENTRADA', custom: false, essential: false },
];

/**
 * API falsa em memória: guarda contas, transações e transferências e responde às rotas que o
 * frontend usa, com saldos e resumos calculados a partir desse estado.
 */
function createFakeApi() {
  let nextId = 1;
  const newId = prefix => `${prefix}-${nextId++}`;
  const overrides = new Map();
  const state = {
    accounts: [
      { id: 'acc-bank', label: 'Conta corrente', type: 'BANK', institutionName: 'Banco Exemplo', openingBalanceCents: 500000, openedOn: '2026-01-01' },
      { id: 'acc-cash', label: 'Carteira', type: 'CASH', institutionName: null, openingBalanceCents: 0, openedOn: '2026-01-01' },
    ],
    transactions: [
      { id: 'tx-salary', description: 'Salário', type: 'ENTRADA', amountCents: 800000, paidAt: '2026-12-05T09:00', timeZone: TIME_ZONE, accountId: 'acc-bank', categoryId: 'cat-income' },
      { id: 'tx-market', description: 'Mercado', type: 'SAIDA', amountCents: 45000, paidAt: '2026-12-10T18:30', timeZone: TIME_ZONE, accountId: 'acc-bank', categoryId: 'cat-food' },
      { id: 'tx-uber', description: 'Uber', type: 'SAIDA', amountCents: 3890, paidAt: '2026-12-15T22:10', timeZone: TIME_ZONE, accountId: 'acc-bank', categoryId: 'cat-transport' },
      { id: 'tx-fair', description: 'Feira', type: 'SAIDA', amountCents: 10000, paidAt: '2026-11-20T08:00', timeZone: TIME_ZONE, accountId: 'acc-cash', categoryId: 'cat-food' },
    ],
    transfers: [],
    categories: CATEGORIES.map(category => ({ ...category })),
  };

  const accountById = id => state.accounts.find(account => account.id === id);
  const categoryLabel = id => state.categories.find(category => category.id === id).label;
  const signed = tx => (tx.type === 'ENTRADA' ? tx.amountCents : -tx.amountCents);
  const sum = (items, value) => items.reduce((total, item) => total + value(item), 0);
  const balanceOf = account =>
    account.openingBalanceCents
    + sum(state.transactions.filter(tx => tx.accountId === account.id), signed)
    + sum(state.transfers, t => (t.targetAccountId === account.id ? t.amountCents : 0) - (t.sourceAccountId === account.id ? t.amountCents : 0));
  const accountJson = account => ({
    emergencyReserve: false, countsAsAvailable: false, closingDay: null,
    dueDay: null,
    ...account,
    balanceCents: balanceOf(account),
    upcomingCents: 0,
  });
  const transactionJson = tx => {
    const account = accountById(tx.accountId);
    return { installments: 1, ...tx, accountLabel: account.label, accountType: account.type, categoryLabel: categoryLabel(tx.categoryId) };
  };
  const transferJson = t => {
    const source = accountById(t.sourceAccountId);
    const target = accountById(t.targetAccountId);
    return { ...t, sourceAccountLabel: source.label, sourceAccountType: source.type, targetAccountLabel: target.label, targetAccountType: target.type };
  };
  const totalsOf = month => {
    const inMonth = state.transactions.filter(tx => tx.paidAt.startsWith(month));
    const revenueCents = sum(inMonth.filter(tx => tx.type === 'ENTRADA'), tx => tx.amountCents);
    const expenseCents = sum(inMonth.filter(tx => tx.type === 'SAIDA'), tx => tx.amountCents);
    return { month, revenueCents, expenseCents, resultCents: revenueCents - expenseCents };
  };
  const notFound = () => json({ message: 'Não encontrado.' }, 404);

  function handle(method, pathname, searchParams, body) {
    const [resource, id] = pathname.replace('/api/v1/', '').split('/');

    if (pathname === '/api/v1/auth/refresh') return json({ message: 'Faça login e tente novamente.' }, 401);
    if (pathname === '/api/v1/auth/login') return json({ accessToken: 'jwt-access', tokenType: 'Bearer', expiresIn: 900 });
    if (pathname === '/api/v1/auth/logout') return empty();
    if (pathname === '/api/v1/users/me') return json({ id: 'user-1', name: 'Ana', email: 'ana@example.com' });
    if (resource === 'categories') {
      // Erros de regra como na API real: corpo padrão do Spring, sem a mensagem.
      const springError = status => json({ timestamp: '2026-12-21T13:00:00Z', status, path: pathname }, status);
      if (method === 'GET') return json(state.categories);
      if (method === 'POST') {
        if (state.categories.some(category => category.label.toLowerCase() === body.label.toLowerCase())) return springError(409);
        const category = { id: newId('cat'), ...body, custom: true, essential: false };
        state.categories.push(category);
        return json(category, 201);
      }
      const category = state.categories.find(item => item.id === id);
      if (!category) return notFound();
      if (method === 'DELETE') {
        if (!category.custom) return springError(403);
        if (state.transactions.some(tx => tx.categoryId === id)) return springError(409);
        state.categories = state.categories.filter(item => item !== category);
        return empty();
      }
    }

    if (resource === 'accounts') {
      if (method === 'GET') return json(state.accounts.map(accountJson));
      if (method === 'POST') {
        const account = { id: newId('acc'), ...body };
        state.accounts.push(account);
        return json(accountJson(account), 201);
      }
      const account = accountById(id);
      if (!account) return notFound();
      if (method === 'PUT') {
        Object.assign(account, body);
        return json(accountJson(account));
      }
      if (method === 'DELETE') {
        const used = state.transactions.some(tx => tx.accountId === id)
          || state.transfers.some(t => t.sourceAccountId === id || t.targetAccountId === id);
        if (balanceOf(account) !== 0 || used) {
          // Como a API real: o corpo padrão do Spring não traz a mensagem.
          return json({ timestamp: '2026-12-21T13:00:00Z', status: 409, error: 'Conflict', path: pathname }, 409);
        }
        state.accounts = state.accounts.filter(item => item !== account);
        return empty();
      }
    }

    if (resource === 'transactions') {
      if (method === 'POST') {
        const tx = { id: newId('tx'), ...body };
        state.transactions.push(tx);
        return json(transactionJson(tx), 201);
      }
      if (method === 'PUT' && id === 'category') {
        state.transactions.filter(item => body.transactionIds.includes(item.id)).forEach(item => { item.categoryId = body.categoryId; });
        return empty();
      }
      const tx = state.transactions.find(item => item.id === id);
      if (!tx) return notFound();
      if (method === 'PUT') {
        Object.assign(tx, body);
        return json(transactionJson(tx));
      }
      if (method === 'DELETE') {
        state.transactions = state.transactions.filter(item => item !== tx);
        return empty();
      }
    }

    if (resource === 'transfers') {
      if (method === 'POST') {
        const transfer = { id: newId('trf'), ...body };
        state.transfers.push(transfer);
        return json(transferJson(transfer), 201);
      }
      if (method === 'DELETE') {
        state.transfers = state.transfers.filter(item => item.id !== id);
        return empty();
      }
    }

    if (resource === 'movements' && method === 'GET') {
      const param = name => searchParams.get(name);
      const q = param('q')?.toLowerCase();
      const empty = { accountId: null, accountLabel: null, accountType: null, categoryId: null, categoryLabel: null };
      const items = [
        ...state.transactions.map(tx => {
          const { paidAt, ...rest } = transactionJson(tx);
          return { ...rest, occurredAt: paidAt, sourceAccountId: null, sourceAccountLabel: null, sourceAccountType: null, targetAccountId: null, targetAccountLabel: null, targetAccountType: null };
        }),
        ...state.transfers.map(t => {
          const { executedAt, ...rest } = transferJson(t);
          return { ...rest, ...empty, type: 'TRANSFERENCIA', occurredAt: executedAt };
        }),
      ];
      const filtered = items
        .filter(m => !param('from') || m.occurredAt.slice(0, 10) >= param('from'))
        .filter(m => !param('to') || m.occurredAt.slice(0, 10) <= param('to'))
        .filter(m => !param('type') || m.type === param('type'))
        .filter(m => !param('accountId') || searchParams.getAll('accountId').some(id => [m.accountId, m.sourceAccountId, m.targetAccountId].includes(id)))
        .filter(m => !param('categoryId') || m.categoryId === param('categoryId'))
        .filter(m => !q || (m.description ?? '').toLowerCase().includes(q)
          || (m.type === 'TRANSFERENCIA' && `${m.sourceAccountLabel} ${m.targetAccountLabel}`.toLowerCase().includes(q)))
        .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt) || b.id.localeCompare(a.id));
      const page = Number(param('page') ?? 0);
      const size = Number(param('size') ?? 50);
      const total = type => sum(filtered.filter(m => m.type === type), m => m.amountCents);
      return json({
        items: filtered.slice(page * size, (page + 1) * size),
        page,
        size,
        totalElements: filtered.length,
        totalPages: Math.ceil(filtered.length / size),
        revenueCents: total('ENTRADA'),
        expenseCents: total('SAIDA'),
        transfersCents: total('TRANSFERENCIA'),
      });
    }

    if (pathname === '/api/v1/summary/account-balance-history') {
      // Mesma regra da API: saldo no fim de cada mês até o atual (dezembro de 2026), sem o saldo
      // inicial nos meses que terminam antes da abertura.
      const year = Number(searchParams.get('year'));
      const lastMonth = year === 2026 ? 12 : year < 2026 ? 12 : 0;
      const months = Array.from({ length: lastMonth }, (_, index) => `${year}-${String(index + 1).padStart(2, '0')}`);
      const inMonth = (date, month) => date.startsWith(month);
      const upTo = (date, month) => date.slice(0, 7) <= month;
      return json({
        year,
        accounts: months.length === 0 ? [] : state.accounts.map(account => {
          const txs = state.transactions.filter(tx => tx.accountId === account.id);
          const ins = state.transfers.filter(t => t.targetAccountId === account.id);
          const outs = state.transfers.filter(t => t.sourceAccountId === account.id);
          return {
            accountId: account.id,
            label: account.label,
            type: account.type,
            institutionName: account.institutionName,
            openedOn: account.openedOn,
            points: months.map(month => ({
              month,
              balanceCents: (account.openedOn.slice(0, 7) <= month ? account.openingBalanceCents : 0)
                + sum(txs.filter(tx => upTo(tx.paidAt, month)), signed)
                + sum(ins.filter(t => upTo(t.executedAt, month)), t => t.amountCents)
                - sum(outs.filter(t => upTo(t.executedAt, month)), t => t.amountCents),
              revenueCents: sum(txs.filter(tx => tx.type === 'ENTRADA' && inMonth(tx.paidAt, month)), tx => tx.amountCents),
              expenseCents: sum(txs.filter(tx => tx.type === 'SAIDA' && inMonth(tx.paidAt, month)), tx => tx.amountCents),
              transfersInCents: sum(ins.filter(t => inMonth(t.executedAt, month)), t => t.amountCents),
              transfersOutCents: sum(outs.filter(t => inMonth(t.executedAt, month)), t => t.amountCents),
            })),
          };
        }),
      });
    }

    if (pathname === '/api/v1/summary/monthly') {
      const month = searchParams.get('month');
      const [year, number] = month.split('-').map(Number);
      const previous = number === 1 ? `${year - 1}-12` : `${year}-${String(number - 1).padStart(2, '0')}`;
      const expenses = new Map();
      for (const tx of state.transactions.filter(item => item.type === 'SAIDA' && item.paidAt.startsWith(month))) {
        expenses.set(tx.categoryId, (expenses.get(tx.categoryId) ?? 0) + tx.amountCents);
      }
      return json({
        month: totalsOf(month),
        previousMonth: totalsOf(previous),
        expensesByCategory: [...expenses].map(([categoryId, amountCents]) => ({ categoryId, categoryLabel: categoryLabel(categoryId), amountCents })),
        accounts: state.accounts.map(account => ({
          accountId: account.id,
          label: account.label,
          type: account.type,
          institutionName: account.institutionName,
          balanceCents: balanceOf(account),
          changeCents: sum(state.transactions.filter(tx => tx.accountId === account.id && tx.paidAt.startsWith(month)), signed),
          transfersInCents: 0,
          transfersOutCents: 0,
        })),
      });
    }

    if (pathname === '/api/v1/summary/balance-history') {
      const total = sum(state.accounts, balanceOf);
      const point = (month, cents) => ({ month, balanceCents: cents, availableCents: cents, reserveCents: 0, investedCents: 0 });
      return json({
        year: Number(searchParams.get('year')),
        points: [
          point('2026-11', total - totalsOf('2026-12').resultCents),
          point('2026-12', total),
        ],
      });
    }

    // Planejados e metas (ADR 0026 e 0027): testados à parte; aqui, nenhum.
    if (method === 'GET' && (pathname === '/api/v1/goals' || pathname === '/api/v1/goals/progress')) {
      return json([]);
    }
    if (method === 'GET' && (pathname === '/api/v1/planned-items' || pathname === '/api/v1/planned-items/occurrences')) {
      return json([]);
    }
    // Análise (ADR 0028): testada à parte.
    if (method === 'GET' && pathname === '/api/v1/analysis/projection') {
      return json({ today: '2026-12-21', months: [] });
    }
    if (method === 'GET' && pathname === '/api/v1/statistics/categories') {
      const year = Number(searchParams.get('year'));
      const type = searchParams.get('type');
      const byCategory = new Map();
      for (const tx of state.transactions.filter(item => item.type === type)) {
        const index = (Number(tx.paidAt.slice(0, 4)) - (year - 1)) * 12 + Number(tx.paidAt.slice(5, 7)) - 1;
        if (index < 0 || index >= 24) continue;
        const months = byCategory.get(tx.categoryId) ?? new Array(24).fill(0);
        months[index] += tx.amountCents;
        byCategory.set(tx.categoryId, months);
      }
      return json({
        year, type, currentMonth: '2026-12', firstMonth: '2026-01',
        categories: [...byCategory].map(([categoryId, months]) => ({ categoryId, categoryLabel: categoryLabel(categoryId), months })),
      });
    }
    if (method === 'GET' && pathname === '/api/v1/statistics') {
      return json({
        month: '2026-12', averageMonthlyExpense6Cents: 250000, averageMonths6: 6, averageMonthlyExpense12Cents: 240000,
        averageMonths12: 12, averageMonthlyRevenue12Cents: 500000, averageSavingsRate12Percent: 52,
        last12MonthsExpenseCents: 2880000, yearToDateExpenseCents: 2700000, previousYearExpenseCents: 3000000,
        reserveCents: 900000, usesReserveAccounts: true, reserveMonths: 3.6,
      });
    }

    throw new Error(`Unexpected request: ${method} ${pathname}`);
  }

  const fetch = vi.fn(async (url, init = {}) => {
    const method = init.method ?? 'GET';
    const { pathname, searchParams } = new URL(String(url), 'http://localhost');
    const override = overrides.get(`${method} ${pathname}`) ?? overrides.get(pathname);
    if (override) {
      return override();
    }
    const body = typeof init.body === 'string' ? JSON.parse(init.body) : undefined;
    return handle(method, pathname, searchParams, body);
  });

  return { fetch, state, overrides };
}

let api;

beforeEach(() => {
  api = createFakeApi();
  vi.stubGlobal('fetch', api.fetch);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

/** Troca a resposta de uma rota; a chave pode incluir o método, como "POST /api/v1/transactions". */
function override(route, respond) {
  api.overrides.set(route, respond);
}

function requests(method, path) {
  return api.fetch.mock.calls
    .filter(([url, init = {}]) => (init.method ?? 'GET') === method && new URL(String(url), 'http://localhost').pathname === path)
    .map(([url, init = {}]) => ({
      params: new URL(String(url), 'http://localhost').searchParams,
      body: typeof init.body === 'string' ? JSON.parse(init.body) : undefined,
    }));
}

const lastTransactionQuery = () => requests('GET', '/api/v1/movements').at(-1).params;

async function renderLogin() {
  render(<App now={NOW} timeZone={TIME_ZONE} />);
  await screen.findByRole('heading', { name: /suas finanças, em detalhe/i });
}

function fillCredentials() {
  fireEvent.change(screen.getByLabelText(/e-mail/i), { target: { value: 'ana@example.com' } });
  fireEvent.change(screen.getByLabelText(/^senha$/i), { target: { value: 'senha-segura-123' } });
}

function submitLogin() {
  fireEvent.submit(screen.getByRole('button', { name: /^entrar$/i }).closest('form'));
}

async function signIn() {
  await renderLogin();
  fillCredentials();
  submitLogin();
  await screen.findByRole('heading', { name: 'Visão geral de Dezembro de 2026' });
}

function navigate(name) {
  fireEvent.click(within(screen.getByRole('navigation', { name: /principal/i })).getByRole('button', { name }));
}

async function openTransactions() {
  await signIn();
  navigate('Transações');
  await screen.findByRole('table', { name: /transações filtradas/i });
}

async function openAccounts() {
  await signIn();
  navigate('Contas');
  await screen.findByRole('group', { name: 'Variação do saldo em cada mês' });
  return screen.getByRole('list', { name: /suas contas/i });
}

/** Abre o painel lateral pelo botão e devolve o diálogo. */
function openPanel(buttonName, title) {
  fireEvent.click(screen.getByRole('button', { name: buttonName }));
  return screen.getByRole('dialog', { name: title });
}

function addTransfer(transfer) {
  api.state.transfers.push({ id: `trf-${api.state.transfers.length + 1}`, timeZone: TIME_ZONE, description: null, ...transfer });
}

function tableRows() {
  return within(screen.getByRole('table', { name: /transações filtradas/i })).getAllByRole('row').slice(1);
}

describe('login', () => {
  test('renders the login form', async () => {
    await renderLogin();
    expect(screen.getByLabelText(/e-mail/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^senha$/i)).toBeInTheDocument();
  });

  test('can show and hide the password', async () => {
    await renderLogin();
    const passwordInput = screen.getByLabelText(/^senha$/i);
    expect(passwordInput).toHaveAttribute('type', 'password');
    fireEvent.click(screen.getByRole('button', { name: /mostrar senha/i }));
    expect(passwordInput).toHaveAttribute('type', 'text');
  });

  test('creates an account through the registration API', async () => {
    override('/api/v1/auth/register', () => ({ ok: true, status: 201 }));
    await renderLogin();

    fireEvent.click(screen.getByRole('button', { name: /criar conta/i }));
    fireEvent.change(screen.getByLabelText(/seu nome/i), { target: { value: 'Ana Silva' } });
    fillCredentials();
    fireEvent.submit(screen.getByRole('button', { name: /criar minha conta/i }).closest('form'));

    await screen.findByText(/cadastro concluído/i);
    expect(api.fetch).toHaveBeenCalledWith(expect.stringMatching(/\/api\/v1\/auth\/register$/), {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Ana Silva', email: 'ana@example.com', password: 'senha-segura-123' }),
    });
    expect(screen.getByLabelText(/^senha$/i)).toHaveValue('');
    expect(screen.queryByLabelText(/seu nome/i)).not.toBeInTheDocument();
  });

  test('shows registration errors returned by the API', async () => {
    override('/api/v1/auth/register', () => ({ ok: false, json: async () => ({ message: 'Use outro email', status: 400 }) }));
    await renderLogin();

    fireEvent.click(screen.getByRole('button', { name: /criar conta/i }));
    fireEvent.change(screen.getByLabelText(/seu nome/i), { target: { value: 'Ana Silva' } });
    fillCredentials();
    fireEvent.submit(screen.getByRole('button', { name: /criar minha conta/i }).closest('form'));

    expect(await screen.findByText('Use outro email')).toHaveAttribute('role', 'alert');
  });

  test('shows login errors returned by the API', async () => {
    override('/api/v1/auth/login', () => json({ message: 'Credenciais inválidas' }, 401));
    await renderLogin();
    fillCredentials();
    fireEvent.submit(screen.getByRole('button', { name: /^entrar$/i }).closest('form'));
    expect(await screen.findByText('Credenciais inválidas')).toHaveAttribute('role', 'alert');
  });
});

describe('workspace', () => {
  test('opens the overview with the API summaries', async () => {
    await signIn();
    const indicators = await screen.findByRole('region', { name: /indicadores do mês/i });
    // Banco: 5.000 iniciais + 8.000 − 450 − 38,90; carteira: −100.
    expect(within(indicators).getByText(/R\$\s12\.411,10/)).toBeInTheDocument();
    // Só o sinal e o número, no canto do card: de 4.900 para 12.411,10.
    const [balanceChange] = await within(indicators).findAllByTitle('Em relação ao mês anterior');
    expect(balanceChange).toHaveTextContent(/^\+2\.5x em relação ao mês anterior$/);
    expect(indicators).not.toHaveTextContent('vs mês anterior');
    expect(within(indicators).getByText(/R\$\s8\.000,00/)).toBeInTheDocument();
    expect(within(indicators).getByText(/R\$\s488,90/)).toBeInTheDocument();
    expect(await screen.findByText('Ana')).toHaveTextContent('Ana');
    expect(screen.getByText('Ana').parentElement).toHaveTextContent('Olá, Ana');

    expect(requests('GET', '/api/v1/summary/monthly')[0].params.get('month')).toBe('2026-12');
    const history = requests('GET', '/api/v1/summary/balance-history')[0].params;
    expect(history.get('year')).toBe('2026');
    expect(history.get('timeZone')).toBe(TIME_ZONE);

    const recent = await screen.findByRole('table', { name: /últimos cinco lançamentos/i });
    // Só as de dezembro: a feira de novembro fica de fora.
    expect(within(recent).getAllByRole('row').slice(1)).toHaveLength(3);
    const recentQuery = requests('GET', '/api/v1/movements')[0].params;
    expect(recentQuery.get('size')).toBe('5');
    expect(recentQuery.get('from')).toBe('2026-12-01');
    expect(recentQuery.get('to')).toBe('2026-12-31');
  });

  test('changes the month of every block in the overview', async () => {
    await signIn();
    const next = screen.getByRole('button', { name: 'Próximo mês' });
    expect(next).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Mês anterior' }));
    expect(await screen.findByRole('heading', { name: 'Visão geral de Novembro de 2026' })).toBeInTheDocument();
    await waitFor(() => expect(requests('GET', '/api/v1/summary/monthly').at(-1).params.get('month')).toBe('2026-11'));

    const indicators = await screen.findByRole('region', { name: /indicadores do mês/i });
    // Saldo no fim de novembro: o atual menos o resultado de dezembro (8.000 − 488,90).
    expect(await within(indicators).findByText('Disponível no fim do mês')).toBeInTheDocument();
    expect(within(indicators).getByText(/R\$\s4\.900,00/)).toBeInTheDocument();
    // Despesa de novembro (a feira) e resultado negativo de mesmo valor.
    expect(await within(indicators).findAllByText(/R\$\s100,00/)).toHaveLength(2);

    expect(await screen.findByRole('heading', { name: 'Últimos lançamentos de novembro' })).toBeInTheDocument();
    const recent = screen.getByRole('table', { name: /últimos cinco lançamentos/i });
    await waitFor(() => expect(within(recent).getAllByRole('row').slice(1)).toHaveLength(1));
    expect(within(recent).getByText('Feira')).toBeInTheDocument();
    // Cada conta mostra só o valor da variação, sem repetir o mês.
    const accountsPanel = screen.getByRole('heading', { name: 'Contas' }).closest('section');
    expect(within(accountsPanel).getByText('Saldos de hoje; variação em novembro.')).toBeInTheDocument();
    expect(within(accountsPanel).getByText(/^−\sR\$\s100,00$/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Ver todas' }));
    const period = await screen.findByRole('group', { name: 'Período' });
    expect(within(period).getByText('Novembro de 2026')).toBeInTheDocument();
    await waitFor(() => expect(tableRows()).toHaveLength(1));

    navigate('Visão geral');
    expect(await screen.findByRole('heading', { name: 'Visão geral de Dezembro de 2026' })).toBeInTheDocument();
  });

  test('shows the balance of a month in the chart with the keyboard', async () => {
    await signIn();
    const chart = await screen.findByRole('group', { name: /saldo por mês/i });
    fireEvent.keyDown(chart, { key: 'ArrowLeft' });
    expect(within(chart).getByRole('status')).toHaveTextContent('Dezembro de 2026 · saldo até agora');
    expect(within(chart).getByRole('status')).toHaveTextContent(/R\$\s12\.411,10/);

    fireEvent.keyDown(chart, { key: 'ArrowLeft' });
    expect(within(chart).getByRole('status')).toHaveTextContent('Novembro de 2026 · saldo no fim do mês');
    expect(within(chart).getByRole('status')).toHaveTextContent(/R\$\s4\.900,00/);

    fireEvent.keyDown(chart, { key: 'ArrowRight' });
    expect(within(chart).getByRole('status')).toHaveTextContent(/\+\s?R\$\s7\.511,10 no mês/);
    fireEvent.blur(chart);
    expect(within(chart).queryByRole('status')).not.toBeInTheDocument();
  });

  test('shows an error with retry when the first load fails', async () => {
    let failures = 1;
    override('GET /api/v1/accounts', () => {
      if (failures === 0) {
        api.overrides.delete('GET /api/v1/accounts');
        return api.fetch('/api/v1/accounts');
      }
      failures -= 1;
      return json({ message: 'Serviço indisponível.' }, 503);
    });
    await renderLogin();
    fillCredentials();
    submitLogin();

    expect(await screen.findByText('Serviço indisponível.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /tentar de novo/i }));
    expect(await screen.findByRole('heading', { name: 'Visão geral de Dezembro de 2026' })).toBeInTheDocument();
  });

  test('signs out through the API', async () => {
    await signIn();
    fireEvent.click(screen.getAllByRole('button', { name: /^sair$/i })[0]);
    await screen.findByRole('heading', { name: /suas finanças, em detalhe/i });
    expect(requests('POST', '/api/v1/auth/logout')).toHaveLength(1);
  });

  test('navigates between sections', async () => {
    await signIn();
    navigate('Contas');
    expect(screen.getByRole('heading', { name: 'Contas' })).toBeInTheDocument();
    expect(within(screen.getByRole('navigation', { name: /principal/i })).getByRole('button', { name: 'Contas' }))
      .toHaveAttribute('aria-current', 'page');
    navigate('Visão geral');
    fireEvent.click(await screen.findByRole('button', { name: /ver todas/i }));
    expect(screen.getByRole('heading', { name: 'Transações' })).toBeInTheDocument();
    await screen.findByRole('table', { name: /transações filtradas/i });
  });

  test('no celular, o menu abre num painel lateral e fecha ao escolher a seção', async () => {
    await signIn();
    fireEvent.click(screen.getByRole('button', { name: 'Abrir o menu' }));
    const menu = screen.getByRole('dialog', { name: 'Menu' });
    expect(within(menu).getByRole('button', { name: 'Visão geral' })).toHaveAttribute('aria-current', 'page');
    expect(document.activeElement).toBe(within(menu).getByRole('button', { name: 'Visão geral' }));
    fireEvent.click(within(menu).getByRole('button', { name: 'Contas' }));
    expect(screen.queryByRole('dialog', { name: 'Menu' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Contas' })).toBeInTheDocument();

    const opener = screen.getByRole('button', { name: 'Abrir o menu' });
    opener.focus();
    fireEvent.click(opener);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Menu' })).not.toBeInTheDocument();
    expect(document.activeElement).toBe(opener);
  });
});

describe('transactions', () => {
  test('opens on the current month and moves between months', async () => {
    await openTransactions();
    const period = screen.getByRole('group', { name: 'Período' });
    expect(within(period).getByText('Dezembro de 2026')).toBeInTheDocument();
    expect(tableRows()).toHaveLength(3);
    expect(lastTransactionQuery().get('from')).toBe('2026-12-01');
    expect(lastTransactionQuery().get('to')).toBe('2026-12-31');
    expect(within(period).getByRole('button', { name: 'Próximo mês' })).toBeDisabled();

    fireEvent.click(within(period).getByRole('button', { name: 'Mês anterior' }));
    await waitFor(() => expect(tableRows()).toHaveLength(1));
    expect(within(tableRows()[0]).getByText('Feira')).toBeInTheDocument();
    expect(within(period).getByText('Novembro de 2026')).toBeInTheDocument();
    expect(lastTransactionQuery().get('from')).toBe('2026-11-01');
    expect(lastTransactionQuery().get('to')).toBe('2026-11-30');

    fireEvent.click(within(period).getByRole('button', { name: 'Mês anterior' }));
    expect(await screen.findByText('Nenhum lançamento em outubro de 2026.')).toBeInTheDocument();

    fireEvent.click(within(period).getByRole('button', { name: 'Todo o período' }));
    await waitFor(() => expect(tableRows()).toHaveLength(4));
    expect(lastTransactionQuery().has('from')).toBe(false);
    expect(lastTransactionQuery().has('to')).toBe(false);

    fireEvent.click(within(period).getByRole('button', { name: 'Filtrar por mês' }));
    await waitFor(() => expect(tableRows()).toHaveLength(3));
    expect(within(period).getByText('Dezembro de 2026')).toBeInTheDocument();
  });

  test('sends the filters to the API', async () => {
    await openTransactions();
    fireEvent.click(screen.getByRole('button', { name: 'Todo o período' }));
    await waitFor(() => expect(tableRows()).toHaveLength(4));
    expect(screen.getByText(/4 lançamentos/)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Filtrar por tipo'), { target: { value: 'ENTRADA' } });
    await waitFor(() => expect(tableRows()).toHaveLength(1));
    expect(lastTransactionQuery().get('type')).toBe('ENTRADA');

    fireEvent.change(screen.getByLabelText('Filtrar por tipo'), { target: { value: 'all' } });
    fireEvent.click(screen.getByRole('button', { name: 'Filtrar por conta: Todas as contas' }));
    const accountOptions = within(screen.getByRole('group', { name: 'Filtrar por conta' }));
    fireEvent.click(accountOptions.getByLabelText('Carteira'));
    await waitFor(() => expect(within(tableRows()[0]).getByText('Feira')).toBeInTheDocument());
    expect(tableRows()).toHaveLength(1);
    expect(lastTransactionQuery().getAll('accountId')).toEqual(['acc-cash']);
    expect(screen.getByRole('button', { name: 'Filtrar por conta: Carteira' })).toBeInTheDocument();

    // A lista continua aberta e aceita mais de uma conta.
    fireEvent.click(accountOptions.getByLabelText('Conta corrente'));
    await waitFor(() => expect(tableRows()).toHaveLength(4));
    expect(lastTransactionQuery().getAll('accountId')).toEqual(['acc-cash', 'acc-bank']);
    expect(screen.getByRole('button', { name: 'Filtrar por conta: 2 contas' })).toBeInTheDocument();

    fireEvent.click(accountOptions.getByLabelText('Todas as contas'));
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('group', { name: 'Filtrar por conta' })).toBeNull();
    await waitFor(() => expect(lastTransactionQuery().has('accountId')).toBe(false));
    fireEvent.change(screen.getByRole('searchbox', { name: /buscar/i }), { target: { value: 'xyz' } });
    expect(await screen.findByText(/nenhum lançamento com esses filtros/i)).toBeInTheDocument();
    expect(lastTransactionQuery().get('q')).toBe('xyz');

    fireEvent.click(screen.getByRole('button', { name: /limpar filtros/i }));
    await waitFor(() => expect(tableRows()).toHaveLength(4));
  });

  test('lists transfers mixed with transactions, with their own total', async () => {
    addTransfer({ sourceAccountId: 'acc-bank', targetAccountId: 'acc-cash', amountCents: 15000, executedAt: '2026-12-12T10:00', description: 'Saque' });
    await openTransactions();

    expect(tableRows()).toHaveLength(4);
    // Uber (15/12), a transferência (12/12), mercado (10/12) e salário (05/12).
    const transferRow = tableRows()[1];
    expect(within(transferRow).getByText('Conta corrente → Carteira')).toBeInTheDocument();
    expect(within(transferRow).getByText('Saque')).toBeInTheDocument();
    expect(within(transferRow).getAllByText(/Transferência/).length).toBeGreaterThan(0);
    // Sem sinal: transferências não mudam o total.
    expect(within(transferRow).getByText(/^R\$\s150,00$/)).toBeInTheDocument();
    fireEvent.click(within(transferRow).getByRole('button', { name: /^opções de transferência/i }));
    expect(within(transferRow).getByRole('button', { name: /^excluir/i })).toBeInTheDocument();
    expect(within(transferRow).queryByRole('button', { name: /editar/i })).toBeNull();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(within(transferRow).queryByRole('button', { name: /^excluir/i })).toBeNull();
    const totals = screen.getByRole('region', { name: 'Totais do filtro' });
    expect(totals).toHaveTextContent(/Entradas\s*\+\sR\$\s8\.000,00/);
    expect(totals).toHaveTextContent(/Saídas\s*−\sR\$\s488,90/);
    expect(totals).toHaveTextContent(/Transferências\s*R\$\s150,00/);

    fireEvent.change(screen.getByLabelText('Filtrar por tipo'), { target: { value: 'TRANSFERENCIA' } });
    await waitFor(() => expect(tableRows()).toHaveLength(1));
    expect(lastTransactionQuery().get('type')).toBe('TRANSFERENCIA');

    // Escolher uma categoria tira a opção "Transferências" do filtro de tipo.
    fireEvent.change(screen.getByLabelText('Filtrar por categoria'), { target: { value: 'cat-food' } });
    await waitFor(() => expect(lastTransactionQuery().has('type')).toBe(false));
    expect(within(screen.getByLabelText('Filtrar por tipo')).queryByRole('option', { name: 'Transferências' })).toBeNull();
  });

  test('finds a transfer by the name of its accounts and deletes it', async () => {
    addTransfer({ sourceAccountId: 'acc-bank', targetAccountId: 'acc-cash', amountCents: 15000, executedAt: '2026-12-12T10:00' });
    await openTransactions();
    fireEvent.change(screen.getByRole('searchbox', { name: /buscar/i }), { target: { value: 'carteira' } });
    await waitFor(() => expect(tableRows()).toHaveLength(1));

    fireEvent.click(screen.getByRole('button', { name: 'Opções de transferência Conta corrente → Carteira' }));
    fireEvent.click(screen.getByRole('button', { name: 'Excluir transferência Conta corrente → Carteira' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar exclusão de transferência Conta corrente → Carteira' }));
    expect(await screen.findByText('Transferência excluída.')).toBeInTheDocument();
    expect(requests('DELETE', '/api/v1/transfers/trf-1')).toHaveLength(1);
    expect(await screen.findByText(/nenhum lançamento com esses filtros/i)).toBeInTheDocument();
  });

  test('registers a transfer from the side panel', async () => {
    await openTransactions();
    const panel = openPanel('Transferir', 'Nova transferência');
    fireEvent.change(within(panel).getByLabelText('Valor transferido'), { target: { value: '80,00' } });
    fireEvent.submit(within(panel).getByRole('button', { name: 'Transferir' }).closest('form'));

    expect(await screen.findByText('Transferência registrada.')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(requests('POST', '/api/v1/transfers')[0].body).toMatchObject({ sourceAccountId: 'acc-bank', targetAccountId: 'acc-cash', amountCents: 8000 });
    await waitFor(() => expect(tableRows()).toHaveLength(4));
  });

  test('pages through the results', async () => {
    for (let day = 1; day <= 21; day += 1) {
      api.state.transactions.push({
        id: `tx-coffee-${day}`, description: `Café ${day}`, type: 'SAIDA', amountCents: 500,
        paidAt: `2026-12-${String(day).padStart(2, '0')}T08:00`, timeZone: TIME_ZONE, accountId: 'acc-cash', categoryId: 'cat-food',
      });
    }
    await openTransactions();
    const pages = screen.getByRole('navigation', { name: 'Páginas' });
    expect(within(pages).getByText('Página 1 de 2')).toBeInTheDocument();
    expect(tableRows()).toHaveLength(20);

    fireEvent.click(within(pages).getByRole('button', { name: 'Próxima' }));
    // 21 cafés e as 3 transações de dezembro.
    await waitFor(() => expect(tableRows()).toHaveLength(4));
    expect(within(pages).getByText('Página 2 de 2')).toBeInTheDocument();
    expect(lastTransactionQuery().get('page')).toBe('1');
    expect(lastTransactionQuery().get('size')).toBe('20');
  });

  test('validates and registers a new transaction in the side panel', async () => {
    await openTransactions();
    const panel = openPanel('Nova transação', 'Nova transação');
    expect(document.activeElement).toBe(within(panel).getByRole('textbox', { name: /^valor$/i }));

    fireEvent.click(within(panel).getByRole('button', { name: /^registrar$/i }));
    expect(within(panel).getByText(/informe um valor maior que zero/i)).toBeInTheDocument();
    expect(within(panel).getByText(/descreva a transação/i)).toBeInTheDocument();

    fireEvent.change(within(panel).getByLabelText(/data e hora/i), { target: { value: '2026-12-22T09:00' } });
    fireEvent.click(within(panel).getByRole('button', { name: /^registrar$/i }));
    expect(within(panel).getByText(/não pode estar no futuro/i)).toBeInTheDocument();

    fireEvent.click(within(panel).getByRole('button', { name: /^receita$/i }));
    fireEvent.change(within(panel).getByRole('textbox', { name: /^valor$/i }), { target: { value: '1.200,50' } });
    fireEvent.change(within(panel).getByLabelText(/^descrição$/i), { target: { value: 'Bônus de fim de ano' } });
    fireEvent.change(within(panel).getByLabelText(/data e hora/i), { target: { value: NOW } });
    fireEvent.click(within(panel).getByRole('button', { name: /^registrar$/i }));

    // O painel continua aberto para lançar a próxima.
    expect(await within(panel).findByText('Transação registrada.')).toBeInTheDocument();
    expect(requests('POST', '/api/v1/transactions')[0].body).toEqual({
      type: 'ENTRADA',
      amountCents: 120050,
      description: 'Bônus de fim de ano',
      categoryId: 'cat-income',
      accountId: 'acc-bank',
      paidAt: NOW,
      timeZone: TIME_ZONE,
      installments: 1,
    });
    await waitFor(() => expect(within(tableRows()[0]).getByText('Bônus de fim de ano')).toBeInTheDocument());
    expect(within(tableRows()[0]).getByText(/\+\sR\$\s1\.200,50/)).toBeInTheDocument();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  test('shows the API error when saving fails', async () => {
    override('POST /api/v1/transactions', () => json({ message: 'Categoria inválida para o tipo.' }, 400));
    await openTransactions();
    const panel = openPanel('Nova transação', 'Nova transação');

    fireEvent.change(within(panel).getByRole('textbox', { name: /^valor$/i }), { target: { value: '10,00' } });
    fireEvent.change(within(panel).getByLabelText(/^descrição$/i), { target: { value: 'Teste' } });
    fireEvent.click(within(panel).getByRole('button', { name: /^registrar$/i }));
    expect(await within(panel).findByText('Categoria inválida para o tipo.')).toHaveAttribute('role', 'alert');
    expect(within(panel).getByLabelText(/^descrição$/i)).toHaveValue('Teste');
  });

  test('edits a transaction keeping its time zone', async () => {
    await openTransactions();

    fireEvent.click(screen.getByRole('button', { name: 'Opções de Uber' }));
    fireEvent.click(screen.getByRole('button', { name: 'Editar Uber' }));
    const panel = screen.getByRole('dialog', { name: 'Editar transação' });
    const amount = within(panel).getByRole('textbox', { name: /^valor$/i });
    expect(amount).toHaveValue('38,90');

    fireEvent.change(amount, { target: { value: '42,10' } });
    fireEvent.click(within(panel).getByRole('button', { name: /salvar alterações/i }));

    expect(await screen.findByText('Transação atualizada.')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(requests('PUT', '/api/v1/transactions/tx-uber')[0].body)
      .toMatchObject({ amountCents: 4210, paidAt: '2026-12-15T22:10', timeZone: TIME_ZONE });
    await waitFor(() => {
      const uberRow = tableRows().find(row => within(row).queryByText('Uber'));
      expect(within(uberRow).getByText(/−\sR\$\s42,10/)).toBeInTheDocument();
    });
  });

  test('asks for confirmation before deleting', async () => {
    await openTransactions();

    fireEvent.click(screen.getByRole('button', { name: 'Opções de Uber' }));
    fireEvent.click(screen.getByRole('button', { name: 'Excluir Uber' }));
    fireEvent.click(screen.getByRole('button', { name: /^cancelar$/i }));
    expect(requests('DELETE', '/api/v1/transactions/tx-uber')).toHaveLength(0);

    fireEvent.click(screen.getByRole('button', { name: 'Opções de Uber' }));
    fireEvent.click(screen.getByRole('button', { name: 'Excluir Uber' }));
    fireEvent.click(screen.getByRole('button', { name: /confirmar exclusão/i }));
    expect(await screen.findByText('"Uber" foi excluída.')).toBeInTheDocument();
    await waitFor(() => expect(tableRows()).toHaveLength(2));
    expect(requests('DELETE', '/api/v1/transactions/tx-uber')).toHaveLength(1);
  });

  test('shows the subtotal of the selected rows and deletes them together', async () => {
    addTransfer({ sourceAccountId: 'acc-bank', targetAccountId: 'acc-cash', amountCents: 15000, executedAt: '2026-12-12T10:00' });
    await openTransactions();
    fireEvent.click(screen.getByLabelText('Selecionar Uber'));
    fireEvent.click(screen.getByLabelText('Selecionar Mercado'));
    fireEvent.click(screen.getByLabelText('Selecionar transferência Conta corrente → Carteira'));

    const subtotal = screen.getByRole('region', { name: 'Subtotal da seleção' });
    expect(subtotal).toHaveTextContent('3 selecionadas');
    expect(subtotal).toHaveTextContent(/Entradas\s*R\$\s0,00/);
    expect(subtotal).toHaveTextContent(/Saídas\s*−\sR\$\s488,90/);
    expect(subtotal).toHaveTextContent(/Transferências\s*R\$\s150,00/);

    fireEvent.click(within(subtotal).getByRole('button', { name: 'Excluir selecionadas' }));
    fireEvent.click(within(subtotal).getByRole('button', { name: 'Cancelar' }));
    fireEvent.click(within(subtotal).getByRole('button', { name: 'Excluir selecionadas' }));
    expect(subtotal).toHaveTextContent('Excluir 3 lançamentos? Não dá para desfazer.');
    expect(requests('DELETE', '/api/v1/transactions/tx-uber')).toHaveLength(0);
    fireEvent.click(within(subtotal).getByRole('button', { name: 'Confirmar exclusão' }));

    expect(await screen.findByText('3 lançamentos excluídos.')).toBeInTheDocument();
    await waitFor(() => expect(tableRows()).toHaveLength(1));
    expect(requests('DELETE', '/api/v1/transactions/tx-uber')).toHaveLength(1);
    expect(requests('DELETE', '/api/v1/transactions/tx-market')).toHaveLength(1);
    expect(requests('DELETE', '/api/v1/transfers/trf-1')).toHaveLength(1);
    expect(screen.getByRole('region', { name: 'Totais do filtro' })).toBeInTheDocument();
  });

  test('keeps selected what could not be deleted', async () => {
    override('DELETE /api/v1/transactions/tx-uber', () => json({ message: 'Falha no servidor.' }, 500));
    await openTransactions();
    fireEvent.click(screen.getByLabelText('Selecionar todas desta página'));
    fireEvent.click(screen.getByRole('button', { name: 'Excluir selecionadas' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar exclusão' }));

    expect(await screen.findByText(/1 lançamento não foi excluído e continua marcado/)).toBeInTheDocument();
    expect(screen.getByText('2 lançamentos excluídos.')).toBeInTheDocument();
    await waitFor(() => expect(tableRows()).toHaveLength(1));
    expect(screen.getByLabelText('Selecionar Uber')).toBeChecked();
  });

  test('keeps the selection between pages and clears it when a filter changes', async () => {
    for (let day = 1; day <= 21; day += 1) {
      api.state.transactions.push({
        id: `tx-coffee-${day}`, description: `Café ${day}`, type: 'SAIDA', amountCents: 500,
        paidAt: `2026-12-${String(day).padStart(2, '0')}T08:00`, timeZone: TIME_ZONE, accountId: 'acc-cash', categoryId: 'cat-food',
      });
    }
    await openTransactions();
    fireEvent.click(screen.getByLabelText('Selecionar todas desta página'));
    expect(screen.getByText('20 selecionadas')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Próxima' }));
    await waitFor(() => expect(tableRows()).toHaveLength(4));
    await waitFor(() => expect(screen.getByLabelText('Selecionar Café 1')).toBeEnabled());
    fireEvent.click(screen.getByLabelText('Selecionar Café 1'));
    expect(screen.getByText('21 selecionadas')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Filtrar por tipo'), { target: { value: 'ENTRADA' } });
    await waitFor(() => expect(tableRows()).toHaveLength(1));
    expect(screen.queryByText(/selecionadas/)).toBeNull();
  });

  test('deletes an installment purchase once and warns that it goes whole', async () => {
    const movement = number => ({
      id: 'tx-tv', type: 'SAIDA', description: 'TV', amountCents: 50000, occurredAt: `2026-${10 + number}-10T10:00`, timeZone: TIME_ZONE,
      accountId: 'acc-bank', accountLabel: 'Conta corrente', accountType: 'BANK', categoryId: 'cat-food', categoryLabel: 'Alimentação',
      sourceAccountId: null, sourceAccountLabel: null, sourceAccountType: null, targetAccountId: null, targetAccountLabel: null, targetAccountType: null,
      installment: { number, count: 2, totalAmountCents: 100000, purchasedAt: '2026-11-10T10:00' },
    });
    override('GET /api/v1/movements', () => json({
      items: [movement(2), movement(1)], page: 0, size: 20, totalElements: 2, totalPages: 1, revenueCents: 0, expenseCents: 100000, transfersCents: 0,
    }));
    override('DELETE /api/v1/transactions/tx-tv', () => empty());
    await openTransactions();
    fireEvent.click(screen.getByLabelText('Selecionar TV, parcela 1 de 2'));
    expect(screen.getByRole('region', { name: 'Subtotal da seleção' })).toHaveTextContent(/Saídas\s*−\sR\$\s500,00/);
    fireEvent.click(screen.getByLabelText('Selecionar TV, parcela 2 de 2'));
    fireEvent.click(screen.getByRole('button', { name: 'Excluir selecionadas' }));
    expect(screen.getByText(/Excluir 1 lançamento\?/)).toBeInTheDocument();
    expect(screen.getByText(/Compras parceladas são excluídas inteiras/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar exclusão' }));
    expect(await screen.findByText('1 lançamento excluído.')).toBeInTheDocument();
    expect(requests('DELETE', '/api/v1/transactions/tx-tv')).toHaveLength(1);
  });

  test('changes the category of the selected rows in a side panel', async () => {
    await openTransactions();
    fireEvent.click(screen.getByLabelText('Selecionar Mercado'));
    fireEvent.click(screen.getByLabelText('Selecionar Uber'));
    fireEvent.click(screen.getByRole('button', { name: 'Trocar categoria das selecionadas' }));
    // Os botões da faixa continuam no lugar.
    expect(screen.getByRole('button', { name: 'Excluir selecionadas' })).toBeInTheDocument();

    const panel = screen.getByRole('dialog', { name: 'Trocar categoria' });
    expect(panel).toHaveTextContent('2 despesas');
    expect(within(panel).queryByRole('option', { name: 'Renda' })).toBeNull();
    expect(within(panel).getByRole('button', { name: 'Trocar categoria' })).toBeDisabled();
    fireEvent.change(within(panel).getByLabelText('Nova categoria'), { target: { value: 'cat-transport' } });
    fireEvent.click(within(panel).getByRole('button', { name: 'Trocar categoria' }));

    expect(await screen.findByText('2 lançamentos foram para Transporte.')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
    const [request, ...others] = requests('PUT', '/api/v1/transactions/category');
    expect(others).toHaveLength(0);
    expect(request.body.categoryId).toBe('cat-transport');
    expect([...request.body.transactionIds].sort()).toEqual(['tx-market', 'tx-uber']);
    await waitFor(() => expect(screen.getByLabelText('Selecionar Mercado').closest('tr')).toHaveTextContent('Transporte'));
    expect(screen.getByLabelText('Selecionar Mercado')).not.toBeChecked();
  });

  test('keeps the panel and the selection when the category change fails', async () => {
    override('PUT /api/v1/transactions/category', () => json({ message: 'Falha no servidor.' }, 500));
    await openTransactions();
    fireEvent.click(screen.getByLabelText('Selecionar Mercado'));
    fireEvent.click(screen.getByRole('button', { name: 'Trocar categoria das selecionadas' }));
    const panel = screen.getByRole('dialog', { name: 'Trocar categoria' });
    fireEvent.change(within(panel).getByLabelText('Nova categoria'), { target: { value: 'cat-transport' } });
    fireEvent.click(within(panel).getByRole('button', { name: 'Trocar categoria' }));

    expect(await within(panel).findByRole('alert')).toBeInTheDocument();
    expect(screen.getByLabelText('Selecionar Mercado')).toBeChecked();
  });

  test('offers the category change only when every selected row has the same type', async () => {
    addTransfer({ sourceAccountId: 'acc-bank', targetAccountId: 'acc-cash', amountCents: 15000, executedAt: '2026-12-12T10:00' });
    await openTransactions();
    const button = () => screen.queryByRole('button', { name: 'Trocar categoria das selecionadas' });
    fireEvent.click(screen.getByLabelText('Selecionar Mercado'));
    expect(button()).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Selecionar Salário'));
    expect(button()).toBeNull();
    fireEvent.click(screen.getByLabelText('Selecionar Salário'));
    fireEvent.click(screen.getByLabelText('Selecionar transferência Conta corrente → Carteira'));
    expect(button()).toBeNull();
    fireEvent.click(screen.getByLabelText('Selecionar Mercado'));
    expect(button()).toBeNull();
    expect(screen.getByRole('button', { name: 'Excluir selecionadas' })).toBeInTheDocument();
  });
});

describe('accounts', () => {
  test('shows the strip and the account in focus with the numbers of the month', async () => {
    addTransfer({ sourceAccountId: 'acc-bank', targetAccountId: 'acc-cash', amountCents: 15000, executedAt: '2026-12-12T10:00' });
    const list = await openAccounts();
    const strip = screen.getByRole('region', { name: 'Resumo dos saldos' });
    // Banco: 5.000 + 8.000 − 450 − 38,90 − 150; carteira: −100 + 150.
    expect(strip).toHaveTextContent(/Em bancos\s*●\sR\$\s12\.361,10/);
    expect(strip).toHaveTextContent(/Em espécie\s*●\sR\$\s50,00/);
    expect(strip).toHaveTextContent(/Total\s*R\$\s12\.411,10/);
    expect(within(list).getAllByRole('listitem')).toHaveLength(2);

    const region = screen.getByRole('region', { name: 'Conta corrente' });
    const numbers = region.querySelector('dl');
    expect(numbers).toHaveTextContent(/Saldo no fim de dez\s*R\$\s12\.361,10/);
    expect(numbers).toHaveTextContent(/Entradas em dez\s*\+\sR\$\s8\.000,00/);
    expect(numbers).toHaveTextContent(/Saídas em dez\s*−\sR\$\s488,90/);
    expect(numbers).toHaveTextContent(/Transferências em dez\s*−\sR\$\s150,00/);
    // A barra mostra a variação do mês: 8.000 − 488,90 − 150.
    expect(within(region).getByRole('button', { name: /^Dezembro de 2026: \+\sR\$\s7\.361,10$/ })).toHaveAttribute('aria-pressed', 'true');

    // Escolher novembro troca os números; a carteira foi aberta em janeiro, então não há "—".
    fireEvent.click(within(region).getByRole('button', { name: /^Novembro de 2026/ }));
    expect(numbers).toHaveTextContent(/Saldo no fim de nov\s*R\$\s5\.000,00/);

    fireEvent.click(within(list).getByRole('button', { name: /Carteira/ }));
    const cash = screen.getByRole('region', { name: 'Carteira' });
    expect(within(cash).getByRole('button', { name: /^Novembro de 2026: −\sR\$\s100,00$/ })).toBeInTheDocument();
    expect(within(cash).getByRole('button', { name: /^Dezembro de 2026: \+\sR\$\s150,00$/ })).toBeInTheDocument();
    expect(requests('GET', '/api/v1/summary/account-balance-history').at(-1).params.get('timeZone')).toBe(TIME_ZONE);
  });

  test('marks the months before the opening and moves between years', async () => {
    api.state.accounts[0].openedOn = '2025-03-01';
    api.state.accounts[1].openedOn = '2026-10-05';
    const list = await openAccounts();
    fireEvent.click(within(list).getByRole('button', { name: /Carteira/ }));
    const region = screen.getByRole('region', { name: 'Carteira' });
    expect(within(region).getByRole('button', { name: 'Setembro de 2026: a conta ainda não existia' })).toBeInTheDocument();
    expect(within(region).getByText(/a conta ainda não existia \(aberta em 05\/10\/2026\)/)).toBeInTheDocument();
    // Não há anos antes da abertura nem depois do atual.
    expect(within(region).getByRole('button', { name: 'Ano anterior' })).toBeDisabled();
    expect(within(region).getByRole('button', { name: 'Próximo ano' })).toBeDisabled();

    fireEvent.click(within(list).getByRole('button', { name: /Conta corrente/ }));
    const bank = screen.getByRole('region', { name: 'Conta corrente' });
    fireEvent.click(within(bank).getByRole('button', { name: 'Ano anterior' }));
    await waitFor(() => expect(requests('GET', '/api/v1/summary/account-balance-history').at(-1).params.get('year')).toBe('2025'));
    // Antes de 2026 só há o saldo inicial, e de março em diante.
    expect(await within(bank).findByRole('button', { name: 'Fevereiro de 2025: a conta ainda não existia' })).toBeInTheDocument();
    // Sem movimentos em 2025, a variação é zero; o saldo inicial não conta como movimento do mês.
    expect(within(bank).getByRole('button', { name: /^Dezembro de 2025: R\$\s0,00$/ })).toHaveAttribute('aria-pressed', 'true');
    expect(bank.querySelector('dl')).toHaveTextContent(/Saldo no fim de dez\s*R\$\s5\.000,00/);
    expect(within(bank).getByRole('button', { name: 'Ano anterior' })).toBeDisabled();
  });

  test('opens Transações filtered by the account and month', async () => {
    const list = await openAccounts();
    fireEvent.click(within(list).getByRole('button', { name: /Carteira/ }));
    const region = screen.getByRole('region', { name: 'Carteira' });
    fireEvent.click(within(region).getByRole('button', { name: /^Novembro de 2026/ }));
    fireEvent.click(within(region).getByRole('button', { name: 'ver em Transações' }));

    await screen.findByRole('table', { name: /transações filtradas/i });
    expect(lastTransactionQuery().get('accountId')).toBe('acc-cash');
    expect(lastTransactionQuery().get('type')).toBe('TRANSFERENCIA');
    expect(lastTransactionQuery().get('from')).toBe('2026-11-01');
    expect(screen.getByRole('button', { name: 'Filtrar por conta: Carteira' })).toBeInTheDocument();
  });

  test('creates an account in the side panel', async () => {
    const list = await openAccounts();
    let panel = openPanel('Nova conta', 'Nova conta');
    expect(document.activeElement).toBe(within(panel).getByLabelText(/^nome$/i));

    fireEvent.click(within(panel).getByRole('button', { name: /^criar conta$/i }));
    expect(within(panel).getByText(/dê um nome para a conta/i)).toBeInTheDocument();
    fireEvent.click(within(panel).getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('dialog')).toBeNull();

    panel = openPanel('Nova conta', 'Nova conta');
    fireEvent.change(within(panel).getByLabelText(/^nome$/i), { target: { value: 'Conta salário' } });
    fireEvent.change(within(panel).getByLabelText(/instituição/i), { target: { value: 'Banco Teste' } });
    fireEvent.change(within(panel).getByLabelText(/saldo inicial/i), { target: { value: '-80,00' } });
    fireEvent.change(within(panel).getByLabelText(/data de abertura/i), { target: { value: '2026-06-15' } });
    fireEvent.click(within(panel).getByRole('button', { name: /^criar conta$/i }));

    expect(await screen.findByText('"Conta salário" foi criada.')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(requests('POST', '/api/v1/accounts')[0].body).toEqual({
      label: 'Conta salário',
      type: 'BANK',
      institutionName: 'Banco Teste',
      openingBalanceCents: -8000,
      openedOn: '2026-06-15',
      emergencyReserve: false, countsAsAvailable: false, wealthTreatment: 'AVAILABLE', closingDay: null,
      dueDay: null,
    });
    await waitFor(() => expect(within(list).getAllByRole('listitem')).toHaveLength(3));
    expect(within(within(list).getAllByRole('listitem')[2]).getByText('Banco · Banco Teste')).toBeInTheDocument();
  });

  test('shows the opening data in the menu and edits the account', async () => {
    const list = await openAccounts();
    fireEvent.click(within(list).getByRole('button', { name: /Carteira/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Mais opções de Carteira' }));
    const menu = document.getElementById('account-menu');
    expect(menu).toHaveTextContent(/Aberta em\s*01\/01\/2026/);
    expect(menu).toHaveTextContent(/Saldo inicial\s*R\$\s0,00/);

    fireEvent.click(within(menu).getByRole('button', { name: 'Editar conta' }));
    const panel = screen.getByRole('dialog', { name: 'Editar conta' });
    fireEvent.change(within(panel).getByLabelText(/saldo inicial/i), { target: { value: '250,00' } });
    fireEvent.click(within(panel).getByRole('button', { name: /salvar alterações/i }));

    expect(await screen.findByText('Conta atualizada.')).toBeInTheDocument();
    expect(requests('PUT', '/api/v1/accounts/acc-cash')[0].body).toEqual({
      type: 'CASH', label: 'Carteira',
      institutionName: null,
      openingBalanceCents: 25000,
      openedOn: '2026-01-01',
      emergencyReserve: false, countsAsAvailable: false, wealthTreatment: 'AVAILABLE', closingDay: null,
      dueDay: null,
    });
    // 250 iniciais − 100 da feira.
    await waitFor(() => expect(within(list).getAllByRole('listitem')[1]).toHaveTextContent(/R\$\s150,00/));
  });

  test('explains why an account in use cannot be deleted', async () => {
    await openAccounts();
    fireEvent.click(screen.getByRole('button', { name: 'Mais opções de Conta corrente' }));
    fireEvent.click(screen.getByRole('button', { name: 'Excluir conta' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar exclusão de Conta corrente' }));
    expect(await screen.findByText(/precisa estar com saldo zero e sem lançamentos/i)).toBeInTheDocument();
    expect(api.state.accounts).toHaveLength(2);
  });

  test('deletes an empty account', async () => {
    api.state.accounts.push({ id: 'acc-empty', label: 'Reserva', type: 'BANK', institutionName: null, openingBalanceCents: 0, openedOn: '2026-12-01' });
    const list = await openAccounts();
    fireEvent.click(within(list).getByRole('button', { name: /Reserva/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Mais opções de Reserva' }));
    fireEvent.click(screen.getByRole('button', { name: 'Excluir conta' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar exclusão de Reserva' }));
    expect(await screen.findByText('"Reserva" foi excluída.')).toBeInTheDocument();
    await waitFor(() => expect(within(list).getAllByRole('listitem')).toHaveLength(2));
    expect(screen.getByRole('region', { name: 'Conta corrente' })).toBeInTheDocument();
  });

  test('registers a transfer from the account in focus', async () => {
    const list = await openAccounts();
    fireEvent.click(within(list).getByRole('button', { name: /Carteira/ }));
    const panel = openPanel('Transferir', 'Nova transferência');
    expect(within(panel).getByLabelText('Origem')).toHaveValue('acc-cash');
    fireEvent.change(within(panel).getByLabelText('Valor transferido'), { target: { value: '150,00' } });
    fireEvent.submit(within(panel).getByRole('button', { name: 'Transferir' }).closest('form'));

    expect(await screen.findByText('Transferência registrada.')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(requests('POST', '/api/v1/transfers')[0].body).toMatchObject({
      sourceAccountId: 'acc-cash', targetAccountId: 'acc-bank', amountCents: 15000, executedAt: NOW, timeZone: TIME_ZONE,
    });
    expect(api.state.transfers).toHaveLength(1);
  });
});

describe('categories', () => {
  async function openCategories() {
    await signIn();
    navigate('Categorias');
    await screen.findByRole('heading', { name: 'Categorias', level: 1 });
  }

  function createCategory({ type = 'Despesa', label, description }) {
    fireEvent.click(screen.getByRole('button', { name: /nova categoria/i }));
    const form = screen.getByRole('dialog', { name: 'Nova categoria' });
    fireEvent.click(within(form).getByRole('button', { name: type }));
    fireEvent.change(within(form).getByLabelText(/^nome$/i), { target: { value: label } });
    fireEvent.change(within(form).getByLabelText(/descrição/i), { target: { value: description } });
    fireEvent.submit(within(form).getByRole('button', { name: /criar categoria/i }).closest('form'));
  }

  test('ranks the month by category and shows the chosen one, without deleting defaults', async () => {
    await openCategories();
    const expenses = await screen.findByRole('list', { name: /categorias de despesas/i });
    const items = within(expenses).getAllByRole('listitem');
    expect(items[0].textContent).toMatch(/Alimentação/);
    expect(within(expenses).getByText('Transporte')).toBeInTheDocument();
    const detail = screen.getByRole('region', { name: 'Alimentação' });
    expect(within(detail).getByText('Padrão')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /excluir alimentação/i })).not.toBeInTheDocument();
    expect(requests('GET', '/api/v1/statistics/categories')[0].params.get('type')).toBe('SAIDA');

    fireEvent.click(screen.getByRole('button', { name: 'Receitas' }));
    const revenues = await screen.findByRole('list', { name: /categorias de receitas/i });
    expect(within(revenues).getByText('Renda')).toBeInTheDocument();
  });

  test('creates a category and offers it in the transaction form', async () => {
    await openCategories();
    createCategory({ type: 'Receita', label: '  Freelance   extra ', description: 'Trabalhos avulsos' });

    expect(await screen.findByText('Categoria "Freelance extra" criada.')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(requests('POST', '/api/v1/categories')[0].body).toEqual({
      label: 'Freelance extra',
      description: 'Trabalhos avulsos',
      appliesTo: 'ENTRADA',
    });
    fireEvent.click(screen.getByRole('button', { name: 'Receitas' }));
    const revenues = await screen.findByRole('list', { name: /categorias de receitas/i });
    expect(await within(revenues).findByText('Freelance extra')).toBeInTheDocument();

    navigate('Transações');
    await screen.findByRole('table', { name: /transações filtradas/i });
    const form = openPanel('Nova transação', 'Nova transação');
    fireEvent.click(within(form).getByRole('button', { name: /receita/i }));
    expect(within(form).getByRole('option', { name: 'Freelance extra' })).toBeInTheDocument();
  });

  test('validates the fields before calling the API', async () => {
    await openCategories();
    createCategory({ label: 'a', description: ' ' });
    expect(screen.getByText(/o nome precisa ter pelo menos 2 caracteres/i)).toBeInTheDocument();
    expect(screen.getByText(/descreva o que entra nesta categoria/i)).toBeInTheDocument();
    expect(requests('POST', '/api/v1/categories')).toHaveLength(0);
  });

  test('explains a duplicated name', async () => {
    await openCategories();
    createCategory({ label: 'alimentação', description: 'Repetida' });
    expect(await screen.findByText('Já existe uma categoria com esse nome.')).toBeInTheDocument();
  });

  test('deletes an unused category after confirmation', async () => {
    await openCategories();
    createCategory({ label: 'Pets', description: 'Ração e veterinário' });
    const expenses = await screen.findByRole('list', { name: /categorias de despesas/i });
    fireEvent.click(await within(expenses).findByRole('button', { name: /Pets/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Excluir Pets' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar exclusão de Pets' }));

    expect(await screen.findByText('"Pets" foi excluída.')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('button', { name: /Pets/ })).not.toBeInTheDocument());
  });

  test('explains why a category in use cannot be deleted', async () => {
    api.state.categories.push({ id: 'cat-pets', label: 'Pets', description: 'Ração', appliesTo: 'SAIDA', custom: true, essential: false });
    api.state.transactions.push({
      id: 'tx-vet', description: 'Veterinário', type: 'SAIDA', amountCents: 200000, paidAt: '2026-12-18T10:00',
      timeZone: TIME_ZONE, accountId: 'acc-bank', categoryId: 'cat-pets',
    });
    await openCategories();
    const detail = await screen.findByRole('region', { name: 'Pets' });
    expect(await within(detail).findByText('Veterinário')).toBeInTheDocument();
    fireEvent.click(within(detail).getByRole('button', { name: 'Excluir Pets' }));
    fireEvent.click(within(detail).getByRole('button', { name: 'Confirmar exclusão de Pets' }));

    expect(await screen.findByText(/a categoria está em uso/i)).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Pets' })).toBeInTheDocument();
  });

  test('opens the transactions of the chosen category in the month', async () => {
    await openCategories();
    const detail = await screen.findByRole('region', { name: 'Alimentação' });
    fireEvent.click(within(detail).getByRole('button', { name: 'Ver em Transações' }));
    await screen.findByRole('table', { name: /transações filtradas/i });
    const query = lastTransactionQuery();
    expect(query.get('categoryId')).toBe('cat-food');
    expect(query.get('from')).toBe('2026-12-01');
  });

  test('the transaction form links to the categories screen', async () => {
    await openTransactions();
    openPanel('Nova transação', 'Nova transação');
    fireEvent.click(screen.getByRole('button', { name: /não achou a categoria/i }));
    expect(await screen.findByRole('heading', { name: 'Categorias', level: 1 })).toBeInTheDocument();
  });
});
