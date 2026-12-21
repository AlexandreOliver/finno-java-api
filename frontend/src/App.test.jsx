import { render, screen, fireEvent } from '@testing-library/react';
import { afterEach, beforeEach, vi } from 'vitest';
import App from './App';

function unauthorizedResponse() {
  return {
    ok: false,
    status: 401,
    json: async () => ({ message: 'Faça login e tente novamente.' }),
  };
}

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(async url => {
    if (String(url).endsWith('/api/v1/auth/refresh')) {
      return unauthorizedResponse();
    }
    throw new Error(`Unexpected request: ${url}`);
  }));
});

afterEach(() => {
  vi.unstubAllGlobals();
});

async function renderPublicApp() {
  render(<App />);
  await screen.findByRole('heading', { name: /mais clareza para cuidar do seu dinheiro/i });
}

test('renders the public home and login form', async () => {
  await renderPublicApp();
  expect(screen.getByRole('heading', { name: /mais clareza para cuidar do seu dinheiro/i })).toBeInTheDocument();
  expect(screen.getByLabelText(/e-mail/i)).toBeInTheDocument();
  expect(screen.getByLabelText(/^senha$/i)).toBeInTheDocument();
});

test('moves through the illustrative dashboard previews', async () => {
  await renderPublicApp();
  fireEvent.click(screen.getByRole('button', { name: /próxima prévia/i }));
  expect(screen.getByText('Transações')).toBeInTheDocument();
});

test('navigates semantic workspace tabs with the keyboard', async () => {
  const fetchMock = vi.fn(async (url) => {
    if (String(url).endsWith('/api/v1/auth/refresh')) {
      return unauthorizedResponse();
    }
    if (String(url).endsWith('/api/v1/auth/login')) {
      return {
        ok: true,
        json: async () => ({ accessToken: 'jwt-access', tokenType: 'Bearer', expiresIn: 900 }),
      };
    }
    if (String(url).endsWith('/api/v1/accounts') || String(url).startsWith('/api/v1/transactions?')) {
      return { ok: true, json: async () => [] };
    }
    throw new Error(`Unexpected request: ${url}`);
  });
  vi.stubGlobal('fetch', fetchMock);
  await renderPublicApp();

  fireEvent.change(screen.getByLabelText(/e-mail/i), { target: { value: 'ana@example.com' } });
  fireEvent.change(screen.getByLabelText(/^senha$/i), { target: { value: 'senha-segura-123' } });
  fireEvent.submit(screen.getByRole('button', { name: /^entrar$/i }).closest('form'));

  const overviewTab = await screen.findByRole('tab', { name: 'Visão geral' });
  expect(overviewTab).toHaveAttribute('aria-selected', 'true');
  fireEvent.keyDown(overviewTab, { key: 'ArrowRight' });

  const transactionsTab = screen.getByRole('tab', { name: 'Movimentações' });
  expect(transactionsTab).toHaveAttribute('aria-selected', 'true');
  expect(screen.getByRole('tabpanel')).toHaveAccessibleName('Movimentações');
  await screen.findByText(/nenhuma movimentação encontrada neste intervalo/i);
});

test('can show and hide the password', async () => {
  await renderPublicApp();
  const passwordInput = screen.getByLabelText(/^senha$/i);
  expect(passwordInput).toHaveAttribute('type', 'password');
  fireEvent.click(screen.getByRole('button', { name: /mostrar senha/i }));
  expect(passwordInput).toHaveAttribute('type', 'text');
});

test('switches the form to account creation', async () => {
  await renderPublicApp();
  const nameInput = screen.getByPlaceholderText(/como podemos te chamar/i);
  expect(nameInput).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: /criar conta/i }));
  expect(screen.getByLabelText(/seu nome/i)).toBeInTheDocument();
  expect(nameInput).toBeEnabled();
  expect(screen.getByRole('button', { name: /criar minha conta/i })).toBeInTheDocument();
});

test('creates an account through the registration API', async () => {
  const fetchMock = vi.fn(async url => (
    String(url).endsWith('/api/v1/auth/refresh')
      ? unauthorizedResponse()
      : { ok: true, status: 201 }
  ));
  vi.stubGlobal('fetch', fetchMock);
  await renderPublicApp();

  fireEvent.click(screen.getByRole('button', { name: /criar conta/i }));
  fireEvent.change(screen.getByLabelText(/seu nome/i), { target: { value: 'Ana Silva' } });
  fireEvent.change(screen.getByLabelText(/e-mail/i), { target: { value: 'ana@example.com' } });
  fireEvent.change(screen.getByLabelText(/^senha$/i), { target: { value: 'senha-segura-123' } });
  fireEvent.submit(screen.getByRole('button', { name: /criar minha conta/i }).closest('form'));

  await screen.findByText(/cadastro concluído/i);
  expect(fetchMock).toHaveBeenCalledWith(expect.stringMatching(/\/api\/v1\/auth\/register$/), {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Ana Silva',
      email: 'ana@example.com',
      password: 'senha-segura-123',
    }),
  });
  expect(screen.getByLabelText(/^senha$/i)).toHaveValue('');
});

test('shows registration errors returned by the API', async () => {
  const fetchMock = vi.fn(async url => (
    String(url).endsWith('/api/v1/auth/refresh')
      ? unauthorizedResponse()
      : {
        ok: false,
        json: async () => ({ message: 'Use outro email', status: 400 }),
      }
  ));
  vi.stubGlobal('fetch', fetchMock);
  await renderPublicApp();

  fireEvent.click(screen.getByRole('button', { name: /criar conta/i }));
  fireEvent.change(screen.getByLabelText(/seu nome/i), { target: { value: 'Ana Silva' } });
  fireEvent.change(screen.getByLabelText(/e-mail/i), { target: { value: 'ana@example.com' } });
  fireEvent.change(screen.getByLabelText(/^senha$/i), { target: { value: 'senha-segura-123' } });
  fireEvent.submit(screen.getByRole('button', { name: /criar minha conta/i }).closest('form'));

  expect(await screen.findByText('Use outro email')).toHaveAttribute('role', 'alert');
});

test('refreshes an expired JWT and retries the account request', async () => {
  let refreshRequests = 0;
  let accountRequests = 0;
  const fetchMock = vi.fn(async (url, options) => {
    if (String(url).endsWith('/api/v1/auth/refresh')) {
      refreshRequests += 1;
      return refreshRequests === 1
        ? unauthorizedResponse()
        : {
          ok: true,
          json: async () => ({ accessToken: 'refreshed-jwt', tokenType: 'Bearer', expiresIn: 900 }),
        };
    }
    if (String(url).endsWith('/api/v1/auth/login')) {
      return {
        ok: true,
        json: async () => ({ accessToken: 'expired-jwt', tokenType: 'Bearer', expiresIn: 900 }),
      };
    }
    if (String(url).endsWith('/api/v1/accounts')) {
      accountRequests += 1;
      if (accountRequests === 1) {
        return unauthorizedResponse();
      }
      expect(options.headers.get('Authorization')).toBe('Bearer refreshed-jwt');
      return { ok: true, json: async () => [] };
    }
    if (String(url).startsWith('/api/v1/transactions?')) {
      expect(options.headers.get('Authorization')).toBe('Bearer refreshed-jwt');
      return { ok: true, json: async () => [] };
    }
    throw new Error(`Unexpected request: ${url}`);
  });
  vi.stubGlobal('fetch', fetchMock);
  await renderPublicApp();

  fireEvent.change(screen.getByLabelText(/e-mail/i), { target: { value: 'ana@example.com' } });
  fireEvent.change(screen.getByLabelText(/^senha$/i), { target: { value: 'senha-segura-123' } });
  fireEvent.submit(screen.getByRole('button', { name: /^entrar$/i }).closest('form'));

  fireEvent.click(await screen.findByRole('tab', { name: 'Carteiras' }));
  await screen.findByText(/nenhuma carteira ou conta cadastrada/i);
  expect(refreshRequests).toBe(2);
  expect(accountRequests).toBe(3);
});

test('creates a bank account with its opening balance', async () => {
  const newAccount = {
    id: 'account-1',
    label: 'Conta corrente',
    type: 'BANK',
    institutionName: 'Banco Finno',
    balance: 3250.5,
  };
  const fetchMock = vi.fn(async (url, options) => {
    if (String(url).endsWith('/api/v1/auth/refresh')) {
      return unauthorizedResponse();
    }
    if (String(url).endsWith('/api/v1/auth/login')) {
      return {
        ok: true,
        json: async () => ({ accessToken: 'jwt-access', tokenType: 'Bearer', expiresIn: 900 }),
      };
    }
    if (String(url).endsWith('/api/v1/accounts') && options.method === 'POST') {
      expect(JSON.parse(options.body)).toEqual({
        label: 'Conta corrente',
        type: 'BANK',
        institutionName: 'Banco Finno',
        openingBalance: 3250.5,
      });
      return { ok: true, json: async () => newAccount };
    }
    if (String(url).endsWith('/api/v1/accounts')) {
      return { ok: true, json: async () => [] };
    }
    if (String(url).startsWith('/api/v1/transactions?')) {
      return { ok: true, json: async () => [] };
    }
    throw new Error(`Unexpected request: ${url}`);
  });
  vi.stubGlobal('fetch', fetchMock);
  await renderPublicApp();

  fireEvent.change(screen.getByLabelText(/e-mail/i), { target: { value: 'ana@example.com' } });
  fireEvent.change(screen.getByLabelText(/^senha$/i), { target: { value: 'senha-segura-123' } });
  fireEvent.submit(screen.getByRole('button', { name: /^entrar$/i }).closest('form'));
  await screen.findByRole('heading', { name: /visão geral/i });

  fireEvent.click(screen.getByRole('tab', { name: 'Carteiras' }));
  await screen.findByRole('heading', { name: 'Carteiras' });
  fireEvent.change(screen.getByLabelText('Tipo'), { target: { value: 'BANK' } });
  fireEvent.change(screen.getByLabelText('Identificação'), { target: { value: 'Conta corrente' } });
  fireEvent.change(screen.getByLabelText('Banco'), { target: { value: 'Banco Finno' } });
  fireEvent.change(screen.getByLabelText(/saldo atual/i), { target: { value: '3250.50' } });
  fireEvent.submit(screen.getByRole('button', { name: /^adicionar$/i }).closest('form'));

  expect(await screen.findByText('Conta corrente')).toBeInTheDocument();
  expect(screen.getByText('Banco Finno')).toBeInTheDocument();
  expect(screen.getByText(text => text.includes('3.250,50'))).toBeInTheDocument();
});

test('shows transactions and requests the selected date range', async () => {
  const transaction = {
    id: 'transaction-1',
    description: 'Salário',
    type: 'ENTRADA',
    amount: 4800,
    paidAt: '2026-11-10T03:00:00Z',
    accountId: 'account-1',
    accountLabel: 'Conta principal',
    accountType: 'BANK',
    categoryId: 'category-1',
    categoryLabel: 'Salário',
  };
  const fetchMock = vi.fn(async (url, options) => {
    if (String(url).endsWith('/api/v1/auth/refresh')) {
      return unauthorizedResponse();
    }
    if (String(url).endsWith('/api/v1/auth/login')) {
      return {
        ok: true,
        json: async () => ({ accessToken: 'jwt-access', tokenType: 'Bearer', expiresIn: 900 }),
      };
    }
    if (String(url).endsWith('/api/v1/accounts')) {
      return {
        ok: true,
        json: async () => [{
          id: 'account-1',
          label: 'Conta principal',
          type: 'BANK',
          institutionName: 'Banco Aurora',
          balance: 4800,
        }],
      };
    }
    if (String(url).startsWith('/api/v1/transactions?')) {
      expect(options.headers.get('Authorization')).toBe('Bearer jwt-access');
      return { ok: true, json: async () => [transaction] };
    }
    throw new Error(`Unexpected request: ${url}`);
  });
  vi.stubGlobal('fetch', fetchMock);
  await renderPublicApp();

  fireEvent.change(screen.getByLabelText(/e-mail/i), { target: { value: 'ana@example.com' } });
  fireEvent.change(screen.getByLabelText(/^senha$/i), { target: { value: 'senha-segura-123' } });
  fireEvent.submit(screen.getByRole('button', { name: /^entrar$/i }).closest('form'));

  expect(await screen.findByText('Salário')).toBeInTheDocument();
  expect(screen.getByRole('img', { name: /comparação no período/i })).toBeInTheDocument();
  expect(screen.getByRole('img', { name: /receitas.*4\.800,00/i })).toBeInTheDocument();

  fireEvent.click(screen.getByRole('tab', { name: 'Movimentações' }));
  await screen.findByRole('heading', { name: 'Transações do período' });
  fireEvent.change(screen.getByLabelText('Data inicial'), { target: { value: '2026-11-01' } });
  fireEvent.change(screen.getByLabelText('Data final'), { target: { value: '2026-11-30' } });
  fireEvent.click(screen.getByRole('button', { name: /filtrar/i }));

  await screen.findByText('Salário');
  expect(fetchMock).toHaveBeenCalledWith(
    expect.stringContaining('/api/v1/transactions?from=2026-11-01&to=2026-11-30'),
    expect.objectContaining({ credentials: 'include' }),
  );
});

test('creates a transaction through the API and shows it in the period list', async () => {
  const account = {
    id: 'account-1',
    label: 'Carteira',
    type: 'CASH',
    institutionName: null,
    balance: 100,
  };
  const fetchMock = vi.fn(async (url, options) => {
    if (String(url).endsWith('/api/v1/auth/refresh')) {
      return unauthorizedResponse();
    }
    if (String(url).endsWith('/api/v1/auth/login')) {
      return {
        ok: true,
        json: async () => ({ accessToken: 'jwt-access', tokenType: 'Bearer', expiresIn: 900 }),
      };
    }
    if (String(url).endsWith('/api/v1/accounts')) {
      return { ok: true, json: async () => [account] };
    }
    if (String(url).startsWith('/api/v1/transactions?')) {
      return { ok: true, json: async () => [] };
    }
    if (String(url) === '/api/v1/transactions' && options.method === 'POST') {
      const request = JSON.parse(options.body);
      expect(request).toEqual({
        description: 'Feira',
        type: 'SAIDA',
        amount: 25.5,
        paidAt: screen.getByLabelText('Data').value,
        accountId: 'account-1',
        categoryLabel: 'Alimentação',
      });
      return {
        ok: true,
        status: 201,
        json: async () => ({
          id: 'transaction-1',
          ...request,
          paidAt: `${request.paidAt}T03:00:00Z`,
          accountLabel: 'Carteira',
          accountType: 'CASH',
          categoryId: 'category-1',
        }),
      };
    }
    throw new Error(`Unexpected request: ${url}`);
  });
  vi.stubGlobal('fetch', fetchMock);
  await renderPublicApp();

  fireEvent.change(screen.getByLabelText(/e-mail/i), { target: { value: 'ana@example.com' } });
  fireEvent.change(screen.getByLabelText(/^senha$/i), { target: { value: 'senha-segura-123' } });
  fireEvent.submit(screen.getByRole('button', { name: /^entrar$/i }).closest('form'));
  fireEvent.click(await screen.findByRole('tab', { name: 'Movimentações' }));
  await screen.findByRole('heading', { name: 'Transações do período' });
  fireEvent.click(screen.getByRole('button', { name: /nova movimentação/i }));

  fireEvent.change(screen.getByLabelText('Descrição'), { target: { value: 'Feira' } });
  fireEvent.change(screen.getByLabelText('Valor'), { target: { value: '25.50' } });
  fireEvent.change(screen.getByLabelText('Categoria'), { target: { value: 'Alimentação' } });
  fireEvent.click(screen.getByRole('button', { name: 'Salvar movimentação' }));

  expect(await screen.findByText('Feira')).toBeInTheDocument();
  expect(screen.getByText('Movimentação cadastrada.')).toBeInTheDocument();
});

test('edits and permanently deletes a transaction through the API', async () => {
  const today = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const localDate = `${today.find(part => part.type === 'year').value}-${today.find(part => part.type === 'month').value}-${today.find(part => part.type === 'day').value}`;
  const existing = {
    id: 'transaction-1',
    description: 'Mercado',
    type: 'SAIDA',
    amount: 10,
    paidAt: `${localDate}T03:00:00Z`,
    accountId: 'account-1',
    accountLabel: 'Carteira',
    accountType: 'CASH',
    categoryId: 'category-1',
    categoryLabel: 'Alimentação',
  };
  const updated = { ...existing, description: 'Mercado corrigido', amount: 15 };
  const fetchMock = vi.fn(async (url, options) => {
    if (String(url).endsWith('/api/v1/auth/refresh')) {
      return unauthorizedResponse();
    }
    if (String(url).endsWith('/api/v1/auth/login')) {
      return {
        ok: true,
        json: async () => ({ accessToken: 'jwt-access', tokenType: 'Bearer', expiresIn: 900 }),
      };
    }
    if (String(url).endsWith('/api/v1/accounts')) {
      return {
        ok: true,
        json: async () => [{
          id: 'account-1',
          label: 'Carteira',
          type: 'CASH',
          institutionName: null,
          balance: 90,
        }],
      };
    }
    if (String(url).startsWith('/api/v1/transactions?')) {
      return { ok: true, json: async () => [existing] };
    }
    if (String(url).endsWith('/api/v1/transactions/transaction-1') && options.method === 'PUT') {
      const request = JSON.parse(options.body);
      expect(request.description).toBe('Mercado corrigido');
      expect(request.amount).toBe(15);
      return { ok: true, json: async () => updated };
    }
    if (String(url).endsWith('/api/v1/transactions/transaction-1') && options.method === 'DELETE') {
      return { ok: true, status: 204 };
    }
    throw new Error(`Unexpected request: ${url}`);
  });
  vi.stubGlobal('fetch', fetchMock);
  vi.stubGlobal('confirm', vi.fn(() => true));
  await renderPublicApp();

  fireEvent.change(screen.getByLabelText(/e-mail/i), { target: { value: 'ana@example.com' } });
  fireEvent.change(screen.getByLabelText(/^senha$/i), { target: { value: 'senha-segura-123' } });
  fireEvent.submit(screen.getByRole('button', { name: /^entrar$/i }).closest('form'));
  fireEvent.click(await screen.findByRole('tab', { name: 'Movimentações' }));
  await screen.findByRole('button', { name: 'Editar Mercado' });
  fireEvent.click(screen.getByRole('button', { name: 'Editar Mercado' }));

  fireEvent.change(screen.getByLabelText('Descrição'), { target: { value: 'Mercado corrigido' } });
  fireEvent.change(screen.getByLabelText('Valor'), { target: { value: '15' } });
  fireEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }));

  expect(await screen.findByText('Mercado corrigido')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Excluir Mercado corrigido' }));
  await screen.findByText(/movimentação excluída e saldo atualizado/i);
  expect(fetchMock).toHaveBeenCalledWith(
    '/api/v1/transactions/transaction-1',
    expect.objectContaining({ method: 'DELETE' }),
  );
  expect(screen.queryByText('Mercado corrigido')).not.toBeInTheDocument();
});
