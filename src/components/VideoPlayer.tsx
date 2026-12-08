import { useRef, useState, useEffect } from 'react';
import { videos as videosApi } from '@/lib/api';
import type { VideoWithUser } from '@/lib/api';
import { getAvatarUrl } from '@/lib/utils';
import { profileRoute } from '@/lib/config';
import { useNavigate } from 'react-router-dom';
import { Play, Pause, Volume2, VolumeX, Maximize2, Heart, MessageCircle, Share2, Eye, Clock } from 'lucide-react';

type Props = {
  video: VideoWithUser;
  autoPlay?: boolean;
  onLike?: () => void;
};

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function formatViews(count: number): string {
  if (count < 1000) return `${count}`;
  if (count < 1_000_000) return `${(count / 1000).toFixed(1)}K`;
  return `${(count / 1_000_000).toFixed(1)}M`;
}

export default function VideoPlayer({ video, autoPlay = false }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(true);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(video.duration_seconds);
  const [liked, setLiked] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    const onTime = () => {
      setProgress(v.currentTime);
      setDuration(v.duration || video.duration_seconds);
    };
    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    v.addEventListener('timeupdate', onTime);
    v.addEventListener('play', onPlay);
    v.addEventListener('pause', onPause);
    return () => {
      v.removeEventListener('timeupdate', onTime);
      v.removeEventListener('play', onPlay);
      v.removeEventListener('pause', onPause);
    };
  }, [video.duration_seconds]);

  const togglePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) v.play();
    else v.pause();
  };

  const toggleMute = () => {
    const v = videoRef.current;
    if (!v) return;
    v.muted = !v.muted;
    setMuted(v.muted);
  };

  const toggleFullscreen = () => {
    const el = containerRef.current;
    if (!el) return;
    if (document.fullscreenElement) document.exitFullscreen();
    else el.requestFullscreen();
  };

  const seek = (e: React.MouseEvent<HTMLDivElement>) => {
    const v = videoRef.current;
    if (!v) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = (e.clientX - rect.left) / rect.width;
    v.currentTime = ratio * (v.duration || video.duration_seconds);
  };

  const pct = duration > 0 ? (progress / duration) * 100 : 0;
  const isShort = video.category === 'short';

  return (
    <div
      ref={containerRef}
      className={`relative bg-black rounded-xl overflow-hidden group ${isShort ? 'aspect-[9/16] max-h-[70vh] mx-auto' : 'aspect-video'}`}
    >
      <video
        ref={videoRef}
        src={videosApi.streamUrl(video.id)}
        autoPlay={autoPlay}
        muted={muted}
        loop={isShort}
        playsInline
        onClick={togglePlay}
        className="w-full h-full object-contain cursor-pointer"
      />

      {/* Overlay gradient for controls */}
      <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-black/30 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none" />

      {/* Top bar: user info */}
      <div className="absolute top-0 left-0 right-0 p-3 flex items-center justify-between bg-gradient-to-b from-black/50 to-transparent">
        <button
          onClick={() => navigate(profileRoute(video.user.id))}
          className="flex items-center gap-2 text-left"
        >
          <img
            src={getAvatarUrl(video.user.avatar_url, video.user.display_name)}
            alt={video.user.display_name}
            className="w-7 h-7 rounded-full object-cover ring-2 ring-white/30"
          />
          <span className="text-white text-xs font-semibold drop-shadow">{video.user.display_name}</span>
        </button>
        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${isShort ? 'bg-red-500 text-white' : 'bg-blue-500 text-white'}`}>
          {isShort ? 'Corto' : 'Largo'}
        </span>
      </div>

      {/* Center play/pause */}
      {!playing && (
        <button
          onClick={togglePlay}
          className="absolute inset-0 flex items-center justify-center"
        >
          <div className="w-14 h-14 rounded-full bg-white/30 backdrop-blur flex items-center justify-center hover:bg-white/40 transition-colors">
            <Play className="w-7 h-7 text-white fill-white ml-1" />
          </div>
        </button>
      )}

      {/* Bottom controls */}
      <div className="absolute bottom-0 left-0 right-0 p-3 opacity-0 group-hover:opacity-100 transition-opacity">
        {video.title && (
          <p className="text-white text-sm font-semibold mb-1 line-clamp-1 drop-shadow">{video.title}</p>
        )}
        {video.description && (
          <p className="text-white/80 text-xs mb-2 line-clamp-2 drop-shadow">{video.description}</p>
        )}

        {/* Progress bar */}
        <div
          onClick={seek}
          className="h-1.5 bg-white/30 rounded-full cursor-pointer mb-2 group/seek"
        >
          <div
            className="h-full bg-[#1877f2] rounded-full relative"
            style={{ width: `${pct}%` }}
          >
            <div className="absolute right-0 top-1/2 -translate-y-1/2 w-3 h-3 bg-white rounded-full opacity-0 group-hover/seek:opacity-100 transition-opacity" />
          </div>
        </div>

        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <button onClick={togglePlay} className="text-white hover:text-blue-300 transition-colors">
              {playing ? <Pause className="w-4 h-4 fill-white" /> : <Play className="w-4 h-4 fill-white" />}
            </button>
            <button onClick={toggleMute} className="text-white hover:text-blue-300 transition-colors">
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <span className="text-white/80 text-[10px] font-mono">
              {formatDuration(progress)} / {formatDuration(duration)}
            </span>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-white/80 text-[10px] flex items-center gap-1">
              <Eye className="w-3 h-3" />
              {formatViews(video.view_count)}
            </span>
            <button onClick={toggleFullscreen} className="text-white hover:text-blue-300 transition-colors">
              <Maximize2 className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Side actions for short videos (reels style) */}
      {isShort && (
        <div className="absolute right-2 bottom-20 flex flex-col gap-4 items-center opacity-0 group-hover:opacity-100 transition-opacity">
          <button
            onClick={() => setLiked(!liked)}
            className="flex flex-col items-center gap-1"
          >
            <div className={`w-10 h-10 rounded-full backdrop-blur flex items-center justify-center transition-colors ${liked ? 'bg-red-500/80' : 'bg-white/20'}`}>
              <Heart className={`w-5 h-5 ${liked ? 'text-white fill-white' : 'text-white'}`} />
            </div>
            <span className="text-white text-[10px] font-semibold drop-shadow">Me gusta</span>
          </button>
          <button className="flex flex-col items-center gap-1">
            <div className="w-10 h-10 rounded-full bg-white/20 backdrop-blur flex items-center justify-center">
              <MessageCircle className="w-5 h-5 text-white" />
            </div>
            <span className="text-white text-[10px] font-semibold drop-shadow">Comentar</span>
          </button>
          <button className="flex flex-col items-center gap-1">
            <div className="w-10 h-10 rounded-full bg-white/20 backdrop-blur flex items-center justify-center">
              <Share2 className="w-5 h-5 text-white" />
            </div>
            <span className="text-white text-[10px] font-semibold drop-shadow">Compartir</span>
          </button>
        </div>
      )}

      {/* Duration badge */}
      <div className="absolute top-12 right-3 bg-black/60 text-white text-[10px] px-2 py-0.5 rounded flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
        <Clock className="w-3 h-3" />
        {formatDuration(video.duration_seconds)}
      </div>
    </div>
  );
}
