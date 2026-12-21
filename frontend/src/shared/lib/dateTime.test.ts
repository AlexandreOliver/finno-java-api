import { describe, expect, test } from 'vitest';
import { browserTimeZone, formatLocalDateTime, nowLocalDateTime } from './dateTime';

describe('dateTime', () => {
  test('nowLocalDateTime usa a hora local com minutos', () => {
    expect(nowLocalDateTime(new Date(2026, 0, 5, 7, 3, 59))).toBe('2026-01-05T07:03');
  });

  test('formatLocalDateTime mostra a hora registrada, sem converter fuso', () => {
    expect(formatLocalDateTime('2026-12-20T14:35')).toBe('20 dez 2026, 14:35');
    expect(formatLocalDateTime('2026-03-01T00:00')).toBe('01 mar 2026, 00:00');
  });

  test('formatLocalDateTime devolve o texto original quando não reconhece o formato', () => {
    expect(formatLocalDateTime('ontem')).toBe('ontem');
  });

  test('browserTimeZone devolve um nome IANA', () => {
    expect(browserTimeZone()).toMatch(/^[A-Za-z_]+(\/[A-Za-z0-9_+-]+)*$/);
  });
});
