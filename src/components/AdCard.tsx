import { ads as adsApi } from '@/lib/api';
import type { Ad } from '@/lib/types';
import { useEffect, useState } from 'react';
import { Megaphone, ExternalLink } from 'lucide-react';

export function useApprovedAds(count = 2) {
  const [ads, setAds] = useState<Ad[]>([]);
  useEffect(() => {
    let cancelled = false;
    adsApi.listApproved().then(({ data }) => {
      if (!cancelled && data?.ads) setAds(data.ads.slice(0, count));
    });
    return () => { cancelled = true; };
  }, [count]);
  return ads;
}

export default function AdCard({ ad }: { ad: Ad }) {
  const content = (
    <div className="bg-white rounded-xl shadow-sm mb-4 overflow-hidden hover:shadow-md transition-shadow">
      <div className="flex items-center gap-2 px-4 pt-3 text-xs text-[#65676b]">
        <Megaphone className="w-3.5 h-3.5 text-amber-500" />
        <span className="font-semibold">Publicidad</span>
        <span className="mx-1">·</span>
        <span>{ad.business_name}</span>
      </div>
      {ad.image_url && (
        <img src={ad.image_url} alt={ad.title} className="w-full max-h-[400px] object-cover mt-2" />
      )}
      {ad.video_url && (
        <video src={ad.video_url} controls className="w-full max-h-[400px] mt-2 bg-black" />
      )}
      <div className="px-4 py-3">
        <h3 className="font-bold text-[#050505]">{ad.title}</h3>
        {ad.body && <p className="text-sm text-[#65676b] mt-0.5 whitespace-pre-wrap break-words">{ad.body}</p>}
        {ad.link_url && (
          <a
            href={ad.link_url}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-2 inline-flex items-center gap-1.5 bg-[#f0f2f5] hover:bg-[#e4e6eb] text-[#050505] text-xs font-semibold px-3 py-1.5 rounded-lg transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            Visitar sitio
          </a>
        )}
      </div>
    </div>
  );
  return ad.link_url ? (
    <a href={ad.link_url} target="_blank" rel="noopener noreferrer" className="block">
      {content}
    </a>
  ) : content;
}
