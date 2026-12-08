import { useState, useRef, useCallback } from 'react';
import { videos as videosApi } from '@/lib/api';
import type { VideoCategory, Video } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { Upload, X, Loader2, Film, AlertCircle, CheckCircle2, Clock, Video as VideoIcon } from 'lucide-react';

type Props = {
  category: VideoCategory;
  postId?: string;
  productId?: string;
  onUploaded?: (video: Video) => void;
  onClose?: () => void;
};

const MAX_SHORT_DURATION = 180;
const MAX_LONG_DURATION = 480;
const MAX_SHORT_SIZE = 150 * 1024 * 1024;
const MAX_LONG_SIZE = 5 * 1024 * 1024 * 1024;

const LIMITS = {
  short: { duration: MAX_SHORT_DURATION, size: MAX_SHORT_SIZE, durationLabel: '3 minutos', sizeLabel: '150 MB' },
  long: { duration: MAX_LONG_DURATION, size: MAX_LONG_SIZE, durationLabel: '8 minutos', sizeLabel: '5 GB' },
} as const;

const ACCEPTED_TYPES = ['video/mp4', 'video/webm', 'video/ogg', 'video/quicktime'];

function getVideoMetadata(file: File): Promise<{ duration: number; width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video');
    video.preload = 'metadata';
    const url = URL.createObjectURL(file);
    video.onloadedmetadata = () => {
      URL.revokeObjectURL(url);
      resolve({ duration: video.duration, width: video.videoWidth, height: video.videoHeight });
    };
    video.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('No se pudo leer el metadata del video'));
    };
    video.src = url;
  });
}

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export default function VideoUploader({ category, postId, productId, onUploaded, onClose }: Props) {
  const { isDemo } = useAuth();
  const [file, setFile] = useState<File | null>(null);
  const [duration, setDuration] = useState(0);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [previewUrl, setPreviewUrl] = useState('');
  const [error, setError] = useState('');
  const [uploading, setUploading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const limits = LIMITS[category];

  const reset = useCallback(() => {
    setFile(null);
    setDuration(0);
    setTitle('');
    setDescription('');
    setPreviewUrl('');
    setError('');
    setSuccess(false);
  }, []);

  const handleFile = useCallback(async (selectedFile: File) => {
    setError('');

    if (!ACCEPTED_TYPES.includes(selectedFile.type)) {
      setError('Formato no soportado. Usa MP4, WebM, OGG o MOV.');
      return;
    }

    if (selectedFile.size > limits.size) {
      setError(`El archivo no puede pesar más de ${limits.sizeLabel}. Pesa ${formatFileSize(selectedFile.size)}.`);
      return;
    }

    try {
      const { duration: dur, width, height } = await getVideoMetadata(selectedFile);
      if (dur > limits.duration) {
        setError(`Este video dura ${formatDuration(dur)}. El límite para videos ${category === 'short' ? 'cortos' : 'largos'} es ${limits.durationLabel}.`);
        return;
      }

      if (category === 'short' && width > 0 && width >= height) {
        setError('Los videos cortos deben ser verticales (formato 9:16, como Reels). Este video es horizontal.');
        return;
      }

      if (category === 'long' && width > 0 && height > width) {
        setError('Los videos largos deben ser horizontales (formato 16:9). Este video es vertical.');
        return;
      }

      setFile(selectedFile);
      setDuration(dur);
      setPreviewUrl(URL.createObjectURL(selectedFile));
      if (!title) setTitle(selectedFile.name.replace(/\.[^.]+$/, ''));
    } catch {
      setError('No se pudo leer el video. Verifica que el archivo sea válido.');
    }
  }, [limits, category, title]);

  const handleUpload = async () => {
    if (!file) return;
    setUploading(true);
    setError('');

    if (isDemo) {
      await new Promise((r) => setTimeout(r, 1000));
      setUploading(false);
      setSuccess(true);
      setTimeout(() => { reset(); onClose?.(); }, 1500);
      return;
    }

    const { data, error: uploadError } = await videosApi.upload({
      file,
      category,
      title: title.trim(),
      description: description.trim(),
      duration_seconds: Math.round(duration),
      post_id: postId,
      product_id: productId,
    });

    setUploading(false);

    if (uploadError || !data) {
      setError(uploadError || 'Error al subir el video.');
      return;
    }

    setSuccess(true);
    onUploaded?.(data);
    setTimeout(() => { reset(); onClose?.(); }, 1500);
  };

  return (
    <div className="bg-white rounded-xl shadow-sm overflow-hidden">
      <div className="flex items-center justify-between p-4 border-b border-[#e4e6eb]">
        <div className="flex items-center gap-2">
          <div className={`w-8 h-8 rounded-full flex items-center justify-center ${category === 'short' ? 'bg-red-100' : 'bg-blue-100'}`}>
            <Film className={`w-4 h-4 ${category === 'short' ? 'text-red-600' : 'text-blue-600'}`} />
          </div>
          <div>
            <h3 className="font-bold text-sm text-[#050505]">
              {category === 'short' ? 'Reel' : 'Video largo'}
            </h3>
            <p className="text-xs text-[#65676b]">
              {category === 'short'
                ? 'Máximo 3 minutos · Vertical 9:16 · Hasta 150 MB · Estilo reels/historias'
                : 'Máximo 8 minutos · Horizontal · Hasta 5 GB · Reseñas, tutoriales, productos'}
            </p>
          </div>
        </div>
        {onClose && (
          <button onClick={onClose} className="p-2 rounded-full hover:bg-[#f0f2f5] transition-colors">
            <X className="w-4 h-4 text-[#65676b]" />
          </button>
        )}
      </div>

      <div className="p-4">
        {success ? (
          <div className="flex flex-col items-center py-8 gap-3">
            <CheckCircle2 className="w-12 h-12 text-green-500" />
            <p className="font-semibold text-sm text-[#050505]">Video subido correctamente</p>
          </div>
        ) : !file ? (
          <div
            onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              const droppedFile = e.dataTransfer.files?.[0];
              if (droppedFile) handleFile(droppedFile);
            }}
            onClick={() => fileRef.current?.click()}
            className={`border-2 border-dashed rounded-xl py-12 px-4 text-center cursor-pointer transition-all ${
              dragOver ? 'border-[#1877f2] bg-[#1877f2]/5' : 'border-[#dadde1] hover:border-[#1877f2] hover:bg-[#f0f2f5]'
            }`}
          >
            <Upload className="w-10 h-10 mx-auto text-[#65676b] mb-3" />
            <p className="font-semibold text-sm text-[#050505]">Arrastra tu video aquí o haz clic para seleccionar</p>
            <p className="text-xs text-[#65676b] mt-1">
              {category === 'short'
                ? 'MP4, WebM, OGG o MOV · Máximo 150 MB · Vertical 9:16'
                : 'MP4, WebM, OGG o MOV · Hasta 5 GB · Horizontal'}
            </p>
            <input
              ref={fileRef}
              type="file"
              accept="video/mp4,video/webm,video/ogg,video/quicktime"
              onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile(f); }}
              className="hidden"
            />
          </div>
        ) : (
          <div className="space-y-3">
            <div className="relative rounded-lg overflow-hidden bg-black">
              <video src={previewUrl} controls className="w-full max-h-64 object-contain" />
              <button
                onClick={reset}
                className="absolute top-2 right-2 bg-black/60 text-white p-1.5 rounded-full hover:bg-black/80 transition-colors z-10"
              >
                <X className="w-4 h-4" />
              </button>
              <span className="absolute bottom-2 left-2 bg-black/60 text-white text-xs px-2 py-1 rounded flex items-center gap-1">
                <Clock className="w-3 h-3" />
                {formatDuration(duration)}
              </span>
            </div>

            <div className="flex items-center gap-2 text-xs text-[#65676b]">
              <VideoIcon className="w-3.5 h-3.5" />
              <span>{file.name}</span>
              <span>·</span>
              <span>{formatFileSize(file.size)}</span>
            </div>

            <input
              type="text"
              placeholder="Título del video"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3 py-2 border border-[#dddfe2] rounded-lg text-sm outline-none focus:border-[#1877f2] text-[#050505]"
            />
            <textarea
              placeholder="Descripción (opcional)"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
              className="w-full px-3 py-2 border border-[#dddfe2] rounded-lg text-sm outline-none focus:border-[#1877f2] text-[#050505] resize-none"
            />

            <button
              onClick={handleUpload}
              disabled={uploading || !file}
              className="w-full bg-[#1877f2] hover:bg-[#166fe5] text-white font-semibold text-sm py-2.5 rounded-lg transition-colors disabled:opacity-40 flex items-center justify-center gap-2"
            >
              {uploading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Subiendo video...
                </>
              ) : (
                <>
                  <Upload className="w-4 h-4" />
                  Publicar video
                </>
              )}
            </button>
          </div>
        )}

        {error && (
          <div className="mt-3 flex items-start gap-2 bg-red-50 border border-red-100 rounded-lg p-3">
            <AlertCircle className="w-4 h-4 text-red-600 mt-0.5 shrink-0" />
            <p className="text-xs text-red-700">{error}</p>
          </div>
        )}
      </div>
    </div>
  );
}
