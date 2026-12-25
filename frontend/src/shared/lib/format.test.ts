import { describe, expect, it } from 'vitest';
import { formatBRL, formatChange, formatDayMonth, formatMonthLabel, formatMultiplier, parseAmountToCents, todayISO } from './format';

const normalize = (text: string) => text.replace(/\s/g, ' ');

describe('formatBRL', () => {
  it('formats cents as reais', () => {
    expect(normalize(formatBRL(123456))).toBe('R$ 1.234,56');
    expect(normalize(formatBRL(-990))).toBe('−R$ 9,90');
  });

  it('adds an explicit sign when asked', () => {
    expect(normalize(formatBRL(115000, { signed: true }))).toBe('+ R$ 1.150,00');
    expect(normalize(formatBRL(-3890, { signed: true }))).toBe('− R$ 38,90');
  });
});

describe('parseAmountToCents', () => {
  it.each([
    ['49,90', 4990],
    ['1.234,56', 123456],
    ['R$ 10', 1000],
    ['7,5', 750],
    ['1234', 123400],
  ])('parses %s', (input, expected) => {
    expect(parseAmountToCents(input)).toBe(expected);
  });

  it.each(['', 'abc', '12,345', '1,2,3', '-5'])('rejects %s', input => {
    expect(parseAmountToCents(input)).toBeNull();
  });
});

describe('date helpers', () => {
  it('formats dates and months', () => {
    expect(formatDayMonth('2026-12-05')).toBe('05/12');
    expect(formatMonthLabel('2026-03')).toBe('Março de 2026');
    expect(todayISO(new Date(2026, 0, 9))).toBe('2026-01-09');
  });
});

describe('formatChange', () => {
  it('returns signed percentages or null without a base', () => {
    expect(normalize(formatChange(110, 100) ?? '')).toBe('+ 10%');
    expect(normalize(formatChange(90, 100) ?? '')).toBe('− 10%');
    expect(formatChange(10, 0)).toBeNull();
  });

  it('switches to multipliers only above 100%, up or down', () => {
    expect(normalize(formatChange(200, 100) ?? '')).toBe('+ 100%');
    expect(formatChange(201, 100)).toBe('+2x');
    expect(formatChange(1000, 100)).toBe('4x');
    expect(normalize(formatChange(0, 100) ?? '')).toBe('− 100%');
    expect(formatChange(-20, 100)).toBe('−2x');
    expect(formatChange(-200, 100)).toBe('−4x');
  });
});

describe('formatMultiplier', () => {
  it.each([
    [-12, '−4x'],
    [-3, '−4x'],
    [-2.51, '−3.5x'],
    [-2.5, '−3x'],
    [-2, '−2.5x'],
    [-1.5, '−2x'],
    [-1, null],
    [-0.5, null],
    [0.5, null],
    [1, null],
    [1.01, '+2x'],
    [1.5, '+2x'],
    [1.51, '+2.5x'],
    [2, '+2.5x'],
    [2.01, '+3x'],
    [2.5, '+3x'],
    [2.51, '+3.5x'],
    [2.99, '+3.5x'],
    [3, '4x'],
    [12, '4x'],
  ])('formats a change of %s as %s', (change, expected) => {
    expect(formatMultiplier(change)).toBe(expected);
  });
});
