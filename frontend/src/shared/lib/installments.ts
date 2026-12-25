/** Limite da API para parcelas (ADR 0025). */
export const MAX_INSTALLMENTS = 48;

/** Valor de cada parcela, com os centavos que sobram na primeira, como faz a API. */
export function splitInstallments(totalCents: number, count: number): { first: number; others: number } {
  const others = Math.floor(totalCents / count);
  return { first: others + (totalCents - others * count), others };
}
