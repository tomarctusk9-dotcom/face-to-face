import { useState } from 'react';
import { X, Loader2, Shield, Lock, CreditCard, Check, Truck, MapPin } from 'lucide-react';
import type { Product, PaymentMethod } from '@/lib/supabase';
import { orders as ordersApi } from '@/lib/api';
import { formatPrice } from '@/lib/utils';

type Props = {
  product: Product;
  sellerName: string;
  isVerifiedMerchant: boolean;
  onClose: () => void;
  onSuccess: (orderId: string) => void;
};

export default function CheckoutModal({ product, sellerName, isVerifiedMerchant, onClose, onSuccess }: Props) {
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('virtual_card');
  const [cardNumber, setCardNumber] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvc, setCardCvc] = useState('');
  const [shippingAddress, setShippingAddress] = useState('');
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState('');

  const total = product.price;

  const formatCardNumber = (val: string) => {
    const digits = val.replace(/\D/g, '').slice(0, 16);
    return digits.replace(/(.{4})/g, '$1 ').trim();
  };

  const formatExpiry = (val: string) => {
    const digits = val.replace(/\D/g, '').slice(0, 4);
    if (digits.length >= 3) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
    return digits;
  };

  const handlePay = async () => {
    setError('');
    if (paymentMethod === 'virtual_card') {
      const digits = cardNumber.replace(/\D/g, '');
      if (digits.length < 13 || digits.length > 16) { setError('Número de tarjeta inválido'); return; }
      if (!/^\d{2}\/\d{2}$/.test(cardExpiry)) { setError('Fecha de vencimiento inválida'); return; }
      if (cardCvc.replace(/\D/g, '').length < 3) { setError('CVC inválido'); return; }
    }
    if (!shippingAddress.trim()) { setError('La dirección de envío es obligatoria'); return; }

    setProcessing(true);
    const last4 = cardNumber.replace(/\D/g, '').slice(-4);
    const { data, error: apiError } = await ordersApi.create({
      product_id: product.id,
      payment_method: paymentMethod,
      card_last4: paymentMethod === 'virtual_card' ? last4 : '',
      shipping_address: shippingAddress.trim(),
    });

    setProcessing(false);

    if (apiError || !data) {
      setError(apiError || 'Error al procesar el pago');
      return;
    }
    onSuccess(data.order.id);
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div
        className="bg-white rounded-xl w-full max-w-[460px] max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-[#dadde1] sticky top-0 bg-white z-10">
          <div className="flex items-center gap-2">
            <Shield className="w-5 h-5 text-green-600" />
            <h2 className="text-lg font-bold text-[#050505]">Pago protegido</h2>
          </div>
          <button onClick={onClose} className="p-2 rounded-full hover:bg-[#f0f2f5] transition-colors">
            <X className="w-5 h-5 text-[#65676b]" />
          </button>
        </div>

        <div className="p-4 space-y-5">
          {/* Resumen del producto */}
          <div className="bg-green-50 border border-green-200 rounded-lg p-3 flex items-start gap-2">
            <Lock className="w-4 h-4 text-green-600 mt-0.5 flex-shrink-0" />
            <div className="text-xs text-green-800">
              <p className="font-semibold">Depósito de garantía activo</p>
              <p className="mt-0.5">Tu pago se retiene de forma segura. Solo se libera al vendedor cuando confirmas que recibiste el producto.</p>
            </div>
          </div>

          {/* Product summary */}
          <div className="flex items-center gap-3 bg-[#f0f2f5] rounded-lg p-3">
            {product.image_url ? (
              <img src={product.image_url} alt={product.title} className="w-14 h-14 rounded-lg object-cover flex-shrink-0" />
            ) : (
              <div className="w-14 h-14 rounded-lg bg-white flex items-center justify-center flex-shrink-0">
                <CreditCard className="w-6 h-6 text-[#dadde1]" />
              </div>
            )}
            <div className="flex-1 min-w-0">
              <p className="font-semibold text-sm text-[#050505] line-clamp-1">{product.title}</p>
              <p className="text-xs text-[#65676b]">Vendedor: {sellerName}{isVerifiedMerchant ? ' (verificado)' : ''}</p>
              <p className="text-[#1877f2] font-bold text-sm mt-0.5">{formatPrice(product.price)}</p>
            </div>
          </div>

          {/* Payment method selector */}
          <div>
            <label className="text-sm font-semibold text-[#050505] block mb-2">Método de pago</label>
            <div className="grid grid-cols-3 gap-2">
              <button
                onClick={() => setPaymentMethod('virtual_card')}
                className={`flex flex-col items-center gap-1 p-2.5 rounded-lg border-2 transition-all ${
                  paymentMethod === 'virtual_card' ? 'border-[#1877f2] bg-blue-50' : 'border-[#dadde1] hover:border-[#1877f2]/40'
                }`}
              >
                <CreditCard className={`w-5 h-5 ${paymentMethod === 'virtual_card' ? 'text-[#1877f2]' : 'text-[#65676b]'}`} />
                <span className="text-xs font-medium text-[#050505]">Tarjeta virtual</span>
              </button>
              <button
                onClick={() => setPaymentMethod('bank_transfer')}
                className={`flex flex-col items-center gap-1 p-2.5 rounded-lg border-2 transition-all ${
                  paymentMethod === 'bank_transfer' ? 'border-[#1877f2] bg-blue-50' : 'border-[#dadde1] hover:border-[#1877f2]/40'
                }`}
              >
                <Truck className={`w-5 h-5 ${paymentMethod === 'bank_transfer' ? 'text-[#1877f2]' : 'text-[#65676b]'}`} />
                <span className="text-xs font-medium text-[#050505]">Transferencia</span>
              </button>
              <button
                onClick={() => setPaymentMethod('wallet')}
                className={`flex flex-col items-center gap-1 p-2.5 rounded-lg border-2 transition-all ${
                  paymentMethod === 'wallet' ? 'border-[#1877f2] bg-blue-50' : 'border-[#dadde1] hover:border-[#1877f2]/40'
                }`}
              >
                <Check className={`w-5 h-5 ${paymentMethod === 'wallet' ? 'text-[#1877f2]' : 'text-[#65676b]'}`} />
                <span className="text-xs font-medium text-[#050505]">Monedero</span>
              </button>
            </div>
          </div>

          {/* Virtual card form */}
          {paymentMethod === 'virtual_card' && (
            <div className="space-y-3">
              <div>
                <label className="text-sm font-semibold text-[#050505] block mb-1.5">Número de tarjeta</label>
                <div className="relative">
                  <input
                    type="text"
                    inputMode="numeric"
                    value={cardNumber}
                    onChange={(e) => setCardNumber(formatCardNumber(e.target.value))}
                    placeholder="1234 5678 9012 3456"
                    className="w-full pl-10 pr-3 py-2.5 border border-[#dddfe2] rounded-lg text-base outline-none focus:border-[#1877f2] focus:ring-1 focus:ring-[#1877f2]"
                  />
                  <CreditCard className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#65676b]" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-sm font-semibold text-[#050505] block mb-1.5">Vencimiento</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={cardExpiry}
                    onChange={(e) => setCardExpiry(formatExpiry(e.target.value))}
                    placeholder="MM/AA"
                    className="w-full px-3 py-2.5 border border-[#dddfe2] rounded-lg text-base outline-none focus:border-[#1877f2] focus:ring-1 focus:ring-[#1877f2]"
                  />
                </div>
                <div>
                  <label className="text-sm font-semibold text-[#050505] block mb-1.5">CVC</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={cardCvc}
                    onChange={(e) => setCardCvc(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    placeholder="123"
                    className="w-full px-3 py-2.5 border border-[#dddfe2] rounded-lg text-base outline-none focus:border-[#1877f2] focus:ring-1 focus:ring-[#1877f2]"
                  />
                </div>
              </div>
            </div>
          )}

          {paymentMethod === 'bank_transfer' && (
            <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-xs text-amber-800">
              Recibirás las instrucciones de transferencia bancaria por mensaje privado. El pago se retendrá en escrow hasta que confirmes la recepción.
            </div>
          )}

          {paymentMethod === 'wallet' && (
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 text-xs text-[#1877f2]">
              El importe se cargará desde el saldo de tu monedero FaceToFace. Protegido por depósito de garantía.
            </div>
          )}

          {/* Shipping address */}
          <div>
            <label className="text-sm font-semibold text-[#050505] block mb-1.5">Dirección de envío</label>
            <div className="relative">
              <textarea
                value={shippingAddress}
                onChange={(e) => setShippingAddress(e.target.value)}
                placeholder="Nombre, calle, número, código postal, ciudad..."
                rows={2}
                className="w-full pl-10 pr-3 py-2.5 border border-[#dddfe2] rounded-lg text-sm outline-none focus:border-[#1877f2] focus:ring-1 focus:ring-[#1877f2] resize-none"
              />
              <MapPin className="absolute left-3 top-3 w-4 h-4 text-[#65676b]" />
            </div>
          </div>

          {/* Price breakdown */}
          <div className="bg-[#f0f2f5] rounded-lg p-3 space-y-1.5">
            <div className="flex justify-between text-sm">
              <span className="text-[#65676b]">Subtotal</span>
              <span className="text-[#050505] font-medium">{formatPrice(product.price)}</span>
            </div>
            <div className="flex justify-between text-base pt-1.5">
              <span className="font-bold text-[#050505]">Total</span>
              <span className="font-bold text-[#1877f2]">{formatPrice(total)}</span>
            </div>
          </div>

          {error && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-3 text-sm text-red-600">
              {error}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-[#dadde1] flex justify-end gap-2 sticky bottom-0 bg-white">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-lg font-semibold text-[#050505] hover:bg-[#f0f2f5] transition-colors"
          >
            Cancelar
          </button>
          <button
            onClick={handlePay}
            disabled={processing}
            className="bg-green-600 hover:bg-green-700 text-white font-semibold px-5 py-2 rounded-lg transition-colors disabled:opacity-60 flex items-center gap-2"
          >
            {processing ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Procesando...
              </>
            ) : (
              <>
                <Lock className="w-4 h-4" />
                Pagar {formatPrice(total)}
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
