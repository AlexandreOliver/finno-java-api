import HomePage from './pages/HomePage';
import { AuthProvider } from './features/auth/context/AuthContext';

export default function App() {
  return (
    <AuthProvider>
      <HomePage />
    </AuthProvider>
  );
}