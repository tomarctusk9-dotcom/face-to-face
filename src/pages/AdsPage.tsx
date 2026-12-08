import { useState, useEffect, useCallback } from 'react';
import { ads as adsApi } from '@/lib/api';
import type { Ad } from '@/lib/types';
import { useAuth } from '@/context/AuthContext';
import TopNav from '@/components/TopNav';
import { Megaphone, Loader2, Image as ImageIcon, Link as LinkIcon, Building2, Clock, CheckCircle2, XCircle } from 'lucide-react';

const STATUS_BADGES: Record<Ad['status'], { label: string; className: string }> = {
  pending: { label: 'Pendiente de aprobación', className: 'bg-yellow-100 text-yellow-700' },
  approved: { label: 'Aprobado', className: 'bg-green-100 text-green-700' },
  rejected: { label: 'Rechazado', className: 'bg-red-100 text-red-700' },
};

export default function AdsPage() {
  const { isDemo } = useAuth();
  const [mine, setMine] = useState<Ad[]>([]);
  const [loading, setLoading] = useState(true);
  const [businessName, setBusinessName] = useState('');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [videoUrlInput, setVideoUrlInput] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const fetchMine = useCallback(async () => {
    if (isDemo) { setLoading(false); return; }
    const { data } = await adsApi.listMine();
    if (data) setMine(data.ads);
    setLoading(false);
  }, [isDemo]);

  useEffect(() => { fetchMine(); }, [fetchMine]);

  const handleImageFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) { setError('La imagen no puede pesar más de 4 MB'); return; }
    setError('');
    const reader = new FileReader();
    reader.onload = () => setImageUrl(reader.result as string);
    reader.readAsDataURL(file);
  };

  const handleSubmit = async () => {
    if (!businessName.trim() || !title.trim() || (!imageUrl && !videoUrlInput)) {
      setError('Completa el negocio, el título y agrega una imagen o un video.');
      return;
    }
    setSubmitting(true);
    setError('');
    const { error: apiError } = await adsApi.create({
      business_name: businessName.trim(),
      title: title.trim(),
      body: body.trim(),
      image_url: imageUrl,
      video_url: videoUrlInput || null,
      link_url: linkUrl.trim(),
    });
    setSubmitting(false);
    if (apiError) { setError(apiError); return; }
    setSubmitted(true);
    setBusinessName(''); setTitle(''); setBody(''); setImageUrl(''); setVideoUrlInput(''); setLinkUrl('');
    fetchMine();
  };

  return (
    <div className="min-h-screen bg-[#f0f2f5]">
      <TopNav />
      <div className="max-w-[700px] mx-auto py-6 px-2 sm:px-4">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-12 h-12 bg-amber-100 rounded-full flex items-center justify-center">
            <Megaphone className="w-6 h-6 text-amber-600" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-[#050505]">Publicidad en FaceToFace</h1>
            <p className="text-sm text-[#65676b]">Envía tu banner o video patrocinado. Quedará automáticamente en estado <strong>Pendiente de revisión</strong> hasta que el administrador principal lo autorice según las normas de la comunidad.</p>
          </div>
        </div>

        {submitted && (
          <div className="bg-green-50 border border-green-200 rounded-xl p-4 mb-4 flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 text-green-600 shrink-0 mt-0.5" />
            <p className="text-sm text-green-800">
              Anuncio enviado. Quedó en estado <strong>Pendiente de aprobación</strong>; aparecerá en el feed y la barra lateral cuando sea autorizado por un administrador.
            </p>
          </div>
        )}

        <div className="bg-white rounded-xl shadow-sm p-4 sm:p-6 mb-6">
          <h2 className="font-bold text-[#050505] mb-4">Enviar un anuncio</h2>
          <div className="space-y-4">
            <div>
              <label className="text-sm font-semibold text-[#050505] block mb-1.5">Nombre del negocio *</label>
              <div className="flex items-center bg-[#f0f2f5] rounded-lg px-3 gap-2 focus-within:ring-1 focus-within:ring-[#1877f2] transition-all">
                <Building2 className="w-4 h-4 text-[#65676b] shrink-0" />
                <input
                  type="text"
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  placeholder="Ej. Café Central S.A."
                  className="bg-transparent outline-none text-sm w-full py-2.5 text-[#050505] placeholder:text-[#65676b]"
                />
              </div>
            </div>

            <div>
              <label className="text-sm font-semibold text-[#050505] block mb-1.5">Título del anuncio *</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ej. ¡Gran apertura! 20% de descuento"
                className="w-full bg-[#f0f2f5] rounded-lg px-3 py-2.5 text-sm outline-none text-[#050505] placeholder:text-[#65676b] focus:ring-1 focus:ring-[#1877f2] transition-all"
              />
            </div>

            <div>
              <label className="text-sm font-semibold text-[#050505] block mb-1.5">Descripción</label>
              <textarea
                value={body}
                onChange={(e) => setBody(e.target.value)}
                rows={3}
                placeholder="Cuenta qué ofrece tu negocio..."
                className="w-full bg-[#f0f2f5] rounded-lg px-3 py-2.5 text-sm outline-none text-[#050505] placeholder:text-[#65676b] focus:ring-1 focus:ring-[#1877f2] resize-none transition-all"
              />
            </div>

            <div>
              <label className="text-sm font-semibold text-[#050505] block mb-1.5">Banner (imagen, máx. 4 MB) *</label>
              <label className="flex items-center gap-2 bg-[#f0f2f5] hover:bg-[#e4e6eb] rounded-lg px-3 py-2.5 text-sm text-[#65676b] cursor-pointer transition-colors">
                <ImageIcon className="w-4 h-4" />
                {imageUrl ? 'Imagen cargada — haz clic para cambiarla' : 'Seleccionar imagen'}
                <input type="file" accept="image/*" className="hidden" onChange={handleImageFile} />
              </label>
              <input
                type="text"
                value={imageUrl.startsWith('data:') ? '' : imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                placeholder="...o pega un enlace de imagen"
                className="w-full mt-2 bg-white border border-[#dddfe2] rounded-lg px-3 py-2 text-sm outline-none text-[#050505] placeholder:text-[#65676b] focus:border-[#1877f2]"
              />
              {imageUrl && (
                <img src={imageUrl} alt="vista previa" className="mt-2 w-full max-h-48 object-cover rounded-lg" />
              )}
            </div>

            <div>
              <label className="text-sm font-semibold text-[#050505] block mb-1.5">Video patrocinado (enlace, opcional)</label>
              <input
                type="text"
                value={videoUrlInput}
                onChange={(e) => setVideoUrlInput(e.target.value)}
                placeholder="https://..."
                className="w-full bg-[#f0f2f5] rounded-lg px-3 py-2.5 text-sm outline-none text-[#050505] placeholder:text-[#65676b] focus:ring-1 focus:ring-[#1877f2] transition-all"
              />
            </div>

            <div>
              <label className="text-sm font-semibold text-[#050505] block mb-1.5">Enlace de destino (opcional)</label>
              <div className="flex items-center bg-[#f0f2f5] rounded-lg px-3 gap-2 focus-within:ring-1 focus-within:ring-[#1877f2] transition-all">
                <LinkIcon className="w-4 h-4 text-[#65676b] shrink-0" />
                <input
                  type="text"
                  value={linkUrl}
                  onChange={(e) => setLinkUrl(e.target.value)}
                  placeholder="https://tunegocio.com"
                  className="bg-transparent outline-none text-sm w-full py-2.5 text-[#050505] placeholder:text-[#65676b]"
                />
              </div>
            </div>

            {error && <p className="text-sm text-red-600">{error}</p>}

            <button
              onClick={handleSubmit}
              disabled={submitting}
              className="w-full bg-[#1877f2] hover:bg-[#166fe5] text-white font-semibold text-sm py-2.5 rounded-lg flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Megaphone className="w-4 h-4" />}
              Enviar para revisión
            </button>
          </div>
        </div>

        {!isDemo && (
          <div>
            <h2 className="font-bold text-[#050505] mb-3">Mis anuncios</h2>
            {loading ? (
              <div className="flex items-center justify-center py-10">
                <Loader2 className="w-6 h-6 animate-spin text-[#1877f2]" />
              </div>
            ) : mine.length === 0 ? (
              <div className="bg-white rounded-xl shadow-sm p-8 text-center">
                <Megaphone className="w-10 h-10 mx-auto text-[#dadde1] mb-2" />
                <p className="text-[#65676b] text-sm">Aún no has enviado anuncios.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {mine.map((ad) => {
                  const badge = STATUS_BADGES[ad.status];
                  return (
                    <div key={ad.id} className="bg-white rounded-xl shadow-sm p-4 flex gap-3">
                      {ad.image_url && <img src={ad.image_url} alt={ad.title} className="w-20 h-20 rounded-lg object-cover shrink-0" />}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="font-semibold text-sm text-[#050505]">{ad.title}</p>
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${badge.className}`}>{badge.label}</span>
                        </div>
                        {ad.body && <p className="text-xs text-[#65676b] mt-0.5 line-clamp-2">{ad.body}</p>}
                        {ad.status === 'pending' && (
                          <p className="text-xs text-yellow-600 mt-1 flex items-center gap-1"><Clock className="w-3 h-3" />Esperando revisión del administrador</p>
                        )}
                        {ad.status === 'rejected' && ad.review_note && (
                          <p className="text-xs text-red-600 mt-1 flex items-center gap-1"><XCircle className="w-3 h-3" />{ad.review_note}</p>
                        )}
                        {ad.status === 'approved' && (
                          <p className="text-xs text-green-600 mt-1 flex items-center gap-1"><CheckCircle2 className="w-3 h-3" />Visible en el feed y la barra lateral</p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
