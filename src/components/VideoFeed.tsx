import { useState, useEffect, useCallback, useRef } from 'react';
import { videos as videosApi } from '@/lib/api';
import type { VideoCategory, VideoWithUser } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import VideoPlayer from '@/components/VideoPlayer';
import VideoUploader from '@/components/VideoUploader';
import { Loader2, Film, Plus, X, Clapperboard, BookOpen } from 'lucide-react';

type Props = {
  category?: VideoCategory;
  productId?: string;
};

export default function VideoFeed({ category, productId }: Props) {
  const { isDemo } = useAuth();
  const [videos, setVideos] = useState<VideoWithUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<VideoCategory>(category || 'short');
  const [showUploader, setShowUploader] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const fetchVideos = useCallback(async () => {
    if (isDemo) {
      setVideos([]);
      setLoading(false);
      return;
    }
    const { data, error } = await videosApi.list(activeTab, productId ? undefined : undefined);
    if (error || !data) {
      setLoading(false);
      return;
    }
    setVideos(data.videos);
    setLoading(false);
  }, [isDemo, activeTab, productId]);

  useEffect(() => {
    fetchVideos();
  }, [fetchVideos]);

  const handleUploaded = () => {
    fetchVideos();
  };

  return (
    <div className="space-y-3">
      {/* Tab switcher */}
      <div className="flex items-center gap-2">
        <button
          onClick={() => { setActiveTab('short'); setLoading(true); }}
          className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold transition-all ${
            activeTab === 'short' ? 'bg-[#1877f2] text-white' : 'bg-white text-[#65676b] hover:bg-[#f0f2f5]'
          }`}
        >
          <Clapperboard className="w-4 h-4" />
          Cortos
          <span className="text-[10px] opacity-80">≤3 min</span>
        </button>
        <button
          onClick={() => { setActiveTab('long'); setLoading(true); }}
          className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold transition-all ${
            activeTab === 'long' ? 'bg-[#1877f2] text-white' : 'bg-white text-[#65676b] hover:bg-[#f0f2f5]'
          }`}
        >
          <BookOpen className="w-4 h-4" />
          Largos
          <span className="text-[10px] opacity-80">≤8 min</span>
        </button>
        <button
          onClick={() => setShowUploader(true)}
          className="ml-auto flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-semibold bg-green-600 text-white hover:bg-green-700 transition-colors"
        >
          <Plus className="w-4 h-4" />
          Subir
        </button>
      </div>

      {showUploader && (
        <VideoUploader
          category={activeTab}
          productId={productId}
          onUploaded={handleUploaded}
          onClose={() => setShowUploader(false)}
        />
      )}

      {/* Video list */}
      {loading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="w-6 h-6 animate-spin text-[#1877f2]" />
        </div>
      ) : videos.length === 0 && !isDemo ? (
        <div className="bg-white rounded-xl p-8 text-center">
          <Film className="w-10 h-10 mx-auto text-[#dadde1] mb-3" />
          <p className="text-sm font-semibold text-[#050505]">No hay videos {activeTab === 'short' ? 'cortos' : 'largos'} todavía</p>
          <p className="text-xs text-[#65676b] mt-1">
            {activeTab === 'short'
              ? 'Sube tu primer video corto (menos de 3 minutos) para el feed.'
              : 'Sube un video largo (menos de 8 minutos) para reseñas o tutoriales.'}
          </p>
          <button
            onClick={() => setShowUploader(true)}
            className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold bg-[#1877f2] text-white hover:bg-[#166fe5] transition-colors"
          >
            <Plus className="w-4 h-4" />
            Subir video
          </button>
        </div>
      ) : isDemo && videos.length === 0 ? (
        <div className="bg-white rounded-xl p-8 text-center">
          <Film className="w-10 h-10 mx-auto text-[#dadde1] mb-3" />
          <p className="text-sm text-[#65676b]">En modo demo no hay videos para mostrar.</p>
          <p className="text-xs text-[#65676b] mt-1">Crea una cuenta para subir y ver videos.</p>
        </div>
      ) : (
        <div className={activeTab === 'short' ? 'grid grid-cols-1 sm:grid-cols-2 gap-3' : 'space-y-3'}>
          {videos.map((video) => (
            <div key={video.id} className="bg-white rounded-xl shadow-sm overflow-hidden">
              <VideoPlayer video={video} />
              <div className="p-3">
                <p className="font-semibold text-sm text-[#050505] line-clamp-1">{video.title || 'Sin título'}</p>
                {video.description && (
                  <p className="text-xs text-[#65676b] mt-0.5 line-clamp-2">{video.description}</p>
                )}
                <div className="flex items-center gap-2 mt-2 text-xs text-[#65676b]">
                  <span>{video.view_count} vistas</span>
                  <span>·</span>
                  <span>{video.user.display_name}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
