import { useState } from 'react';
import { X, Loader2, ShieldCheck, Building2, Mail, Phone, FileText } from 'lucide-react';
import { merchant as merchantApi } from '@/lib/api';
import type { MerchantAccount } from '@/lib/supabase';

type Props = {
  onClose: () => void;
  onSubmitted: (account: MerchantAccount) => void;
};

export default function MerchantApplicationModal({ onClose, onSubmitted }: Props) {
  const [businessName, setBusinessName] = useState('');
  const [businessEmail, setBusinessEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [taxId, setTaxId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async () => {
    setError('');
    if (!businessName.trim()) { setError('El nombre del negocio es obligatorio'); return; }
    if (!businessEmail.trim()) { setError('El correo comercial es obligatorio'); return; }

    setSubmitting(true);
    const { data, error: apiError } = await merchantApi.apply({
      business_name: businessName.trim(),
      business_email: businessEmail.trim(),
      phone: phone.trim(),
      tax_id: taxId.trim(),
    });
    setSubmitting(false);

    if (apiError || !data) {
      setError(apiError || 'Error al enviar la solicitud');
      return;
    }
    onSubmitted(data.account);
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div
        className="bg-white rounded-xl w-full max-w-[480px] max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between p-4 border-b border-[#dadde1] sticky top-0 bg-white z-10">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#1877f2]" />
            <h2 className="text-lg font-bold text-[#050505]">Solicitar insignia de comerciante</h2>
          </div>
          <button onClick={onClose} className="p-2 rounded-full hover:bg-[#f0f2f5] transition-colors">
            <X className="w-5 h-5 text-[#65676b]" />
          </button>
        </div>

        <div className="p-4 space-y-4">
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 text-xs text-[#1877f2]">
            <p className="font-semibold">¿Qué significa ser comerciante verificado?</p>
            <p className="mt-1">Los comerciantes verificados reciben una insignia azul en su perfil que indica a los compradores que su identidad ha sido confirmada. Además, pueden recibir pagos protegidos con depósito de garantía en sus productos.</p>
          </div>

          <div>
            <label className="text-sm font-semibold text-[#050505] block mb-1.5">Nombre del negocio</label>
            <div className="relative">
              <input
                type="text"
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                placeholder="Ej: Tecnología García S.L."
                className="w-full pl-10 pr-3 py-2.5 border border-[#dddfe2] rounded-lg text-base outline-none focus:border-[#1877f2] focus:ring-1 focus:ring-[#1877f2]"
              />
              <Building2 className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#65676b]" />
            </div>
          </div>

          <div>
            <label className="text-sm font-semibold text-[#050505] block mb-1.5">Correo comercial</label>
            <div className="relative">
              <input
                type="email"
                value={businessEmail}
                onChange={(e) => setBusinessEmail(e.target.value)}
                placeholder="ventas@negocio.com"
                className="w-full pl-10 pr-3 py-2.5 border border-[#dddfe2] rounded-lg text-base outline-none focus:border-[#1877f2] focus:ring-1 focus:ring-[#1877f2]"
              />
              <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#65676b]" />
            </div>
          </div>

          <div>
            <label className="text-sm font-semibold text-[#050505] block mb-1.5">Teléfono de contacto</label>
            <div className="relative">
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+34 600 000 000"
                className="w-full pl-10 pr-3 py-2.5 border border-[#dddfe2] rounded-lg text-base outline-none focus:border-[#1877f2] focus:ring-1 focus:ring-[#1877f2]"
              />
              <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#65676b]" />
            </div>
          </div>

          <div>
            <label className="text-sm font-semibold text-[#050505] block mb-1.5">Identificación fiscal (NIF/CIF)</label>
            <div className="relative">
              <input
                type="text"
                value={taxId}
                onChange={(e) => setTaxId(e.target.value)}
                placeholder="B12345678"
                className="w-full pl-10 pr-3 py-2.5 border border-[#dddfe2] rounded-lg text-base outline-none focus:border-[#1877f2] focus:ring-1 focus:ring-[#1877f2]"
              />
              <FileText className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#65676b]" />
            </div>
          </div>

          {error && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-3 text-sm text-red-600">
              {error}
            </div>
          )}
        </div>

        <div className="p-4 border-t border-[#dadde1] flex justify-end gap-2 sticky bottom-0 bg-white">
          <button onClick={onClose} className="px-4 py-2 rounded-lg font-semibold text-[#050505] hover:bg-[#f0f2f5] transition-colors">
            Cancelar
          </button>
          <button
            onClick={handleSubmit}
            disabled={submitting}
            className="bg-[#1877f2] hover:bg-[#166fe5] text-white font-semibold px-5 py-2 rounded-lg transition-colors disabled:opacity-60 flex items-center gap-2"
          >
            {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
            Enviar solicitud
          </button>
        </div>
      </div>
    </div>
  );
}
