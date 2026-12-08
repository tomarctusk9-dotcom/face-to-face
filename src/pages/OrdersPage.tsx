import { useState, useEffect, useCallback } from 'react';
import { orders as ordersApi } from '@/lib/api';
import type { OrderWithRelations, OrderStatus } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { getAvatarUrl, formatPrice } from '@/lib/utils';
import TopNav from '@/components/TopNav';
import { Package, Loader2, Shield, Truck, Check, X, AlertTriangle, Lock, Clock, PackageCheck, Banknote } from 'lucide-react';

const STATUS_META: Record<OrderStatus, { label: string; color: string; bg: string; icon: typeof Shield }> = {
  pending: { label: 'Pendiente', color: 'text-yellow-700', bg: 'bg-yellow-100', icon: Clock },
  escrow_held: { label: 'Fondos en depósito', color: 'text-blue-700', bg: 'bg-blue-100', icon: Lock },
  shipped: { label: 'Enviado', color: 'text-indigo-700', bg: 'bg-indigo-100', icon: Truck },
  delivered: { label: 'Entregado', color: 'text-cyan-700', bg: 'bg-cyan-100', icon: PackageCheck },
  completed: { label: 'Completado', color: 'text-green-700', bg: 'bg-green-100', icon: Check },
  disputed: { label: 'En disputa', color: 'text-red-700', bg: 'bg-red-100', icon: AlertTriangle },
  refunded: { label: 'Reembolsado', color: 'text-gray-700', bg: 'bg-gray-100', icon: Banknote },
  cancelled: { label: 'Cancelado', color: 'text-gray-500', bg: 'bg-gray-100', icon: X },
};

export default function OrdersPage() {
  const { user, isDemo } = useAuth();
  const [orders, setOrders] = useState<OrderWithRelations[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | 'buyer' | 'seller'>('all');
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  const fetchOrders = useCallback(async () => {
    if (isDemo) { setLoading(false); return; }
    const { data } = await ordersApi.list(filter);
    if (data) setOrders(data.orders);
    setLoading(false);
  }, [filter, isDemo]);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  const handleAction = async (orderId: string, action: string, extra?: { tracking_number?: string; reason?: string }) => {
    setActionLoading(orderId + action);
    await ordersApi.updateStatus(orderId, action, extra);
    await fetchOrders();
    setActionLoading(null);
  };

  const formatDate = (d: string) => new Date(d).toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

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

  return (
    <div className="min-h-screen bg-[#f0f2f5]">
      <TopNav />
      <div className="max-w-[700px] mx-auto py-4 px-2 sm:px-4">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-12 h-12 bg-green-100 rounded-full flex items-center justify-center">
            <Package className="w-6 h-6 text-green-600" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-[#050505]">Mis pedidos</h1>
            <p className="text-sm text-[#65676b]">Compras y ventas con protección de depósito de garantía</p>
          </div>
        </div>

        {/* Filter tabs */}
        <div className="flex items-center gap-2 mb-4">
          {[
            { value: 'all', label: 'Todos' },
            { value: 'buyer', label: 'Compras' },
            { value: 'seller', label: 'Ventas' },
          ].map((tab) => (
            <button
              key={tab.value}
              onClick={() => { setFilter(tab.value as 'all' | 'buyer' | 'seller'); setLoading(true); }}
              className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
                filter === tab.value ? 'bg-[#1877f2] text-white' : 'bg-white text-[#65676b] hover:bg-[#f0f2f5]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {orders.length === 0 ? (
          <div className="bg-white rounded-xl shadow-sm p-12 text-center">
            <Package className="w-12 h-12 mx-auto text-[#dadde1] mb-3" />
            <p className="text-[#65676b] text-base">No tienes pedidos en esta categoría todavía.</p>
          </div>
        ) : (
          <div className="space-y-4">
            {orders.map((order) => {
              const isBuyer = order.buyer_id === user?.id;
              const otherParty = isBuyer ? order.seller : order.buyer;
              const meta = STATUS_META[order.status];
              const StatusIcon = meta.icon;
              return (
                <div key={order.id} className="bg-white rounded-xl shadow-sm overflow-hidden">
                  {/* Header */}
                  <div className="p-4 border-b border-[#f0f2f5]">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <div className="flex items-center gap-2">
                        <span className={`text-xs font-bold px-2.5 py-1 rounded-full ${meta.bg} ${meta.color} flex items-center gap-1`}>
                          <StatusIcon className="w-3 h-3" />
                          {meta.label}
                        </span>
                        <span className="text-xs text-[#65676b]">{formatDate(order.created_at)}</span>
                      </div>
                      <span className="text-xs font-medium text-[#65676b]">
                        {isBuyer ? 'Compraste' : 'Vendiste'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 mt-2">
                      <span className="text-xs text-[#65676b]">{isBuyer ? 'Vendedor:' : 'Comprador:'}</span>
                      <img
                        src={getAvatarUrl(otherParty?.avatar_url ?? '', otherParty?.display_name ?? 'U')}
                        alt={otherParty?.display_name ?? ''}
                        className="w-5 h-5 rounded-full object-cover"
                      />
                      <span className="text-xs font-medium text-[#050505]">{otherParty?.display_name ?? 'Usuario'}</span>
                      {isBuyer && order.seller?.is_verified_merchant && (
                        <span className="inline-flex items-center justify-center w-4 h-4 bg-[#1877f2] text-white rounded-full" title="Comerciante verificado">
                          <Shield className="w-2.5 h-2.5" />
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Product info */}
                  {order.product && (
                    <div className="p-4 flex items-center gap-3">
                      {order.product.image_url ? (
                        <img src={order.product.image_url} alt={order.product.title} className="w-16 h-16 rounded-lg object-cover flex-shrink-0" />
                      ) : (
                        <div className="w-16 h-16 rounded-lg bg-[#f0f2f5] flex items-center justify-center flex-shrink-0">
                          <Package className="w-6 h-6 text-[#dadde1]" />
                        </div>
                      )}
                      <div className="flex-1 min-w-0">
                        <p className="font-semibold text-sm text-[#050505] line-clamp-1">{order.product.title}</p>
                        <p className="text-xs text-[#65676b] mt-0.5">
                          {order.payment_method === 'virtual_card' && order.card_last4 ? `Tarjeta ••••${order.card_last4}` : order.payment_method === 'bank_transfer' ? 'Transferencia bancaria' : 'Monedero'}
                        </p>
                        {order.tracking_number && (
                          <p className="text-xs text-indigo-600 mt-0.5">Seguimiento: {order.tracking_number}</p>
                        )}
                      </div>
                      <div className="text-right flex-shrink-0">
                        <p className="font-bold text-[#1877f2]">{formatPrice(order.amount)}</p>
                      </div>
                    </div>
                  )}

                  {/* Events timeline */}
                  {order.events.length > 0 && (
                    <div className="px-4 pb-2">
                      <div className="space-y-1.5 max-h-32 overflow-y-auto">
                        {order.events.slice(-4).map((ev) => (
                          <div key={ev.id} className="flex items-start gap-2 text-xs">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#1877f2] mt-1.5 flex-shrink-0" />
                            <div>
                              <span className="text-[#65676b]">{formatDate(ev.created_at)}</span>
                              <p className="text-[#050505]">{ev.detail}</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Actions */}
                  <div className="flex items-center gap-2 p-4 border-t border-[#f0f2f5] flex-wrap">
                    {/* Seller: mark shipped */}
                    {!isBuyer && order.status === 'escrow_held' && (
                      <button
                        onClick={() => {
                          const tn = prompt('Número de seguimiento (opcional):');
                          handleAction(order.id, 'ship', { tracking_number: tn || undefined });
                        }}
                        disabled={actionLoading === order.id + 'ship'}
                        className="bg-[#1877f2] hover:bg-[#166fe5] text-white font-semibold text-sm px-4 py-2 rounded-lg flex items-center gap-2 transition-colors disabled:opacity-50"
                      >
                        {actionLoading === order.id + 'ship' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Truck className="w-4 h-4" />}
                        Marcar como enviado
                      </button>
                    )}

                    {/* Buyer: confirm delivery */}
                    {isBuyer && (order.status === 'shipped' || order.status === 'escrow_held') && (
                      <button
                        onClick={() => handleAction(order.id, 'confirm_delivery')}
                        disabled={actionLoading === order.id + 'confirm_delivery'}
                        className="bg-green-600 hover:bg-green-700 text-white font-semibold text-sm px-4 py-2 rounded-lg flex items-center gap-2 transition-colors disabled:opacity-50"
                      >
                        {actionLoading === order.id + 'confirm_delivery' ? <Loader2 className="w-4 h-4 animate-spin" /> : <PackageCheck className="w-4 h-4" />}
                        Confirmar recepción
                      </button>
                    )}

                    {/* Buyer: release funds after delivery */}
                    {isBuyer && order.status === 'delivered' && (
                      <button
                        onClick={() => handleAction(order.id, 'release_funds')}
                        disabled={actionLoading === order.id + 'release_funds'}
                        className="bg-green-600 hover:bg-green-700 text-white font-semibold text-sm px-4 py-2 rounded-lg flex items-center gap-2 transition-colors disabled:opacity-50"
                      >
                        {actionLoading === order.id + 'release_funds' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                        Liberar fondos al vendedor
                      </button>
                    )}

                    {/* Dispute */}
                    {(isBuyer || !isBuyer) && ['escrow_held', 'shipped', 'delivered'].includes(order.status) && (
                      <button
                        onClick={() => {
                          const reason = prompt('Describe el motivo de la disputa:');
                          if (reason) handleAction(order.id, 'dispute', { reason });
                        }}
                        disabled={actionLoading === order.id + 'dispute'}
                        className="bg-red-50 hover:bg-red-100 text-red-600 font-semibold text-sm px-4 py-2 rounded-lg flex items-center gap-2 transition-colors disabled:opacity-50"
                      >
                        {actionLoading === order.id + 'dispute' ? <Loader2 className="w-4 h-4 animate-spin" /> : <AlertTriangle className="w-4 h-4" />}
                        Abrir disputa
                      </button>
                    )}

                    {/* Buyer: cancel */}
                    {isBuyer && order.status === 'escrow_held' && (
                      <button
                        onClick={() => {
                          if (confirm('¿Cancelar este pedido? Se procesará un reembolso completo.')) handleAction(order.id, 'cancel');
                        }}
                        disabled={actionLoading === order.id + 'cancel'}
                        className="bg-[#e4e6eb] hover:bg-[#d8dadf] text-[#050505] font-semibold text-sm px-4 py-2 rounded-lg flex items-center gap-2 transition-colors disabled:opacity-50"
                      >
                        <X className="w-4 h-4" />
                        Cancelar pedido
                      </button>
                    )}

                    {/* Seller: refund on dispute */}
                    {!isBuyer && order.status === 'disputed' && (
                      <button
                        onClick={() => {
                          if (confirm('¿Emitir reembolso al comprador?')) handleAction(order.id, 'refund');
                        }}
                        disabled={actionLoading === order.id + 'refund'}
                        className="bg-amber-500 hover:bg-amber-600 text-white font-semibold text-sm px-4 py-2 rounded-lg flex items-center gap-2 transition-colors disabled:opacity-50"
                      >
                        <Banknote className="w-4 h-4" />
                        Emitir reembolso
                      </button>
                    )}

                    {/* Escrow info */}
                    {order.status === 'escrow_held' && (
                      <div className="flex items-center gap-1 text-xs text-blue-600 ml-auto">
                        <Lock className="w-3.5 h-3.5" />
                        Fondos protegidos
                      </div>
                    )}
                    {order.escrow_release_at && order.status === 'delivered' && (
                      <div className="flex items-center gap-1 text-xs text-[#65676b] ml-auto">
                        <Clock className="w-3.5 h-3.5" />
                        Liberación automática: {new Date(order.escrow_release_at).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
