import { useState, type FormEvent } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { ApiError } from '../../../shared/api/ApiError';
import { registerAccount } from '../api/authApi';
import { useAuth } from '../context/AuthContext';

type FormMode = 'login' | 'register';
type Feedback = { type: 'error' | 'success'; message: string } | null;

export default function LoginForm() {
  const { login } = useAuth();
  const [mode, setMode] = useState<FormMode>('login');
  const [showPassword, setShowPassword] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const isRegistering = mode === 'register';

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const email = String(data.get('email') ?? '');
    const password = String(data.get('password') ?? '');
    const passwordInput = form.elements.namedItem('password');
    const clearPassword = () => {
      if (passwordInput instanceof HTMLInputElement) {
        passwordInput.value = '';
      }
    };

    setFeedback(null);
    setIsSubmitting(true);
    try {
      if (isRegistering) {
        await registerAccount({ name: String(data.get('name') ?? ''), email, password });
        clearPassword();
        setMode('login');
        setShowPassword(false);
        setFeedback({ type: 'success', message: 'Cadastro concluído. Entre com seu e-mail e senha.' });
        return;
      }
      await login(email, password);
      clearPassword();
    } catch (error) {
      setFeedback({
        type: 'error',
        message: error instanceof ApiError
          ? error.message
          : 'Não foi possível conectar à API. Verifique sua conexão e tente novamente.',
      });
    } finally {
      setIsSubmitting(false);
    }
  }

  function switchMode() {
    setMode(isRegistering ? 'login' : 'register');
    setFeedback(null);
  }

  return (
    <section className="panel p-6 sm:p-8">
      <h2 className="text-xl font-semibold">{isRegistering ? 'Crie sua conta' : 'Acesse sua conta'}</h2>
      <p className="mt-1 text-sm text-finno-muted">
        {isRegistering ? 'Leva menos de um minuto.' : 'Entre para ver suas finanças.'}
      </p>

      <form aria-busy={isSubmitting} className="mt-6 flex flex-col gap-4" onSubmit={handleSubmit}>
        {isRegistering && (
          <label className="block text-sm text-finno-muted">
            Seu nome
            <input autoComplete="name" className="field mt-1.5" maxLength={100} name="name" placeholder="Como podemos te chamar?" required />
          </label>
        )}

        <label className="block text-sm text-finno-muted">
          E-mail
          <input autoComplete="email" className="field mt-1.5" maxLength={120} name="email" placeholder="voce@exemplo.com" required type="email" />
        </label>

        <label className="block text-sm text-finno-muted">
          Senha
          <span className="relative mt-1.5 block">
            <input
              autoComplete={isRegistering ? 'new-password' : 'current-password'}
              className="field pr-12"
              maxLength={isRegistering ? 72 : undefined}
              minLength={isRegistering ? 8 : undefined}
              name="password"
              placeholder="Sua senha"
              required
              type={showPassword ? 'text' : 'password'}
            />
            <button
              aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
              aria-pressed={showPassword}
              className="absolute inset-y-0 right-0 grid w-11 place-items-center text-finno-muted hover:text-finno-ink"
              onClick={() => setShowPassword(current => !current)}
              type="button"
            >
              {showPassword ? <EyeOff aria-hidden="true" size={18} /> : <Eye aria-hidden="true" size={18} />}
            </button>
          </span>
        </label>

        <button
          className="mt-2 h-11 rounded-lg bg-finno-green font-bold text-finno-green-ink hover:brightness-110 disabled:opacity-60"
          disabled={isSubmitting}
          type="submit"
        >
          {isSubmitting ? (isRegistering ? 'Criando conta...' : 'Entrando...') : isRegistering ? 'Criar minha conta' : 'Entrar'}
        </button>
      </form>

      <p
        aria-live="polite"
        className={`mt-4 min-h-5 text-center text-sm ${feedback?.type === 'success' ? 'text-finno-green' : 'text-finno-red'}`}
        role={feedback ? (feedback.type === 'error' ? 'alert' : 'status') : undefined}
      >
        {feedback?.message}
      </p>

      <p className="mt-4 border-t border-finno-line pt-5 text-center text-sm text-finno-muted">
        {isRegistering ? 'Já tem uma conta?' : 'Ainda não tem conta?'}{' '}
        <button
          className="font-semibold text-finno-green underline underline-offset-4 hover:brightness-125"
          disabled={isSubmitting}
          onClick={switchMode}
          type="button"
        >
          {isRegistering ? 'Entrar' : 'Criar conta'}
        </button>
      </p>
    </section>
  );
}
