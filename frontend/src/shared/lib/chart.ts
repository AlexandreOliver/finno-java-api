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
