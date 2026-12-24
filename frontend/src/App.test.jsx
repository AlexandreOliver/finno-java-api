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
  { id: 'cat-food', label: 'Alimentação', description: '', appliesTo: 'SAIDA', custom: false },
  { id: 'cat-transport', label: 'Transporte', description: '', appliesTo: 'SAIDA', custom: false },
  { id: 'cat-income', label: 'Renda', description: '', appliesTo: 'ENTRADA', custom: false },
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
  const accountJson = account => ({ ...account, balanceCents: balanceOf(account) });
  const transactionJson = tx => {
    const account = accountById(tx.accountId);
    return { ...tx, accountLabel: account.label, accountType: account.type, categoryLabel: categoryLabel(tx.categoryId) };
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
        const category = { id: newId('cat'), ...body, custom: true };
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
      if (method === 'GET') {
        const param = name => searchParams.get(name);
        const q = param('q')?.toLowerCase();
        const filtered = state.transactions
          .filter(tx => !param('from') || tx.paidAt.slice(0, 10) >= param('from'))
          .filter(tx => !param('to') || tx.paidAt.slice(0, 10) <= param('to'))
          .filter(tx => !param('type') || tx.type === param('type'))
          .filter(tx => !param('accountId') || tx.accountId === param('accountId'))
          .filter(tx => !param('categoryId') || tx.categoryId === param('categoryId'))
          .filter(tx => !q || tx.description.toLowerCase().includes(q))
          .sort((a, b) => b.paidAt.localeCompare(a.paidAt));
        const page = Number(param('page') ?? 0);
        const size = Number(param('size') ?? 50);
        return json({
          items: filtered.slice(page * size, (page + 1) * size).map(transactionJson),
          page,
          size,
          totalElements: filtered.length,
          totalPages: Math.ceil(filtered.length / size),
          revenueCents: sum(filtered.filter(tx => tx.type === 'ENTRADA'), tx => tx.amountCents),
          expenseCents: sum(filtered.filter(tx => tx.type === 'SAIDA'), tx => tx.amountCents),
        });
      }
      if (method === 'POST') {
        const tx = { id: newId('tx'), ...body };
        state.transactions.push(tx);
        return json(transactionJson(tx), 201);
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
      if (method === 'GET') return json(state.transfers.map(transferJson));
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
      return json({
        year: Number(searchParams.get('year')),
        points: [
          { month: '2026-11', balanceCents: total - totalsOf('2026-12').resultCents },
          { month: '2026-12', balanceCents: total },
        ],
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

const lastTransactionQuery = () => requests('GET', '/api/v1/transactions').at(-1).params;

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
  return screen.getByRole('list', { name: /suas contas/i });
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
    expect(within(indicators).getByText(/R\$\s8\.000,00/)).toBeInTheDocument();
    expect(within(indicators).getByText(/R\$\s488,90/)).toBeInTheDocument();
    expect(await screen.findByText('Ana')).toHaveTextContent('Ana');
    expect(screen.getByText('Ana').parentElement).toHaveTextContent('Olá, Ana');

    expect(requests('GET', '/api/v1/summary/monthly')[0].params.get('month')).toBe('2026-12');
    const history = requests('GET', '/api/v1/summary/balance-history')[0].params;
    expect(history.get('year')).toBe('2026');
    expect(history.get('timeZone')).toBe(TIME_ZONE);

    const recent = await screen.findByRole('table', { name: /últimas cinco transações/i });
    // Só as de dezembro: a feira de novembro fica de fora.
    expect(within(recent).getAllByRole('row').slice(1)).toHaveLength(3);
    const recentQuery = requests('GET', '/api/v1/transactions')[0].params;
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
    expect(await within(indicators).findByText('Saldo no fim do mês')).toBeInTheDocument();
    expect(within(indicators).getByText(/R\$\s4\.900,00/)).toBeInTheDocument();
    // Despesa de novembro (a feira) e resultado negativo de mesmo valor.
    expect(await within(indicators).findAllByText(/R\$\s100,00/)).toHaveLength(2);

    expect(await screen.findByRole('heading', { name: 'Últimas transações de novembro' })).toBeInTheDocument();
    const recent = screen.getByRole('table', { name: /últimas cinco transações/i });
    await waitFor(() => expect(within(recent).getAllByRole('row').slice(1)).toHaveLength(1));
    expect(within(recent).getByText('Feira')).toBeInTheDocument();
    expect(screen.getByText('Saldos de hoje; variação em novembro.')).toBeInTheDocument();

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
    expect(await screen.findByText('Nenhuma transação em outubro de 2026.')).toBeInTheDocument();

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
    expect(screen.getByText(/4 transações/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^receitas$/i }));
    await waitFor(() => expect(tableRows()).toHaveLength(1));
    expect(lastTransactionQuery().get('type')).toBe('ENTRADA');

    fireEvent.click(screen.getByRole('button', { name: /^todas$/i }));
    fireEvent.change(screen.getByLabelText('Filtrar por conta'), { target: { value: 'acc-cash' } });
    await waitFor(() => expect(within(tableRows()[0]).getByText('Feira')).toBeInTheDocument());
    expect(tableRows()).toHaveLength(1);
    expect(lastTransactionQuery().get('accountId')).toBe('acc-cash');

    fireEvent.change(screen.getByLabelText('Filtrar por conta'), { target: { value: '' } });
    fireEvent.change(screen.getByRole('searchbox', { name: /buscar/i }), { target: { value: 'xyz' } });
    expect(await screen.findByText(/nenhuma transação com esses filtros/i)).toBeInTheDocument();
    expect(lastTransactionQuery().get('q')).toBe('xyz');

    fireEvent.click(screen.getByRole('button', { name: /limpar filtros/i }));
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

  test('validates and registers a new transaction', async () => {
    await openTransactions();

    fireEvent.click(screen.getByRole('button', { name: /^registrar$/i }));
    expect(screen.getByText(/informe um valor maior que zero/i)).toBeInTheDocument();
    expect(screen.getByText(/descreva a transação/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/data e hora/i), { target: { value: '2026-12-22T09:00' } });
    fireEvent.click(screen.getByRole('button', { name: /^registrar$/i }));
    expect(screen.getByText(/não pode estar no futuro/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^receita$/i }));
    fireEvent.change(screen.getByRole('textbox', { name: /^valor$/i }), { target: { value: '1.200,50' } });
    fireEvent.change(screen.getByLabelText(/^descrição$/i), { target: { value: 'Bônus de fim de ano' } });
    fireEvent.change(screen.getByLabelText(/data e hora/i), { target: { value: NOW } });
    fireEvent.click(screen.getByRole('button', { name: /^registrar$/i }));

    expect(await screen.findByText('Transação registrada.')).toBeInTheDocument();
    expect(requests('POST', '/api/v1/transactions')[0].body).toEqual({
      type: 'ENTRADA',
      amountCents: 120050,
      description: 'Bônus de fim de ano',
      categoryId: 'cat-income',
      accountId: 'acc-bank',
      paidAt: NOW,
      timeZone: TIME_ZONE,
    });
    await waitFor(() => expect(within(tableRows()[0]).getByText('Bônus de fim de ano')).toBeInTheDocument());
    expect(within(tableRows()[0]).getByText(/\+\sR\$\s1\.200,50/)).toBeInTheDocument();
  });

  test('shows the API error when saving fails', async () => {
    override('POST /api/v1/transactions', () => json({ message: 'Categoria inválida para o tipo.' }, 400));
    await openTransactions();

    fireEvent.change(screen.getByRole('textbox', { name: /^valor$/i }), { target: { value: '10,00' } });
    fireEvent.change(screen.getByLabelText(/^descrição$/i), { target: { value: 'Teste' } });
    fireEvent.click(screen.getByRole('button', { name: /^registrar$/i }));
    expect(await screen.findByText('Categoria inválida para o tipo.')).toHaveAttribute('role', 'alert');
    expect(screen.getByLabelText(/^descrição$/i)).toHaveValue('Teste');
  });

  test('edits a transaction keeping its time zone', async () => {
    await openTransactions();

    fireEvent.click(screen.getByRole('button', { name: 'Editar Uber' }));
    expect(screen.getByRole('heading', { name: 'Editar transação' })).toBeInTheDocument();
    const amount = screen.getByRole('textbox', { name: /^valor$/i });
    expect(amount).toHaveValue('38,90');

    fireEvent.change(amount, { target: { value: '42,10' } });
    fireEvent.click(screen.getByRole('button', { name: /salvar alterações/i }));

    expect(await screen.findByText('Transação atualizada.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Nova transação' })).toBeInTheDocument();
    expect(requests('PUT', '/api/v1/transactions/tx-uber')[0].body)
      .toMatchObject({ amountCents: 4210, paidAt: '2026-12-15T22:10', timeZone: TIME_ZONE });
    await waitFor(() => {
      const uberRow = tableRows().find(row => within(row).queryByText('Uber'));
      expect(within(uberRow).getByText(/−\sR\$\s42,10/)).toBeInTheDocument();
    });
  });

  test('asks for confirmation before deleting', async () => {
    await openTransactions();

    fireEvent.click(screen.getByRole('button', { name: 'Excluir Uber' }));
    fireEvent.click(screen.getByRole('button', { name: /^cancelar$/i }));
    expect(requests('DELETE', '/api/v1/transactions/tx-uber')).toHaveLength(0);

    fireEvent.click(screen.getByRole('button', { name: 'Excluir Uber' }));
    fireEvent.click(screen.getByRole('button', { name: /confirmar exclusão/i }));
    expect(await screen.findByText('"Uber" foi excluída.')).toBeInTheDocument();
    await waitFor(() => expect(tableRows()).toHaveLength(2));
    expect(requests('DELETE', '/api/v1/transactions/tx-uber')).toHaveLength(1);
  });
});

describe('accounts', () => {
  test('creates an account with an opening balance and date', async () => {
    const list = await openAccounts();
    expect(within(list).getAllByRole('listitem')).toHaveLength(2);

    fireEvent.click(screen.getByRole('button', { name: /^criar conta$/i }));
    expect(screen.getByText(/dê um nome para a conta/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/^nome$/i), { target: { value: 'Conta salário' } });
    fireEvent.change(screen.getByLabelText(/instituição/i), { target: { value: 'Banco Teste' } });
    fireEvent.change(screen.getByLabelText(/saldo inicial/i), { target: { value: '-80,00' } });
    fireEvent.change(screen.getByLabelText(/data de abertura/i), { target: { value: '2026-06-15' } });
    fireEvent.click(screen.getByRole('button', { name: /^criar conta$/i }));

    expect(await screen.findByText('Conta criada.')).toBeInTheDocument();
    expect(requests('POST', '/api/v1/accounts')[0].body).toEqual({
      label: 'Conta salário',
      type: 'BANK',
      institutionName: 'Banco Teste',
      openingBalanceCents: -8000,
      openedOn: '2026-06-15',
    });
    await waitFor(() => expect(within(list).getAllByRole('listitem')).toHaveLength(3));
    const created = within(list).getAllByRole('listitem')[2];
    expect(within(created).getByText('Banco · Banco Teste')).toBeInTheDocument();
    expect(within(created).getByText(/Aberta em 15\/06\/2026/)).toBeInTheDocument();
  });

  test('edits the opening balance of an account', async () => {
    const list = await openAccounts();
    fireEvent.click(screen.getByRole('button', { name: 'Editar Carteira' }));
    expect(screen.getByRole('heading', { name: 'Editar conta' })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/saldo inicial/i), { target: { value: '250,00' } });
    fireEvent.click(screen.getByRole('button', { name: /salvar alterações/i }));

    expect(await screen.findByText('Conta atualizada.')).toBeInTheDocument();
    expect(requests('PUT', '/api/v1/accounts/acc-cash')[0].body).toEqual({
      label: 'Carteira',
      institutionName: null,
      openingBalanceCents: 25000,
      openedOn: '2026-01-01',
    });
    // 250 iniciais − 100 da feira.
    await waitFor(() => expect(within(list).getAllByRole('listitem')[1]).toHaveTextContent(/R\$\s150,00/));
  });

  test('explains why an account in use cannot be deleted', async () => {
    await openAccounts();
    fireEvent.click(screen.getByRole('button', { name: 'Excluir Conta corrente' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar exclusão de Conta corrente' }));
    expect(await screen.findByText(/precisa estar com saldo zero e sem lançamentos/i)).toBeInTheDocument();
    expect(api.state.accounts).toHaveLength(2);
  });

  test('deletes an empty account', async () => {
    api.state.accounts.push({ id: 'acc-empty', label: 'Reserva', type: 'BANK', institutionName: null, openingBalanceCents: 0, openedOn: '2026-12-01' });
    const list = await openAccounts();
    fireEvent.click(screen.getByRole('button', { name: 'Excluir Reserva' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar exclusão de Reserva' }));
    expect(await screen.findByText('"Reserva" foi excluída.')).toBeInTheDocument();
    await waitFor(() => expect(within(list).getAllByRole('listitem')).toHaveLength(2));
  });

  test('registers a transfer between accounts', async () => {
    await openAccounts();
    fireEvent.change(await screen.findByLabelText('Valor transferido'), { target: { value: '150,00' } });
    fireEvent.submit(screen.getByRole('button', { name: 'Transferir' }).closest('form'));

    expect(await screen.findByText('Transferência registrada.')).toBeInTheDocument();
    expect(requests('POST', '/api/v1/transfers')[0].body).toMatchObject({ amountCents: 15000, executedAt: NOW, timeZone: TIME_ZONE });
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
    const form = screen.getByRole('region', { name: /nova categoria/i });
    fireEvent.click(within(form).getByRole('button', { name: type }));
    fireEvent.change(within(form).getByLabelText(/^nome$/i), { target: { value: label } });
    fireEvent.change(within(form).getByLabelText(/descrição/i), { target: { value: description } });
    fireEvent.submit(within(form).getByRole('button', { name: /criar categoria/i }).closest('form'));
  }

  test('lists default categories by type, without a delete button', async () => {
    await openCategories();
    const expenses = screen.getByRole('list', { name: /categorias de despesas/i });
    const revenues = screen.getByRole('list', { name: /categorias de receitas/i });
    expect(within(expenses).getByText('Alimentação')).toBeInTheDocument();
    expect(within(revenues).getByText('Renda')).toBeInTheDocument();
    expect(within(expenses).getAllByText('Padrão')).toHaveLength(2);
    expect(screen.queryByRole('button', { name: /excluir alimentação/i })).not.toBeInTheDocument();
  });

  test('creates a category and offers it in the transaction form', async () => {
    await openCategories();
    createCategory({ type: 'Receita', label: '  Freelance   extra ', description: 'Trabalhos avulsos' });

    const revenues = screen.getByRole('list', { name: /categorias de receitas/i });
    expect(await within(revenues).findByText('Freelance extra')).toBeInTheDocument();
    expect(requests('POST', '/api/v1/categories')[0].body).toEqual({
      label: 'Freelance extra',
      description: 'Trabalhos avulsos',
      appliesTo: 'ENTRADA',
    });
    expect(screen.getByText('Categoria "Freelance extra" criada.')).toBeInTheDocument();

    navigate('Transações');
    await screen.findByRole('table', { name: /transações filtradas/i });
    const form = screen.getByRole('region', { name: /nova transação/i });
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
    fireEvent.click(await screen.findByRole('button', { name: 'Excluir Pets' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar exclusão de Pets' }));

    expect(await screen.findByText('"Pets" foi excluída.')).toBeInTheDocument();
    expect(screen.queryByText('Pets')).not.toBeInTheDocument();
  });

  test('explains why a category in use cannot be deleted', async () => {
    api.state.categories.push({ id: 'cat-pets', label: 'Pets', description: 'Ração', appliesTo: 'SAIDA', custom: true });
    api.state.transactions.push({
      id: 'tx-vet', description: 'Veterinário', type: 'SAIDA', amountCents: 20000, paidAt: '2026-12-18T10:00',
      timeZone: TIME_ZONE, accountId: 'acc-bank', categoryId: 'cat-pets',
    });
    await openCategories();
    fireEvent.click(screen.getByRole('button', { name: 'Excluir Pets' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar exclusão de Pets' }));

    expect(await screen.findByText(/a categoria está em uso/i)).toBeInTheDocument();
    expect(screen.getByText('Pets')).toBeInTheDocument();
  });

  test('the transaction form links to the categories screen', async () => {
    await openTransactions();
    fireEvent.click(screen.getByRole('button', { name: /não achou a categoria/i }));
    expect(await screen.findByRole('heading', { name: 'Categorias', level: 1 })).toBeInTheDocument();
  });
});
