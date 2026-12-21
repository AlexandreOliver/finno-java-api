export class ApiError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ApiError';
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function errorMessage(body: unknown, fallback: string): string {
  if (!isRecord(body)) {
    return fallback;
  }

  const message = typeof body.message === 'string'
    ? body.message
    : typeof body.detail === 'string'
      ? body.detail
      : undefined;
  const errors = body.errors;

  if (isRecord(errors)) {
    const firstError = Object.keys(errors).find(field => typeof errors[field] === 'string');

    if (firstError) {
      const fieldNames: Record<string, string> = {
        name: 'nome',
        label: 'identificação',
        email: 'e-mail',
        password: 'senha',
        institutionName: 'banco',
        institutionNameRequiredForBank: 'banco',
        openingBalance: 'saldo inicial',
        type: 'tipo',
      };
      return `${message ?? 'Confira os dados informados'}: ${fieldNames[firstError] ?? firstError}.`;
    }
  }

  return message ?? fallback;
}

export async function throwResponseError(response: Response, fallback: string): Promise<never> {
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new ApiError(fallback);
  }
  throw new ApiError(errorMessage(body, fallback));
}
