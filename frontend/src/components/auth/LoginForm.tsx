import { useState, type FormEvent } from 'react';
import { Eye, EyeOff } from 'lucide-react';

type FormMode = 'login' | 'register';

type LoginFormProps = {
  /** Chamado ao enviar. Enquanto a API não está conectada, abre o modo demonstração. */
  onEnter: () => void;
};

export default function LoginForm({ onEnter }: LoginFormProps) {
  const [mode, setMode] = useState<FormMode>('login');
  const [showPassword, setShowPassword] = useState(false);
  const isRegistering = mode === 'register';

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onEnter();
  }

  return (
    <section className="panel p-6 sm:p-8">
      <h2 className="text-xl font-semibold">{isRegistering ? 'Crie sua conta' : 'Acesse sua conta'}</h2>
      <p className="mt-1 text-sm text-finno-muted">
        {isRegistering ? 'Leva menos de um minuto.' : 'Entre para ver suas finanças.'}
      </p>

      <form className="mt-6 flex flex-col gap-4" onSubmit={handleSubmit}>
        {isRegistering && (
          <label className="block text-sm text-finno-muted">
            Seu nome
            <input autoComplete="name" className="field mt-1.5" name="name" placeholder="Como podemos te chamar?" required />
          </label>
        )}

        <label className="block text-sm text-finno-muted">
          E-mail
          <input autoComplete="email" className="field mt-1.5" name="email" placeholder="voce@exemplo.com" required type="email" />
        </label>

        <label className="block text-sm text-finno-muted">
          Senha
          <span className="relative mt-1.5 block">
            <input
              autoComplete={isRegistering ? 'new-password' : 'current-password'}
              className="field pr-12"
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

        <button className="mt-2 h-11 rounded-lg bg-finno-green font-bold text-finno-green-ink hover:brightness-110" type="submit">
          {isRegistering ? 'Criar minha conta' : 'Entrar'}
        </button>
      </form>

      <p className="mt-4 rounded-lg border border-finno-line bg-finno-field p-3 text-xs leading-5 text-finno-muted">
        Modo demonstração: a conexão com a API ainda não foi feita. Ao enviar, o app abre com dados de exemplo.
      </p>

      <p className="mt-5 border-t border-finno-line pt-5 text-center text-sm text-finno-muted">
        {isRegistering ? 'Já tem uma conta?' : 'Ainda não tem conta?'}{' '}
        <button
          className="font-semibold text-finno-green underline underline-offset-4 hover:brightness-125"
          onClick={() => setMode(isRegistering ? 'login' : 'register')}
          type="button"
        >
          {isRegistering ? 'Entrar' : 'Criar conta'}
        </button>
      </p>
    </section>
  );
}
