import { useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { posts as postsApi } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { getAvatarUrl } from '@/lib/utils';
import VideoUploader from '@/components/VideoUploader';
import type { VideoCategory } from '@/lib/api';
import { Image as ImageIcon, Video, Smile, X, Loader2, Link2, Film, Clapperboard, BookOpen, ShoppingBag } from 'lucide-react';

export default function CreatePost({ onPostCreated }: { onPostCreated?: () => void }) {
  const { profile, isDemo } = useAuth();
  const navigate = useNavigate();
  const [content, setContent] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [showImageInput, setShowImageInput] = useState(false);
  const [showVideoInput, setShowVideoInput] = useState(false);
  const [showVideoUploader, setShowVideoUploader] = useState(false);
  const [videoCategory, setVideoCategory] = useState<VideoCategory>('short');
  const [posting, setPosting] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const handlePost = async () => {
    if (!content.trim() && !imageUrl && !videoUrl) return;
    setPosting(true);

    if (isDemo) {
      await new Promise((r) => setTimeout(r, 600));
      setPosting(false);
      setContent('');
      setImageUrl('');
      setVideoUrl('');
      setShowImageInput(false);
      setShowVideoInput(false);
      setExpanded(false);
      onPostCreated?.();
      return;
    }

    const { error } = await postsApi.create({
      content: content.trim(),
      image_url: imageUrl.trim(),
      video_url: videoUrl.trim() || null,
    });
    setPosting(false);
    if (error) {
      console.error('Error creating post:', error);
      return;
    }
    setContent('');
    setImageUrl('');
    setVideoUrl('');
    setShowImageInput(false);
    setShowVideoInput(false);
    setExpanded(false);
    onPostCreated?.();
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      alert('La imagen no puede pesar más de 5 MB');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setImageUrl(reader.result as string);
      setVideoUrl('');
    };
    reader.readAsDataURL(file);
  };

  const handleVideoSelect = (cat: VideoCategory) => {
    setVideoCategory(cat);
    setShowVideoUploader(true);
    setImageUrl('');
  };

  const clearMedia = () => {
    setImageUrl('');
    setVideoUrl('');
  };

  return (
    <div className="bg-white rounded-xl shadow-sm mb-4">
      <div className="p-4">
        <div className="flex gap-3">
          <img
            src={getAvatarUrl(profile?.avatar_url || '', profile?.display_name || '')}
            alt="perfil"
            className="w-10 h-10 rounded-full object-cover shrink-0"
          />
          <div className="flex-1">
            <textarea
              value={content}
              onChange={(e) => setContent(e.target.value)}
              onFocus={() => setExpanded(true)}
              placeholder={`¿Qué estás pensando, ${profile?.display_name?.split(' ')[0] || ''}?`}
              className="w-full bg-[#f0f2f5] rounded-2xl px-4 py-3 text-[#050505] outline-none resize-none placeholder:text-[#65676b] text-base min-h-[40px] focus:bg-white focus:ring-1 focus:ring-[#1877f2] transition-all"
              rows={expanded ? 3 : 1}
            />
          </div>
        </div>

        {showImageInput && (
          <div className="mt-3 flex items-center gap-2">
            <div className="flex items-center gap-1 text-[#65676b] shrink-0">
              <Link2 className="w-4 h-4" />
              <span className="text-xs font-medium hidden sm:inline">Enlace</span>
            </div>
            <input
              type="text"
              placeholder="Pega el enlace de una imagen..."
              value={imageUrl.startsWith('data:') ? '' : imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
              className="flex-1 px-3 py-2 border border-[#dddfe2] rounded-lg text-sm outline-none focus:border-[#1877f2]"
            />
            {imageUrl && !imageUrl.startsWith('data:') && (
              <button
                onClick={() => setImageUrl('')}
                className="p-2 text-[#65676b] hover:bg-[#f0f2f5] rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        )}

        {showVideoInput && (
          <div className="mt-3 flex items-center gap-2">
            <div className="flex items-center gap-1 text-[#65676b] shrink-0">
              <Link2 className="w-4 h-4" />
              <span className="text-xs font-medium hidden sm:inline">Enlace</span>
            </div>
            <input
              type="text"
              placeholder="Pega el enlace de un video..."
              value={videoUrl.startsWith('data:') ? '' : videoUrl}
              onChange={(e) => setVideoUrl(e.target.value)}
              className="flex-1 px-3 py-2 border border-[#dddfe2] rounded-lg text-sm outline-none focus:border-[#1877f2]"
            />
            {videoUrl && !videoUrl.startsWith('data:') && (
              <button
                onClick={() => setVideoUrl('')}
                className="p-2 text-[#65676b] hover:bg-[#f0f2f5] rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        )}

        {/* Image preview */}
        {imageUrl && (
          <div className="mt-3 relative rounded-lg overflow-hidden border border-[#dadde1]">
            <img src={imageUrl} alt="Vista previa" className="w-full max-h-96 object-cover" />
            <button
              onClick={clearMedia}
              className="absolute top-2 right-2 bg-black/60 text-white p-1.5 rounded-full hover:bg-black/80 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
            {imageUrl.startsWith('data:') && (
              <span className="absolute bottom-2 left-2 bg-black/60 text-white text-xs px-2 py-1 rounded">
                Imagen adjuntada
              </span>
            )}
          </div>
        )}

        {/* Video uploader modal */}
        {showVideoUploader && (
          <div className="mt-3">
            <VideoUploader
              category={videoCategory}
              onUploaded={() => {
                setShowVideoUploader(false);
                onPostCreated?.();
              }}
              onClose={() => setShowVideoUploader(false)}
            />
          </div>
        )}

        {/* Video link preview */}
        {videoUrl && (
          <div className="mt-3 relative rounded-lg overflow-hidden border border-[#dadde1]">
            <video src={videoUrl} controls className="w-full max-h-96 object-cover" />
            <button
              onClick={clearMedia}
              className="absolute top-2 right-2 bg-black/60 text-white p-1.5 rounded-full hover:bg-black/80 transition-colors z-10"
            >
              <X className="w-4 h-4" />
            </button>
            {videoUrl.startsWith('data:') && (
              <span className="absolute bottom-2 left-2 bg-black/60 text-white text-xs px-2 py-1 rounded">
                Video adjuntado
              </span>
            )}
          </div>
        )}

        {expanded && (
          <>
            <div className="my-3 border-t border-[#dadde1]"></div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1">
                <button
                  onClick={() => fileRef.current?.click()}
                  className="flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-[#f0f2f5] transition-colors text-sm font-medium text-[#65676b]"
                  title="Adjuntar imagen desde tu dispositivo"
                >
                  <ImageIcon className="w-6 h-6 text-green-500" />
                  <span className="hidden sm:inline">Foto</span>
                </button>
                <button
                  onClick={() => { setVideoCategory('long'); setShowVideoUploader(true); setShowVideoInput(false); setImageUrl(''); }}
                  className="flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-[#f0f2f5] transition-colors text-sm font-medium text-[#65676b]"
                  title="Video largo (horizontal, hasta 5 GB)"
                >
                  <BookOpen className="w-6 h-6 text-blue-500" />
                  <span className="hidden sm:inline">Video Largo</span>
                </button>
                <button
                  onClick={() => { setVideoCategory('short'); setShowVideoUploader(true); setShowVideoInput(false); setImageUrl(''); }}
                  className="flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-[#f0f2f5] transition-colors text-sm font-medium text-[#65676b]"
                  title="Reel (vertical 9:16, hasta 100 MB)"
                >
                  <Clapperboard className="w-6 h-6 text-red-500" />
                  <span className="hidden sm:inline">Reel</span>
                </button>
                <button
                  onClick={() => navigate('/marketplace')}
                  className="flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-[#f0f2f5] transition-colors text-sm font-medium text-[#65676b]"
                  title="Publicar un producto en el Marketplace"
                >
                  <ShoppingBag className="w-6 h-6 text-orange-500" />
                  <span className="hidden sm:inline">Producto</span>
                </button>
                <input ref={fileRef} type="file" accept="image/*" onChange={handleFileSelect} className="hidden" />
                <button
                  onClick={() => { setShowImageInput(!showImageInput); setShowVideoInput(false); }}
                  className={`flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-[#f0f2f5] transition-colors text-sm font-medium ${
                    showImageInput ? 'text-[#1877f2]' : 'text-[#65676b]'
                  }`}
                  title="Pegar enlace de imagen"
                >
                  <Link2 className="w-6 h-6 text-[#1877f2]" />
                  <span className="hidden sm:inline">Enlace</span>
                </button>
                <button className="flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-[#f0f2f5] transition-colors text-sm font-medium text-[#65676b]">
                  <Smile className="w-6 h-6 text-yellow-500" />
                  <span className="hidden sm:inline">Sentimiento</span>
                </button>
              </div>
              <button
                onClick={handlePost}
                disabled={posting || (!content.trim() && !imageUrl && !videoUrl)}
                className="bg-[#1877f2] hover:bg-[#166fe5] text-white font-semibold text-sm px-5 py-2 rounded-lg transition-colors disabled:opacity-40 flex items-center gap-2"
              >
                {posting && <Loader2 className="w-4 h-4 animate-spin" />}
                Publicar
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}