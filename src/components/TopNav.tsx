import { useAuth } from '@/context/AuthContext';
import { useNavigate } from 'react-router-dom';
import { profiles as profilesApi } from '@/lib/api';
import type { Profile } from '@/lib/supabase';
import { Search, Home, Users, MessageCircle, Menu, LogOut, Shield, Package, Clapperboard, ShoppingBag, Store, Megaphone, HeartHandshake, Film } from 'lucide-react';
import { getAvatarUrl } from '@/lib/utils';
import { profileRoute } from '@/lib/config';
import { useState, useRef, useEffect } from 'react';
import NotificationBell from '@/components/NotificationBell';
import ChatList from '@/components/ChatList';

const DEMO_SEARCH_PROFILES: Profile[] = [
  { id: 'demo-user-id', display_name: 'Usuario Demo', avatar_url: '', cover_url: '', bio: '', phone: '', account_type: 'adult', is_admin: false, is_verified_merchant: false, verified_at: null, is_private: false, is_active: true, last_seen: new Date().toISOString(), created_at: new Date().toISOString() },
  { id: 'demo-user-id-2', display_name: 'María González', avatar_url: '', cover_url: '', bio: 'Amante de la fotografía y los viajes.', phone: '', account_type: 'adult', is_admin: false, is_verified_merchant: false, verified_at: null, is_private: false, is_active: true, last_seen: new Date().toISOString(), created_at: new Date().toISOString() },
  { id: 'demo-user-id-3', display_name: 'Carlos Ramírez', avatar_url: '', cover_url: '', bio: 'Desarrollador de sitios web y entusiasta de la tecnología.', phone: '', account_type: 'adult', is_admin: false, is_verified_merchant: false, verified_at: null, is_private: false, is_active: true, last_seen: new Date().toISOString(), created_at: new Date().toISOString() },
  { id: 'demo-user-id-4', display_name: 'Ana Torres', avatar_url: '', cover_url: '', bio: 'Chef profesional. ¡La comida es arte!', phone: '', account_type: 'adult', is_admin: false, is_verified_merchant: false, verified_at: null, is_private: true, is_active: false, last_seen: new Date(Date.now() - 3600000).toISOString(), created_at: new Date().toISOString() },
  { id: 'demo-user-id-5', display_name: 'Luis Méndez', avatar_url: '', cover_url: '', bio: 'Músico y compositor.', phone: '', account_type: 'adult', is_admin: false, is_verified_merchant: false, verified_at: null, is_private: false, is_active: true, last_seen: new Date().toISOString(), created_at: new Date().toISOString() },
  { id: 'demo-user-id-6', display_name: 'Sofía Castro', avatar_url: '', cover_url: '', bio: 'Diseñadora gráfica freelance.', phone: '', account_type: 'adult', is_admin: false, is_verified_merchant: false, verified_at: null, is_private: false, is_active: false, last_seen: new Date(Date.now() - 86400000).toISOString(), created_at: new Date().toISOString() },
  { id: 'demo-user-id-7', display_name: 'Diego Fernández', avatar_url: '', cover_url: '', bio: 'Arquitecto y amante del café.', phone: '', account_type: 'adult', is_admin: false, is_verified_merchant: false, verified_at: null, is_private: false, is_active: true, last_seen: new Date().toISOString(), created_at: new Date().toISOString() },
];

export default function TopNav() {
  const { profile, signOut, isDemo } = useAuth();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Profile[]>([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [showChatList, setShowChatList] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (profile?.is_admin) setIsAdmin(true);
  }, [profile]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (!searchQuery.trim()) {
      setSearchResults([]);
      return;
    }

    if (isDemo) {
      const filtered = DEMO_SEARCH_PROFILES.filter((p) =>
        p.display_name.toLowerCase().includes(searchQuery.toLowerCase())
      );
      setSearchResults(filtered);
      return;
    }

    const timer = setTimeout(async () => {
      const { data } = await profilesApi.search(searchQuery);
      if (data) setSearchResults(data.results);
    }, 250);

    return () => clearTimeout(timer);
  }, [searchQuery, isDemo]);

  const handleSelectProfile = (id: string) => {
    navigate(profileRoute(id));
    setSearchQuery('');
    setSearchOpen(false);
  };

  return (
    <header className="sticky top-0 z-50 bg-white shadow-sm h-14 flex items-center px-4">
      <div className="w-full max-w-[1120px] mx-auto flex items-center justify-between gap-4">
        {/* Left: logo + search */}
        <div className="flex items-center gap-2 flex-1">
          <button
            onClick={() => navigate('/')}
            className="text-[#D4AF37] text-3xl font-bold shrink-0"
          >
            FaceToFace
          </button>
        </div>

        {/* Mobile: notification bell */}
        <div className="md:hidden flex items-center gap-1">
          <button
            onClick={() => navigate('/marketplace')}
            className="p-2 rounded-lg hover:bg-[#f0f2f5] transition-colors text-[#65676b] hover:text-green-600"
            title="Marketplace"
          >
            <Store className="w-5 h-5" />
          </button>
          <button
            onClick={() => setShowChatList(true)}
            className="p-2 rounded-lg hover:bg-[#f0f2f5] transition-colors text-[#65676b] hover:text-[#1877f2]"
            title="Mensajes"
          >
            <MessageCircle className="w-5 h-5" />
          </button>
          <NotificationBell />
        </div>

        {/* Center: search + quick access tabs */}
        <div className="hidden md:flex items-center gap-3">
          <nav className="flex items-center gap-1">
            <button
              onClick={() => navigate('/')}
              className="px-6 py-2 rounded-lg hover:bg-[#f0f2f5] transition-colors text-[#1877f2] relative group"
              title="Inicio"
            >
              <Home className="w-6 h-6 mx-auto" />
              <span className="absolute bottom-0 left-0 right-0 h-1 bg-[#1877f2] rounded-t-md"></span>
            </button>
            <button
              onClick={() => navigate('/videos')}
              className="px-6 py-2 rounded-lg hover:bg-[#f0f2f5] transition-colors text-[#65676b] hover:text-[#1877f2]"
              title="Videos"
            >
              <Clapperboard className="w-6 h-6 mx-auto" />
            </button>
            <button
              onClick={() => navigate('/marketplace')}
              className="px-6 py-2 rounded-lg hover:bg-[#f0f2f5] transition-colors text-[#65676b] hover:text-green-600"
              title="Marketplace"
            >
              <Store className="w-6 h-6 mx-auto" />
            </button>
          </nav>
          <div className="relative w-[220px] lg:w-[260px]" ref={searchRef}>
            <div className="flex items-center bg-[#f0f2f5] rounded-full px-3 py-2 gap-2 focus-within:ring-1 focus-within:ring-[#1877f2] transition-all">
              <Search className="w-4 h-4 text-[#65676b] shrink-0" />
              <input
                type="text"
                placeholder="Buscar en FaceToFace"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSearchOpen(true);
                }}
                onFocus={() => setSearchOpen(true)}
                className="bg-transparent outline-none text-sm w-full text-[#050505] placeholder:text-[#65676b]"
              />
              {searchQuery && (
                <button
                  onClick={() => {
                    setSearchQuery('');
                    setSearchResults([]);
                  }}
                  className="text-[#65676b] hover:text-[#050505] shrink-0"
                >
                  <span className="text-lg leading-none">×</span>
                </button>
              )}
            </div>

            {searchOpen && searchQuery.trim() && (
              <div className="absolute top-12 left-0 right-0 bg-white rounded-xl shadow-[0_2px_4px_rgba(0,0,0,0.1),0_8px_16px_rgba(0,0,0,0.15)] py-2 z-50 max-h-[400px] overflow-y-auto">
                {searchResults.length === 0 ? (
                  <p className="px-4 py-6 text-center text-sm text-[#65676b]">
                    No se encontraron personas para "{searchQuery}".
                  </p>
                ) : (
                  searchResults.map((result) => (
                    <button
                      key={result.id}
                      onClick={() => handleSelectProfile(result.id)}
                      className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-[#f0f2f5] transition-colors text-left"
                    >
                      <div className="relative shrink-0">
                        <img
                          src={getAvatarUrl(result.avatar_url, result.display_name)}
                          alt={result.display_name}
                          className="w-9 h-9 rounded-full object-cover"
                        />
                        {result.is_active && (
                          <span className="absolute bottom-0 right-0 w-3 h-3 bg-green-500 rounded-full border-2 border-white"></span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="font-semibold text-sm text-[#050505] truncate">{result.display_name}</p>
                        {result.bio && (
                          <p className="text-xs text-[#65676b] truncate">{result.bio}</p>
                        )}
                      </div>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right: profile + menu */}
        <div className="flex items-center gap-2 flex-1 justify-end">
          <div className="relative" ref={menuRef}>
            <button
              onClick={() => setMenuOpen(!menuOpen)}
              className="flex items-center gap-2 p-1 rounded-full hover:bg-[#f0f2f5] transition-colors"
            >
              <img
                src={getAvatarUrl(profile?.avatar_url || '', profile?.display_name || '')}
                alt="perfil"
                className="w-9 h-9 rounded-full object-cover"
              />
              <span className="hidden lg:inline text-sm font-medium text-[#050505] max-w-[120px] truncate">
                {profile?.display_name}
              </span>
              <Menu className="w-4 h-4 text-[#65676b] hidden lg:block" />
            </button>

            {menuOpen && (
              <div className="absolute right-0 top-12 w-64 bg-white rounded-xl shadow-[0_2px_4px_rgba(0,0,0,0.1),0_8px_16px_rgba(0,0,0,0.1)] py-2 z-50">
                <button
                  onClick={() => {
                    navigate(profileRoute(profile?.id || ''));
                    setMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-[#f0f2f5] transition-colors text-left"
                >
                  <img
                    src={getAvatarUrl(profile?.avatar_url || '', profile?.display_name || '')}
                    alt="perfil"
                    className="w-9 h-9 rounded-full object-cover"
                  />
                  <div>
                    <p className="font-semibold text-sm text-[#050505]">{profile?.display_name}</p>
                    <p className="text-xs text-[#65676b]">Ver tu perfil</p>
                  </div>
                </button>
                <div className="my-2 border-t border-[#dadde1]"></div>
                <button
                  onClick={() => {
                    navigate('/videos');
                    setMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-[#f0f2f5] transition-colors text-left"
                >
                  <Clapperboard className="w-5 h-5 text-[#1877f2]" />
                  <span className="text-sm font-medium text-[#050505]">Videos</span>
                </button>
                <button
                  onClick={() => {
                    navigate('/series');
                    setMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-[#f0f2f5] transition-colors text-left"
                >
                  <Film className="w-5 h-5 text-purple-600" />
                  <span className="text-sm font-medium text-[#050505]">Series y Documentales</span>
                </button>
                <button
                  onClick={() => {
                    navigate('/marketplace');
                    setMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-[#f0f2f5] transition-colors text-left"
                >
                  <Store className="w-5 h-5 text-green-600" />
                  <span className="text-sm font-medium text-[#050505]">Marketplace</span>
                </button>
                <button
                  onClick={() => {
                    navigate('/amigos');
                    setMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-[#f0f2f5] transition-colors text-left"
                >
                  <Users className="w-5 h-5 text-[#1877f2]" />
                  <span className="text-sm font-medium text-[#050505]">Amigos</span>
                </button>
                <button
                  onClick={() => {
                    navigate('/anuncios');
                    setMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-[#f0f2f5] transition-colors text-left"
                >
                  <Megaphone className="w-5 h-5 text-amber-500" />
                  <span className="text-sm font-medium text-[#050505]">Publicidad</span>
                </button>
                <button
                  onClick={() => {
                    navigate('/donaciones');
                    setMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-[#f0f2f5] transition-colors text-left"
                >
                  <HeartHandshake className="w-5 h-5 text-pink-600" />
                  <span className="text-sm font-medium text-[#050505]">Apoyo comunitario</span>
                </button>
                <button
                  onClick={() => {
                    navigate('/pedidos');
                    setMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-[#f0f2f5] transition-colors text-left"
                >
                  <Package className="w-5 h-5 text-green-600" />
                  <span className="text-sm font-medium text-[#050505]">Mis pedidos</span>
                </button>
                {isAdmin && (
                  <button
                    onClick={() => {
                      navigate('/admin');
                      setMenuOpen(false);
                    }}
                    className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-[#f0f2f5] transition-colors text-left"
                  >
                    <Shield className="w-5 h-5 text-red-600" />
                    <span className="text-sm font-medium text-[#050505]">Panel de administración</span>
                  </button>
                )}
                <button
                  onClick={() => {
                    signOut();
                    setMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-[#f0f2f5] transition-colors text-left"
                >
                  <LogOut className="w-5 h-5 text-[#65676b]" />
                  <span className="text-sm font-medium text-[#050505]">Cerrar sesión</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {showChatList && (
        <ChatList isDemo={isDemo} onClose={() => setShowChatList(false)} />
      )}
    </header>
  );
}
