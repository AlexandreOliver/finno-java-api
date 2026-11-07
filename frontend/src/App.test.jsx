import { render, screen, fireEvent } from '@testing-library/react';
import App from './App';

test('renders the public home and login form', () => {
  render(<App />);
  expect(screen.getByRole('heading', { name: /mais clareza para cuidar do seu dinheiro/i })).toBeInTheDocument();
  expect(screen.getByLabelText(/e-mail/i)).toBeInTheDocument();
  expect(screen.getByLabelText(/^senha$/i)).toBeInTheDocument();
});

test('moves through the illustrative dashboard previews', () => {
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: /próxima prévia/i }));
  expect(screen.getByText('Transações')).toBeInTheDocument();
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
  const nameInput = screen.getByPlaceholderText(/como podemos te chamar/i);
  expect(nameInput).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: /criar conta/i }));
  expect(screen.getByLabelText(/seu nome/i)).toBeInTheDocument();
  expect(nameInput).toBeEnabled();
  expect(screen.getByRole('button', { name: /criar minha conta/i })).toBeInTheDocument();
});
