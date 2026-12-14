import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from '@/hooks/useAuth';
import { ToastProvider, Spinner } from '@/components/ui';
import Layout from '@/components/Layout';
import Login from '@/pages/Login';
import Setup from '@/pages/Setup';
import { isConfigured } from '@/lib/supabase';
import { Mark } from '@/components/Logo';

const Dashboard = lazy(() => import('@/pages/Dashboard'));
const Clients = lazy(() => import('@/pages/Clients'));
const ClientDetail = lazy(() => import('@/pages/ClientDetail'));
const Agenda = lazy(() => import('@/pages/Agenda'));
const Production = lazy(() => import('@/pages/Production'));
const Routine = lazy(() => import('@/pages/Routine'));
const Reminders = lazy(() => import('@/pages/Reminders'));
const Finance = lazy(() => import('@/pages/Finance'));
const Reports = lazy(() => import('@/pages/Reports'));
const Settings = lazy(() => import('@/pages/Settings'));
const Packages = lazy(() => import('@/pages/Packages'));
const Notifications = lazy(() => import('@/pages/Notifications'));
const NotificationTarget = lazy(() => import('@/pages/NotificationTarget'));

function Splash() {
  return <div className="fixed inset-0 grid place-items-center bg-graphite"><Mark className="h-16 w-16 animate-pulse" /></div>;
}

function Guarded() {
  const { session, loading } = useAuth();
  if (loading) return <Splash />;
  if (!session) return <Navigate to="/login" replace />;
  return <Layout />;
}

function AppRoutes() {
  const { session, loading } = useAuth();
  if (!isConfigured) return <Setup />;
  return (
    <Suspense fallback={<Spinner className="py-24" />}>
      <Routes>
        <Route path="/login" element={loading ? <Splash /> : session ? <Navigate to="/" replace /> : <Login />} />
        <Route element={<Guarded />}>
          <Route index element={<Dashboard />} />
          <Route path="clientes" element={<Clients />} />
          <Route path="clientes/:id" element={<ClientDetail />} />
          <Route path="agenda" element={<Agenda />} />
          <Route path="producao" element={<Production />} />
          <Route path="rotina" element={<Routine />} />
          <Route path="lembretes" element={<Reminders />} />
          <Route path="financeiro" element={<Finance />} />
          <Route path="relatorios" element={<Reports />} />
          <Route path="configuracoes" element={<Settings />} />
          <Route path="pacotes" element={<Packages />} />
          <Route path="notificacoes" element={<Notifications />} />
          <Route path="notificacao/:id" element={<NotificationTarget />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </ToastProvider>
  );
}
