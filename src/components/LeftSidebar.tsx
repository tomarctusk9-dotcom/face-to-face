import { useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useNavigate } from 'react-router-dom';
import { Users, MessageCircle, Bell, Calendar, Flag, Bookmark, Clock, ChevronDown, Download, Clapperboard } from 'lucide-react';
import { getAvatarUrl } from '@/lib/utils';
import { profileRoute } from '@/lib/config';
import ChatList from '@/components/ChatList';

export default function LeftSidebar() {
  const { profile, isDemo } = useAuth();
  const navigate = useNavigate();
  const [showChatList, setShowChatList] = useState(false);
  const [showMore, setShowMore] = useState(false);

  const menuItems = [
    { icon: Users, label: 'Amigos', color: '#1877f2', route: '/amigos' },
    { icon: MessageCircle, label: 'Mensajes', color: '#1877f2', route: null },
    { icon: Bell, label: 'Notificaciones', color: '#e41e3f', route: '/notificaciones' },
    { icon: Clapperboard, label: 'Videos', color: '#1877f2', route: '/videos' },
    { icon: Calendar, label: 'Eventos', color: '#e41e3f', route: '/eventos' },
    { icon: Flag, label: 'Páginas', color: '#f5a623', route: '/paginas' },
    { icon: Bookmark, label: 'Guardado', color: '#9d55c8', route: '/guardado' },
    { icon: Clock, label: 'Recuerdos', color: '#1877f2', route: '/recuerdos' },
  ];

  const moreItems = [
    { label: 'Mis pedidos', route: '/pedidos' },
    { label: 'Términos y condiciones', route: '/terminos' },
    { label: 'Aviso de privacidad', route: '/privacidad' },
  ];

  return (
    <aside className="hidden lg:block w-[300px] shrink-0 pt-4 pr-2">
      <nav className="space-y-0.5 sticky top-[60px]">
        <button
          onClick={() => navigate(profileRoute(profile?.id || ''))}
          className="w-full flex items-center gap-3 p-2 rounded-lg hover:bg-[#f0f2f5] transition-colors"
        >
          <img
            src={getAvatarUrl(profile?.avatar_url || '', profile?.display_name || '')}
            alt="perfil"
            className="w-9 h-9 rounded-full object-cover"
          />
          <span className="font-medium text-sm text-[#050505]">{profile?.display_name}</span>
        </button>

        {menuItems.map((item, i) => (
          <button
            key={i}
            onClick={() => (item.route ? navigate(item.route) : setShowChatList(true))}
            className="w-full flex items-center gap-3 p-2 rounded-lg hover:bg-[#f0f2f5] transition-colors"
          >
            <item.icon className="w-6 h-6" style={{ color: item.color }} />
            <span className="font-medium text-sm text-[#050505]">{item.label}</span>
          </button>
        ))}

        <button
          onClick={() => setShowMore((v) => !v)}
          className="w-full flex items-center gap-3 p-2 rounded-lg hover:bg-[#f0f2f5] transition-colors"
        >
          <div className="w-6 h-6 rounded-full bg-[#e4e6eb] flex items-center justify-center">
            <ChevronDown className={`w-4 h-4 text-[#65676b] transition-transform ${showMore ? 'rotate-180' : ''}`} />
          </div>
          <span className="font-medium text-sm text-[#050505]">Ver más</span>
        </button>

        {showMore && moreItems.map((item) => (
          <button
            key={item.route}
            onClick={() => navigate(item.route)}
            className="w-full flex items-center gap-3 p-2 pl-11 rounded-lg hover:bg-[#f0f2f5] transition-colors"
          >
            <span className="font-medium text-sm text-[#050505]">{item.label}</span>
          </button>
        ))}

        <a
          href="/facetoface-backup.zip"
          download
          className="w-full flex items-center gap-3 p-2 rounded-lg hover:bg-[#f0f2f5] transition-colors group"
        >
          <div className="w-6 h-6 rounded-full bg-[#1877f2]/10 flex items-center justify-center group-hover:bg-[#1877f2]/20 transition-colors">
            <Download className="w-4 h-4 text-[#1877f2]" />
          </div>
          <span className="font-medium text-sm text-[#1877f2]">Descargar respaldo comprimido</span>
        </a>
      </nav>

      {showChatList && <ChatList isDemo={isDemo} onClose={() => setShowChatList(false)} />}
    </aside>
  );
}
