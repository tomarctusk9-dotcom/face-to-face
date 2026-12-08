import { useState, useEffect, useCallback } from 'react';
import { conversations as conversationsApi } from '@/lib/api';
import type { ConversationWithOtherUser, Profile } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { getAvatarUrl } from '@/lib/utils';
import { X, MessageCircle, Loader2, ArrowLeft } from 'lucide-react';
import ChatModal from '@/components/ChatModal';

type Props = {
  isDemo: boolean;
  onClose: () => void;
};

export default function ChatList({ isDemo, onClose }: Props) {
  const { user, profile } = useAuth();
  const [conversations, setConversations] = useState<ConversationWithOtherUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeChat, setActiveChat] = useState<Profile | null>(null);
  const [activeProductTitle, setActiveProductTitle] = useState<string | undefined>(undefined);

  const fetchConversations = useCallback(async () => {
    if (!user) return;
    if (isDemo) {
      setConversations([]);
      setLoading(false);
      return;
    }

    const { data, error } = await conversationsApi.list();
    if (error || !data) {
      setLoading(false);
      return;
    }

    setConversations(data.conversations);
    setLoading(false);
  }, [user, isDemo]);

  useEffect(() => {
    fetchConversations();
  }, [fetchConversations]);

  const handleOpenChat = (conv: ConversationWithOtherUser) => {
    if (conv.other_user) {
      setActiveChat(conv.other_user);
      setActiveProductTitle(undefined);
    }
  };

  const formatTime = (dateStr: string) => {
    const date = new Date(dateStr);
    const now = new Date();
    const diff = now.getTime() - date.getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return 'ahora';
    if (mins < 60) return `${mins}min`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h`;
    const days = Math.floor(hours / 24);
    if (days < 7) return `${days}d`;
    return date.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
  };

  if (activeChat) {
    return (
      <ChatModal
        otherUser={activeChat}
        productTitle={activeProductTitle}
        isDemo={isDemo}
        onClose={() => setActiveChat(null)}
      />
    );
  }

  return (
    <div
      className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-xl w-full max-w-[450px] h-[600px] max-h-[90vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-[#dadde1] shrink-0">
          <h2 className="text-lg font-bold text-[#050505]">Mensajes</h2>
          <button onClick={onClose} className="p-2 rounded-full hover:bg-[#f0f2f5] transition-colors">
            <X className="w-5 h-5 text-[#65676b]" />
          </button>
        </div>

        {/* Conversations list */}
        <div className="flex-1 overflow-y-auto">
          {loading ? (
            <div className="flex items-center justify-center h-full">
              <Loader2 className="w-6 h-6 animate-spin text-[#1877f2]" />
            </div>
          ) : conversations.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-center gap-3 p-8">
              <MessageCircle className="w-12 h-12 text-[#dadde1]" />
              <p className="text-[#65676b] text-sm">
                No tienes conversaciones todavía. Cuando contactes a un vendedor desde su tienda, la conversación aparecerá aquí.
              </p>
            </div>
          ) : (
            conversations.map((conv) => (
              <button
                key={conv.id}
                onClick={() => handleOpenChat(conv)}
                className="w-full flex items-center gap-3 px-4 py-3 hover:bg-[#f0f2f5] transition-colors text-left border-b border-[#f0f2f5]"
              >
                <div className="relative shrink-0">
                  <img
                    src={getAvatarUrl(conv.other_user?.avatar_url ?? '', conv.other_user?.display_name ?? 'U')}
                    alt={conv.other_user?.display_name ?? ''}
                    className="w-12 h-12 rounded-full object-cover"
                  />
                  {conv.other_user?.is_active && (
                    <span className="absolute bottom-0 right-0 w-3.5 h-3.5 bg-green-500 rounded-full border-2 border-white"></span>
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-semibold text-sm text-[#050505] truncate">
                      {conv.other_user?.display_name ?? 'Usuario'}
                    </p>
                    <span className="text-[10px] text-[#65676b] shrink-0">
                      {conv.last_message ? formatTime(conv.last_message.created_at) : formatTime(conv.created_at)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 mt-0.5">
                    <p className="text-xs text-[#65676b] truncate">
                      {conv.last_message?.content ?? 'Inicia la conversación'}
                    </p>
                    {conv.unread_count > 0 && (
                      <span className="bg-red-500 text-white text-[10px] font-bold w-5 h-5 rounded-full flex items-center justify-center shrink-0">
                        {conv.unread_count}
                      </span>
                    )}
                  </div>
                </div>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
