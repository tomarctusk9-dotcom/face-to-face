import { useState, useEffect, useCallback } from 'react';
import { donations as donationsApi } from '@/lib/api';
import type { Donation } from '@/lib/types';
import { useAuth } from '@/context/AuthContext';
import TopNav from '@/components/TopNav';
import { HeartHandshake, Loader2, CheckCircle2, Server, ShieldCheck } from 'lucide-react';

const PRESET_AMOUNTS = [5, 10, 25];

export default function DonationsPage() {
  const { isDemo } = useAuth();
  const [amount, setAmount] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [mine, setMine] = useState<Donation[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchMine = useCallback(async () => {
    if (isDemo) { setLoading(false); return; }
    const { data } = await donationsApi.listMine();
    if (data) setMine(data.donations);
    setLoading(false);
  }, [isDemo]);

  useEffect(() => { fetchMine(); }, [fetchMine]);

  const handleDonate = async () => {
    const value = parseFloat(amount);
    if (!Number.isFinite(value) || value < 1) { setError('Indica un monto de al menos 1.'); return; }
    setBusy(true);
    setError('');
    const { error: apiError } = await donationsApi.create({ amount: value, purpose: 'operations', message: message.trim() });
    setBusy(false);
    if (apiError) { setError(apiError); return; }
    setAmount('');
    setMessage('');
    setDone(true);
    fetchMine();
  };

  return (
    <div className="min-h-screen bg-[#f0f2f5]">
      <TopNav />
      <div className="max-w-[700px] mx-auto py-6 px-2 sm:px-4">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-12 h-12 bg-pink-100 rounded-full flex items-center justify-center">
            <HeartHandshake className="w-6 h-6 text-pink-600" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-[#050505]">Apoyo comunitario</h1>
            <p className="text-sm text-[#65676b]">Donaciones voluntarias para el mantenimiento de FaceToFace.</p>
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-sm p-4 sm:p-6 mb-6">
          <div className="flex items-start gap-3 bg-pink-50 border border-pink-200 rounded-lg p-3 mb-5">
            <ShieldCheck className="w-5 h-5 text-pink-600 shrink-0 mt-0.5" />
            <p className="text-sm text-pink-900">
              FaceToFace es completamente gratuita. Aquí <strong>nada es obligatorio</strong>: ni hay cuotas, ni suscripciones, ni pagos por servicio.
              Esta sección existe solo para quienes deseen apoyar de manera voluntaria el mantenimiento del servidor y los gastos de operación.
              Contribuir no desbloquea funciones ni condiciona el uso de la red.
            </p>
          </div>

          <h2 className="font-bold text-[#050505] mb-1 flex items-center gap-2">
            <Server className="w-5 h-5 text-[#1877f2]" />
            ¿En qué se usa mi aporte?
          </h2>
          <ul className="text-sm text-[#65676b] list-disc list-inside mb-5 space-y-1">
            <li>Servidores y almacenamiento de fotos, videos y mensajes.</li>
            <li>Cifrado y protección de las cuentas de la comunidad.</li>
            <li>Desarrollo de nuevas funciones solicitadas por los usuarios.</li>
          </ul>

          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-2">
              {PRESET_AMOUNTS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => { setAmount(String(preset)); setDone(false); }}
                  className={`py-2.5 rounded-lg text-sm font-semibold border transition-colors ${
                    amount === String(preset)
                      ? 'border-pink-500 bg-pink-50 text-pink-700'
                      : 'border-[#dddfe2] text-[#65676b] hover:border-pink-400'
                  }`}
                >
                  {preset} USD
                </button>
              ))}
            </div>

            <input
              type="number"
              min="1"
              step="0.01"
              value={amount}
              onChange={(e) => { setAmount(e.target.value); setDone(false); }}
              placeholder="Otro monto (mínimo 1)"
              className="w-full bg-[#f0f2f5] rounded-lg px-3 py-2.5 text-sm outline-none text-[#050505] placeholder:text-[#65676b] focus:ring-1 focus:ring-pink-500 transition-all"
            />

            <input
              type="text"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Mensaje para el equipo de FaceToFace (opcional)"
              maxLength={200}
              className="w-full bg-[#f0f2f5] rounded-lg px-3 py-2.5 text-sm outline-none text-[#050505] placeholder:text-[#65676b] focus:ring-1 focus:ring-pink-500 transition-all"
            />

            {error && <p className="text-sm text-red-600">{error}</p>}
            {done && (
              <p className="text-sm text-green-700 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" />
                ¡Gracias por tu apoyo voluntario! Tu donación quedó registrada.
              </p>
            )}

            <button
              onClick={handleDonate}
              disabled={busy || isDemo}
              className="w-full bg-pink-600 hover:bg-pink-700 text-white font-semibold text-sm py-2.5 rounded-lg flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
            >
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <HeartHandshake className="w-4 h-4" />}
              Donar {amount ? `${amount} USD` : ''} (voluntario)
            </button>
          </div>
        </div>

        {!isDemo && (
          <div>
            <h2 className="font-bold text-[#050505] mb-3">Mis donaciones</h2>
            {loading ? (
              <div className="flex items-center justify-center py-10">
                <Loader2 className="w-6 h-6 animate-spin text-[#1877f2]" />
              </div>
            ) : mine.length === 0 ? (
              <div className="bg-white rounded-xl shadow-sm p-8 text-center">
                <HeartHandshake className="w-10 h-10 mx-auto text-[#dadde1] mb-2" />
                <p className="text-[#65676b] text-sm">Aún no has realizado donaciones. Recuerda que es completamente opcional.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {mine.map((d) => (
                  <div key={d.id} className="bg-white rounded-xl shadow-sm p-4 flex items-start gap-3">
                    <div className="w-10 h-10 rounded-full bg-pink-100 flex items-center justify-center shrink-0">
                      <HeartHandshake className="w-5 h-5 text-pink-600" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-sm text-[#050505]">
                        {new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'USD' }).format(d.amount)}
                      </p>
                      {d.message && <p className="text-xs text-[#65676b] mt-0.5">{d.message}</p>}
                      <p className="text-xs text-[#65676b] mt-0.5">
                        {new Date(d.created_at).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' })}
                      </p>
                    </div>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-green-100 text-green-700 shrink-0">
                      {d.status === 'confirmed' ? 'Confirmada' : 'Recibida'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
