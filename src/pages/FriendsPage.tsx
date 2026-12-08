import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { subscribeToRealtime, friends as friendsApi } from '@/lib/api';
import type { Profile, FriendshipWithProfile } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { getAvatarUrl, timeAgo } from '@/lib/utils';
import { profileRoute } from '@/lib/config';
import TopNav from '@/components/TopNav';
import { Users, UserPlus, Check, X, Loader2, Clock, Search } from 'lucide-react';

const DEMO_FRIENDS: Profile[] = [
  { id: 'demo-user-id-2', display_name: 'María González', avatar_url: '', cover_url: '', bio: 'Amante de la fotografía y los viajes', phone: '', account_type: 'adult', is_admin: false, is_verified_merchant: false, verified_at: null, is_active: true, last_seen: new Date().toISOString(), created_at: new Date().toISOString() },
  { id: 'demo-user-id-3', display_name: 'Carlos Ramírez', avatar_url: '', cover_url: '', bio: 'Desarrollador de sitios web', phone: '', account_type: 'adult', is_admin: false, is_verified_merchant: false, verified_at: null, is_active: true, last_seen: new Date().toISOString(), created_at: new Date().toISOString() },
  { id: 'demo-user-id-5', display_name: 'Luis Méndez', avatar_url: '', cover_url: '', bio: 'Músico y compositor', phone: '', account_type: 'adult', is_admin: false, is_verified_merchant: false, verified_at: null, is_active: false, last_seen: new Date(Date.now() - 3600000).toISOString(), created_at: new Date().toISOString() },
];

const DEMO_RECEIVED: FriendshipWithProfile[] = [
  {
    id: 'demo-req-1',
    requester_id: 'demo-user-id-4',
    addressee_id: 'demo-user-id',
    status: 'pending',
    created_at: new Date(Date.now() - 600000).toISOString(),
    updated_at: new Date(Date.now() - 600000).toISOString(),
    requester: { id: 'demo-user-id-4', display_name: 'Ana Torres', avatar_url: '', cover_url: '', bio: 'Chef profesional', phone: '', account_type: 'adult', is_admin: false, is_verified_merchant: false, verified_at: null, is_active: false, last_seen: new Date().toISOString(), created_at: new Date().toISOString() },
  },
];

const DEMO_SENT: FriendshipWithProfile[] = [
  {
    id: 'demo-sent-1',
    requester_id: 'demo-user-id',
    addressee_id: 'demo-user-id-7',
    status: 'pending',
    created_at: new Date(Date.now() - 3600000).toISOString(),
    updated_at: new Date(Date.now() - 3600000).toISOString(),
    addressee: { id: 'demo-user-id-7', display_name: 'Diego Fernández', avatar_url: '', cover_url: '', bio: 'Arquitecto', phone: '', account_type: 'adult', is_admin: false, is_verified_merchant: false, verified_at: null, is_active: true, last_seen: new Date().toISOString(), created_at: new Date().toISOString() },
  },
];

export default function FriendsPage() {
  const { isDemo } = useAuth();
  const navigate = useNavigate();
  const [friends, setFriends] = useState<Profile[]>([]);
  const [pendingReceived, setPendingReceived] = useState<FriendshipWithProfile[]>([]);
  const [pendingSent, setPendingSent] = useState<FriendshipWithProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [actionLoading, setActionLoading] = useState<Record<string, boolean>>({});
  const [error, setError] = useState<string | null>(null);

  const fetchAll = useCallback(async () => {
    if (isDemo) {
      setFriends(DEMO_FRIENDS);
      setPendingReceived(DEMO_RECEIVED);
      setPendingSent(DEMO_SENT);
      setLoading(false);
      return;
    }

    const { data, error: apiError } = await friendsApi.list();
    if (apiError || !data) {
      setError(apiError || 'Error al cargar amigos');
      setLoading(false);
      return;
    }
    setFriends(data.friends);
    setPendingReceived(data.pendingReceived);
    setPendingSent(data.pendingSent);
    setLoading(false);
    setError(null);
  }, [isDemo]);

  useEffect(() => {
    fetchAll();

    if (isDemo) return;

    const unsubscribe = subscribeToRealtime({
      onFriendshipUpdate: () => fetchAll(),
      onPresenceUpdate: () => fetchAll(),
    });

    return () => unsubscribe();
  }, [isDemo, fetchAll]);

  const setAction = (id: string, value: boolean) => {
    setActionLoading((prev) => ({ ...prev, [id]: value }));
  };

  const handleAccept = async (requesterId: string) => {
    setAction(requesterId, true);
    if (isDemo) {
      const accepted = pendingReceived.find((r) => r.requester_id === requesterId);
      setPendingReceived(pendingReceived.filter((r) => r.requester_id !== requesterId));
      if (accepted?.requester) setFriends([...friends, accepted.requester]);
      setAction(requesterId, false);
      return;
    }
    const { error: acceptError } = await friendsApi.accept(requesterId);
    if (acceptError) setError(acceptError);
    setAction(requesterId, false);
    fetchAll();
  };

  const handleDecline = async (requesterId: string) => {
    setAction(requesterId, true);
    if (isDemo) {
      setPendingReceived(pendingReceived.filter((r) => r.requester_id !== requesterId));
      setAction(requesterId, false);
      return;
    }
    const { error: declineError } = await friendsApi.decline(requesterId);
    if (declineError) setError(declineError);
    setAction(requesterId, false);
    fetchAll();
  };

  const handleRemove = async (friendId: string) => {
    setAction(friendId, true);
    if (isDemo) {
      setFriends(friends.filter((f) => f.id !== friendId));
      setAction(friendId, false);
      return;
    }
    const { error: removeError } = await friendsApi.remove(friendId);
    if (removeError) setError(removeError);
    setAction(friendId, false);
    fetchAll();
  };

  const handleCancelSent = async (addresseeId: string) => {
    setAction(addresseeId, true);
    if (isDemo) {
      setPendingSent(pendingSent.filter((s) => s.addressee_id !== addresseeId));
      setAction(addresseeId, false);
      return;
    }
    const { error: cancelError } = await friendsApi.cancel(addresseeId);
    if (cancelError) setError(cancelError);
    setAction(addresseeId, false);
    fetchAll();
  };

  const filteredFriends = friends.filter((f) =>
    f.display_name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="min-h-screen bg-[#f0f2f5]">
      <TopNav />

      <div className="w-full max-w-[680px] mx-auto py-4 px-2 sm:px-4">
        <div className="flex items-center gap-2 mb-4">
          <Users className="w-7 h-7 text-[#1877f2]" />
          <h1 className="text-2xl font-bold text-[#050505]">Amigos</h1>
        </div>

        {error && (
          <div className="bg-red-50 border border-red-200 rounded-lg p-3 mb-4">
            <p className="text-sm text-red-600">{error}</p>
          </div>
        )}

        {/* Search */}
        <div className="flex items-center bg-white rounded-full px-4 py-2 mb-4 gap-2 shadow-sm">
          <Search className="w-4 h-4 text-[#65676b] shrink-0" />
          <input
            type="text"
            placeholder="Buscar entre tus amigos..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="bg-transparent outline-none text-sm w-full text-[#050505] placeholder:text-[#65676b]"
          />
          {searchQuery && (
            <button onClick={() => setSearchQuery('')} className="text-[#65676b] hover:text-[#050505] shrink-0">
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="w-8 h-8 animate-spin text-[#1877f2]" />
          </div>
        ) : (
          <>
            {/* Pending requests received */}
            {pendingReceived.length > 0 && (
              <section className="mb-6">
                <h2 className="text-lg font-bold text-[#050505] mb-2 flex items-center gap-2">
                  <UserPlus className="w-5 h-5 text-[#1877f2]" />
                  Solicitudes recibidas
                  <span className="text-sm font-normal text-[#65676b]">({pendingReceived.length})</span>
                </h2>
                <div className="space-y-2">
                  {pendingReceived.map((req) => {
                    const profile = req.requester;
                    return (
                      <div
                        key={req.id}
                        className="bg-white rounded-xl shadow-sm p-3 flex items-center gap-3"
                      >
                        <button onClick={() => navigate(profileRoute(req.requester_id))} className="shrink-0">
                          <img
                            src={getAvatarUrl(profile?.avatar_url || '', profile?.display_name || '')}
                            alt={profile?.display_name}
                            className="w-12 h-12 rounded-full object-cover"
                          />
                        </button>
                        <div className="flex-1 min-w-0">
                          <button
                            onClick={() => navigate(profileRoute(req.requester_id))}
                            className="font-semibold text-sm text-[#050505] hover:underline block truncate text-left"
                          >
                            {profile?.display_name || 'Usuario'}
                          </button>
                          <p className="text-xs text-[#65676b]">Envió una solicitud {timeAgo(req.created_at)}</p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            onClick={() => handleAccept(req.requester_id)}
                            disabled={actionLoading[req.requester_id]}
                            className="bg-[#1877f2] hover:bg-[#166fe5] text-white font-semibold text-sm px-3 py-2 rounded-lg flex items-center gap-1 transition-colors disabled:opacity-50"
                          >
                            {actionLoading[req.requester_id] ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              <Check className="w-4 h-4" />
                            )}
                            <span className="hidden sm:inline">Aceptar</span>
                          </button>
                          <button
                            onClick={() => handleDecline(req.requester_id)}
                            disabled={actionLoading[req.requester_id]}
                            className="bg-[#e4e6eb] hover:bg-[#d8dadf] text-[#050505] font-semibold text-sm px-3 py-2 rounded-lg flex items-center gap-1 transition-colors disabled:opacity-50"
                          >
                            <X className="w-4 h-4" />
                            <span className="hidden sm:inline">Rechazar</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Pending requests sent */}
            {pendingSent.length > 0 && (
              <section className="mb-6">
                <h2 className="text-lg font-bold text-[#050505] mb-2 flex items-center gap-2">
                  <Clock className="w-5 h-5 text-[#65676b]" />
                  Solicitudes enviadas
                  <span className="text-sm font-normal text-[#65676b]">({pendingSent.length})</span>
                </h2>
                <div className="space-y-2">
                  {pendingSent.map((req) => {
                    const profile = req.addressee;
                    return (
                      <div
                        key={req.id}
                        className="bg-white rounded-xl shadow-sm p-3 flex items-center gap-3"
                      >
                        <button onClick={() => navigate(profileRoute(req.addressee_id))} className="shrink-0">
                          <img
                            src={getAvatarUrl(profile?.avatar_url || '', profile?.display_name || '')}
                            alt={profile?.display_name}
                            className="w-12 h-12 rounded-full object-cover"
                          />
                        </button>
                        <div className="flex-1 min-w-0">
                          <button
                            onClick={() => navigate(profileRoute(req.addressee_id))}
                            className="font-semibold text-sm text-[#050505] hover:underline block truncate text-left"
                          >
                            {profile?.display_name || 'Usuario'}
                          </button>
                          <p className="text-xs text-[#65676b]">Pendiente {timeAgo(req.created_at)}</p>
                        </div>
                        <button
                          onClick={() => handleCancelSent(req.addressee_id)}
                          disabled={actionLoading[req.addressee_id]}
                          className="bg-[#e4e6eb] hover:bg-[#d8dadf] text-[#050505] font-semibold text-sm px-3 py-2 rounded-lg flex items-center gap-1 transition-colors disabled:opacity-50"
                        >
                          {actionLoading[req.addressee_id] ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <X className="w-4 h-4" />
                          )}
                          <span className="hidden sm:inline">Cancelar</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Friends list */}
            <section>
              <h2 className="text-lg font-bold text-[#050505] mb-2 flex items-center gap-2">
                <Users className="w-5 h-5 text-[#1877f2]" />
                Tus amigos
                <span className="text-sm font-normal text-[#65676b]">({filteredFriends.length})</span>
              </h2>

              {filteredFriends.length === 0 ? (
                <div className="bg-white rounded-xl shadow-sm p-8 text-center">
                  <Users className="w-12 h-12 mx-auto text-[#dadde1] mb-3" />
                  <p className="text-[#65676b] text-sm">
                    {searchQuery ? 'No se encontraron amigos.' : 'Aún no tienes amigos. Envía una solicitud desde el perfil de alguien.'}
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {filteredFriends.map((friend) => (
                    <div
                      key={friend.id}
                      className="bg-white rounded-xl shadow-sm p-3 flex items-center gap-3 group"
                    >
                      <button onClick={() => navigate(profileRoute(friend.id))} className="shrink-0">
                        <div className="relative">
                          <img
                            src={getAvatarUrl(friend.avatar_url, friend.display_name)}
                            alt={friend.display_name}
                            className="w-12 h-12 rounded-full object-cover"
                          />
                          {friend.is_active && (
                            <span className="absolute bottom-0 right-0 w-3 h-3 bg-green-500 rounded-full border-2 border-white" />
                          )}
                        </div>
                      </button>
                      <div className="flex-1 min-w-0">
                        <button
                          onClick={() => navigate(profileRoute(friend.id))}
                          className="font-semibold text-sm text-[#050505] hover:underline block truncate text-left"
                        >
                          {friend.display_name}
                        </button>
                        <p className="text-xs text-[#65676b] truncate">{friend.bio || 'Sin biografía'}</p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          onClick={() => navigate(profileRoute(friend.id))}
                          className="bg-[#e4e6eb] hover:bg-[#d8dadf] text-[#050505] font-semibold text-sm px-3 py-2 rounded-lg transition-colors"
                        >
                          Ver perfil
                        </button>
                        {!isDemo && (
                          <button
                            onClick={() => handleRemove(friend.id)}
                            disabled={actionLoading[friend.id]}
                            className="text-[#65676b] hover:text-red-600 p-2 rounded-lg hover:bg-red-50 transition-colors disabled:opacity-50"
                            title="Eliminar amigo"
                          >
                            {actionLoading[friend.id] ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              <X className="w-4 h-4" />
                            )}
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  );
}
