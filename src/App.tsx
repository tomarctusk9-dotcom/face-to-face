import { HashRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import AuthPage from '@/pages/AuthPage';
import FeedPage from '@/pages/FeedPage';
import ProfilePage from '@/pages/ProfilePage';
import FriendsPage from '@/pages/FriendsPage';
import AdminPage from '@/pages/AdminPage';
import TermsPage from '@/pages/TermsPage';
import PrivacyPage from '@/pages/PrivacyPage';
import OrdersPage from '@/pages/OrdersPage';
import NotificationsPage from '@/pages/NotificationsPage';
import ComingSoonPage from '@/pages/ComingSoonPage';
import VideosPage from '@/pages/VideosPage';
import AdsPage from '@/pages/AdsPage';
import DonationsPage from '@/pages/DonationsPage';
import SeriesPage from '@/pages/SeriesPage';
import TopNav from '@/components/TopNav';
import CommerceColumn from '@/components/CommerceColumn';
import { Loader2 } from 'lucide-react';

function MarketplacePage() {
  return (
    <div className="min-h-screen bg-[#f0f2f5]">
      <TopNav />
      <div className="max-w-[1280px] mx-auto p-4">
        <CommerceColumn />
      </div>
    </div>
  );
}

function AppRoutes() {
  const { isAuthenticated, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-[#f0f2f5] flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-[#1877f2]" />
      </div>
    );
  }

  if (!isAuthenticated) return <AuthPage />;

  return (
    <Routes>
      <Route path="/" element={<FeedPage />} />
      <Route path="/amigos" element={<FriendsPage />} />
      <Route path="/admin" element={<AdminPage />} />
      <Route path="/terminos" element={<TermsPage />} />
      <Route path="/privacidad" element={<PrivacyPage />} />
      <Route path="/perfil/:id" element={<ProfilePage />} />
      <Route path="/pedidos" element={<OrdersPage />} />
      <Route path="/notificaciones" element={<NotificationsPage />} />
      <Route path="/videos" element={<VideosPage />} />
      <Route path="/anuncios" element={<AdsPage />} />
      <Route path="/donaciones" element={<DonationsPage />} />
      <Route path="/series" element={<SeriesPage />} />
      <Route path="/marketplace" element={<MarketplacePage />} />
      <Route path="/eventos" element={<ComingSoonPage title="Eventos" description="Esta sección estará disponible próximamente. Aquí podrás ver y crear eventos para compartir con tus amigos." />} />
      <Route path="/paginas" element={<ComingSoonPage title="Páginas" description="Esta sección estará disponible próximamente. Aquí podrás crear y seguir páginas de intereses, marcas o causas." />} />
      <Route path="/guardado" element={<ComingSoonPage title="Guardado" description="Esta sección estará disponible próximamente. Aquí podrás guardar publicaciones para verlas más tarde." />} />
      <Route path="/recuerdos" element={<ComingSoonPage title="Recuerdos" description="Esta sección estará disponible próximamente. Aquí podrás volver a ver tus publicaciones de años anteriores." />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <HashRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </HashRouter>
  );
}
