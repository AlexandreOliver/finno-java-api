import { describe, expect, test } from 'vitest';
import { niceCeil, positionIn, scaleWithZero } from './chart';

describe('escala dos gráficos', () => {
  test('arredonda para um teto redondo', () => {
    expect([0, 0.7, 12, 101, 7600].map(niceCeil)).toEqual([1, 0.8, 15, 150, 8000]);
  });

  test('inclui o zero, com valores positivos, negativos ou mistos', () => {
    expect(scaleWithZero([800, 400])).toEqual({ min: 0, max: 800, ticks: [0, 200, 400, 600, 800] });
    expect(scaleWithZero([-400])).toEqual({ min: -400, max: 0, ticks: [-400, -300, -200, -100, 0] });
    const mixed = scaleWithZero([300, -100]);
    expect(mixed).toEqual({ min: -100, max: 300, ticks: [-100, 0, 100, 200, 300] });
    expect(positionIn(mixed, 0)).toBe(25);
    expect(scaleWithZero([0, 0])).toEqual({ min: 0, max: 100, ticks: [0, 100] });
  });
});
