import { useAuth } from '../features/auth/context/AuthContext';
import LoginPage from '../features/auth/pages/LoginPage';
import Workspace from '../features/workspace/Workspace';

type HomePageProps = {
  /** Data e hora local de agora ("YYYY-MM-DDTHH:mm"); injetável para testes. */
  now?: string;
  /** Fuso IANA de quem usa; por padrão, o do navegador. */
  timeZone?: string;
};

export default function HomePage({ now, timeZone }: HomePageProps) {
  const { status } = useAuth();

  if (status === 'checking') {
    return (
      <main className="grid min-h-screen place-items-center bg-finno-bg text-finno-muted">
        <p role="status">Verificando sua autenticação...</p>
      </main>
    );
  }

  return status === 'authenticated' ? <Workspace now={now} timeZone={timeZone} /> : <LoginPage />;
}
