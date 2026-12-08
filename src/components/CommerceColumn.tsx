import { useState, useEffect, useCallback } from 'react';
import { products as productsApi, orders as ordersApi } from '@/lib/api';
import type { MarketplaceProduct } from '@/lib/api';
import type { OrderWithRelations, OrderStatus } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { useNavigate } from 'react-router-dom';
import { getAvatarUrl, formatPrice } from '@/lib/utils';
import { profileRoute } from '@/lib/config';
import VerifiedBadge from '@/components/VerifiedBadge';
import CheckoutModal from '@/components/CheckoutModal';
import VideoFeed from '@/components/VideoFeed';
import { ShoppingBag, Package, MessageCircle, Loader2, TrendingUp, Lock, Truck, Check, Clock, AlertTriangle, ArrowRight, ShieldCheck, Film } from 'lucide-react';

const STATUS_ICON: Record<OrderStatus, typeof Clock> = {
  pending: Clock,
  escrow_held: Lock,
  shipped: Truck,
  delivered: Package,
  completed: Check,
  disputed: AlertTriangle,
  refunded: Check,
  cancelled: Clock,
};

const STATUS_LABEL: Record<OrderStatus, string> = {
  pending: 'Pendiente',
  escrow_held: 'En depósito',
  shipped: 'Enviado',
  delivered: 'Entregado',
  completed: 'Completado',
  disputed: 'En disputa',
  refunded: 'Reembolsado',
  cancelled: 'Cancelado',
};

const STATUS_COLOR: Record<OrderStatus, string> = {
  pending: 'text-yellow-700 bg-yellow-100',
  escrow_held: 'text-blue-700 bg-blue-100',
  shipped: 'text-indigo-700 bg-indigo-100',
  delivered: 'text-cyan-700 bg-cyan-100',
  completed: 'text-green-700 bg-green-100',
  disputed: 'text-red-700 bg-red-100',
  refunded: 'text-gray-700 bg-gray-100',
  cancelled: 'text-gray-500 bg-gray-100',
};

const DEMO_PRODUCTS: MarketplaceProduct[] = [
  { id: 'demo-p1', user_id: 'demo-user-id-2', title: 'Cámara réflex Canon EOS 250D', price: 420, description: 'Cámara con objetivo 18-55mm, casi nueva.', image_url: 'https://images.pexels.com/photos/90946/pexels-photo-90946.jpeg?auto=compress&cs=tinysrgb&w=600', created_at: new Date().toISOString(), like_count: 12, seller: { id: 'demo-user-id-2', display_name: 'María González', avatar_url: '', is_verified_merchant: true } },
  { id: 'demo-p2', user_id: 'demo-user-id-3', title: 'Auriculares Sony WH-1000XM4', price: 180, description: 'Cancelación de ruido. Usados 3 meses, perfectos.', image_url: 'https://images.pexels.com/photos/3394650/pexels-photo-3394650.jpeg?auto=compress&cs=tinysrgb&w=600', created_at: new Date().toISOString(), like_count: 8, seller: { id: 'demo-user-id-3', display_name: 'Carlos Ramírez', avatar_url: '', is_verified_merchant: true } },
  { id: 'demo-p3', user_id: 'demo-user-id-2', title: 'Bicicleta de montaña Trek', price: 350, description: 'Talla M, frenos de disco, menos de 1 año.', image_url: 'https://images.pexels.com/photos/100582/pexels-photo-100582.jpeg?auto=compress&cs=tinysrgb&w=600', created_at: new Date().toISOString(), like_count: 5, seller: { id: 'demo-user-id-2', display_name: 'María González', avatar_url: '', is_verified_merchant: true } },
];

export default function CommerceColumn() {
  const { isDemo, user } = useAuth();
  const navigate = useNavigate();
  const [marketplaceProducts, setMarketplaceProducts] = useState<MarketplaceProduct[]>([]);
  const [recentOrders, setRecentOrders] = useState<OrderWithRelations[]>([]);
  const [loading, setLoading] = useState(true);
  const [checkoutProduct, setCheckoutProduct] = useState<MarketplaceProduct | null>(null);
  const [activeTab, setActiveTab] = useState<'marketplace' | 'orders' | 'videos' | 'chats'>('marketplace');

  const fetchData = useCallback(async () => {
    if (isDemo) {
      setMarketplaceProducts(DEMO_PRODUCTS);
      setRecentOrders([]);
      setLoading(false);
      return;
    }
    const [productsRes, ordersRes] = await Promise.all([
      productsApi.listMarketplace(),
      ordersApi.list('all'),
    ]);
    if (productsRes.data) setMarketplaceProducts(productsRes.data.products);
    if (ordersRes.data) setRecentOrders(ordersRes.data.orders.slice(0, 5));
    setLoading(false);
  }, [isDemo]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  return (
    <div className="h-full flex flex-col">
      {/* Sub-tabs */}
      <div className="flex items-center gap-1 px-3 py-2 border-b border-[#e4e6eb] bg-white shrink-0">
        {[
          { key: 'marketplace', label: 'Productos', icon: ShoppingBag },
          { key: 'orders', label: 'Pedidos', icon: Package },
          { key: 'videos', label: 'Videos', icon: Film },
          { key: 'chats', label: 'Chats', icon: MessageCircle },
        ].map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key as 'marketplace' | 'orders' | 'videos' | 'chats')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-semibold transition-all ${
              activeTab === tab.key
                ? 'bg-[#1877f2] text-white'
                : 'text-[#65676b] hover:bg-[#f0f2f5]'
            }`}
          >
            <tab.icon className="w-4 h-4" />
            {tab.label}
            {tab.key === 'orders' && recentOrders.length > 0 && (
              <span className={`text-[10px] font-bold w-4 h-4 rounded-full flex items-center justify-center ${
                activeTab === tab.key ? 'bg-white/20' : 'bg-red-500 text-white'
              }`}>
                {recentOrders.length}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto">
        {loading ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="w-6 h-6 animate-spin text-[#1877f2]" />
          </div>
        ) : activeTab === 'marketplace' ? (
          <div className="p-3 space-y-3">
            {/* Header banner */}
            <div className="bg-gradient-to-r from-[#1877f2] to-[#166fe5] rounded-xl p-4 text-white">
              <div className="flex items-center gap-2 mb-1">
                <TrendingUp className="w-5 h-5" />
                <h3 className="font-bold text-base">Mercado verificado</h3>
              </div>
              <p className="text-xs text-blue-100">Productos de comerciantes verificados con pago protegido</p>
            </div>

            {marketplaceProducts.length === 0 ? (
              <div className="bg-white rounded-xl p-8 text-center">
                <ShoppingBag className="w-10 h-10 mx-auto text-[#dadde1] mb-2" />
                <p className="text-sm text-[#65676b]">No hay productos disponibles todavía.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {marketplaceProducts.map((product) => (
                  <div key={product.id} className="bg-white rounded-xl shadow-sm overflow-hidden hover:shadow-md transition-shadow">
                    {product.image_url && (
                      <img src={product.image_url} alt={product.title} className="w-full h-40 object-cover" />
                    )}
                    <div className="p-3">
                      <div className="flex items-center gap-1.5 mb-1.5">
                        <img
                          src={getAvatarUrl(product.seller.avatar_url, product.seller.display_name)}
                          alt={product.seller.display_name}
                          className="w-5 h-5 rounded-full object-cover"
                        />
                        <span className="text-xs font-medium text-[#050505]">{product.seller.display_name}</span>
                        {product.seller.is_verified_merchant && <VerifiedBadge size="sm" />}
                      </div>
                      <p className="font-semibold text-sm text-[#050505] line-clamp-1">{product.title}</p>
                      <p className="text-xs text-[#65676b] line-clamp-2 mt-0.5">{product.description}</p>
                      <div className="flex items-center justify-between mt-2">
                        <span className="text-[#1877f2] font-bold text-base">{formatPrice(product.price)}</span>
                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => navigate(profileRoute(product.seller.id))}
                            className="text-xs font-semibold text-[#65676b] hover:text-[#1877f2] transition-colors px-2 py-1"
                          >
                            Ver tienda
                          </button>
                          {!isDemo && user && product.seller.id !== user.id && (
                            <button
                              onClick={() => setCheckoutProduct(product)}
                              className="bg-green-600 hover:bg-green-700 text-white font-semibold text-xs px-3 py-1.5 rounded-lg flex items-center gap-1 transition-colors"
                            >
                              <Lock className="w-3 h-3" />
                              Comprar
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : activeTab === 'orders' ? (
          <div className="p-3 space-y-3">
            <div className="flex items-center justify-between mb-1">
              <h3 className="font-bold text-sm text-[#050505]">Pedidos recientes</h3>
              <button
                onClick={() => navigate('/pedidos')}
                className="text-xs font-semibold text-[#1877f2] hover:underline flex items-center gap-1"
              >
                Ver todos
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>

            {recentOrders.length === 0 ? (
              <div className="bg-white rounded-xl p-8 text-center">
                <Package className="w-10 h-10 mx-auto text-[#dadde1] mb-2" />
                <p className="text-sm text-[#65676b]">No tienes pedidos todavía.</p>
                <p className="text-xs text-[#65676b] mt-1">Las compras aparecerán aquí con seguimiento en tiempo real.</p>
              </div>
            ) : (
              <div className="space-y-2">
                {recentOrders.map((order) => {
                  const StatusIcon = STATUS_ICON[order.status];
                  const isBuyer = order.buyer_id === user?.id;
                  const otherParty = isBuyer ? order.seller : order.buyer;
                  return (
                    <div
                      key={order.id}
                      className="bg-white rounded-xl shadow-sm p-3 cursor-pointer hover:shadow-md transition-shadow"
                      onClick={() => navigate('/pedidos')}
                    >
                      <div className="flex items-center gap-2 mb-2">
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1 ${STATUS_COLOR[order.status]}`}>
                          <StatusIcon className="w-3 h-3" />
                          {STATUS_LABEL[order.status]}
                        </span>
                        <span className="text-[10px] text-[#65676b]">
                          {isBuyer ? 'Compraste' : 'Vendiste'}
                        </span>
                      </div>
                      {order.product && (
                        <div className="flex items-center gap-2">
                          {order.product.image_url && (
                            <img src={order.product.image_url} alt={order.product.title} className="w-10 h-10 rounded-lg object-cover flex-shrink-0" />
                          )}
                          <div className="flex-1 min-w-0">
                            <p className="text-xs font-semibold text-[#050505] line-clamp-1">{order.product.title}</p>
                            <p className="text-[10px] text-[#65676b]">{otherParty?.display_name}</p>
                          </div>
                          <span className="text-xs font-bold text-[#1877f2]">{formatPrice(order.amount)}</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : activeTab === 'videos' ? (
          <div className="p-3">
            <div className="bg-gradient-to-r from-purple-600 to-blue-600 rounded-xl p-4 text-white mb-3">
              <div className="flex items-center gap-2 mb-1">
                <Film className="w-5 h-5" />
                <h3 className="font-bold text-base">Videos de productos</h3>
              </div>
              <p className="text-xs text-purple-100">Reseñas, tutoriales y presentaciones de comerciantes verificados</p>
            </div>
            <VideoFeed category="long" />
          </div>
        ) : (
          <div className="p-3 space-y-3">
            <div className="bg-white rounded-xl p-4">
              <div className="flex items-center gap-2 mb-3">
                <MessageCircle className="w-5 h-5 text-[#1877f2]" />
                <h3 className="font-bold text-sm text-[#050505]">Chats comerciales</h3>
              </div>
              <p className="text-xs text-[#65676b] mb-3">
                Conversaciones sobre productos con pago protegido. Contacta directamente al vendedor desde su tienda.
              </p>
              <button
                onClick={() => navigate('/pedidos')}
                className="w-full bg-[#f0f2f5] hover:bg-[#e4e6eb] text-[#050505] font-semibold text-sm py-2.5 rounded-lg flex items-center justify-center gap-2 transition-colors"
              >
                <ShieldCheck className="w-4 h-4 text-[#1877f2]" />
                Gestionar pedidos y disputas
              </button>
            </div>

            {/* Commerce tips */}
            <div className="bg-blue-50 border border-blue-100 rounded-xl p-4 space-y-2">
              <div className="flex items-start gap-2">
                <Lock className="w-4 h-4 text-blue-600 mt-0.5 flex-shrink-0" />
                <div>
                  <p className="text-xs font-semibold text-[#050505]">Pago protegido</p>
                  <p className="text-xs text-[#65676b]">Tu dinero queda en depósito hasta que confirmes la recepción.</p>
                </div>
              </div>
              <div className="flex items-start gap-2">
                <ShieldCheck className="w-4 h-4 text-blue-600 mt-0.5 flex-shrink-0" />
                <div>
                  <p className="text-xs font-semibold text-[#050505]">Comerciantes verificados</p>
                  <p className="text-xs text-[#65676b]">Solo comerciantes con insignia azul pueden vender en el mercado.</p>
                </div>
              </div>
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-blue-600 mt-0.5 flex-shrink-0" />
                <div>
                  <p className="text-xs font-semibold text-[#050505]">Resolución de disputas</p>
                  <p className="text-xs text-[#65676b]">Si hay un problema, puedes abrir una disputa y recibir un reembolso.</p>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Checkout modal */}
      {checkoutProduct && (
        <CheckoutModal
          product={checkoutProduct as unknown as import('@/lib/types').Product}
          sellerName={checkoutProduct.seller.display_name}
          isVerifiedMerchant={checkoutProduct.seller.is_verified_merchant}
          onClose={() => setCheckoutProduct(null)}
          onSuccess={() => {
            setCheckoutProduct(null);
            setActiveTab('orders');
            fetchData();
          }}
        />
      )}
    </div>
  );
}
