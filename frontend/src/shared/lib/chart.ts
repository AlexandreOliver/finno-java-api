const compact = new Intl.NumberFormat('pt-BR', { notation: 'compact', maximumFractionDigits: 1 });

/** Rótulo curto de um eixo: 15000 → "15 mil". */
export const formatAxis = (value: number): string => compact.format(value);

/** Arredonda para cima até um teto "bonito" (1; 1,5; 2; 2,5; 3; 4; 5; 6; 8 × 10^n). */
export function niceCeil(value: number): number {
  if (value <= 0) {
    return 1;
  }
  const magnitude = 10 ** Math.floor(Math.log10(value));
  const step = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find(factor => factor * magnitude >= value) ?? 10;
  return step * magnitude;
}

export type Scale = { min: number; max: number; ticks: number[] };

/** Escala com marcas redondas, em centavos, que sempre inclui o zero e aceita valores negativos. */
export function scaleWithZero(values: number[]): Scale {
  const low = Math.min(0, ...values);
  const high = Math.max(0, ...values);
  if (low === high) {
    return { min: 0, max: 100, ticks: [0, 100] };
  }
  const step = niceCeil((high - low) / 4);
  const first = Math.floor(low / step);
  const last = Math.ceil(high / step);
  return {
    min: first * step,
    max: last * step,
    ticks: Array.from({ length: last - first + 1 }, (_, index) => (first + index) * step),
  };
}

/** Altura de um valor na escala, em porcentagem a partir de baixo. */
export const positionIn = (scale: Scale, value: number): number => ((value - scale.min) / (scale.max - scale.min)) * 100;
