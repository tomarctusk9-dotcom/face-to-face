import { useState, useEffect, useCallback } from 'react';
import { notifications as notificationsApi, subscribeToRealtime } from '@/lib/api';
import type { NotificationWithRelations } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { useNavigate } from 'react-router-dom';
import { getAvatarUrl, timeAgo } from '@/lib/utils';
import { profileRoute } from '@/lib/config';
import { Bell, ThumbsUp, MessageCircle, UserPlus, UserCheck, ShoppingBag } from 'lucide-react';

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
    type: 'friend_request',
    read: true,
    created_at: new Date(Date.now() - 1000 * 60 * 60).toISOString(),
    actor: { id: 'demo-user-id-4', display_name: 'Ana Torres', avatar_url: '' },
    post: null,
  },
];

function notifText(type: string): string {
  if (type === 'like') return 'le dio Me gusta a tu publicación';
  if (type === 'comment') return 'comentó en tu publicación';
  if (type === 'friend_request') return 'te envió una solicitud de amistad';
  if (type === 'purchase') return 'compró uno de tus productos';
  return 'aceptó tu solicitud de amistad';
}

function notifIcon(type: string) {
  if (type === 'like') return <ThumbsUp className="w-2.5 h-2.5 text-white fill-white" />;
  if (type === 'comment') return <MessageCircle className="w-2.5 h-2.5 text-white fill-white" />;
  if (type === 'friend_request') return <UserPlus className="w-2.5 h-2.5 text-white" />;
  if (type === 'purchase') return <ShoppingBag className="w-2.5 h-2.5 text-white" />;
  return <UserCheck className="w-2.5 h-2.5 text-white" />;
}

export default function NotificationsPage() {
  const { user, isDemo } = useAuth();
  const navigate = useNavigate();
  const [notifications, setNotifications] = useState<NotificationWithRelations[]>([]);
  const [loading, setLoading] = useState(true);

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
    const unsubscribe = subscribeToRealtime({ onNotification: () => fetchNotifications() });
    return () => unsubscribe();
  }, [user, isDemo, fetchNotifications]);

  const handleNotificationClick = (notif: NotificationWithRelations) => {
    if (!isDemo) notificationsApi.markRead();
    setNotifications((prev) => prev.map((n) => (n.id === notif.id ? { ...n, read: true } : n)));
    if (notif.type === 'friend_request' || notif.type === 'friend_accept') navigate('/amigos');
    else if (notif.type === 'purchase') navigate('/pedidos');
    else navigate(profileRoute(notif.actor_id));
  };

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <div className="min-h-screen bg-[#f0f2f5] flex flex-col">
      <div className="w-full max-w-[680px] mx-auto px-4 py-6 flex-1">
        <div className="flex items-center justify-between mb-4">
          <h1 className="text-2xl font-bold text-[#050505]">Notificaciones</h1>
          {unreadCount > 0 && (
            <span className="text-sm text-[#65676b]">{unreadCount} sin leer</span>
          )}
        </div>

        <div className="bg-white rounded-xl shadow-sm overflow-hidden">
          {loading ? (
            <div className="flex items-center justify-center py-20">
              <div className="w-8 h-8 border-2 border-[#1877f2] border-t-transparent rounded-full animate-spin" />
            </div>
          ) : notifications.length === 0 ? (
            <div className="py-16 text-center">
              <Bell className="w-12 h-12 text-[#dadde1] mx-auto mb-3" />
              <p className="text-[#65676b]">No tienes notificaciones todavía.</p>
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
                    {notifIcon(notif.type)}
                  </span>
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-[#050505]">
                    <span className="font-semibold">{notif.actor?.display_name || 'Alguien'}</span>{' '}
                    {notifText(notif.type)}
                  </p>
                  {notif.post?.content && (
                    <p className="text-xs text-[#65676b] mt-0.5 truncate">
                      "{notif.post.content.substring(0, 60)}{notif.post.content.length > 60 ? '...' : ''}"
                    </p>
                  )}
                  <p className="text-xs text-[#65676b] mt-1">{timeAgo(notif.created_at)}</p>
                </div>
                {!notif.read && <span className="w-2.5 h-2.5 bg-[#1877f2] rounded-full shrink-0 mt-1.5" />}
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
