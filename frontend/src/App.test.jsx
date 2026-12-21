import { render, screen, fireEvent, within } from '@testing-library/react';
import { afterEach, beforeEach, vi } from 'vitest';
import App from './App';

const TODAY = '2026-12-21';

function unauthorizedResponse() {
  return { ok: false, status: 401, json: async () => ({ message: 'Faça login e tente novamente.' }) };
}

function tokenResponse() {
  return { ok: true, status: 200, json: async () => ({ accessToken: 'jwt-access', tokenType: 'Bearer', expiresIn: 900 }) };
}

/** Só as rotas de autenticação respondem: as telas não devem pedir dados à API. */
function authOnlyFetch(overrides = {}) {
  return vi.fn(async url => {
    const path = String(url);
    for (const [suffix, respond] of Object.entries(overrides)) {
      if (path.endsWith(suffix)) {
        return respond();
      }
    }
    if (path.endsWith('/api/v1/auth/refresh')) return unauthorizedResponse();
    if (path.endsWith('/api/v1/auth/login')) return tokenResponse();
    if (path.endsWith('/api/v1/auth/logout')) return { ok: true, status: 204 };
    throw new Error(`Unexpected request: ${url}`);
  });
}

let fetchMock;

beforeEach(() => {
  fetchMock = authOnlyFetch();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

async function renderLogin() {
  render(<App today={TODAY} />);
  await screen.findByRole('heading', { name: /suas finanças, em detalhe/i });
}

function fillCredentials() {
  fireEvent.change(screen.getByLabelText(/e-mail/i), { target: { value: 'ana@example.com' } });
  fireEvent.change(screen.getByLabelText(/^senha$/i), { target: { value: 'senha-segura-123' } });
}

async function signIn() {
  await renderLogin();
  fillCredentials();
  fireEvent.submit(screen.getByRole('button', { name: /^entrar$/i }).closest('form'));
  await screen.findByRole('heading', { name: 'Dezembro de 2026' });
}

function navigate(name) {
  fireEvent.click(within(screen.getByRole('navigation', { name: /principal/i })).getByRole('button', { name }));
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
    fetchMock = authOnlyFetch({ '/api/v1/auth/register': () => ({ ok: true, status: 201 }) });
    vi.stubGlobal('fetch', fetchMock);
    await renderLogin();

    fireEvent.click(screen.getByRole('button', { name: /criar conta/i }));
    fireEvent.change(screen.getByLabelText(/seu nome/i), { target: { value: 'Ana Silva' } });
    fillCredentials();
    fireEvent.submit(screen.getByRole('button', { name: /criar minha conta/i }).closest('form'));

    await screen.findByText(/cadastro concluído/i);
    expect(fetchMock).toHaveBeenCalledWith(expect.stringMatching(/\/api\/v1\/auth\/register$/), {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Ana Silva', email: 'ana@example.com', password: 'senha-segura-123' }),
    });
    expect(screen.getByLabelText(/^senha$/i)).toHaveValue('');
    expect(screen.queryByLabelText(/seu nome/i)).not.toBeInTheDocument();
  });

  test('shows registration errors returned by the API', async () => {
    vi.stubGlobal('fetch', authOnlyFetch({
      '/api/v1/auth/register': () => ({ ok: false, json: async () => ({ message: 'Use outro email', status: 400 }) }),
    }));
    await renderLogin();

    fireEvent.click(screen.getByRole('button', { name: /criar conta/i }));
    fireEvent.change(screen.getByLabelText(/seu nome/i), { target: { value: 'Ana Silva' } });
    fillCredentials();
    fireEvent.submit(screen.getByRole('button', { name: /criar minha conta/i }).closest('form'));

    expect(await screen.findByText('Use outro email')).toHaveAttribute('role', 'alert');
  });

  test('shows login errors returned by the API', async () => {
    vi.stubGlobal('fetch', authOnlyFetch({
      '/api/v1/auth/login': () => ({ ok: false, status: 401, json: async () => ({ message: 'Credenciais inválidas' }) }),
    }));
    await renderLogin();
    fillCredentials();
    fireEvent.submit(screen.getByRole('button', { name: /^entrar$/i }).closest('form'));
    expect(await screen.findByText('Credenciais inválidas')).toHaveAttribute('role', 'alert');
  });
});

describe('workspace', () => {
  test('opens the overview with its own data, without asking the API for it', async () => {
    await signIn();
    const indicators = screen.getByRole('region', { name: /indicadores do mês/i });
    expect(within(indicators).getByText(/R\$\s7\.350,00/)).toBeInTheDocument();
    expect(within(indicators).getByText(/R\$\s3\.555,15/)).toBeInTheDocument();
    expect(screen.getByText(/dados de exemplo/i)).toBeInTheDocument();

    const requested = fetchMock.mock.calls.map(([url]) => String(url));
    expect(requested.every(url => url.includes('/api/v1/auth/'))).toBe(true);
  });

  test('signs out through the API', async () => {
    await signIn();
    fireEvent.click(screen.getAllByRole('button', { name: /^sair$/i })[0]);
    await screen.findByRole('heading', { name: /suas finanças, em detalhe/i });
    expect(fetchMock).toHaveBeenCalledWith(expect.stringMatching(/\/api\/v1\/auth\/logout$/), expect.objectContaining({ method: 'POST' }));
  });

  test('navigates between sections', async () => {
    await signIn();
    navigate('Contas');
    expect(screen.getByRole('heading', { name: 'Contas' })).toBeInTheDocument();
    expect(within(screen.getByRole('navigation', { name: /principal/i })).getByRole('button', { name: 'Contas' }))
      .toHaveAttribute('aria-current', 'page');
    navigate('Visão geral');
    fireEvent.click(screen.getByRole('button', { name: /ver todas/i }));
    expect(screen.getByRole('heading', { name: 'Transações' })).toBeInTheDocument();
  });
});

describe('transactions', () => {
  test('filters by type and search', async () => {
    await signIn();
    navigate('Transações');
    expect(tableRows()).toHaveLength(16);

    fireEvent.click(screen.getByRole('button', { name: /^receitas$/i }));
    expect(tableRows()).toHaveLength(2);

    fireEvent.click(screen.getByRole('button', { name: /^todas$/i }));
    fireEvent.change(screen.getByRole('searchbox', { name: /buscar/i }), { target: { value: 'mercado' } });
    expect(tableRows()).toHaveLength(2);

    fireEvent.change(screen.getByRole('searchbox', { name: /buscar/i }), { target: { value: 'xyz' } });
    expect(screen.getByText(/nenhuma transação com esses filtros/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /limpar filtros/i }));
    expect(tableRows()).toHaveLength(16);
  });

  test('validates and registers a new transaction', async () => {
    await signIn();
    navigate('Transações');

    fireEvent.click(screen.getByRole('button', { name: /^registrar$/i }));
    expect(screen.getByText(/informe um valor maior que zero/i)).toBeInTheDocument();
    expect(screen.getByText(/descreva a transação/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/^data$/i), { target: { value: '2026-12-22' } });
    fireEvent.click(screen.getByRole('button', { name: /^registrar$/i }));
    expect(screen.getByText(/não pode estar no futuro/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^receita$/i }));
    fireEvent.change(screen.getByRole('textbox', { name: /^valor$/i }), { target: { value: '1.200,50' } });
    fireEvent.change(screen.getByLabelText(/^descrição$/i), { target: { value: 'Bônus de fim de ano' } });
    fireEvent.change(screen.getByLabelText(/^data$/i), { target: { value: TODAY } });
    fireEvent.click(screen.getByRole('button', { name: /^registrar$/i }));

    expect(screen.getByText('Transação registrada.')).toBeInTheDocument();
    const firstRow = tableRows()[0];
    expect(within(firstRow).getByText('Bônus de fim de ano')).toBeInTheDocument();
    expect(within(firstRow).getByText(/\+\sR\$\s1\.200,50/)).toBeInTheDocument();
    expect(within(firstRow).getByText('Renda')).toBeInTheDocument();
  });

  test('edits a transaction', async () => {
    await signIn();
    navigate('Transações');

    fireEvent.click(screen.getByRole('button', { name: 'Editar Uber' }));
    expect(screen.getByRole('heading', { name: 'Editar transação' })).toBeInTheDocument();
    const amount = screen.getByRole('textbox', { name: /^valor$/i });
    expect(amount).toHaveValue('38,90');

    fireEvent.change(amount, { target: { value: '42,10' } });
    fireEvent.click(screen.getByRole('button', { name: /salvar alterações/i }));

    expect(screen.getByText('Transação atualizada.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Nova transação' })).toBeInTheDocument();
    const uberRow = tableRows().find(row => within(row).queryByText('Uber'));
    expect(within(uberRow).getByText(/−\sR\$\s42,10/)).toBeInTheDocument();
  });

  test('asks for confirmation before deleting', async () => {
    await signIn();
    navigate('Transações');

    fireEvent.click(screen.getByRole('button', { name: 'Excluir Uber' }));
    fireEvent.click(screen.getByRole('button', { name: /^cancelar$/i }));
    expect(tableRows()).toHaveLength(16);

    fireEvent.click(screen.getByRole('button', { name: 'Excluir Uber' }));
    fireEvent.click(screen.getByRole('button', { name: /confirmar exclusão/i }));
    expect(tableRows()).toHaveLength(15);
    expect(screen.getByText('"Uber" foi excluída.')).toBeInTheDocument();
  });
});

describe('accounts', () => {
  test('creates an account with an opening balance', async () => {
    await signIn();
    navigate('Contas');
    const list = screen.getByRole('list', { name: /suas contas/i });
    expect(within(list).getAllByRole('listitem')).toHaveLength(3);

    fireEvent.click(screen.getByRole('button', { name: /^criar conta$/i }));
    expect(screen.getByText(/dê um nome para a conta/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/^nome$/i), { target: { value: 'Conta salário' } });
    fireEvent.change(screen.getByLabelText(/instituição/i), { target: { value: 'Banco Teste' } });
    fireEvent.change(screen.getByLabelText(/saldo inicial/i), { target: { value: '-80,00' } });
    fireEvent.click(screen.getByRole('button', { name: /^criar conta$/i }));

    expect(screen.getByText('Conta criada.')).toBeInTheDocument();
    const items = within(list).getAllByRole('listitem');
    expect(items).toHaveLength(4);
    expect(within(items[3]).getByText('Conta salário')).toBeInTheDocument();
    expect(within(items[3]).getByText('Corrente · Banco Teste')).toBeInTheDocument();
    expect(within(items[3]).getByText(/−R\$\s80,00/)).toBeInTheDocument();
  });
});
