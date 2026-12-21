import { AuthProvider } from './features/auth/context/AuthContext';
import HomePage from './pages/HomePage';

type AppProps = {
  /** Data e hora local de agora ("YYYY-MM-DDTHH:mm"); injetável para testes. */
  now?: string;
  /** Fuso IANA de quem usa; por padrão, o do navegador. */
  timeZone?: string;
};

export default function App({ now, timeZone }: AppProps) {
  return (
    <AuthProvider>
      <HomePage now={now} timeZone={timeZone} />
    </AuthProvider>
  );
}
