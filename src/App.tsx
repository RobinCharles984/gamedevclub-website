import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthContext';
import { NotificationProvider } from './contexts/NotificationContext';
import { Layout } from './components/layout/Layout';
import { GeneralPage } from './pages/GeneralPage';
import { PublishPage } from './pages/PublishPage';
import { RecreationPage } from './pages/RecreationPage';
import { AdminPage } from './pages/AdminPage';
import { JoinPage } from './pages/JoinPage';

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <NotificationProvider>
          <Routes>
            <Route element={<Layout />}>
              <Route path="/" element={<GeneralPage />} />
              <Route path="/publicacoes" element={<PublishPage />} />
              <Route path="/recreacao" element={<RecreationPage />} />
              <Route path="/admin" element={<AdminPage />} />
              <Route path="/entrar" element={<JoinPage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
        </NotificationProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;