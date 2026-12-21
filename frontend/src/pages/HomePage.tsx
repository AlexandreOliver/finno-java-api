import DashboardCarousel from '../features/auth/components/public/DashboardCarousel';
import HomeContent from '../features/auth/components/public/HomeContent';
import HomeFooter from '../features/auth/components/public/HomeFooter';
import HomeHeader from '../features/auth/components/public/HomeHeader';
import AccountsWorkspace from '../features/workspace/AccountsWorkspace';
import { useAuth } from '../features/auth/context/AuthContext';

export default function HomePage() {
  const { status } = useAuth();

  if (status === 'checking') {
    return (
      <main className="grid min-h-screen place-items-center bg-finno-canvas text-finno-muted">
        <p role="status">Verificando sua autenticação...</p>
      </main>
    );
  }

  if (status === 'authenticated') {
    return <AccountsWorkspace />;
  }

  return (
    <div className="min-h-screen overflow-hidden bg-finno-canvas text-finno-ink">
      <HomeHeader />

      <main>
        <HomeContent />
        <DashboardCarousel />
      </main>

      <HomeFooter />
    </div>
  );
}