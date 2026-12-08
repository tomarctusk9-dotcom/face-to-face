import { useState, useEffect, useCallback } from 'react';
import { profiles as profilesApi, reports as reportsApi, posts as postsApi, merchant as merchantApi, admin as adminApi, ads as adsApi, donations as donationsApi, series as seriesApi } from '@/lib/api';
import type { ReportWithRelations, Profile, PostWithRelations, MerchantAccount, Ad, Donation, Series, RecoveryRequest } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { useNavigate } from 'react-router-dom';
import { getAvatarUrl, timeAgo, formatPrice } from '@/lib/utils';
import TopNav from '@/components/TopNav';
import VerifiedBadge from '@/components/VerifiedBadge';
import { Shield, Trash2, Check, X, Loader2, Flag, Eye, ShieldCheck, Store, Users, Ban, Clock3, Megaphone, HeartHandshake, Clapperboard, Play, FileText } from 'lucide-react';

const REPORT_REASONS: Record<string, string> = {
  spam: 'Spam o contenido engañoso',
  acoso: 'Acoso o bullying',
  contenido_inapropiado: 'Contenido inapropiado',
  estafa: 'Estafa o fraude',
  otro: 'Otro',
};

export default function AdminPage() {
  const { user, profile, isDemo } = useAuth();
  const navigate = useNavigate();
  const [reports, setReports] = useState<ReportWithRelations[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'pending' | 'reviewed' | 'all'>('pending');
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [isCheckingAdmin, setIsCheckingAdmin] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [activeSection, setActiveSection] = useState<'reports' | 'merchants' | 'users' | 'ads' | 'donations' | 'series' | 'recovery'>('reports');
  const [merchantApps, setMerchantApps] = useState<(MerchantAccount & { user: { id: string; display_name: string; avatar_url: string; phone: string } })[]>([]);
  const [merchantLoading, setMerchantLoading] = useState(false);
  const [merchantAction, setMerchantAction] = useState<string | null>(null);
  const [users, setUsers] = useState<Profile[]>([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [userSearch, setUserSearch] = useState('');
  const [userAction, setUserAction] = useState<string | null>(null);
  const [ads, setAds] = useState<Ad[]>([]);
  const [adsLoading, setAdsLoading] = useState(false);
  const [adsFilter, setAdsFilter] = useState<'pending' | 'approved' | 'rejected' | 'all'>('pending');
  const [adAction, setAdAction] = useState<string | null>(null);
  const [donationsList, setDonationsList] = useState<Donation[]>([]);
  const [donationsLoading, setDonationsLoading] = useState(false);
  const [seriesList, setSeriesList] = useState<Series[]>([]);
  const [seriesLoading, setSeriesLoading] = useState(false);
  const [seriesAction, setSeriesAction] = useState<string | null>(null);
  const [recoveryList, setRecoveryList] = useState<RecoveryRequest[]>([]);
  const [recoveryLoading, setRecoveryLoading] = useState(false);
  const [recoveryFilter, setRecoveryFilter] = useState<'pending' | 'approved' | 'rejected' | 'all'>('pending');
  const [recoveryAction, setRecoveryAction] = useState<string | null>(null);

  useEffect(() => {
    const checkAdmin = async () => {
      if (isDemo) {
        setIsCheckingAdmin(false);
        return;
      }
      if (!user) {
        setIsCheckingAdmin(false);
        return;
      }
      const { data } = await profilesApi.get(user.id);
      setIsAdmin(data?.profile?.is_admin ?? false);
      setIsCheckingAdmin(false);
    };
    checkAdmin();
  }, [user, isDemo]);

  const fetchReports = useCallback(async () => {
    if (isDemo || !user) {
      setLoading(false);
      return;
    }

    const { data: reportsData, error } = await reportsApi.list(filter === 'all' ? undefined : filter);
    if (error || !reportsData) {
      setLoading(false);
      return;
    }

    setReports(reportsData.reports);
    setLoading(false);
  }, [filter, user, isDemo]);

  useEffect(() => {
    if (!isCheckingAdmin && isAdmin) {
      fetchReports();
    } else if (!isCheckingAdmin) {
      setLoading(false);
    }
  }, [fetchReports, isCheckingAdmin, isAdmin]);

  const fetchMerchantApps = useCallback(async () => {
    if (isDemo || !user) return;
    setMerchantLoading(true);
    const { data } = await merchantApi.applications('pending');
    if (data) setMerchantApps(data.applications);
    setMerchantLoading(false);
  }, [user, isDemo]);

  useEffect(() => {
    if (isAdmin && activeSection === 'merchants') {
      fetchMerchantApps();
    }
  }, [isAdmin, activeSection, fetchMerchantApps]);

  const fetchUsers = useCallback(async () => {
    if (isDemo || !user) return;
    setUsersLoading(true);
    const { data } = await adminApi.listUsers(userSearch || undefined);
    if (data) setUsers(data.users);
    setUsersLoading(false);
  }, [user, isDemo, userSearch]);

  useEffect(() => {
    if (isAdmin && activeSection === 'users') {
      const timer = setTimeout(fetchUsers, userSearch ? 250 : 0);
      return () => clearTimeout(timer);
    }
  }, [isAdmin, activeSection, fetchUsers, userSearch]);

  const handleSetStatus = async (userId: string, status: 'active' | 'suspended' | 'blocked') => {
    const reason = status !== 'active' ? prompt(status === 'blocked' ? 'Motivo del bloqueo:' : 'Motivo de la suspensión:') : undefined;
    if (status !== 'active' && reason === null) return;
    setUserAction(userId + status);
    await adminApi.setUserStatus(userId, status, reason || undefined);
    await fetchUsers();
    setUserAction(null);
  };

  const handleReviewIdentity = async (userId: string, decision: 'verified' | 'rejected') => {
    setUserAction(userId + decision);
    await adminApi.reviewIdentity(userId, decision);
    await fetchUsers();
    setUserAction(null);
  };

  const fetchRecovery = useCallback(async () => {
    if (isDemo || !user) return;
    setRecoveryLoading(true);
    const { data } = await adminApi.listRecovery(recoveryFilter === 'all' ? undefined : recoveryFilter);
    if (data) setRecoveryList(data.requests);
    setRecoveryLoading(false);
  }, [user, isDemo, recoveryFilter]);

  useEffect(() => {
    if (isAdmin && activeSection === 'recovery') {
      fetchRecovery();
    }
  }, [isAdmin, activeSection, fetchRecovery]);

  const handleReviewRecovery = async (id: string, decision: 'approved' | 'rejected') => {
    let reason: string | undefined;
    if (decision === 'rejected') {
      reason = prompt('Motivo del rechazo:') ?? undefined;
      if (reason === undefined) return;
    }
    setRecoveryAction(id + decision);
    const { data } = await adminApi.reviewRecovery(id, decision, reason || undefined);
    await fetchRecovery();
    setRecoveryAction(null);
    if (decision === 'approved' && data?.temporary_password) {
      alert(`Solicitud aprobada. Entrega esta contraseña temporal a la persona para que recupere el acceso:\n\n${data.temporary_password}`);
    }
  };

  const fetchAds = useCallback(async () => {
    if (isDemo || !user) return;
    setAdsLoading(true);
    const { data } = await adsApi.adminList(adsFilter === 'all' ? undefined : adsFilter);
    if (data) setAds(data.ads);
    setAdsLoading(false);
  }, [user, isDemo, adsFilter]);

  useEffect(() => {
    if (isAdmin && activeSection === 'ads') {
      fetchAds();
    }
  }, [isAdmin, activeSection, fetchAds]);

  const handleReviewAd = async (adId: string, decision: 'approved' | 'rejected') => {
    let reason: string | undefined;
    if (decision === 'rejected') {
      reason = prompt('Motivo del rechazo (lo verá el anunciante):') ?? undefined;
      if (reason === undefined) return;
    }
    setAdAction(adId + decision);
    await adsApi.adminReview(adId, decision, reason || undefined);
    await fetchAds();
    setAdAction(null);
  };

  const fetchDonations = useCallback(async () => {
    if (isDemo || !user) return;
    setDonationsLoading(true);
    const { data } = await donationsApi.adminList();
    if (data) setDonationsList(data.donations);
    setDonationsLoading(false);
  }, [user, isDemo]);

  useEffect(() => {
    if (isAdmin && activeSection === 'donations') {
      fetchDonations();
    }
  }, [isAdmin, activeSection, fetchDonations]);

  const fetchSeries = useCallback(async () => {
    if (isDemo || !user) return;
    setSeriesLoading(true);
    const { data } = await seriesApi.adminList();
    if (data) setSeriesList(data.series);
    setSeriesLoading(false);
  }, [user, isDemo]);

  useEffect(() => {
    if (isAdmin && activeSection === 'series') {
      fetchSeries();
    }
  }, [isAdmin, activeSection, fetchSeries]);

  const handleReviewSeries = async (id: string, decision: 'approved' | 'rejected') => {
    let reason: string | undefined;
    if (decision === 'rejected') {
      reason = prompt('Motivo del rechazo (lo verá el publicador):') ?? undefined;
      if (reason === undefined) return;
    }
    setSeriesAction(id + decision);
    await seriesApi.adminReview(id, decision, reason || undefined);
    await fetchSeries();
    setSeriesAction(null);
  };

  const handleReviewEpisode = async (id: string, decision: 'approved' | 'rejected') => {
    let reason: string | undefined;
    if (decision === 'rejected') {
      reason = prompt('Motivo del rechazo (lo verá el publicador):') ?? undefined;
      if (reason === undefined) return;
    }
    setSeriesAction(id + decision);
    await seriesApi.adminReviewEpisode(id, decision, reason || undefined);
    await fetchSeries();
    setSeriesAction(null);
  };

  const handleReviewMerchant = async (appId: string, decision: 'approve' | 'reject' | 'suspend', reason?: string) => {
    setMerchantAction(appId + decision);
    await merchantApi.review(appId, decision, reason);
    setMerchantApps((prev) => prev.filter((a) => a.id !== appId));
    setMerchantAction(null);
  };

  const handleDeletePost = async (reportId: string, postId: string) => {
    setActionLoading(reportId);
    await postsApi.delete(postId);
    await reportsApi.update(reportId, 'reviewed');
    setReports((prev) => prev.filter((r) => r.id !== reportId));
    setActionLoading(null);
  };

  const handleDismissReport = async (reportId: string) => {
    setActionLoading(reportId);
    await reportsApi.update(reportId, 'dismissed');
    setReports((prev) => prev.filter((r) => r.id !== reportId));
    setActionLoading(null);
  };

  if (isCheckingAdmin) {
    return (
      <div className="min-h-screen bg-[#f0f2f5] flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-[#1877f2]" />
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="min-h-screen bg-[#f0f2f5]">
        <TopNav />
        <div className="max-w-[500px] mx-auto py-20 px-4 text-center">
          <Shield className="w-16 h-16 mx-auto text-[#dadde1] mb-4" />
          <h1 className="text-xl font-bold text-[#050505] mb-2">Acceso restringido</h1>
          <p className="text-[#65676b] text-sm">
            Solo los administradores pueden acceder al panel de moderación.
          </p>
          <button
            onClick={() => navigate('/')}
            className="mt-6 bg-[#1877f2] hover:bg-[#166fe5] text-white font-semibold text-sm px-5 py-2 rounded-lg transition-colors"
          >
            Volver al inicio
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f0f2f5]">
      <TopNav />
      <div className="max-w-[800px] mx-auto py-4 px-2 sm:px-4">
        {/* Header */}
        <div className="flex items-center gap-3 mb-6">
          <div className="w-12 h-12 bg-red-100 rounded-full flex items-center justify-center">
            <Shield className="w-6 h-6 text-red-600" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-[#050505]">Panel de administración</h1>
            <p className="text-sm text-[#65676b]">Revisa y modera el contenido reportado por la comunidad</p>
          </div>
        </div>

        {/* Section tabs */}
        <div className="flex items-center gap-2 mb-4">
          <button
            onClick={() => setActiveSection('reports')}
            className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors flex items-center gap-1.5 ${
              activeSection === 'reports' ? 'bg-[#1877f2] text-white' : 'bg-white text-[#65676b] hover:bg-[#f0f2f5]'
            }`}
          >
            <Flag className="w-4 h-4" />
            Reportes
          </button>
          <button
            onClick={() => setActiveSection('users')}
            className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors flex items-center gap-1.5 ${
              activeSection === 'users' ? 'bg-[#1877f2] text-white' : 'bg-white text-[#65676b] hover:bg-[#f0f2f5]'
            }`}
          >
            <Users className="w-4 h-4" />
            Usuarios
          </button>
          <button
            onClick={() => setActiveSection('recovery')}
            className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors flex items-center gap-1.5 ${
              activeSection === 'recovery' ? 'bg-[#1877f2] text-white' : 'bg-white text-[#65676b] hover:bg-[#f0f2f5]'
            }`}
          >
            <FileText className="w-4 h-4" />
            Recuperaciones
          </button>
          <button
            onClick={() => setActiveSection('ads')}
            className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors flex items-center gap-1.5 ${
              activeSection === 'ads' ? 'bg-[#1877f2] text-white' : 'bg-white text-[#65676b] hover:bg-[#f0f2f5]'
            }`}
          >
            <Megaphone className="w-4 h-4" />
            Anuncios
          </button>
          <button
            onClick={() => setActiveSection('series')}
            className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors flex items-center gap-1.5 ${
              activeSection === 'series' ? 'bg-[#1877f2] text-white' : 'bg-white text-[#65676b] hover:bg-[#f0f2f5]'
            }`}
          >
            <Clapperboard className="w-4 h-4" />
            Series
          </button>
          <button
            onClick={() => setActiveSection('donations')}
            className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors flex items-center gap-1.5 ${
              activeSection === 'donations' ? 'bg-[#1877f2] text-white' : 'bg-white text-[#65676b] hover:bg-[#f0f2f5]'
            }`}
          >
            <HeartHandshake className="w-4 h-4" />
            Donaciones
          </button>
          <button
            onClick={() => setActiveSection('merchants')}
            className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors flex items-center gap-1.5 ${
              activeSection === 'merchants' ? 'bg-[#1877f2] text-white' : 'bg-white text-[#65676b] hover:bg-[#f0f2f5]'
            }`}
          >
            <Store className="w-4 h-4" />
            Comerciantes
          </button>
        </div>

        {activeSection === 'users' ? (
          <div>
            <div className="flex items-center bg-white rounded-full px-4 py-2.5 mb-4 shadow-sm gap-2">
              <Users className="w-4 h-4 text-[#65676b] shrink-0" />
              <input
                type="text"
                placeholder="Buscar usuarios por nombre o celular"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                className="bg-transparent outline-none text-sm w-full text-[#050505] placeholder:text-[#65676b]"
              />
            </div>
            {usersLoading ? (
              <div className="flex items-center justify-center py-20">
                <Loader2 className="w-8 h-8 animate-spin text-[#1877f2]" />
              </div>
            ) : users.length === 0 ? (
              <div className="bg-white rounded-xl shadow-sm p-12 text-center">
                <Users className="w-12 h-12 mx-auto text-[#dadde1] mb-3" />
                <p className="text-[#65676b] text-base">No se encontraron usuarios.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {users.map((u) => {
                  const status = u.account_status || 'active';
                  const isSelf = u.id === user?.id;
                  return (
                    <div key={u.id} className="bg-white rounded-xl shadow-sm p-4">
                      <div className="flex items-start gap-3">
                        <img
                          src={getAvatarUrl(u.avatar_url, u.display_name)}
                          alt={u.display_name}
                          className="w-11 h-11 rounded-full object-cover flex-shrink-0"
                        />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="font-semibold text-sm text-[#050505]">{u.display_name}</p>
                            {u.is_admin && (
                              <span className="text-[10px] font-bold bg-red-100 text-red-700 px-2 py-0.5 rounded-full flex items-center gap-1">
                                <Shield className="w-3 h-3" />
                                ADMIN
                              </span>
                            )}
                            {status === 'suspended' && (
                              <span className="text-[10px] font-bold bg-yellow-100 text-yellow-700 px-2 py-0.5 rounded-full">SUSPENDIDO</span>
                            )}
                            {status === 'blocked' && (
                              <span className="text-[10px] font-bold bg-red-100 text-red-700 px-2 py-0.5 rounded-full">BLOQUEADO</span>
                            )}
                          </div>
                          <p className="text-xs text-[#65676b] truncate">Celular: {u.phone || 'Sin celular'} · Se unió {timeAgo(u.created_at)}</p>
                          {u.official_id_type && (
                            <p className="text-xs text-[#65676b] mt-0.5 truncate">
                              Identificación: {u.official_id_type} {u.official_id_number}
                            </p>
                          )}
                          {u.identity_verified && (
                            <span className={`inline-block mt-1 text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              u.identity_verified === 'verified'
                                ? 'bg-green-100 text-green-700'
                                : u.identity_verified === 'rejected'
                                  ? 'bg-red-100 text-red-700'
                                  : 'bg-yellow-100 text-yellow-700'
                            }`}>
                              {u.identity_verified === 'verified' ? 'Identidad verificada' : u.identity_verified === 'rejected' ? 'Identidad rechazada' : 'Identidad pendiente de verificación'}
                            </span>
                          )}
                          {u.status_reason && status !== 'active' && (
                            <p className="text-xs text-[#65676b] mt-1 italic">Motivo: {u.status_reason}</p>
                          )}
                        </div>
                      </div>
                      {!isSelf && !u.is_admin && (
                        <div className="flex items-center gap-2 mt-3 pt-3 border-t border-[#f0f2f5]">
                          {u.identity_verified !== 'verified' && (
                            <button
                              onClick={() => handleReviewIdentity(u.id, 'verified')}
                              disabled={userAction === u.id + 'verified'}
                              className="flex-1 bg-green-600 hover:bg-green-700 text-white font-semibold text-sm py-2 rounded-lg flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
                            >
                              {userAction === u.id + 'verified' ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                              Verificar identidad
                            </button>
                          )}
                          {u.identity_verified !== 'rejected' && (
                            <button
                              onClick={() => handleReviewIdentity(u.id, 'rejected')}
                              disabled={userAction === u.id + 'rejected'}
                              className="flex-1 bg-orange-500 hover:bg-orange-600 text-white font-semibold text-sm py-2 rounded-lg flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
                            >
                              {userAction === u.id + 'rejected' ? <Loader2 className="w-4 h-4 animate-spin" /> : <X className="w-4 h-4" />}
                              Rechazar identidad
                            </button>
                          )}
                        </div>
                      )}
                      {!isSelf && !u.is_admin && (
                        <div className="flex items-center gap-2 mt-3 pt-3 border-t border-[#f0f2f5]">
                          {status === 'active' ? (
                            <>
                              <button
                                onClick={() => handleSetStatus(u.id, 'suspended')}
                                disabled={userAction === u.id + 'suspended'}
                                className="flex-1 bg-yellow-50 hover:bg-yellow-100 text-yellow-700 border border-yellow-200 font-semibold text-sm py-2 rounded-lg flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
                              >
                                {userAction === u.id + 'suspended' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Clock3 className="w-4 h-4" />}
                                Suspender
                              </button>
                              <button
                                onClick={() => handleSetStatus(u.id, 'blocked')}
                                disabled={userAction === u.id + 'blocked'}
                                className="flex-1 bg-red-500 hover:bg-red-600 text-white font-semibold text-sm py-2 rounded-lg flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
                              >
                                {userAction === u.id + 'blocked' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Ban className="w-4 h-4" />}
                                Bloquear
                              </button>
                            </>
                          ) : (
                            <button
                              onClick={() => handleSetStatus(u.id, 'active')}
                              disabled={userAction === u.id + 'active'}
                              className="flex-1 bg-green-600 hover:bg-green-700 text-white font-semibold text-sm py-2 rounded-lg flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
                            >
                              {userAction === u.id + 'active' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                              Reactivar cuenta
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : activeSection === 'recovery' ? (
          <div>
            <div className="flex items-center gap-2 mb-4">
              {([
                { value: 'pending', label: 'Pendientes' },
                { value: 'approved', label: 'Aprobadas' },
                { value: 'rejected', label: 'Rechazadas' },
                { value: 'all', label: 'Todas' },
              ] as const).map((tab) => (
                <button
                  key={tab.value}
                  onClick={() => setRecoveryFilter(tab.value)}
                  className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
                    recoveryFilter === tab.value
                      ? 'bg-[#1877f2] text-white'
                      : 'bg-white text-[#65676b] hover:bg-[#f0f2f5]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            {recoveryLoading ? (
              <div className="flex items-center justify-center py-20">
                <Loader2 className="w-8 h-8 animate-spin text-[#1877f2]" />
              </div>
            ) : recoveryList.length === 0 ? (
              <div className="bg-white rounded-xl shadow-sm p-12 text-center">
                <FileText className="w-12 h-12 mx-auto text-[#dadde1] mb-3" />
                <p className="text-[#65676b] text-base">No hay solicitudes de recuperación en esta categoría.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {recoveryList.map((req) => (
                  <div key={req.id} className="bg-white rounded-xl shadow-sm p-4">
                    <div className="flex items-center gap-2 flex-wrap mb-2">
                      <span className={`text-xs font-bold px-2.5 py-1 rounded-full ${
                        req.status === 'pending'
                          ? 'bg-yellow-100 text-yellow-700'
                          : req.status === 'approved'
                            ? 'bg-green-100 text-green-700'
                            : 'bg-red-100 text-red-700'
                      }`}>
                        {req.status === 'pending' ? 'Pendiente' : req.status === 'approved' ? 'Aprobada' : 'Rechazada'}
                      </span>
                      <span className="text-xs text-[#65676b]">{timeAgo(req.created_at)}</span>
                    </div>
                    <p className="font-semibold text-sm text-[#050505]">{req.user?.display_name || 'Usuario'}</p>
                    <p className="text-xs text-[#65676b] mt-0.5">Celular: {req.phone}</p>
                    {req.document_photo && (
                      <img src={req.document_photo} alt="Documento oficial enviado" className="mt-2 w-full max-h-56 object-cover rounded-lg border border-[#f0f2f5]" />
                    )}
                    {req.status === 'pending' && (
                      <div className="flex items-center gap-2 mt-3 pt-3 border-t border-[#f0f2f5]">
                        <button
                          onClick={() => handleReviewRecovery(req.id, 'approved')}
                          disabled={recoveryAction === req.id + 'approved'}
                          className="flex-1 bg-green-600 hover:bg-green-700 text-white font-semibold text-sm py-2 rounded-lg flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
                        >
                          {recoveryAction === req.id + 'approved' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                          Aprobar y restablecer acceso
                        </button>
                        <button
                          onClick={() => handleReviewRecovery(req.id, 'rejected')}
                          disabled={recoveryAction === req.id + 'rejected'}
                          className="flex-1 bg-red-500 hover:bg-red-600 text-white font-semibold text-sm py-2 rounded-lg flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
                        >
                          {recoveryAction === req.id + 'rejected' ? <Loader2 className="w-4 h-4 animate-spin" /> : <X className="w-4 h-4" />}
                          Rechazar
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : activeSection === 'ads' ? (
          <div>
            <div className="flex items-center gap-2 mb-4">
              {([
                { value: 'pending', label: 'Pendientes' },
                { value: 'approved', label: 'Aprobados' },
                { value: 'rejected', label: 'Rechazados' },
                { value: 'all', label: 'Todos' },
              ] as const).map((tab) => (
                <button
                  key={tab.value}
                  onClick={() => setAdsFilter(tab.value)}
                  className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
                    adsFilter === tab.value
                      ? 'bg-[#1877f2] text-white'
                      : 'bg-white text-[#65676b] hover:bg-[#f0f2f5]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            {adsLoading ? (
              <div className="flex items-center justify-center py-20">
                <Loader2 className="w-8 h-8 animate-spin text-[#1877f2]" />
              </div>
            ) : ads.length === 0 ? (
              <div className="bg-white rounded-xl shadow-sm p-12 text-center">
                <Megaphone className="w-12 h-12 mx-auto text-[#dadde1] mb-3" />
                <p className="text-[#65676b] text-base">No hay anuncios en esta categoría.</p>
              </div>
            ) : (
              <div className="space-y-4">
                {ads.map((ad) => (
                  <div key={ad.id} className="bg-white rounded-xl shadow-sm overflow-hidden">
                    <div className="p-4 border-b border-[#f0f2f5] flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={`text-xs font-bold px-2.5 py-1 rounded-full ${
                          ad.status === 'pending'
                            ? 'bg-yellow-100 text-yellow-700'
                            : ad.status === 'approved'
                              ? 'bg-green-100 text-green-700'
                              : 'bg-red-100 text-red-700'
                        }`}>
                          {ad.status === 'pending' ? 'Pendiente' : ad.status === 'approved' ? 'Aprobado' : 'Rechazado'}
                        </span>
                        <span className="text-xs text-[#65676b]">{timeAgo(ad.created_at)}</span>
                      </div>
                      <p className="text-xs font-semibold text-[#050505] flex items-center gap-1">
                        <Store className="w-3.5 h-3.5 text-green-600" />
                        {ad.business_name}
                      </p>
                    </div>
                    <div className="p-4">
                      {ad.image_url && (
                        <img src={ad.image_url} alt={ad.title} className="w-full max-h-56 object-cover rounded-lg mb-3" />
                      )}
                      {ad.video_url && (
                        <video src={ad.video_url} controls className="w-full max-h-56 rounded-lg mb-3" />
                      )}
                      <h3 className="font-bold text-[#050505]">{ad.title}</h3>
                      {ad.body && <p className="text-sm text-[#65676b] mt-1 whitespace-pre-wrap break-words">{ad.body}</p>}
                      {ad.link_url && (
                        <p className="text-xs text-[#1877f2] mt-2 truncate">Enlace: {ad.link_url}</p>
                      )}
                      {ad.advertiser?.display_name && (
                        <p className="text-xs text-[#65676b] mt-1">Anunciante: {ad.advertiser.display_name}</p>
                      )}
                    </div>
                    {ad.status === 'pending' && (
                      <div className="flex items-center gap-2 p-4 border-t border-[#f0f2f5]">
                        <button
                          onClick={() => handleReviewAd(ad.id, 'approved')}
                          disabled={adAction === ad.id + 'approved'}
                          className="flex-1 bg-green-600 hover:bg-green-700 text-white font-semibold text-sm py-2 rounded-lg flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
                        >
                          {adAction === ad.id + 'approved' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                          Autorizar
                        </button>
                        <button
                          onClick={() => handleReviewAd(ad.id, 'rejected')}
                          disabled={adAction === ad.id + 'rejected'}
                          className="flex-1 bg-red-500 hover:bg-red-600 text-white font-semibold text-sm py-2 rounded-lg flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
                        >
                          {adAction === ad.id + 'rejected' ? <Loader2 className="w-4 h-4 animate-spin" /> : <X className="w-4 h-4" />}
                          Rechazar
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : activeSection === 'donations' ? (
          <div>
            {donationsLoading ? (
              <div className="flex items-center justify-center py-20">
                <Loader2 className="w-8 h-8 animate-spin text-[#1877f2]" />
              </div>
            ) : (
              <>
                <div className="bg-white rounded-xl shadow-sm p-4 mb-4 flex items-center justify-between flex-wrap gap-2">
                  <p className="text-sm text-[#65676b] flex items-center gap-2">
                    <HeartHandshake className="w-4 h-4 text-pink-600" />
                    Aportes voluntarios recibidos (mantenimiento y operación del sitio)
                  </p>
                  <p className="font-bold text-[#050505]">
                    Total: {formatPrice(donationsList.reduce((sum, d) => sum + d.amount, 0))}
                  </p>
                </div>
                {donationsList.length === 0 ? (
                  <div className="bg-white rounded-xl shadow-sm p-12 text-center">
                    <HeartHandshake className="w-12 h-12 mx-auto text-[#dadde1] mb-3" />
                    <p className="text-[#65676b] text-base">Aún no se han recibido donaciones.</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {donationsList.map((d) => (
                      <div key={d.id} className="bg-white rounded-xl shadow-sm p-4 flex items-start gap-3">
                        <div className="w-10 h-10 rounded-full bg-pink-100 flex items-center justify-center shrink-0">
                          <HeartHandshake className="w-5 h-5 text-pink-600" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="font-semibold text-sm text-[#050505]">{d.donor_name || 'Donante anónimo'}</p>
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-100 text-blue-700">
                              {d.purpose === 'ads_support' ? 'Respaldo de publicidad' : 'Operaciones'}
                            </span>
                          </div>
                          {d.message && <p className="text-xs text-[#65676b] mt-1">{d.message}</p>}
                          <p className="text-xs text-[#65676b] mt-1">{timeAgo(d.created_at)}</p>
                        </div>
                        <p className="font-bold text-green-600 shrink-0">{formatPrice(d.amount)}</p>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        ) : activeSection === 'series' ? (
          <div>
            {seriesLoading ? (
              <div className="flex items-center justify-center py-20">
                <Loader2 className="w-8 h-8 animate-spin text-[#1877f2]" />
              </div>
            ) : seriesList.length === 0 ? (
              <div className="bg-white rounded-xl shadow-sm p-12 text-center">
                <Clapperboard className="w-12 h-12 mx-auto text-[#dadde1] mb-3" />
                <p className="text-[#65676b] text-base">No hay series ni documentales registrados.</p>
              </div>
            ) : (
              <div className="space-y-4">
                {seriesList.map((s) => (
                  <div key={s.id} className="bg-white rounded-xl shadow-sm overflow-hidden">
                    <div className="p-4 border-b border-[#f0f2f5] flex items-center justify-between flex-wrap gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={`text-xs font-bold px-2.5 py-1 rounded-full ${
                          s.status === 'pending' ? 'bg-yellow-100 text-yellow-700' : s.status === 'approved' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'
                        }`}>
                          {s.status === 'pending' ? 'Pendiente' : s.status === 'approved' ? 'Aprobada' : 'Rechazada'}
                        </span>
                        <span className="text-xs text-[#65676b]">{timeAgo(s.created_at)}</span>
                      </div>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-100 text-purple-700">
                        {s.content_type === 'documental' ? 'Documental' : 'Serie'}
                      </span>
                    </div>
                    <div className="p-4">
                      <div className="flex gap-3">
                        {s.cover_url && <img src={s.cover_url} alt={s.title} className="w-20 h-28 object-cover rounded-lg shrink-0" />}
                        <div className="flex-1 min-w-0">
                          <h3 className="font-bold text-[#050505]">{s.title}</h3>
                          {s.description && <p className="text-sm text-[#65676b] mt-1 whitespace-pre-wrap break-words">{s.description}</p>}
                          {s.author?.display_name && <p className="text-xs text-[#65676b] mt-1">Publicada por {s.author.display_name}</p>}
                        </div>
                      </div>
                      {s.episodes.length > 0 && (
                        <div className="mt-3 border-t border-[#f0f2f5] pt-3 space-y-2">
                          {s.episodes.map((ep) => (
                            <div key={ep.id} className="flex items-center gap-2 flex-wrap">
                              <Play className="w-3.5 h-3.5 text-purple-600 shrink-0" />
                              <span className="text-xs font-medium text-[#050505]">T{ep.season} · Cap. {ep.episode_number}: {ep.title}</span>
                              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                ep.status === 'pending' ? 'bg-yellow-100 text-yellow-700' : ep.status === 'approved' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'
                              }`}>
                                {ep.status === 'pending' ? 'Pendiente' : ep.status === 'approved' ? 'Aprobado' : 'Rechazado'}
                              </span>
                              {ep.status === 'pending' && (
                                <span className="flex gap-1 ml-auto">
                                  <button
                                    onClick={() => handleReviewEpisode(ep.id, 'approved')}
                                    disabled={seriesAction === ep.id + 'approved'}
                                    className="bg-green-600 hover:bg-green-700 text-white text-[11px] font-semibold px-2.5 py-1 rounded-md flex items-center gap-1 transition-colors disabled:opacity-50"
                                  >
                                    {seriesAction === ep.id + 'approved' ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />}
                                    Aprobar
                                  </button>
                                  <button
                                    onClick={() => handleReviewEpisode(ep.id, 'rejected')}
                                    disabled={seriesAction === ep.id + 'rejected'}
                                    className="bg-red-500 hover:bg-red-600 text-white text-[11px] font-semibold px-2.5 py-1 rounded-md flex items-center gap-1 transition-colors disabled:opacity-50"
                                  >
                                    {seriesAction === ep.id + 'rejected' ? <Loader2 className="w-3 h-3 animate-spin" /> : <X className="w-3 h-3" />}
                                    Rechazar
                                  </button>
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                    {s.status === 'pending' && (
                      <div className="flex items-center gap-2 p-4 border-t border-[#f0f2f5]">
                        <button
                          onClick={() => handleReviewSeries(s.id, 'approved')}
                          disabled={seriesAction === s.id + 'approved'}
                          className="flex-1 bg-green-600 hover:bg-green-700 text-white font-semibold text-sm py-2 rounded-lg flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
                        >
                          {seriesAction === s.id + 'approved' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                          Autorizar serie
                        </button>
                        <button
                          onClick={() => handleReviewSeries(s.id, 'rejected')}
                          disabled={seriesAction === s.id + 'rejected'}
                          className="flex-1 bg-red-500 hover:bg-red-600 text-white font-semibold text-sm py-2 rounded-lg flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
                        >
                          {seriesAction === s.id + 'rejected' ? <Loader2 className="w-4 h-4 animate-spin" /> : <X className="w-4 h-4" />}
                          Rechazar serie
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : activeSection === 'merchants' ? (
          <div>
            {merchantLoading ? (
              <div className="flex items-center justify-center py-20">
                <Loader2 className="w-8 h-8 animate-spin text-[#1877f2]" />
              </div>
            ) : merchantApps.length === 0 ? (
              <div className="bg-white rounded-xl shadow-sm p-12 text-center">
                <ShieldCheck className="w-12 h-12 mx-auto text-[#dadde1] mb-3" />
                <p className="text-[#65676b] text-base">No hay solicitudes de comerciante pendientes.</p>
              </div>
            ) : (
              <div className="space-y-4">
                {merchantApps.map((app) => (
                  <div key={app.id} className="bg-white rounded-xl shadow-sm p-4">
                    <div className="flex items-start gap-3">
                      <img
                        src={getAvatarUrl(app.user.avatar_url, app.user.display_name)}
                        alt={app.user.display_name}
                        className="w-12 h-12 rounded-full object-cover flex-shrink-0"
                      />
                      <div className="flex-1 min-w-0">
                        <p className="font-semibold text-sm text-[#050505]">{app.user.display_name}</p>
                        <p className="text-xs text-[#65676b]">{app.user.phone || 'Sin celular registrado'}</p>
                        <div className="mt-2 space-y-1 text-xs text-[#65676b]">
                          <p><span className="font-medium text-[#050505]">Negocio:</span> {app.business_name}</p>
                          <p><span className="font-medium text-[#050505]">Correo comercial:</span> {app.business_email}</p>
                          {app.phone && <p><span className="font-medium text-[#050505]">Tel:</span> {app.phone}</p>}
                          {app.tax_id && <p><span className="font-medium text-[#050505]">NIF/CIF:</span> {app.tax_id}</p>}
                          <p><span className="font-medium text-[#050505]">Solicitado:</span> {timeAgo(app.submitted_at)}</p>
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 mt-3 pt-3 border-t border-[#f0f2f5]">
                      <button
                        onClick={() => handleReviewMerchant(app.id, 'approve')}
                        disabled={merchantAction === app.id + 'approve'}
                        className="flex-1 bg-green-600 hover:bg-green-700 text-white font-semibold text-sm py-2 rounded-lg flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
                      >
                        {merchantAction === app.id + 'approve' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                        Aprobar
                      </button>
                      <button
                        onClick={() => {
                          const reason = prompt('Motivo del rechazo (opcional):');
                          handleReviewMerchant(app.id, 'reject', reason || undefined);
                        }}
                        disabled={merchantAction === app.id + 'reject'}
                        className="flex-1 bg-red-500 hover:bg-red-600 text-white font-semibold text-sm py-2 rounded-lg flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
                      >
                        {merchantAction === app.id + 'reject' ? <Loader2 className="w-4 h-4 animate-spin" /> : <X className="w-4 h-4" />}
                        Rechazar
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <>

        {/* Filter tabs */}
        <div className="flex items-center gap-2 mb-4">
          {[
            { value: 'pending', label: 'Pendientes' },
            { value: 'reviewed', label: 'Revisados' },
            { value: 'all', label: 'Todos' },
          ].map((tab) => (
            <button
              key={tab.value}
              onClick={() => { setFilter(tab.value as 'pending' | 'reviewed' | 'all'); setLoading(true); }}
              className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
                filter === tab.value
                  ? 'bg-[#1877f2] text-white'
                  : 'bg-white text-[#65676b] hover:bg-[#f0f2f5]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Reports list */}
        {loading ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="w-8 h-8 animate-spin text-[#1877f2]" />
          </div>
        ) : reports.length === 0 ? (
          <div className="bg-white rounded-xl shadow-sm p-12 text-center">
            <Flag className="w-12 h-12 mx-auto text-[#dadde1] mb-3" />
            <p className="text-[#65676b] text-base">No hay reportes en esta categoría.</p>
          </div>
        ) : (
          <div className="space-y-4">
            {reports.map((report) => {
              const post = report.post;
              const author = post?.profiles;
              return (
                <div key={report.id} className="bg-white rounded-xl shadow-sm overflow-hidden">
                  {/* Report header */}
                  <div className="p-4 border-b border-[#f0f2f5]">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className={`text-xs font-bold px-2.5 py-1 rounded-full ${
                          report.status === 'pending'
                            ? 'bg-yellow-100 text-yellow-700'
                            : report.status === 'dismissed'
                              ? 'bg-gray-100 text-gray-500'
                              : 'bg-green-100 text-green-700'
                        }`}>
                          {report.status === 'pending' ? 'Pendiente' : report.status === 'dismissed' ? 'Desestimado' : 'Revisado'}
                        </span>
                        <span className="text-xs text-[#65676b]">{timeAgo(report.created_at)}</span>
                      </div>
                      <div className="flex items-center gap-1.5 text-sm text-red-600 font-medium">
                        <Flag className="w-4 h-4" />
                        {REPORT_REASONS[report.reason] ?? report.reason}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 mt-2">
                      <span className="text-xs text-[#65676b]">Reportado por:</span>
                      <img
                        src={getAvatarUrl(report.reporter?.avatar_url ?? '', report.reporter?.display_name ?? 'U')}
                        alt={report.reporter?.display_name ?? ''}
                        className="w-5 h-5 rounded-full object-cover"
                      />
                      <span className="text-xs font-medium text-[#050505]">{report.reporter?.display_name ?? 'Usuario'}</span>
                    </div>
                  </div>

                  {/* Post content */}
                  {post ? (
                    <div className="p-4">
                      <div className="flex items-center gap-2.5 mb-3">
                        <img
                          src={getAvatarUrl(author?.avatar_url ?? '', author?.display_name ?? 'U')}
                          alt={author?.display_name ?? ''}
                          className="w-9 h-9 rounded-full object-cover"
                        />
                        <div>
                          <p className="font-semibold text-sm text-[#050505]">{author?.display_name ?? 'Usuario'}</p>
                          <p className="text-xs text-[#65676b]">{timeAgo(post.created_at)}</p>
                        </div>
                      </div>
                      {post.content && (
                        <p className="text-sm text-[#050505] whitespace-pre-wrap break-words mb-3">{post.content}</p>
                      )}
                      {post.image_url && (
                        <img src={post.image_url} alt="publicación" className="w-full max-h-64 object-cover rounded-lg mb-3" />
                      )}
                      {post.video_url && (
                        <video src={post.video_url} controls className="w-full max-h-64 rounded-lg mb-3" />
                      )}
                      <div className="flex items-center gap-3 text-xs text-[#65676b]">
                        <span>{post.likes?.length ?? 0} Me gusta</span>
                        <span>{post.comments?.length ?? 0} Comentarios</span>
                      </div>
                    </div>
                  ) : (
                    <div className="p-4">
                      <p className="text-sm text-[#65676b] italic">La publicación ya fue eliminada.</p>
                    </div>
                  )}

                  {/* Action buttons */}
                  {report.status === 'pending' && post && (
                    <div className="flex items-center gap-2 p-4 border-t border-[#f0f2f5]">
                      <button
                        onClick={() => handleDeletePost(report.id, post.id)}
                        disabled={actionLoading === report.id}
                        className="flex-1 bg-red-500 hover:bg-red-600 text-white font-semibold text-sm py-2 rounded-lg flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
                      >
                        {actionLoading === report.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                        Eliminar publicación
                      </button>
                      <button
                        onClick={() => handleDismissReport(report.id)}
                        disabled={actionLoading === report.id}
                        className="flex-1 bg-[#e4e6eb] hover:bg-[#d8dadf] text-[#050505] font-semibold text-sm py-2 rounded-lg flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
                      >
                        {actionLoading === report.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <X className="w-4 h-4" />}
                        Desestimar
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
          </>
        )}
      </div>
    </div>
  );
}
