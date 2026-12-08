import { useState, useEffect, useRef, useCallback } from 'react';
import { conversations as conversationsApi, messages as messagesApi, subscribeToRealtime } from '@/lib/api';
import type { Message, Profile } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { getAvatarUrl } from '@/lib/utils';
import { X, Send, Loader2, ArrowLeft } from 'lucide-react';

type Props = {
  otherUser: Profile;
  productId?: string | null;
  productTitle?: string;
  isDemo: boolean;
  onClose: () => void;
};

export default function ChatModal({ otherUser, productId, productTitle, isDemo, onClose }: Props) {
  const { user, profile } = useAuth();
  const commerceRestricted = Boolean(productId && (profile?.account_type === 'youth' || otherUser.account_type === 'youth'));
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const demoIdRef = useRef(0);

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages, scrollToBottom]);

  useEffect(() => {
    const init = async () => {
      if (!user) return;

      if (isDemo || commerceRestricted) {
        setMessages([]);
        setLoading(false);
        return;
      }

      // Busca o crea la conversación
      const { data: existing } = await conversationsApi.create(otherUser.id, productId ?? null);
      let convId: string;

      if (existing?.conversation) {
        convId = existing.conversation.id;
      } else {
        console.error('Error creating conversation');
        setLoading(false);
        return;
      }

      setConversationId(convId);

      // Fetch messages
      const { data: msgsData } = await conversationsApi.getMessages(convId);
      const msgs = msgsData?.messages ?? [];
      setMessages(msgs);
      setLoading(false);

      // Marca como leídos los mensajes del otro usuario
      if (msgs.length > 0) {
        await messagesApi.markRead(convId);
      }

      // Se suscribe a los mensajes nuevos vía SSE
      const unsubscribe = subscribeToRealtime({
        onMessage: (msgConvId) => {
          if (msgConvId !== convId) return;
          conversationsApi.getMessages(convId).then(({ data }) => {
            if (data) setMessages(data.messages);
          });
          messagesApi.markRead(convId);
        },
      });

      return () => unsubscribe();
    };

    init();
  }, [user, otherUser.id, otherUser.account_type, productId, isDemo, commerceRestricted]);

  const handleSend = async () => {
    const text = input.trim();
    if (!text || !user || sending || commerceRestricted) return;

    setSending(true);

    if (isDemo) {
      const demoMsg: Message = {
        id: `demo-${demoIdRef.current++}`,
        conversation_id: 'demo',
        sender_id: user.id,
        content: text,
        read: false,
        created_at: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, demoMsg]);

      // Simulate a reply after 2 seconds
      setTimeout(() => {
        const reply: Message = {
          id: `demo-${demoIdRef.current++}`,
          conversation_id: 'demo',
          sender_id: otherUser.id,
          content: '¡Gracias por tu interés! Estoy disponible para negociar.',
          read: true,
          created_at: new Date().toISOString(),
        };
        setMessages((prev) => [...prev, reply]);
      }, 2000);

      setInput('');
      setSending(false);
      return;
    }

    if (!conversationId) {
      setSending(false);
      return;
    }

    const tempMsg: Message = {
      id: `temp-${Date.now()}`,
      conversation_id: conversationId,
      sender_id: user.id,
      content: text,
      read: false,
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, tempMsg]);
    setInput('');

    const { data, error } = await messagesApi.send(conversationId, text);

    if (!error && data) {
      setMessages((prev) =>
        prev.map((m) => (m.id === tempMsg.id ? data.message : m)),
      );
    } else if (error) {
      setMessages((prev) => prev.filter((m) => m.id !== tempMsg.id));
      alert('Error al enviar el mensaje: ' + error);
    }

    setSending(false);
  };

  const formatTime = (dateStr: string) => {
    const date = new Date(dateStr);
    const now = new Date();
    const diff = now.getTime() - date.getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return 'ahora';
    if (mins < 60) return `${mins}min`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return date.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
    return date.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
  };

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
        <div className="flex items-center gap-3 p-3 border-b border-[#dadde1] bg-white shrink-0">
          <button
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-[#f0f2f5] transition-colors"
          >
            <ArrowLeft className="w-5 h-5 text-[#65676b]" />
          </button>
          <div className="relative">
            <img
              src={getAvatarUrl(otherUser.avatar_url, otherUser.display_name)}
              alt={otherUser.display_name}
              className="w-10 h-10 rounded-full object-cover"
            />
            {otherUser.is_active && (
              <span className="absolute bottom-0 right-0 w-3 h-3 bg-green-500 rounded-full border-2 border-white"></span>
            )}
          </div>
          <div className="flex-1 min-w-0">
            <h2 className="font-semibold text-sm text-[#050505] truncate">{otherUser.display_name}</h2>
            <p className="text-xs text-[#65676b]">
              {otherUser.is_active ? 'En línea' : 'Desconectado'}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-[#f0f2f5] transition-colors"
          >
            <X className="w-5 h-5 text-[#65676b]" />
          </button>
        </div>

        {/* Product context banner */}
        {productTitle && (
          <div className="px-4 py-2 bg-[#e7f3ff] border-b border-[#dadde1] shrink-0">
            <p className="text-xs text-[#65676b]">Sobre el producto:</p>
            <p className="text-sm font-semibold text-[#050505] truncate">{productTitle}</p>
          </div>
        )}

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2 bg-[#f0f2f5]">
          {commerceRestricted ? (
            <div className="flex items-center justify-center h-full text-center p-6">
              <div>
                <p className="font-semibold text-[#050505]">Conversación comercial no disponible</p>
                <p className="text-sm text-[#65676b] mt-2">Las Cuentas Juveniles no pueden participar en conversaciones directas sobre productos.</p>
              </div>
            </div>
          ) : loading ? (
            <div className="flex items-center justify-center h-full">
              <Loader2 className="w-6 h-6 animate-spin text-[#1877f2]" />
            </div>
          ) : messages.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-center gap-2">
              <img
                src={getAvatarUrl(otherUser.avatar_url, otherUser.display_name)}
                alt={otherUser.display_name}
                className="w-16 h-16 rounded-full object-cover"
              />
              <p className="text-sm font-semibold text-[#050505]">{otherUser.display_name}</p>
              <p className="text-xs text-[#65676b] max-w-[250px]">
                Inicia la conversación. Saluda y negocia el producto que te interesa.
              </p>
            </div>
          ) : (
            messages.map((msg, idx) => {
              const isOwn = msg.sender_id === user?.id;
              const showAvatar = !isOwn && (idx === 0 || messages[idx - 1].sender_id !== msg.sender_id);
              return (
                <div
                  key={msg.id}
                  className={`flex items-end gap-1.5 ${isOwn ? 'justify-end' : 'justify-start'}`}
                >
                  {!isOwn && (
                    <div className="w-7 h-7 shrink-0">
                      {showAvatar && (
                        <img
                          src={getAvatarUrl(otherUser.avatar_url, otherUser.display_name)}
                          alt={otherUser.display_name}
                          className="w-7 h-7 rounded-full object-cover"
                        />
                      )}
                    </div>
                  )}
                  <div
                    className={`max-w-[75%] px-3.5 py-2 rounded-2xl ${
                      isOwn
                        ? 'bg-[#1877f2] text-white rounded-br-md'
                        : 'bg-white text-[#050505] rounded-bl-md shadow-sm'
                    }`}
                  >
                    <p className="text-sm break-words whitespace-pre-wrap">{msg.content}</p>
                    <p
                      className={`text-[10px] mt-0.5 text-right ${
                        isOwn ? 'text-blue-100' : 'text-[#65676b]'
                      }`}
                    >
                      {formatTime(msg.created_at)}
                    </p>
                  </div>
                </div>
              );
            })
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Input */}
        {!commerceRestricted && <div className="p-3 border-t border-[#dadde1] bg-white shrink-0">
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSend();
                }
              }}
              placeholder="Escribe un mensaje..."
              className="flex-1 bg-[#f0f2f5] rounded-full px-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[#1877f2] transition-all text-[#050505] placeholder:text-[#65676b]"
            />
            <button
              onClick={handleSend}
              disabled={!input.trim() || sending}
              className="w-10 h-10 rounded-full bg-[#1877f2] hover:bg-[#166fe5] text-white flex items-center justify-center transition-colors disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
            >
              {sending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>}
      </div>
    </div>
  );
}
