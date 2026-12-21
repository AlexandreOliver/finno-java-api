import { useState, type FormEvent } from 'react';
import { Eye, EyeOff, KeyRound, UserRound } from 'lucide-react';
import { ApiError } from '../../../../shared/api/ApiError';
import { registerAccount } from '../../api/authApi';
import { useAuth } from '../../context/AuthContext';

type FormMode = 'login' | 'register';
type FeedbackType = 'error' | 'success';

export default function HomeLoginForm() {
  const { login } = useAuth();
  const [mode, setMode] = useState<FormMode>('login');
  const [showPassword, setShowPassword] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [feedbackType, setFeedbackType] = useState<FeedbackType>('error');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const isRegistering = mode === 'register';

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const form = event.currentTarget;
    const formData = new FormData(form);
    setFeedback('');
    setIsSubmitting(true);

    try {
      const passwordInput = form.elements.namedItem('password');
      const email = String(formData.get('email') ?? '');
      const password = String(formData.get('password') ?? '');

      if (isRegistering) {
        await registerAccount({
          name: String(formData.get('name') ?? ''),
          email,
          password,
        });

        if (passwordInput instanceof HTMLInputElement) {
          passwordInput.value = '';
        }
        setMode('login');
        setShowPassword(false);
        setFeedbackType('success');
        setFeedback('Cadastro concluído. Entre com seu e-mail e senha.');
        return;
      }

      await login(email, password);
      if (passwordInput instanceof HTMLInputElement) {
        passwordInput.value = '';
      }
    } catch (error) {
      setFeedbackType('error');
      setFeedback(
        error instanceof ApiError
          ? error.message
          : 'Não foi possível conectar à API. Verifique sua conexão e tente novamente.',
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  function switchMode(nextMode: FormMode) {
    setMode(nextMode);
    setFeedback('');
    setFeedbackType('error');
  }

  return (
    <section className="rounded-lg border border-finno-border bg-finno-surface p-6 shadow-[0_20px_60px_-36px_rgba(12,63,49,0.35)] sm:p-8">
      <div className="mb-7 flex items-start gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-finno-green-soft text-finno-green">
          {isRegistering ? <UserRound aria-hidden="true" size={21} /> : <KeyRound aria-hidden="true" size={21} />}
        </span>
        <div>
          <h2 className="font-display text-2xl text-finno-green-deep">
            {isRegistering ? 'Crie sua conta' : 'Acesse sua conta'}
          </h2>
          <p className="mt-1 text-sm leading-6 text-finno-muted">
            {isRegistering
              ? 'Seu espaço para organizar as finanças começa aqui.'
              : 'Entre para continuar cuidando das suas finanças.'}
          </p>
        </div>
      </div>

      <form aria-busy={isSubmitting} className="flex flex-col" onSubmit={handleSubmit}>
        <div
          aria-hidden={!isRegistering}
          className={`grid overflow-hidden transition-[grid-template-rows] duration-300 ease-out motion-reduce:transition-none ${
            isRegistering ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
          }`}
        >
          <div className="min-h-0 overflow-hidden">
            <label className={`block text-sm font-semibold text-finno-ink transition-opacity duration-200 motion-reduce:transition-none ${isRegistering ? 'opacity-100' : 'opacity-0'}`}>
            Seu nome
            <input
              autoComplete="name"
              className="mt-2 h-12 w-full rounded-md border border-finno-border bg-finno-canvas px-3.5 text-base font-normal text-finno-ink placeholder:text-finno-muted/70 focus:border-finno-green focus:bg-white focus:outline-none"
              disabled={!isRegistering}
              name="name"
              maxLength={100}
              placeholder="Como podemos te chamar?"
              required={isRegistering}
            />
            </label>
          </div>
        </div>

        <label className={`block text-sm font-semibold text-finno-ink transition-[margin] duration-300 ease-out motion-reduce:transition-none ${isRegistering ? 'mt-4' : 'mt-0'}`}>
          E-mail
          <input
            autoComplete="email"
            className="mt-2 h-12 w-full rounded-md border border-finno-border bg-finno-canvas px-3.5 text-base font-normal text-finno-ink placeholder:text-finno-muted/70 focus:border-finno-green focus:bg-white focus:outline-none"
            name="email"
            maxLength={120}
            placeholder="voce@exemplo.com"
            required
            type="email"
          />
        </label>

        <label className="mt-4 block text-sm font-semibold text-finno-ink">
          Senha
          <span className="relative mt-2 block">
            <input
              autoComplete={isRegistering ? 'new-password' : 'current-password'}
              className="h-12 w-full rounded-md border border-finno-border bg-finno-canvas px-3.5 pr-12 text-base font-normal text-finno-ink placeholder:text-finno-muted/70 focus:border-finno-green focus:bg-white focus:outline-none"
              name="password"
              maxLength={isRegistering ? 72 : undefined}
              minLength={isRegistering ? 8 : undefined}
              placeholder="Sua senha"
              required
              type={showPassword ? 'text' : 'password'}
            />
            <button
              aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
              aria-pressed={showPassword}
              className="absolute inset-y-0 right-0 grid w-12 place-items-center text-finno-muted transition-colors hover:text-finno-green"
              onClick={() => setShowPassword(current => !current)}
              type="button"
            >
              {showPassword ? <EyeOff aria-hidden="true" size={19} /> : <Eye aria-hidden="true" size={19} />}
            </button>
          </span>
        </label>

        <button
          className="mt-6 inline-flex h-12 w-full items-center justify-center gap-2 rounded-md bg-finno-green px-5 text-sm font-bold text-white transition-colors hover:bg-finno-green-deep active:translate-y-px"
          disabled={isSubmitting}
          type="submit"
        >
          {isSubmitting ? (isRegistering ? 'Criando conta...' : 'Entrando...') : isRegistering ? 'Criar minha conta' : 'Entrar'}
        </button>
      </form>

      <p
        className={`mt-5 min-h-5 text-center text-sm ${feedbackType === 'success' ? 'text-finno-positive' : 'text-finno-muted'}`}
        aria-live="polite"
        role={feedback ? (feedbackType === 'error' ? 'alert' : 'status') : undefined}
      >
        {feedback}
      </p>

      <div className="mt-4 border-t border-finno-border pt-5 text-center text-sm text-finno-muted">
        {isRegistering ? 'Já tem uma conta?' : 'Ainda não tem conta?'}{' '}
        <button
          className="font-bold text-finno-green underline decoration-finno-yellow decoration-2 underline-offset-4 hover:text-finno-green-deep"
          disabled={isSubmitting}
          onClick={() => switchMode(isRegistering ? 'login' : 'register')}
          type="button"
        >
          {isRegistering ? 'Entrar' : 'Criar conta'}
        </button>
      </div>
    </section>
  );
}