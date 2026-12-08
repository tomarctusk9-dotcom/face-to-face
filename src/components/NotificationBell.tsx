import { useState, useEffect, useRef, useCallback } from 'react';
import { notifications as notificationsApi, subscribeToRealtime } from '@/lib/api';
import type { NotificationWithRelations } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { useNavigate } from 'react-router-dom';
import { getAvatarUrl, timeAgo } from '@/lib/utils';
import { profileRoute } from '@/lib/config';
import { Bell, ThumbsUp, MessageCircle, ShoppingBag } from 'lucide-react';

const DEMO_NOTIFICATIONS: NotificationWithRelations[] = [
  {
    id: 'dn1',
    user_id: 'demo-user-id',
    actor_id: 'demo-user-id-2',
    post_id: 'demo-post-1',
    type: 'like',
    read: false,
    created_at: new Date(Date.now() - 1000 * 60 * 3).toISOString(),
    actor: { id: 'demo-user-id-2', display_name: 'María González', avatar_url: '' },
    post: { id: 'demo-post-1', content: '¡Bienvenido a FaceToFace!' },
  },
  {
    id: 'dn2',
    user_id: 'demo-user-id',
    actor_id: 'demo-user-id-3',
    post_id: 'demo-post-1',
    type: 'comment',
    read: false,
    created_at: new Date(Date.now() - 1000 * 60 * 2).toISOString(),
    actor: { id: 'demo-user-id-3', display_name: 'Carlos Ramírez', avatar_url: '' },
    post: { id: 'demo-post-1', content: '¡Bienvenido a FaceToFace!' },
  },
  {
    id: 'dn3',
    user_id: 'demo-user-id',
    actor_id: 'demo-user-id-4',
    post_id: 'demo-post-1',
    type: 'like',
    read: true,
    created_at: new Date(Date.now() - 1000 * 60 * 60).toISOString(),
    actor: { id: 'demo-user-id-4', display_name: 'Ana Torres', avatar_url: '' },
    post: { id: 'demo-post-1', content: '¡Bienvenido a FaceToFace!' },
  },
];

export default function NotificationBell() {
  const { user, isDemo } = useAuth();
  const navigate = useNavigate();
  const [notifications, setNotifications] = useState<NotificationWithRelations[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const ref = useRef<HTMLDivElement>(null);

  const fetchNotifications = useCallback(async () => {
    if (isDemo) {
      setNotifications(DEMO_NOTIFICATIONS);
      setLoading(false);
      return;
    }
    const { data } = await notificationsApi.list();
    if (data) setNotifications(data.notifications);
    setLoading(false);
  }, [isDemo]);

  useEffect(() => {
    if (!user) return;
    fetchNotifications();

    if (isDemo) return;

    const unsubscribe = subscribeToRealtime({
      onNotification: () => fetchNotifications(),
    });

    return () => unsubscribe();
  }, [user, isDemo, fetchNotifications]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const markAllRead = async () => {
    if (isDemo) {
      setNotifications(notifications.map((n) => ({ ...n, read: true })));
      return;
    }
    await notificationsApi.markRead();
    fetchNotifications();
  };

  const handleNotificationClick = (notif: NotificationWithRelations) => {
    if (!isDemo) {
      notificationsApi.markRead();
    }
    setNotifications((prev) => prev.map((n) => (n.id === notif.id ? { ...n, read: true } : n)));
    if (notif.type === 'purchase') {
      navigate('/pedidos');
    } else {
      navigate(profileRoute(notif.actor_id));
    }
    setOpen(false);
  };

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => {
          setOpen(!open);
          if (!open && unreadCount > 0) markAllRead();
        }}
        className={`relative p-2 rounded-full hover:bg-[#f0f2f5] transition-colors ${open ? 'bg-[#e4e6eb]' : ''}`}
        title="Notificaciones"
      >
        <Bell className={`w-6 h-6 ${open ? 'text-[#1877f2]' : 'text-[#65676b]'}`} />
        {unreadCount > 0 && (
          <span className="absolute top-0 right-0 bg-red-500 text-white text-[10px] font-bold rounded-full min-w-[18px] h-[18px] flex items-center justify-center px-1 border-2 border-white">
            {unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-12 w-[360px] max-w-[calc(100vw-2rem)] bg-white rounded-xl shadow-[0_2px_4px_rgba(0,0,0,0.1),0_8px_16px_rgba(0,0,0,0.15)] z-50 overflow-hidden">
          <div className="px-4 py-3 border-b border-[#dadde1]">
            <h3 className="font-bold text-lg text-[#050505]">Notificaciones</h3>
          </div>
          <div className="max-h-[400px] overflow-y-auto">
            {loading ? (
              <div className="flex items-center justify-center py-8">
                <div className="w-6 h-6 border-2 border-[#1877f2] border-t-transparent rounded-full animate-spin" />
              </div>
            ) : notifications.length === 0 ? (
              <div className="py-8 text-center">
                <Bell className="w-10 h-10 text-[#dadde1] mx-auto mb-2" />
                <p className="text-[#65676b] text-sm">No tienes notificaciones todavía.</p>
              </div>
            ) : (
              notifications.map((notif) => (
                <button
                  key={notif.id}
                  onClick={() => handleNotificationClick(notif)}
                  className={`w-full flex items-start gap-3 px-4 py-3 hover:bg-[#f0f2f5] transition-colors text-left border-b border-[#f0f2f5] last:border-0 ${!notif.read ? 'bg-[#e7f3ff]' : ''}`}
                >
                  <div className="relative shrink-0">
                    <img
                      src={getAvatarUrl(notif.actor?.avatar_url || '', notif.actor?.display_name || '')}
                      alt={notif.actor?.display_name}
                      className="w-10 h-10 rounded-full object-cover"
                    />
                    <span className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-[#1877f2] flex items-center justify-center border-2 border-white">
                      {notif.type === 'like' ? (
                        <ThumbsUp className="w-2.5 h-2.5 text-white fill-white" />
                      ) : notif.type === 'purchase' ? (
                        <ShoppingBag className="w-2.5 h-2.5 text-white" />
                      ) : (
                        <MessageCircle className="w-2.5 h-2.5 text-white fill-white" />
                      )}
                    </span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-[#050505]">
                      <span className="font-semibold">{notif.actor?.display_name || 'Alguien'}</span>{' '}
                      {notif.type === 'like' ? 'le dio Me gusta a tu publicación' : notif.type === 'comment' ? 'comentó en tu publicación' : notif.type === 'friend_request' ? 'te envió una solicitud de amistad' : notif.type === 'purchase' ? 'compró uno de tus productos' : 'aceptó tu solicitud de amistad'}
                    </p>
                    {notif.post?.content && (
                      <p className="text-xs text-[#65676b] mt-0.5 truncate">
                        "{notif.post.content.substring(0, 60)}{notif.post.content.length > 60 ? '...' : ''}"
                      </p>
                    )}
                    <p className="text-xs text-[#65676b] mt-1">{timeAgo(notif.created_at)}</p>
                  </div>
                  {!notif.read && (
                    <span className="w-2.5 h-2.5 bg-[#1877f2] rounded-full shrink-0 mt-1.5"></span>
                  )}
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
