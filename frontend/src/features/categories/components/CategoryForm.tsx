import { useState, type FormEvent } from 'react';
import type { CreateCategoryInput, TransactionType } from '../../finance/model';

type CategoryFormProps = {
  /** Grava na API. Resolve com uma mensagem de erro, ou vazio quando deu certo. */
  onCreate: (input: CreateCategoryInput) => Promise<string>;
  /** Fecha o painel sem gravar. */
  onCancel: () => void;
  /** Tipo marcado ao abrir. */
  initialType?: TransactionType;
};

type Errors = Partial<Record<'label' | 'description', string>>;

const typeOptions: { value: TransactionType; label: string }[] = [
  { value: 'SAIDA', label: 'Despesa' },
  { value: 'ENTRADA', label: 'Receita' },
];

/** Mesma normalização da API: sem espaços nas pontas nem repetidos. */
const normalize = (text: string) => text.trim().replace(/\s+/g, ' ');

/**
 * Cria uma categoria do usuário (ADR 0008), dentro do painel lateral (ADR 0031). Não há edição: a
 * API não permite. Quem abre o painel fecha-o quando a gravação dá certo.
 */
export default function CategoryForm({ onCreate, onCancel, initialType = 'SAIDA' }: CategoryFormProps) {
  const [label, setLabel] = useState('');
  const [description, setDescription] = useState('');
  const [appliesTo, setAppliesTo] = useState<TransactionType>(initialType);
  const [errors, setErrors] = useState<Errors>({});
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const input = { label: normalize(label), description: normalize(description), appliesTo };
    const nextErrors: Errors = {};
    if (input.label.length < 2) {
      nextErrors.label = 'O nome precisa ter pelo menos 2 caracteres.';
    }
    if (input.description.length < 2) {
      nextErrors.description = 'Descreva o que entra nesta categoria, com pelo menos 2 caracteres.';
    }
    setErrors(nextErrors);
    setSubmitError('');
    if (Object.keys(nextErrors).length > 0) {
      return;
    }

    setSubmitting(true);
    const error = await onCreate(input);
    setSubmitting(false);
    if (error) {
      setSubmitError(error);
    }
  }

  const errorText = (field: keyof Errors) =>
    errors[field] && <span className="-mt-2 text-xs text-finno-red" id={`category-${field}-error`}>{errors[field]}</span>;

  return (
      <form aria-busy={submitting} className="flex flex-1 flex-col gap-3" noValidate onSubmit={handleSubmit}>
        <div aria-label="Tipo da categoria" className="grid grid-cols-2 gap-1 rounded-lg border border-finno-line bg-finno-field p-1" role="group">
          {typeOptions.map(option => (
            <button
              aria-pressed={appliesTo === option.value}
              className={`h-10 rounded-md text-[13px] ${appliesTo === option.value ? 'bg-finno-raised font-semibold text-finno-ink' : 'text-finno-muted hover:text-finno-ink'}`}
              key={option.value}
              onClick={() => setAppliesTo(option.value)}
              type="button"
            >
              {option.label}
            </button>
          ))}
        </div>

        <label className="block text-xs text-finno-muted">
          Nome
          <input
            aria-describedby={errors.label ? 'category-label-error' : undefined}
            aria-invalid={Boolean(errors.label)}
            className="field mt-1"
            maxLength={50}
            name="categoryLabel"
            onChange={event => setLabel(event.target.value)}
            placeholder={appliesTo === 'SAIDA' ? 'Ex.: Pets' : 'Ex.: Freelance'}
            value={label}
          />
        </label>
        {errorText('label')}

        <label className="block text-xs text-finno-muted">
          Descrição
          <input
            aria-describedby={errors.description ? 'category-description-error' : undefined}
            aria-invalid={Boolean(errors.description)}
            className="field mt-1"
            maxLength={200}
            name="categoryDescription"
            onChange={event => setDescription(event.target.value)}
            placeholder={appliesTo === 'SAIDA' ? 'Ex.: Ração, veterinário e banho' : 'Ex.: Trabalhos avulsos'}
            value={description}
          />
        </label>
        {errorText('description')}

        {submitError && <p className="text-xs text-finno-red" role="alert">{submitError}</p>}
        <div className="mt-auto flex gap-2 pt-2">
          <button className="h-11 flex-1 rounded-lg border border-finno-line text-finno-ink hover:bg-finno-raised" onClick={onCancel} type="button">
            Cancelar
          </button>
          <button
            className="h-11 flex-[2] rounded-lg bg-finno-green font-bold text-finno-green-ink hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
            disabled={submitting}
            type="submit"
          >
            {submitting ? 'Criando...' : 'Criar categoria'}
          </button>
        </div>
      </form>
  );
}
