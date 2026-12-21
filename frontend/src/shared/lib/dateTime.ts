/*
 * Data e hora local no formato da API e do campo `datetime-local` ("YYYY-MM-DDTHH:mm"),
 * acompanhada do fuso IANA de quem registra (ADR 0011).
 */

const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

const LOCAL_DATE_TIME = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/;

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

/** Data e hora locais de agora, com minutos: "2026-12-20T14:35". */
export function nowLocalDateTime(now: Date = new Date()): string {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

/** Fuso IANA do navegador, como "America/Sao_Paulo". */
export function browserTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

/**
 * "2026-12-20T14:35" → "20 dez 2026, 14:35". Mostra a hora local em que aconteceu, sem
 * converter para o fuso de quem está vendo.
 */
export function formatLocalDateTime(localDateTime: string): string {
  const match = LOCAL_DATE_TIME.exec(localDateTime);
  if (!match) {
    return localDateTime;
  }
  const [, year, month, day, hour, minute] = match;
  return `${day} ${MONTHS[Number(month) - 1] ?? month} ${year}, ${hour}:${minute}`;
}
