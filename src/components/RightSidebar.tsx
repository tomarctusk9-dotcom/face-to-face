import { useState, useEffect, useRef } from 'react';
import { profiles as profilesApi, products as productsApi, conversations as conversationsApi, subscribeToRealtime } from '@/lib/api';
import type { MarketplaceProduct } from '@/lib/api';
import type { Profile } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { getAvatarUrl } from '@/lib/utils';
import { profileRoute } from '@/lib/config';
import { useNavigate } from 'react-router-dom';
import { Search, X, Send, Phone, Video, MoreVertical, Circle, ShoppingBag, MessageSquare, Megaphone } from 'lucide-react';
import AdCard, { useApprovedAds } from '@/components/AdCard';

const DEMO_CONTACTS: Profile[] = [
  { id: 'demo-user-id-2', display_name: 'María González', avatar_url: '', cover_url: '', bio: 'Amante de la fotografía y los viajes', phone: '', account_type: 'adult', is_admin: false, is_verified_merchant: false, verified_at: null, is_active: true, last_seen: new Date().toISOString(), created_at: new Date().toISOString() },
  { id: 'demo-user-id-3', display_name: 'Carlos Ramírez', avatar_url: '', cover_url: '', bio: 'Desarrollador de sitios web y entusiasta de la tecnología', phone: '', account_type: 'adult', is_admin: false, is_verified_merchant: false, verified_at: null, is_active: true, last_seen: new Date().toISOString(), created_at: new Date().toISOString() },
  { id: 'demo-user-id-5', display_name: 'Luis Méndez', avatar_url: '', cover_url: '', bio: 'Músico y compositor', phone: '', account_type: 'adult', is_admin: false, is_verified_merchant: false, verified_at: null, is_active: true, last_seen: new Date().toISOString(), created_at: new Date().toISOString() },
  { id: 'demo-user-id-7', display_name: 'Diego Fernández', avatar_url: '', cover_url: '', bio: 'Arquitecto y amante del café', phone: '', account_type: 'adult', is_admin: false, is_verified_merchant: false, verified_at: null, is_active: true, last_seen: new Date().toISOString(), created_at: new Date().toISOString() },
  { id: 'demo-user-id-4', display_name: 'Ana Torres', avatar_url: '', cover_url: '', bio: 'Chef profesional. ¡La comida es arte!', phone: '', account_type: 'adult', is_admin: false, is_verified_merchant: false, verified_at: null, is_active: false, last_seen: new Date(Date.now() - 3600000).toISOString(), created_at: new Date().toISOString() },
  { id: 'demo-user-id-6', display_name: 'Sofía Castro', avatar_url: '', cover_url: '', bio: 'Diseñadora gráfica independiente', phone: '', account_type: 'adult', is_admin: false, is_verified_merchant: false, verified_at: null, is_active: false, last_seen: new Date(Date.now() - 86400000).toISOString(), created_at: new Date().toISOString() },
];

type ChatMessage = {
  id: string;
  senderId: string;
  text: string;
  time: string;
};

const DEMO_CHAT_REPLIES: Record<string, string[]> = {
  default: ['¡Hola! ¿Cómo estás?', '¡Qué bueno verte por aquí!', 'Cuéntame, ¿qué has hecho hoy?'],
  greeting: ['¡Hola! 😊', '¡Hey! ¿Qué tal?', '¡Qué gusto saludarte!'],
};

const DEMO_PRODUCTS: MarketplaceProduct[] = [
  { id: 'demo-p1', user_id: 'demo-user-id-2', title: 'Cámara réflex Canon EOS 250D', price: 420, description: 'Cámara con objetivo 18-55mm, casi nueva.', image_url: 'https://images.pexels.com/photos/90946/pexels-photo-90946.jpeg?auto=compress&cs=tinysrgb&w=600', created_at: new Date().toISOString(), like_count: 12, seller: { id: 'demo-user-id-2', display_name: 'María González', avatar_url: '', is_verified_merchant: true } },
  { id: 'demo-p2', user_id: 'demo-user-id-3', title: 'Auriculares Sony WH-1000XM4', price: 180, description: 'Cancelación de ruido. Usados 3 meses, perfectos.', image_url: 'https://images.pexels.com/photos/3394650/pexels-photo-3394650.jpeg?auto=compress&cs=tinysrgb&w=600', created_at: new Date().toISOString(), like_count: 8, seller: { id: 'demo-user-id-3', display_name: 'Carlos Ramírez', avatar_url: '', is_verified_merchant: true } },
  { id: 'demo-p3', user_id: 'demo-user-id-2', title: 'Bicicleta de montaña Trek', price: 350, description: 'Talla M, frenos de disco, menos de 1 año.', image_url: 'https://images.pexels.com/photos/100582/pexels-photo-100582.jpeg?auto=compress&cs=tinysrgb&w=600', created_at: new Date().toISOString(), like_count: 5, seller: { id: 'demo-user-id-2', display_name: 'María González', avatar_url: '', is_verified_merchant: true } },
];

function formatLastSeen(dateString: string): string {
  const date = new Date(dateString);
  const now = new Date();
  const diff = now.getTime() - date.getTime();
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return 'justo ahora';
  if (minutes < 60) return `hace ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `hace ${hours} h`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'ayer';
  if (days < 7) return `hace ${days} d`;
  return date.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
}

export default function RightSidebar() {
  const { isDemo } = useAuth();
  const [contacts, setContacts] = useState<Profile[]>([]);
  const [products, setProducts] = useState<MarketplaceProduct[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [chatOpen, setChatOpen] = useState<Profile | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [chatMinimized, setChatMinimized] = useState(false);
  const navigate = useNavigate();
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const sidebarAd = useApprovedAds(1)[0];

  useEffect(() => {
    if (isDemo) {
      setContacts(DEMO_CONTACTS);
      setProducts(DEMO_PRODUCTS);
      return;
    }

    const fetchContacts = async () => {
      const { data } = await profilesApi.contacts();
      if (data) setContacts(data.contacts as Profile[]);
    };
    fetchContacts();

    productsApi.listMarketplace().then(({ data }) => {
      if (data?.products) setProducts(data.products.slice(0, 4));
    });

    const unsubscribe = subscribeToRealtime({
      onPresenceUpdate: () => fetchContacts(),
    });

    return () => unsubscribe();
  }, [isDemo]);

  useEffect(() => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [chatMessages, isTyping]);

  const openChat = (contact: Profile) => {
    setChatOpen(contact);
    setChatMinimized(false);
    setChatMessages([
      { id: '1', senderId: contact.id, text: `¡Hola! ¿Cómo estás?`, time: new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }) },
    ]);
  };

  const closeChat = () => {
    setChatOpen(null);
    setChatMessages([]);
    setChatInput('');
    setIsTyping(false);
    setChatMinimized(false);
  };

  const sendMessage = () => {
    if (!chatInput.trim() || !chatOpen) return;

    const userMsg: ChatMessage = {
      id: 'me-' + Date.now(),
      senderId: 'me',
      text: chatInput.trim(),
      time: new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }),
    };
    setChatMessages((prev) => [...prev, userMsg]);
    const userText = chatInput.trim();
    setChatInput('');

    setIsTyping(true);
    setTimeout(() => {
      setIsTyping(false);
      const isGreeting = /\b(hola|hey|buenas|saludos)\b/i.test(userText);
      const replies = isGreeting ? DEMO_CHAT_REPLIES.greeting : DEMO_CHAT_REPLIES.default;
      const reply = replies[Math.floor(Math.random() * replies.length)];
      const botMsg: ChatMessage = {
        id: 'bot-' + Date.now(),
        senderId: chatOpen.id,
        text: reply,
        time: new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }),
      };
      setChatMessages((prev) => [...prev, botMsg]);
    }, 1500 + Math.random() * 1000);
  };

  const contactSeller = async (product: MarketplaceProduct) => {
    if (isDemo) {
      const seller = contacts.find((c) => c.id === product.seller.id) || DEMO_CONTACTS.find((c) => c.id === product.seller.id);
      if (seller) openChat(seller);
      return;
    }
    const { data, error } = await conversationsApi.create(product.seller.id, product.id);
    if (error || !data) return;
    const seller = contacts.find((c) => c.id === product.seller.id);
    if (seller) openChat(seller);
  };

  const formatPrice = (price: number) =>
    new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(price);

  const filteredContacts = contacts.filter((c) =>
    c.display_name.toLowerCase().includes(searchQuery.toLowerCase())
  );
  const onlineContacts = filteredContacts.filter((c) => c.is_active);
  const offlineContacts = filteredContacts.filter((c) => !c.is_active);

  return (
    <>
      <aside className="hidden xl:block w-[300px] shrink-0 pt-4 pl-2">
        <div className="sticky top-[60px] max-h-[calc(100vh-76px)] overflow-y-auto pr-1">
          {/* Anuncio patrocinado */}
          {sidebarAd && (
            <div className="mb-6 [&>div]:mb-0">
              <AdCard ad={sidebarAd} />
            </div>
          )}

          {/* Marketplace destacados */}
          <div className="flex items-center justify-between px-2 mb-3">
            <h3 className="text-[#65676b] font-semibold text-[17px] flex items-center gap-2">
              <ShoppingBag className="w-4 h-4 text-green-600" />
              Marketplace
            </h3>
            <button
              onClick={() => navigate('/marketplace')}
              className="text-xs text-[#1877f2] hover:underline"
            >
              Ver todo
            </button>
          </div>

          <div className="space-y-2 mb-6">
            {products.slice(0, 4).map((product) => (
              <div key={product.id} className="bg-white rounded-xl shadow-sm p-2.5 hover:shadow-md transition-shadow">
                <div className="flex gap-2.5">
                  <img
                    src={product.image_url}
                    alt={product.title}
                    className="w-14 h-14 rounded-lg object-cover shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-sm text-[#050505] truncate">{product.title}</p>
                    <p className="text-[#1877f2] font-bold text-sm">{formatPrice(product.price)}</p>
                    <p className="text-xs text-[#65676b] truncate">{product.seller.display_name}</p>
                  </div>
                </div>
                <button
                  onClick={() => contactSeller(product)}
                  className="mt-2 w-full flex items-center justify-center gap-1.5 bg-[#f0f2f5] hover:bg-[#e4e6eb] text-[#050505] text-xs font-semibold py-1.5 rounded-lg transition-colors"
                >
                  <MessageSquare className="w-3.5 h-3.5 text-green-600" />
                  Contactar
                </button>
              </div>
            ))}
            {products.length === 0 && (
              <p className="text-xs text-[#65676b] px-2 py-4 text-center">No hay artículos destacados por ahora.</p>
            )}
          </div>

          {/* Contactos */}
          <div className="flex items-center justify-between px-2 mb-3">
            <h3 className="text-[#65676b] font-semibold text-[17px]">Contactos</h3>
            <span className="text-xs text-[#65676b] bg-[#f0f2f5] px-2 py-0.5 rounded-full">
              {onlineContacts.length} en línea
            </span>
          </div>

          {/* Search */}
          <div className="flex items-center bg-[#f0f2f5] rounded-full px-3 py-1.5 mx-1 mb-3 gap-2 focus-within:ring-1 focus-within:ring-[#1877f2] transition-all">
            <Search className="w-4 h-4 text-[#65676b] shrink-0" />
            <input
              type="text"
              placeholder="Buscar contactos"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="bg-transparent outline-none text-sm w-full text-[#050505] placeholder:text-[#65676b]"
            />
            {searchQuery && (
              <button onClick={() => setSearchQuery('')} className="text-[#65676b] hover:text-[#050505] shrink-0">
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <nav className="space-y-0.5 pb-4">
            {/* Online section */}
            {onlineContacts.length > 0 && (
              <div className="mb-1">
                <div className="flex items-center gap-1.5 px-2 pb-1.5 pt-1">
                  <Circle className="w-2 h-2 fill-green-500 text-green-500" />
                  <p className="text-xs font-bold text-[#65676b] uppercase tracking-wide">En línea</p>
                </div>
                {onlineContacts.map((contact) => (
                  <button
                    key={contact.id}
                    onClick={() => openChat(contact)}
                    className="w-full flex items-center gap-3 p-2 rounded-lg hover:bg-[#f0f2f5] transition-all duration-200 group relative"
                  >
                    <div className="relative shrink-0">
                      <img
                        src={getAvatarUrl(contact.avatar_url, contact.display_name)}
                        alt={contact.display_name}
                        className="w-9 h-9 rounded-full object-cover ring-2 ring-green-400/30 group-hover:ring-green-400/60 transition-all duration-200"
                      />
                      <span className="absolute bottom-0 right-0 w-3 h-3 bg-green-500 rounded-full border-2 border-white">
                        <span className="absolute inset-0 rounded-full bg-green-400 animate-ping opacity-60"></span>
                      </span>
                    </div>
                    <div className="flex-1 min-w-0 text-left">
                      <span className="font-medium text-sm text-[#050505] block truncate group-hover:text-[#1877f2] transition-colors">
                        {contact.display_name}
                      </span>
                      <span className="text-xs text-green-600 font-medium">Activo ahora</span>
                    </div>
                  </button>
                ))}
              </div>
            )}

            {/* Offline section */}
            {offlineContacts.length > 0 && (
              <div className="mt-2">
                <div className="flex items-center gap-1.5 px-2 pb-1.5 pt-1">
                  <Circle className="w-2 h-2 fill-gray-400 text-gray-400" />
                  <p className="text-xs font-bold text-[#65676b] uppercase tracking-wide">Desconectados</p>
                </div>
                {offlineContacts.map((contact) => (
                  <button
                    key={contact.id}
                    onClick={() => openChat(contact)}
                    className="w-full flex items-center gap-3 p-2 rounded-lg hover:bg-[#f0f2f5] transition-all duration-200 group"
                  >
                    <div className="relative shrink-0">
                      <img
                        src={getAvatarUrl(contact.avatar_url, contact.display_name)}
                        alt={contact.display_name}
                        className="w-9 h-9 rounded-full object-cover opacity-65 group-hover:opacity-90 transition-all duration-200"
                      />
                      <span className="absolute bottom-0 right-0 w-3 h-3 bg-gray-400 rounded-full border-2 border-white"></span>
                    </div>
                    <div className="flex-1 min-w-0 text-left">
                      <span className="font-medium text-sm text-[#65676b] block truncate group-hover:text-[#050505] transition-colors">
                        {contact.display_name}
                      </span>
                      <span className="text-xs text-[#a0a4ab]">
                        {formatLastSeen(contact.last_seen)}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            )}

            {filteredContacts.length === 0 && (
              <div className="flex flex-col items-center py-8 px-2">
                <Search className="w-8 h-8 text-[#dadde1] mb-2" />
                <p className="text-sm text-[#65676b]">No se encontraron contactos.</p>
              </div>
            )}
          </nav>
        </div>
      </aside>

      {/* Chat window */}
      {chatOpen && (
        <div
          className="fixed bottom-0 right-4 sm:right-20 z-50 w-[340px] max-w-[calc(100vw-2rem)] bg-white rounded-t-xl shadow-[0_2px_12px_rgba(0,0,0,0.2)] flex flex-col transition-all duration-300"
          style={{ height: chatMinimized ? '52px' : '440px' }}
        >
          {/* Chat header */}
          <div className="flex items-center justify-between px-3 py-2.5 border-b border-[#dadde1] bg-white rounded-t-xl cursor-pointer" onClick={() => setChatMinimized(!chatMinimized)}>
            <button
              className="flex items-center gap-2.5 text-left"
              onClick={() => {
                navigate(profileRoute(chatOpen.id));
                closeChat();
              }}
            >
              <div className="relative">
                <img
                  src={getAvatarUrl(chatOpen.avatar_url, chatOpen.display_name)}
                  alt={chatOpen.display_name}
                  className="w-9 h-9 rounded-full object-cover"
                />
                <span className={`absolute bottom-0 right-0 w-3 h-3 rounded-full border-2 border-white ${chatOpen.is_active ? 'bg-green-500' : 'bg-gray-400'}`}></span>
              </div>
              <div>
                <p className="font-semibold text-sm text-[#050505]">{chatOpen.display_name}</p>
                <p className="text-xs text-[#65676b] flex items-center gap-1">
                  {chatOpen.is_active ? (
                    <>
                      <span className="w-1.5 h-1.5 bg-green-500 rounded-full"></span>
                      Activo ahora
                    </>
                  ) : (
                    `Visto ${formatLastSeen(chatOpen.last_seen)}`
                  )}
                </p>
              </div>
            </button>
            <div className="flex items-center gap-0.5" onClick={(e) => e.stopPropagation()}>
              {!chatMinimized && (
                <>
                  <button className="p-2 rounded-full hover:bg-[#f0f2f5] transition-colors" title="Llamar">
                    <Phone className="w-4 h-4 text-[#1877f2]" />
                  </button>
                  <button className="p-2 rounded-full hover:bg-[#f0f2f5] transition-colors" title="Videollamada">
                    <Video className="w-4 h-4 text-[#1877f2]" />
                  </button>
                  <button className="p-2 rounded-full hover:bg-[#f0f2f5] transition-colors" title="Más opciones">
                    <MoreVertical className="w-4 h-4 text-[#65676b]" />
                  </button>
                </>
              )}
              <button onClick={closeChat} className="p-2 rounded-full hover:bg-[#f0f2f5] transition-colors" title="Cerrar">
                <X className="w-4 h-4 text-[#65676b]" />
              </button>
            </div>
          </div>

          {/* Messages */}
          {!chatMinimized && (
            <>
              <div className="flex-1 overflow-y-auto px-3 py-3 space-y-2 bg-[#f0f2f5]">
                {chatMessages.map((msg) => {
                  const isMe = msg.senderId === 'me';
                  return (
                    <div key={msg.id} className={`flex items-end gap-2 ${isMe ? 'justify-end' : 'justify-start'} animate-in fade-in slide-in-from-bottom-1 duration-200`}>
                      {!isMe && (
                        <img
                          src={getAvatarUrl(chatOpen.avatar_url, chatOpen.display_name)}
                          alt={chatOpen.display_name}
                          className="w-6 h-6 rounded-full object-cover shrink-0"
                        />
                      )}
                      <div className={`max-w-[75%]`}>
                        <div className={`px-3 py-2 rounded-2xl text-sm break-words ${
                          isMe ? 'bg-[#1877f2] text-white rounded-br-md' : 'bg-white text-[#050505] rounded-bl-md shadow-sm'
                        }`}>
                          {msg.text}
                        </div>
                        <p className={`text-[10px] text-[#65676b] mt-0.5 ${isMe ? 'text-right' : 'text-left'}`}>{msg.time}</p>
                      </div>
                    </div>
                  );
                })}

                {isTyping && (
                  <div className="flex items-end gap-2 justify-start">
                    <img
                      src={getAvatarUrl(chatOpen.avatar_url, chatOpen.display_name)}
                      alt={chatOpen.display_name}
                      className="w-6 h-6 rounded-full object-cover shrink-0"
                    />
                    <div className="bg-white px-4 py-3 rounded-2xl rounded-bl-md shadow-sm flex items-center gap-1">
                      <span className="w-2 h-2 bg-[#65676b] rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></span>
                      <span className="w-2 h-2 bg-[#65676b] rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></span>
                      <span className="w-2 h-2 bg-[#65676b] rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></span>
                    </div>
                  </div>
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Input */}
              <div className="flex items-center gap-2 px-3 py-2.5 border-t border-[#dadde1] bg-white">
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      sendMessage();
                    }
                  }}
                  placeholder="Escribe un mensaje..."
                  className="flex-1 bg-[#f0f2f5] rounded-full px-4 py-2 text-sm outline-none text-[#050505] placeholder:text-[#65676b] focus:ring-1 focus:ring-[#1877f2] transition-all"
                  autoFocus
                />
                <button
                  onClick={sendMessage}
                  disabled={!chatInput.trim()}
                  className="text-[#1877f2] disabled:opacity-40 p-2 rounded-full hover:bg-[#f0f2f5] transition-all shrink-0 hover:scale-110 disabled:hover:scale-100"
                >
                  <Send className="w-5 h-5" />
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </>
  );
}
