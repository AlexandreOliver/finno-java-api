import { AuthProvider } from './features/auth/context/AuthContext';
import HomePage from './pages/HomePage';

type AppProps = {
  /** Data de hoje (YYYY-MM-DD); injetável para testes. */
  today?: string;
};

export default function App({ today }: AppProps) {
  return (
    <AuthProvider>
      <HomePage today={today} />
    </AuthProvider>
  );
}
