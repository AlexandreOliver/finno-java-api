import { render, screen, fireEvent, within } from '@testing-library/react';
import App from './App';

const TODAY = '2026-12-21';

function enterDemo() {
  render(<App today={TODAY} />);
  fireEvent.change(screen.getByLabelText(/e-mail/i), { target: { value: 'ana@exemplo.com' } });
  fireEvent.change(screen.getByLabelText(/^senha$/i), { target: { value: 'segredo123' } });
  fireEvent.click(screen.getByRole('button', { name: /^entrar$/i }));
}

function goToTransactions() {
  fireEvent.click(screen.getByRole('button', { name: /^transações$/i }));
}

function tableRows() {
  const table = screen.getByRole('table', { name: /transações filtradas/i });
  return within(table).getAllByRole('row').slice(1);
}

describe('login', () => {
  test('renders the login form', () => {
    render(<App />);
    expect(screen.getByRole('heading', { name: /suas finanças, em detalhe/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/e-mail/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^senha$/i)).toBeInTheDocument();
  });

  test('can show and hide the password', () => {
    render(<App />);
    const passwordInput = screen.getByLabelText(/^senha$/i);
    expect(passwordInput).toHaveAttribute('type', 'password');
    fireEvent.click(screen.getByRole('button', { name: /mostrar senha/i }));
    expect(passwordInput).toHaveAttribute('type', 'text');
  });

  test('switches the form to account creation', () => {
    render(<App />);
    expect(screen.queryByLabelText(/seu nome/i)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /criar conta/i }));
    expect(screen.getByLabelText(/seu nome/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /criar minha conta/i })).toBeInTheDocument();
  });
});

describe('dashboard', () => {
  test('opens the demo dashboard with the month indicators', () => {
    enterDemo();
    expect(screen.getByRole('heading', { name: 'Dezembro de 2026' })).toBeInTheDocument();
    const indicators = screen.getByRole('region', { name: /indicadores do mês/i });
    expect(within(indicators).getByText(/R\$\s7\.350,00/)).toBeInTheDocument();
    expect(within(indicators).getByText(/R\$\s3\.555,15/)).toBeInTheDocument();
    expect(screen.getByText(/modo demonstração/i)).toBeInTheDocument();
  });

  test('signs out back to the login page', () => {
    enterDemo();
    fireEvent.click(screen.getAllByRole('button', { name: /^sair$/i })[0]);
    expect(screen.getByRole('heading', { name: /suas finanças, em detalhe/i })).toBeInTheDocument();
  });
});

describe('transactions', () => {
  test('filters by type and search', () => {
    enterDemo();
    goToTransactions();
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

  test('validates and registers a new transaction', () => {
    enterDemo();
    goToTransactions();

    fireEvent.click(screen.getByRole('button', { name: /registrar/i }));
    expect(screen.getByText(/informe um valor maior que zero/i)).toBeInTheDocument();
    expect(screen.getByText(/descreva a transação/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/^data$/i), { target: { value: '2026-12-22' } });
    fireEvent.click(screen.getByRole('button', { name: /registrar/i }));
    expect(screen.getByText(/não pode estar no futuro/i)).toBeInTheDocument();

    fireEvent.change(screen.getByRole('textbox', { name: /^valor$/i }), { target: { value: '1.200,50' } });
    fireEvent.change(screen.getByLabelText(/^descrição$/i), { target: { value: 'Bônus de fim de ano' } });
    fireEvent.click(screen.getByRole('button', { name: /^receita$/i }));
    fireEvent.change(screen.getByLabelText(/^data$/i), { target: { value: TODAY } });
    fireEvent.click(screen.getByRole('button', { name: /registrar/i }));

    expect(screen.getByText('Transação registrada.')).toBeInTheDocument();
    const firstRow = tableRows()[0];
    expect(within(firstRow).getByText('Bônus de fim de ano')).toBeInTheDocument();
    expect(within(firstRow).getByText(/\+\sR\$\s1\.200,50/)).toBeInTheDocument();
  });
});
