import { useState, useEffect, useCallback } from 'react';
import { series as seriesApi } from '@/lib/api';
import type { Series, SeriesEpisode } from '@/lib/types';
import { useAuth } from '@/context/AuthContext';
import { profiles as profilesApi } from '@/lib/api';
import TopNav from '@/components/TopNav';
import { Clapperboard, Loader2, Plus, Play, Tv, Film, Clock, CheckCircle2, XCircle, X, Trash2, HeartHandshake } from 'lucide-react';

function StatusBadge({ status }: { status: Series['status'] }) {
  const map = {
    pending: { label: 'Pendiente de revisión', cls: 'bg-yellow-100 text-yellow-700' },
    approved: { label: 'Aprobado', cls: 'bg-green-100 text-green-700' },
    rejected: { label: 'Rechazado', cls: 'bg-red-100 text-red-700' },
  } as const;
  const meta = map[status];
  return <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${meta.cls}`}>{meta.label}</span>;
}

function EpisodePlayer({ episode, seriesTitle, onClose }: { episode: SeriesEpisode; seriesTitle: string; onClose: () => void }) {
  return (
    <div className="fixed inset-0 bg-black/90 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="w-full max-w-4xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-3">
          <div className="text-white">
            <p className="text-sm text-white/70">{seriesTitle}</p>
            <p className="font-bold">Temporada {episode.season} · Capítulo {episode.episode_number}: {episode.title}</p>
          </div>
          <button onClick={onClose} className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>
        <video src={episode.video_url} controls autoPlay className="w-full rounded-xl bg-black" />
        {episode.description && <p className="text-sm text-white/70 mt-3">{episode.description}</p>}
      </div>
    </div>
  );
}

export default function SeriesPage() {
  const { profile, isDemo } = useAuth();
  const [catalog, setCatalog] = useState<Series[]>([]);
  const [mine, setMine] = useState<Series[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'catalog' | 'mine'>('catalog');
  const [playing, setPlaying] = useState<{ episode: SeriesEpisode; seriesTitle: string } | null>(null);

  const isAdminOwner = Boolean(profile?.is_admin);

  // Estado del formulario de nueva serie
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [contentType, setContentType] = useState<'serie' | 'documental'>('serie');
  const [coverUrl, setCoverUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [formDone, setFormDone] = useState(false);

  // Estado del formulario de capítulo
  const [episodeFor, setEpisodeFor] = useState<Series | null>(null);
  const [epTitle, setEpTitle] = useState('');
  const [epDescription, setEpDescription] = useState('');
  const [epVideoUrl, setEpVideoUrl] = useState('');
  const [epThumbnail, setEpThumbnail] = useState('');
  const [epSeason, setEpSeason] = useState(1);
  const [epBusy, setEpBusy] = useState(false);
  const [epError, setEpError] = useState('');

  const fetchAll = useCallback(async () => {
    if (isDemo) { setLoading(false); return; }
    const [catRes, mineRes] = await Promise.all([seriesApi.list(), seriesApi.listMine()]);
    if (catRes.data) setCatalog(catRes.data.series);
    if (mineRes.data) setMine(mineRes.data.series);
    setLoading(false);
  }, [isDemo]);

  useEffect(() => { fetchAll(); }, [fetchAll]);

  const handleCoverFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) { setFormError('La portada no puede pesar más de 4 MB'); return; }
    const reader = new FileReader();
    reader.onload = () => setCoverUrl(reader.result as string);
    reader.readAsDataURL(file);
  };

  const handleCreateSeries = async () => {
    if (!title.trim()) { setFormError('Escribe el título de la serie o documental.'); return; }
    setSubmitting(true);
    setFormError('');
    const { error: apiError } = await seriesApi.create({
      title: title.trim(), description: description.trim(), content_type: contentType, cover_url: coverUrl,
    });
    setSubmitting(false);
    if (apiError) { setFormError(apiError); return; }
    setTitle(''); setDescription(''); setCoverUrl(''); setContentType('serie');
    setFormDone(true);
    setShowForm(false);
    fetchAll();
  };

  const openEpisodeForm = (s: Series) => {
    setEpisodeFor(s);
    const lastSeason = s.episodes.reduce((max, e) => Math.max(max, e.season), 0);
    setEpSeason(lastSeason || 1);
    setEpTitle(''); setEpDescription(''); setEpVideoUrl(''); setEpThumbnail(''); setEpError('');
  };

  const handleCreateEpisode = async () => {
    if (!episodeFor) return;
    if (!epTitle.trim() || !epVideoUrl.trim()) { setEpError('El título y el enlace del video son obligatorios.'); return; }
    if (!/^https?:\/\//i.test(epVideoUrl.trim())) { setEpError('El enlace del video debe comenzar con http:// o https://'); return; }
    setEpBusy(true);
    setEpError('');
    const { error: apiError } = await seriesApi.createEpisode(episodeFor.id, {
      title: epTitle.trim(), description: epDescription.trim(), video_url: epVideoUrl.trim(), thumbnail_url: epThumbnail, season: epSeason,
    });
    setEpBusy(false);
    if (apiError) { setEpError(apiError); return; }
    setEpisodeFor(null);
    fetchAll();
  };

  const handleDeleteEpisode = async (id: string) => {
    if (!confirm('¿Eliminar este capítulo?')) return;
    await seriesApi.deleteEpisode(id);
    fetchAll();
  };

  return (
    <div className="min-h-screen bg-[#f0f2f5]">
      <TopNav />
      <div className="max-w-[900px] mx-auto py-6 px-2 sm:px-4">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-12 h-12 bg-purple-100 rounded-full flex items-center justify-center">
            <Clapperboard className="w-6 h-6 text-purple-600" />
          </div>
          <div className="flex-1">
            <h1 className="text-xl font-bold text-[#050505]">Series y Documentales</h1>
            <p className="text-sm text-[#65676b]">Contenido audiovisual organizado por temporadas y capítulos secuenciales.</p>
          </div>
        </div>

        <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setTab('catalog')}
              className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${tab === 'catalog' ? 'bg-[#1877f2] text-white' : 'bg-white text-[#65676b] hover:bg-[#f0f2f5]'}`}
            >
              Catálogo
            </button>
            <button
              onClick={() => setTab('mine')}
              className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${tab === 'mine' ? 'bg-[#1877f2] text-white' : 'bg-white text-[#65676b] hover:bg-[#f0f2f5]'}`}
            >
              Mis publicaciones
            </button>
          </div>
          {!isDemo && (
            <button
              onClick={() => setShowForm(true)}
              className="bg-purple-600 hover:bg-purple-700 text-white font-semibold text-sm px-4 py-2 rounded-lg flex items-center gap-2 transition-colors"
            >
              <Plus className="w-4 h-4" />
              Nueva serie
            </button>
          )}
        </div>

        {showForm && (
          <div className="bg-white rounded-xl shadow-sm p-4 sm:p-6 mb-6">
            <h2 className="font-bold text-[#050505] mb-4 flex items-center gap-2">
              <Tv className="w-5 h-5 text-purple-600" />
              Crear serie o documental
            </h2>
            <div className="space-y-3">
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Título *"
                className="w-full bg-[#f0f2f5] rounded-lg px-3 py-2.5 text-sm outline-none text-[#050505] placeholder:text-[#65676b] focus:ring-1 focus:ring-purple-500 transition-all"
              />
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={2}
                placeholder="Descripción (opcional)"
                className="w-full bg-[#f0f2f5] rounded-lg px-3 py-2.5 text-sm outline-none text-[#050505] placeholder:text-[#65676b] focus:ring-1 focus:ring-purple-500 resize-none transition-all"
              />
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setContentType('serie')}
                  className={`rounded-lg border px-3 py-2.5 text-sm font-semibold transition-colors ${contentType === 'serie' ? 'border-purple-500 bg-purple-50 text-purple-700' : 'border-[#dddfe2] text-[#65676b]'}`}
                >
                  <Tv className="w-4 h-4 inline mr-1.5" />
                  Serie
                </button>
                <button
                  type="button"
                  onClick={() => setContentType('documental')}
                  className={`rounded-lg border px-3 py-2.5 text-sm font-semibold transition-colors ${contentType === 'documental' ? 'border-purple-500 bg-purple-50 text-purple-700' : 'border-[#dddfe2] text-[#65676b]'}`}
                >
                  <Film className="w-4 h-4 inline mr-1.5" />
                  Documental
                </button>
              </div>
              <label className="flex items-center gap-2 bg-[#f0f2f5] hover:bg-[#e4e6eb] rounded-lg px-3 py-2.5 text-sm text-[#65676b] cursor-pointer transition-colors">
                <Film className="w-4 h-4" />
                {coverUrl ? 'Portada cargada — haz clic para cambiarla' : 'Portada (imagen, máx. 4 MB, opcional)'}
                <input type="file" accept="image/*" className="hidden" onChange={handleCoverFile} />
              </label>
              {coverUrl && <img src={coverUrl} alt="portada" className="w-full max-h-40 object-cover rounded-lg" />}
              {formError && <p className="text-sm text-red-600">{formError}</p>}
              <div className="flex gap-2">
                <button
                  onClick={handleCreateSeries}
                  disabled={submitting}
                  className="flex-1 bg-purple-600 hover:bg-purple-700 text-white font-semibold text-sm py-2.5 rounded-lg flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
                >
                  {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                  Crear
                </button>
                <button
                  onClick={() => setShowForm(false)}
                  className="px-4 py-2.5 rounded-lg text-sm font-semibold text-[#65676b] hover:bg-[#f0f2f5] transition-colors"
                >
                  Cancelar
                </button>
              </div>
            </div>
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="w-8 h-8 animate-spin text-[#1877f2]" />
          </div>
        ) : tab === 'catalog' ? (
          catalog.length === 0 ? (
            <div className="bg-white rounded-xl shadow-sm p-12 text-center">
              <Clapperboard className="w-12 h-12 mx-auto text-[#dadde1] mb-3" />
              <p className="text-[#65676b] text-base">Aún no hay series ni documentales publicados.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {catalog.map((s) => (
                <div key={s.id} className="bg-white rounded-xl shadow-sm overflow-hidden">
                  <div className="p-4 flex gap-4">
                    {s.cover_url ? (
                      <img src={s.cover_url} alt={s.title} className="w-32 h-44 object-cover rounded-lg shrink-0" />
                    ) : (
                      <div className="w-32 h-44 bg-[#f0f2f5] rounded-lg flex items-center justify-center shrink-0">
                        <Clapperboard className="w-8 h-8 text-[#dadde1]" />
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-bold text-[#050505]">{s.title}</h3>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-100 text-purple-700">
                          {s.content_type === 'documental' ? 'Documental' : 'Serie'}
                        </span>
                      </div>
                      {s.description && <p className="text-sm text-[#65676b] mt-1 line-clamp-2">{s.description}</p>}
                      {s.author?.display_name && <p className="text-xs text-[#65676b] mt-1">Publicada por {s.author.display_name}</p>}
                      <p className="text-xs text-[#65676b] mt-1">{s.episodes.length} capítulo(s) disponible(s)</p>
                      <div className="mt-3 space-y-1.5 max-h-48 overflow-y-auto">
                        {s.episodes.map((ep) => (
                          <div key={ep.id} className="flex items-center gap-2 group">
                            <button
                              onClick={() => setPlaying({ episode: ep, seriesTitle: s.title })}
                              className="flex items-center gap-2 text-sm text-[#050505] hover:text-purple-700 transition-colors flex-1 min-w-0"
                            >
                              <span className="w-8 h-8 rounded-full bg-purple-100 group-hover:bg-purple-200 flex items-center justify-center shrink-0 transition-colors">
                                <Play className="w-3.5 h-3.5 text-purple-600" />
                              </span>
                              <span className="truncate">T{ep.season} · Capítulo {ep.episode_number}: {ep.title}</span>
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )
        ) : (
          <div className="space-y-4">
            {!isDemo && !isAdminOwner && (
              <div className="bg-white rounded-xl shadow-sm p-4 flex items-start gap-3 border-t-4 border-pink-500">
                <HeartHandshake className="w-5 h-5 text-pink-600 shrink-0 mt-0.5" />
                <div className="text-sm text-[#65676b]">
                  Las empresas y personas morales pueden publicar series y documentales tras realizar una <strong>donación voluntaria</strong> destinada al mantenimiento y la operación de la plataforma. Tu contenido quedará sujeto a la revisión y aprobación del administrador principal antes de hacerse público.
                  <p className="mt-1 text-xs">Puedes hacer tu donación voluntaria en la sección <strong>Apoyo comunitario</strong> del menú.</p>
                </div>
              </div>
            )}
            {isAdminOwner && (
              <div className="bg-white rounded-xl shadow-sm p-4 flex items-start gap-3 border-t-4 border-purple-500">
                <Clapperboard className="w-5 h-5 text-purple-600 shrink-0 mt-0.5" />
                <p className="text-sm text-[#65676b]">
                  Eres el propietario de FaceToFace: tienes acceso libre, directo e ilimitado para crear series y subir capítulos. Tu contenido se publica al instante, sin revisión.
                </p>
              </div>
            )}
            {mine.length === 0 ? (
              <div className="bg-white rounded-xl shadow-sm p-12 text-center">
                <Tv className="w-12 h-12 mx-auto text-[#dadde1] mb-3" />
                <p className="text-[#65676b] text-base">Aún no has creado series ni documentales.</p>
              </div>
            ) : (
              mine.map((s) => (
                <div key={s.id} className="bg-white rounded-xl shadow-sm overflow-hidden">
                  <div className="p-4 border-b border-[#f0f2f5] flex items-center justify-between flex-wrap gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-bold text-[#050505]">{s.title}</h3>
                      <StatusBadge status={s.status} />
                    </div>
                    <button
                      onClick={() => openEpisodeForm(s)}
                      className="bg-purple-600 hover:bg-purple-700 text-white font-semibold text-xs px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Agregar capítulo
                    </button>
                  </div>
                  {s.review_note && s.status === 'rejected' && (
                    <p className="text-xs text-red-600 px-4 pt-2 flex items-center gap-1"><XCircle className="w-3 h-3" />{s.review_note}</p>
                  )}
                  <div className="divide-y divide-[#f0f2f5]">
                    {s.episodes.map((ep) => (
                      <div key={ep.id} className="p-4 flex items-center gap-3">
                        <span className="text-sm font-bold text-[#65676b] w-20 shrink-0">T{ep.season} · Cap. {ep.episode_number}</span>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-[#050505] truncate">{ep.title}</p>
                          {ep.description && <p className="text-xs text-[#65676b] truncate">{ep.description}</p>}
                        </div>
                        <StatusBadge status={ep.status} />
                        <button
                          onClick={() => handleDeleteEpisode(ep.id)}
                          className="p-2 rounded-full hover:bg-red-50 text-red-500 transition-colors shrink-0"
                          title="Eliminar capítulo"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                    {s.episodes.length === 0 && (
                      <p className="text-sm text-[#65676b] p-4">Sin capítulos todavía. Usa "Agregar capítulo" y se numerarán solos: Capítulo 1, 2, 3...</p>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>

      {/* Formulario de capítulo */}
      {episodeFor && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={() => setEpisodeFor(null)}>
          <div className="bg-white rounded-xl w-full max-w-[460px] max-h-[90vh] overflow-y-auto p-5" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-[#050505]">Nuevo capítulo — {episodeFor.title}</h3>
              <button onClick={() => setEpisodeFor(null)} className="p-2 rounded-full hover:bg-[#f0f2f5] transition-colors">
                <X className="w-5 h-5 text-[#65676b]" />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="text-sm font-semibold text-[#050505] block mb-1.5">Temporada</label>
                <input
                  type="number"
                  min={1}
                  value={epSeason}
                  onChange={(e) => setEpSeason(Math.max(1, Math.floor(Number(e.target.value) || 1)))}
                  className="w-full bg-[#f0f2f5] rounded-lg px-3 py-2.5 text-sm outline-none text-[#050505] focus:ring-1 focus:ring-purple-500 transition-all"
                />
              </div>
              <div>
                <label className="text-sm font-semibold text-[#050505] block mb-1.5">Título del capítulo *</label>
                <input
                  type="text"
                  value={epTitle}
                  onChange={(e) => setEpTitle(e.target.value)}
                  placeholder="Ej. El comienzo"
                  className="w-full bg-[#f0f2f5] rounded-lg px-3 py-2.5 text-sm outline-none text-[#050505] placeholder:text-[#65676b] focus:ring-1 focus:ring-purple-500 transition-all"
                />
              </div>
              <div>
                <label className="text-sm font-semibold text-[#050505] block mb-1.5">Descripción (opcional)</label>
                <textarea
                  value={epDescription}
                  onChange={(e) => setEpDescription(e.target.value)}
                  rows={2}
                  className="w-full bg-[#f0f2f5] rounded-lg px-3 py-2.5 text-sm outline-none text-[#050505] placeholder:text-[#65676b] focus:ring-1 focus:ring-purple-500 resize-none transition-all"
                />
              </div>
              <div>
                <label className="text-sm font-semibold text-[#050505] block mb-1.5">Enlace del video *</label>
                <input
                  type="text"
                  value={epVideoUrl}
                  onChange={(e) => setEpVideoUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full bg-[#f0f2f5] rounded-lg px-3 py-2.5 text-sm outline-none text-[#050505] placeholder:text-[#65676b] focus:ring-1 focus:ring-purple-500 transition-all"
                />
              </div>
              <div>
                <label className="text-sm font-semibold text-[#050505] block mb-1.5">Miniatura (opcional)</label>
                <input
                  type="text"
                  value={epThumbnail.startsWith('data:') ? '' : epThumbnail}
                  onChange={(e) => setEpThumbnail(e.target.value)}
                  placeholder="...o pega un enlace de imagen"
                  className="w-full bg-[#f0f2f5] rounded-lg px-3 py-2.5 text-sm outline-none text-[#050505] placeholder:text-[#65676b] focus:ring-1 focus:ring-purple-500 transition-all"
                />
              </div>
              {epError && <p className="text-sm text-red-600">{epError}</p>}
              <p className="text-xs text-[#65676b] flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" />
                El capítulo se numerará automáticamente como el siguiente de la temporada (Capítulo {EpNextNumber(episodeFor, epSeason)}).
              </p>
              <button
                onClick={handleCreateEpisode}
                disabled={epBusy}
                className="w-full bg-purple-600 hover:bg-purple-700 text-white font-semibold text-sm py-2.5 rounded-lg flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
              >
                {epBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                Agregar capítulo
              </button>
            </div>
          </div>
        </div>
      )}

      {playing && (
        <EpisodePlayer episode={playing.episode} seriesTitle={playing.seriesTitle} onClose={() => setPlaying(null)} />
      )}
    </div>
  );
}

function EpNextNumber(s: Series, season: number): number {
  const max = s.episodes
    .filter((e) => e.season === season)
    .reduce((max, e) => Math.max(max, e.episode_number), 0);
  return max + 1;
}
