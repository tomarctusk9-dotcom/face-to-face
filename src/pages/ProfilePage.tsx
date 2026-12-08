import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { profiles as profilesApi, posts as postsApi, friends as friendsApi } from '@/lib/api';
import type { Profile, PostWithRelations } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { getAvatarUrl } from '@/lib/utils';
import TopNav from '@/components/TopNav';
import PostCard from '@/components/PostCard';
import CreatePost from '@/components/CreatePost';
import { Camera, Loader2, Pencil, X, Upload, UserPlus, Check, Clock, Phone, ShoppingBag, ShieldCheck, Package, Ban, Shield, CheckCircle2 } from 'lucide-react';
import { admin as adminApi } from '@/lib/api';
import UserShop from '@/components/UserShop';
import VerifiedBadge from '@/components/VerifiedBadge';
import MerchantApplicationModal from '@/components/MerchantApplicationModal';
import { merchant as merchantApi } from '@/lib/api';
import type { MerchantAccount } from '@/lib/supabase';

const DEMO_CONTACTS: Profile[] = [
  { id: 'demo-user-id-2', display_name: 'María González', avatar_url: '', cover_url: '', bio: 'Amante de la fotografía y los viajes.', phone: '+34 600 123 456', account_type: 'adult', is_admin: false, is_verified_merchant: true, verified_at: new Date(Date.now() - 86400000 * 30).toISOString(), is_active: true, last_seen: new Date().toISOString(), created_at: new Date(Date.now() - 86400000 * 120).toISOString() },
  { id: 'demo-user-id-3', display_name: 'Carlos Ramírez', avatar_url: '', cover_url: '', bio: 'Desarrollador de sitios web y entusiasta de la tecnología.', phone: '+34 611 987 654', account_type: 'adult', is_admin: false, is_verified_merchant: false, verified_at: null, is_active: true, last_seen: new Date().toISOString(), created_at: new Date(Date.now() - 86400000 * 80).toISOString() },
  { id: 'demo-user-id-4', display_name: 'Ana Torres', avatar_url: '', cover_url: '', bio: 'Chef profesional. ¡La comida es arte!', phone: '+34 722 333 222', account_type: 'adult', is_admin: false, is_verified_merchant: false, verified_at: null, is_active: false, last_seen: new Date(Date.now() - 3600000).toISOString(), created_at: new Date(Date.now() - 86400000 * 200).toISOString() },
  { id: 'demo-user-id-5', display_name: 'Luis Méndez', avatar_url: '', cover_url: '', bio: 'Músico y compositor.', phone: '+34 633 444 555', account_type: 'adult', is_admin: false, is_verified_merchant: false, verified_at: null, is_active: true, last_seen: new Date().toISOString(), created_at: new Date(Date.now() - 86400000 * 30).toISOString() },
];

export default function ProfilePage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user, profile: myProfile, isDemo, refreshProfile } = useAuth();
  const [profileData, setProfileData] = useState<Profile | null>(null);
  const [posts, setPosts] = useState<PostWithRelations[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState('');
  const [editBio, setEditBio] = useState('');
  const [editAvatar, setEditAvatar] = useState('');
  const [editCover, setEditCover] = useState('');
  const [saving, setSaving] = useState(false);
  const [activeTab, setActiveTab] = useState<'publicaciones' | 'acerca' | 'tienda'>('publicaciones');
  const [friendshipStatus, setFriendshipStatus] = useState<'none' | 'pending_sent' | 'pending_received' | 'accepted'>('none');
  const [friendActionLoading, setFriendActionLoading] = useState(false);
  const [merchantAccount, setMerchantAccount] = useState<MerchantAccount | null>(null);
  const [showMerchantModal, setShowMerchantModal] = useState(false);
  const [adminAction, setAdminAction] = useState(false);

  const isOwnProfile = user?.id === id;
  const isTargetAdmin = Boolean(profileData?.is_admin);

  const fetchProfile = useCallback(async () => {
    if (!id) return;

    if (isDemo) {
      if (id === user?.id) {
        setProfileData(myProfile);
        setEditName(myProfile?.display_name || '');
        setEditBio(myProfile?.bio || '');
        setEditAvatar(myProfile?.avatar_url || '');
        setEditCover(myProfile?.cover_url || '');
      } else {
        const contact = DEMO_CONTACTS.find((c) => c.id === id);
        if (contact) {
          setProfileData(contact);
          setEditName(contact.display_name);
          setEditBio(contact.bio);
          setEditAvatar(contact.avatar_url);
          setEditCover(contact.cover_url);
        }
      }
      setLoading(false);
      return;
    }

    const { data } = await profilesApi.get(id);
    if (data?.profile) {
      setProfileData(data.profile);
      setEditName(data.profile.display_name);
      setEditBio(data.profile.bio);
      setEditAvatar(data.profile.avatar_url);
      setEditCover(data.profile.cover_url);
    }
    setLoading(false);
  }, [id, isDemo, user?.id, myProfile]);

  const fetchPosts = useCallback(async () => {
    if (!id) return;

    if (isDemo) {
      // En modo demo, muestra las publicaciones de demostración del feed si pertenecen a este usuario
      setLoading(false);
      return;
    }

    const { data } = await postsApi.list(id);
    if (data) setPosts(data.posts);
  }, [id, isDemo]);

  useEffect(() => {
    fetchProfile();
    fetchPosts();
  }, [fetchProfile, fetchPosts]);

  const fetchFriendship = useCallback(async () => {
    if (!id || isOwnProfile || isDemo) return;
    const { data } = await friendsApi.list();
    const allFriends = data?.friends ?? [];
    const found = allFriends.find((f: Profile) => f.id === id);
    if (!found) {
      setFriendshipStatus('none');
    } else {
      setFriendshipStatus('accepted');
    }
    // Also check pending requests
    const pendingReceived = data?.pendingReceived ?? [];
    const pendingSent = data?.pendingSent ?? [];
    const receivedMatch = pendingReceived.find((r) => r.requester_id === id);
    const sentMatch = pendingSent.find((r) => r.addressee_id === id);
    if (receivedMatch) {
      setFriendshipStatus('pending_received');
    } else if (sentMatch) {
      setFriendshipStatus('pending_sent');
    }
  }, [id, isOwnProfile, isDemo, user?.id]);

  useEffect(() => {
    fetchFriendship();
  }, [fetchFriendship]);

  useEffect(() => {
    if (isOwnProfile && !isDemo) {
      merchantApi.myAccount().then(({ data }) => {
        if (data?.account) setMerchantAccount(data.account);
      });
    }
  }, [isOwnProfile, isDemo, profileData?.is_verified_merchant]);

  const handleSendFriendRequest = async () => {
    if (!id || isDemo) return;
    setFriendActionLoading(true);
    const { error } = await friendsApi.request(id);
    if (!error) {
      setFriendshipStatus('pending_sent');
    }
    setFriendActionLoading(false);
  };

  const handleAdminSetStatus = async (status: 'active' | 'suspended' | 'blocked') => {
    if (!id || isDemo) return;
    const reason = status !== 'active' ? prompt(status === 'blocked' ? 'Motivo del bloqueo:' : 'Motivo de la suspensión:') : undefined;
    if (status !== 'active' && reason === null) return;
    setAdminAction(true);
    await adminApi.setUserStatus(id, status, reason || undefined);
    setAdminAction(false);
    await fetchProfile();
  };

  const handleSave = async () => {
    setSaving(true);

    if (isDemo) {
      // Actualiza el estado local del perfil para la demo
      const updated: Profile = {
        ...(profileData as Profile),
        display_name: editName.trim(),
        bio: editBio.trim(),
        avatar_url: editAvatar.trim(),
        cover_url: editCover.trim(),
      };
      setProfileData(updated);
      setSaving(false);
      setEditing(false);
      return;
    }

    await profilesApi.update({
      display_name: editName.trim(),
      bio: editBio.trim(),
      avatar_url: editAvatar.trim(),
      cover_url: editCover.trim(),
    });
    await refreshProfile();
    await fetchProfile();
    setSaving(false);
    setEditing(false);
  };

  const handleAvatarFile = (e: React.ChangeEvent<HTMLInputElement>, isCover: boolean) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      alert('La imagen no puede pesar más de 5 MB');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (isCover) {
        setEditCover(reader.result as string);
      } else {
        setEditAvatar(reader.result as string);
      }
    };
    reader.readAsDataURL(file);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#f0f2f5]">
        <TopNav />
        <div className="flex items-center justify-center py-20">
          <Loader2 className="w-8 h-8 animate-spin text-[#1877f2]" />
        </div>
      </div>
    );
  }

  if (!profileData) {
    return (
      <div className="min-h-screen bg-[#f0f2f5]">
        <TopNav />
        <div className="flex flex-col items-center justify-center py-20 gap-4">
          <p className="text-[#65676b] text-lg">Perfil no encontrado.</p>
          <button
            onClick={() => navigate('/')}
            className="bg-[#1877f2] text-white font-semibold px-6 py-2 rounded-lg hover:bg-[#166fe5] transition-colors"
          >
            Volver al inicio
          </button>
        </div>
      </div>
    );
  }

  const coverUrl = profileData.cover_url || '';
  const avatarUrl = getAvatarUrl(profileData.avatar_url, profileData.display_name);

  return (
    <div className="min-h-screen bg-[#f0f2f5]">
      <TopNav />

      {/* Profile header */}
      <div className="bg-white shadow-sm">
        <div className="w-full max-w-[900px] mx-auto">
          {/* Cover photo */}
          <div className="relative h-[200px] sm:h-[340px] rounded-b-xl overflow-hidden bg-gradient-to-r from-[#1877f2] to-[#42a5f5]">
            {coverUrl ? (
              <img src={coverUrl} alt="portada" className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full bg-gradient-to-r from-[#1877f2] via-[#42a5f5] to-[#1877f2]" />
            )}
            {isOwnProfile && (
              <button
                onClick={() => setEditing(true)}
                className="absolute bottom-4 right-4 bg-white/90 hover:bg-white text-[#050505] text-sm font-semibold px-3 py-1.5 rounded-lg shadow-md flex items-center gap-2 transition-colors"
              >
                <Camera className="w-4 h-4" />
                <span className="hidden sm:inline">Editar portada</span>
              </button>
            )}
          </div>

          {/* Avatar + name */}
          <div className="flex flex-col sm:flex-row items-center sm:items-end gap-4 px-4 sm:px-8 -mt-8 sm:-mt-16 pb-4">
            <div className="relative">
              <img
                src={avatarUrl}
                alt={profileData.display_name}
                className="w-36 h-36 sm:w-[168px] sm:h-[168px] rounded-full object-cover border-4 border-white shadow-md bg-white"
              />
              {profileData.is_active && (
                <span className="absolute bottom-2 right-2 w-6 h-6 bg-green-500 rounded-full border-4 border-white"></span>
              )}
              {isOwnProfile && (
                <button
                  onClick={() => setEditing(true)}
                  className="absolute bottom-2 right-2 sm:right-2 bg-[#e4e6eb] hover:bg-[#d8dadf] p-2 rounded-full transition-colors sm:bottom-3"
                >
                  <Camera className="w-5 h-5 text-[#050505]" />
                </button>
              )}
            </div>

            <div className="flex-1 text-center sm:text-left sm:pb-4">
              <div className="flex items-center gap-2 justify-center sm:justify-start">
                <h1 className="text-2xl sm:text-3xl font-bold text-[#050505]">{profileData.display_name}</h1>
                {profileData.is_verified_merchant && <VerifiedBadge size="lg" />}
              </div>
              <p className="text-sm text-[#65676b] mt-1">{posts.length} publicaciones</p>
              {profileData.is_verified_merchant && (
                <p className="text-xs text-[#1877f2] font-medium mt-0.5 flex items-center gap-1 justify-center sm:justify-start">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Comerciante verificado
                </p>
              )}
            </div>

            {isOwnProfile && (
              <div className="flex flex-col gap-2">
                {profileData.is_verified_merchant && (
                  <button
                    onClick={() => navigate('/pedidos')}
                    className="bg-green-50 hover:bg-green-100 text-green-700 font-semibold text-sm px-4 py-2 rounded-lg flex items-center gap-2 transition-colors"
                  >
                    <Package className="w-4 h-4" />
                    Mis pedidos
                  </button>
                )}
                <button
                  onClick={() => setEditing(true)}
                  className="bg-[#e4e6eb] hover:bg-[#d8dadf] text-[#050505] font-semibold text-sm px-4 py-2 rounded-lg flex items-center gap-2 transition-colors"
                >
                  <Pencil className="w-4 h-4" />
                  Editar perfil
                </button>
                {!profileData.is_verified_merchant && profileData.account_type !== 'youth' && (
                  <button
                    onClick={() => setShowMerchantModal(true)}
                    className="bg-[#1877f2] hover:bg-[#166fe5] text-white font-semibold text-sm px-4 py-2 rounded-lg flex items-center gap-2 transition-colors"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    {merchantAccount?.status === 'pending' ? 'Solicitud en revisión' : merchantAccount?.status === 'rejected' ? 'Reaplicar' : 'Solicitar insignia'}
                  </button>
                )}
              </div>
            )}

            {!isOwnProfile && !isDemo && friendshipStatus === 'none' && (
              <button
                onClick={handleSendFriendRequest}
                disabled={friendActionLoading}
                className="bg-[#1877f2] hover:bg-[#166fe5] text-white font-semibold text-sm px-4 py-2 rounded-lg flex items-center gap-2 transition-colors disabled:opacity-60"
              >
                {friendActionLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <UserPlus className="w-4 h-4" />
                )}
                Agregar amigo
              </button>
            )}

            {!isOwnProfile && !isDemo && friendshipStatus === 'pending_sent' && (
              <button
                disabled
                className="bg-[#e4e6eb] text-[#65676b] font-semibold text-sm px-4 py-2 rounded-lg flex items-center gap-2 cursor-default"
              >
                <Clock className="w-4 h-4" />
                Solicitud enviada
              </button>
            )}

            {!isOwnProfile && !isDemo && friendshipStatus === 'accepted' && (
              <button
                onClick={() => navigate('/amigos')}
                className="bg-[#e4e6eb] hover:bg-[#d8dadf] text-[#050505] font-semibold text-sm px-4 py-2 rounded-lg flex items-center gap-2 transition-colors"
              >
                <Check className="w-4 h-4 text-green-600" />
                Amigos
              </button>
            )}

            {myProfile?.is_admin && !isOwnProfile && !isDemo && !isTargetAdmin && (
              <div className="flex flex-col gap-2 border-l-4 border-red-500 pl-3">
                <p className="text-xs font-bold text-red-600 flex items-center gap-1 uppercase tracking-wide">
                  <Shield className="w-3.5 h-3.5" />
                  Acción de administrador
                </p>
                {(profileData.account_status || 'active') === 'active' ? (
                  <div className="flex gap-2">
                    <button
                      onClick={() => handleAdminSetStatus('suspended')}
                      disabled={adminAction}
                      className="bg-yellow-50 hover:bg-yellow-100 text-yellow-700 border border-yellow-200 font-semibold text-xs px-3 py-2 rounded-lg flex items-center gap-1.5 transition-colors disabled:opacity-50"
                    >
                      {adminAction ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Clock className="w-3.5 h-3.5" />}
                      Suspender
                    </button>
                    <button
                      onClick={() => handleAdminSetStatus('blocked')}
                      disabled={adminAction}
                      className="bg-red-500 hover:bg-red-600 text-white font-semibold text-xs px-3 py-2 rounded-lg flex items-center gap-1.5 transition-colors disabled:opacity-50"
                    >
                      {adminAction ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Ban className="w-3.5 h-3.5" />}
                      Bloquear
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => handleAdminSetStatus('active')}
                    disabled={adminAction}
                    className="bg-green-600 hover:bg-green-700 text-white font-semibold text-xs px-3 py-2 rounded-lg flex items-center gap-1.5 transition-colors disabled:opacity-50 self-start"
                  >
                    {adminAction ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                    Reactivar cuenta
                  </button>
                )}
                {profileData.status_reason && profileData.account_status !== 'active' && (
                  <p className="text-xs text-[#65676b] italic">Motivo: {profileData.status_reason}</p>
                )}
              </div>
            )}
          </div>

          {/* Tabs */}
          <div className="border-t border-[#dadde1] px-4 sm:px-8">
            <div className="flex gap-1">
              <button
                onClick={() => setActiveTab('publicaciones')}
                className={`px-4 py-3.5 font-semibold text-sm border-b-3 transition-colors ${
                  activeTab === 'publicaciones'
                    ? 'text-[#1877f2] border-[#1877f2]'
                    : 'text-[#65676b] border-transparent hover:bg-[#f0f2f5]'
                }`}
              >
                Publicaciones
              </button>
              <button
                onClick={() => setActiveTab('acerca')}
                className={`px-4 py-3.5 font-semibold text-sm border-b-3 transition-colors ${
                  activeTab === 'acerca'
                    ? 'text-[#1877f2] border-[#1877f2]'
                    : 'text-[#65676b] border-transparent hover:bg-[#f0f2f5]'
                }`}
              >
                Acerca de
              </button>
              <button
                onClick={() => setActiveTab('tienda')}
                className={`px-4 py-3.5 font-semibold text-sm border-b-3 transition-colors flex items-center gap-1.5 ${
                  activeTab === 'tienda'
                    ? 'text-[#1877f2] border-[#1877f2]'
                    : 'text-[#65676b] border-transparent hover:bg-[#f0f2f5]'
                }`}
              >
                <ShoppingBag className="w-4 h-4" />
                Tienda
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="w-full max-w-[900px] mx-auto py-4 px-2 sm:px-4">
        {activeTab === 'publicaciones' ? (
          <div className="max-w-[600px] mx-auto">
            {isOwnProfile && !isDemo && <CreatePost onPostCreated={fetchPosts} />}
            {posts.length === 0 ? (
              <div className="bg-white rounded-xl shadow-sm p-8 text-center">
                <p className="text-[#65676b] text-lg">No hay publicaciones todavía.</p>
              </div>
            ) : (
              posts.map((post) => <PostCard key={post.id} post={post} />)
            )}
          </div>
        ) : activeTab === 'tienda' ? (
          <div className="max-w-[700px] mx-auto bg-white rounded-xl shadow-sm p-4 sm:p-6">
            <UserShop userId={id!} isOwnProfile={isOwnProfile} isDemo={isDemo} profile={profileData} />
          </div>
        ) : (
          <div className="max-w-[600px] mx-auto bg-white rounded-xl shadow-sm p-6">
            <h2 className="text-xl font-bold text-[#050505] mb-4">Acerca de {profileData.display_name}</h2>
            <div className="space-y-4">
              <div>
                <h3 className="font-semibold text-[#050505] mb-1">Biografía</h3>
                <p className="text-[#65676b] text-sm">{profileData.bio || 'Sin biografía'}</p>
              </div>
              <div className="border-t border-[#dadde1] pt-4">
                <h3 className="font-semibold text-[#050505] mb-1">Celular</h3>
                <p className="text-[#65676b] text-sm flex items-center gap-2">
                  <Phone className="w-4 h-4" />
                  {profileData.phone || 'Sin número'}</p>
              </div>
              <div className="border-t border-[#dadde1] pt-4">
                <h3 className="font-semibold text-[#050505] mb-1">Estado</h3>
                <p className="text-sm flex items-center gap-2">
                  <span className={`w-2.5 h-2.5 rounded-full ${profileData.is_active ? 'bg-green-500' : 'bg-gray-400'}`}></span>
                  <span className={profileData.is_active ? 'text-green-600' : 'text-[#65676b]'}>
                    {profileData.is_active ? 'Activo ahora' : 'Desconectado'}
                  </span>
                </p>
              </div>
              <div className="border-t border-[#dadde1] pt-4">
                <h3 className="font-semibold text-[#050505] mb-1">Se unió el</h3>
                <p className="text-[#65676b] text-sm">{new Date(profileData.created_at).toLocaleDateString('es-ES', { year: 'numeric', month: 'long', day: 'numeric' })}</p>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Edit modal */}
      {editing && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={() => setEditing(false)}>
          <div
            className="bg-white rounded-xl w-full max-w-[500px] max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between p-4 border-b border-[#dadde1] sticky top-0 bg-white">
              <h2 className="text-xl font-bold text-[#050505]">Editar perfil</h2>
              <button onClick={() => setEditing(false)} className="p-2 rounded-full hover:bg-[#f0f2f5] transition-colors">
                <X className="w-5 h-5 text-[#65676b]" />
              </button>
            </div>

            <div className="p-4 space-y-5">
              {/* Cover preview */}
              <div>
                <label className="text-sm font-semibold text-[#050505] block mb-2">Imagen de portada</label>
                <div className="relative h-32 rounded-lg overflow-hidden bg-gradient-to-r from-[#1877f2] to-[#42a5f5]">
                  {editCover && <img src={editCover} alt="portada" className="w-full h-full object-cover" />}
                  <label className="absolute bottom-2 right-2 bg-white/90 hover:bg-white p-2 rounded-full cursor-pointer transition-colors">
                    <Camera className="w-4 h-4 text-[#050505]" />
                    <input type="file" accept="image/*" className="hidden" onChange={(e) => handleAvatarFile(e, true)} />
                  </label>
                  {editCover && (
                    <button
                      onClick={() => setEditCover('')}
                      className="absolute top-2 right-2 bg-black/60 text-white p-1.5 rounded-full hover:bg-black/80 transition-colors"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              {/* Avatar preview */}
              <div>
                <label className="text-sm font-semibold text-[#050505] block mb-2">Foto de perfil</label>
                <div className="flex items-center gap-4">
                  <img
                    src={getAvatarUrl(editAvatar, editName)}
                    alt="Foto de perfil"
                    className="w-20 h-20 rounded-full object-cover border-2 border-[#dadde1]"
                  />
                  <label className="bg-[#e4e6eb] hover:bg-[#d8dadf] p-3 rounded-full cursor-pointer transition-colors">
                    <Upload className="w-5 h-5 text-[#050505]" />
                    <input type="file" accept="image/*" className="hidden" onChange={(e) => handleAvatarFile(e, false)} />
                  </label>
                  {editAvatar && (
                    <button
                      onClick={() => setEditAvatar('')}
                      className="text-sm text-red-600 hover:underline"
                    >
                      Quitar foto
                    </button>
                  )}
                </div>
                <p className="text-xs text-[#65676b] mt-1">También puedes pegar un enlace de imagen abajo.</p>
                <input
                  type="text"
                  placeholder="Enlace de foto de perfil (opcional)"
                  value={editAvatar.startsWith('data:') ? '' : editAvatar}
                  onChange={(e) => setEditAvatar(e.target.value)}
                  className="w-full mt-2 px-3 py-2 border border-[#dddfe2] rounded-lg text-sm outline-none focus:border-[#1877f2]"
                />
              </div>

              {/* Name */}
              <div>
                <label className="text-sm font-semibold text-[#050505] block mb-2">Nombre</label>
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full px-3 py-2.5 border border-[#dddfe2] rounded-lg text-base outline-none focus:border-[#1877f2] focus:ring-1 focus:ring-[#1877f2]"
                />
              </div>

              {/* Bio */}
              <div>
                <label className="text-sm font-semibold text-[#050505] block mb-2">Biografía</label>
                <textarea
                  value={editBio}
                  onChange={(e) => setEditBio(e.target.value)}
                  placeholder="Cuéntale al mundo sobre ti..."
                  rows={4}
                  className="w-full px-3 py-2.5 border border-[#dddfe2] rounded-lg text-base outline-none focus:border-[#1877f2] focus:ring-1 focus:ring-[#1877f2] resize-none"
                />
              </div>
            </div>

            <div className="p-4 border-t border-[#dadde1] flex justify-end gap-2 sticky bottom-0 bg-white">
              <button
                onClick={() => setEditing(false)}
                className="px-4 py-2 rounded-lg font-semibold text-[#050505] hover:bg-[#f0f2f5] transition-colors"
              >
                Cancelar
              </button>
              <button
                onClick={handleSave}
                disabled={saving}
                className="bg-[#1877f2] hover:bg-[#166fe5] text-white font-semibold px-5 py-2 rounded-lg transition-colors disabled:opacity-60 flex items-center gap-2"
              >
                {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                Guardar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Merchant application modal */}
      {showMerchantModal && (
        <MerchantApplicationModal
          onClose={() => setShowMerchantModal(false)}
          onSubmitted={(account) => {
            setMerchantAccount(account);
            setShowMerchantModal(false);
          }}
        />
      )}
    </div>
  );
}
