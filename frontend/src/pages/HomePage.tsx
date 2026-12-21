import { useAuth } from '../features/auth/context/AuthContext';
import LoginPage from '../features/auth/pages/LoginPage';
import Workspace from '../features/workspace/Workspace';

type HomePageProps = {
  /** Data de hoje (YYYY-MM-DD); injetável para testes. */
  today?: string;
};

export default function HomePage({ today }: HomePageProps) {
  const { status } = useAuth();

  if (status === 'checking') {
    return (
      <main className="grid min-h-screen place-items-center bg-finno-bg text-finno-muted">
        <p role="status">Verificando sua autenticação...</p>
      </main>
    );
  }

  return status === 'authenticated' ? <Workspace today={today} /> : <LoginPage />;
}
