const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const percent = new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 1 });

const MONTHS = [
  'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
];

/** Formata centavos como moeda brasileira. Com `signed`, prefixa + ou −. */
export function formatBRL(cents: number, options: { signed?: boolean } = {}): string {
  const formatted = currency.format(Math.abs(cents) / 100);
  if (!options.signed) {
    return cents < 0 ? `−${formatted}` : formatted;
  }
  return `${cents < 0 ? '−' : '+'} ${formatted}`;
}

export function formatPercent(ratio: number): string {
  return percent.format(ratio);
}

/**
 * Variações acima de 100% em faixas de meio em meio ("+2x", "+2.5x"... até "4x"; nas reduções,
 * "−2x" até "−4x"), mais fáceis de ler que porcentagens altas (ADR 0033). `change` é a variação
 * relativa: 1 = 100%. Retorna null quando a variação deve continuar em porcentagem.
 */
export function formatMultiplier(change: number): string | null {
  const size = Math.abs(change);
  const sign = change < 0 ? '−' : '+';
  if (size >= 3) return change < 0 ? '−4x' : '4x';
  if (size > 2.5) return `${sign}3.5x`;
  if (size > 2) return `${sign}3x`;
  if (size > 1.5) return `${sign}2.5x`;
  if (size > 1) return `${sign}2x`;
  return null;
}

/** Variação relativa com sinal ("+ 10%") ou em vezes ("+2x", "−2x"); null quando não há base de comparação. */
export function formatChange(current: number, previous: number): string | null {
  if (previous === 0) {
    return null;
  }
  const change = (current - previous) / Math.abs(previous);
  return formatMultiplier(change) ?? `${change < 0 ? '−' : '+'} ${percent.format(Math.abs(change))}`;
}

/** "2026-12-21" → "21/12". */
export function formatDayMonth(isoDate: string): string {
  const [, month, day] = isoDate.split('-');
  return `${day}/${month}`;
}

/** "2026-12" → "Dezembro de 2026". */
export function formatMonthLabel(yearMonth: string): string {
  const [year, month] = yearMonth.split('-');
  const name = MONTHS[Number(month) - 1] ?? month;
  return `${name.charAt(0).toUpperCase()}${name.slice(1)} de ${year}`;
}

/** "2026-12" → "dez". */
export function formatShortMonth(yearMonth: string): string {
  const month = Number(yearMonth.split('-')[1]);
  return (MONTHS[month - 1] ?? '').slice(0, 3);
}

/**
 * Converte o texto digitado ("1.234,56", "R$ 10", "7,5") em centavos.
 * Retorna null quando o texto não é um valor válido.
 */
export function parseAmountToCents(input: string): number | null {
  const cleaned = input.replace(/R\$/i, '').replace(/\s/g, '');
  if (!/^\d{1,3}(\.\d{3})*(,\d{1,2})?$|^\d+(,\d{1,2})?$/.test(cleaned)) {
    return null;
  }
  const [integer, fraction = ''] = cleaned.replace(/\./g, '').split(',');
  return Number(integer) * 100 + Number(fraction.padEnd(2, '0'));
}

/** Data local de hoje no formato YYYY-MM-DD. */
export function todayISO(now: Date = new Date()): string {
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}
