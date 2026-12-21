export const currencyFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});

export const dateFormatter = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  timeZone: 'America/Sao_Paulo',
});

export function formatCurrency(value: number): string {
  return currencyFormatter.format(value);
}

function saoPauloDate(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const part = (type: string) => parts.find(value => value.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}

export function dateInputValue(date: Date | string = new Date()): string {
  return saoPauloDate(typeof date === 'string' ? new Date(date) : date);
}

export function currentMonthRange() {
  const today = dateInputValue();
  return {
    from: `${today.slice(0, 7)}-01`,
    to: today,
  };
}
