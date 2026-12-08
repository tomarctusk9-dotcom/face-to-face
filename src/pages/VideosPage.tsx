import { useState } from 'react';
import VideoFeed from '@/components/VideoFeed';
import TopNav from '@/components/TopNav';
import LeftSidebar from '@/components/LeftSidebar';
import Footer from '@/components/Footer';
import { Clapperboard } from 'lucide-react';

export default function VideosPage() {
  const [key, setKey] = useState(0);
  const [category, setCategory] = useState<'short' | 'long'>('short');

  return (
    <div className="min-h-screen bg-[#f0f2f5] flex flex-col">
      <TopNav />
      <div className="flex-1 w-full max-w-[1280px] mx-auto flex">
        <LeftSidebar />
        <section className="flex-1 overflow-y-auto" style={{ maxHeight: 'calc(100vh - 56px)' }}>
          <div className="py-4 px-2 sm:px-4">
            <div className="bg-white rounded-xl shadow-sm mb-4 p-4 flex items-center justify-between">
              <h1 className="text-xl font-bold text-[#050505] flex items-center gap-2">
                <Clapperboard className="w-6 h-6 text-[#1877f2]" />
                Videos
              </h1>
              <div className="flex bg-[#f0f2f5] rounded-full p-1">
                <button
                  onClick={() => { setCategory('short'); setKey((k) => k + 1); }}
                  className={`px-4 py-1.5 rounded-full text-sm font-semibold transition-colors ${
                    category === 'short' ? 'bg-white text-[#1877f2] shadow-sm' : 'text-[#65676b] hover:text-[#050505]'
                  }`}
                >
                  Cortos
                </button>
                <button
                  onClick={() => { setCategory('long'); setKey((k) => k + 1); }}
                  className={`px-4 py-1.5 rounded-full text-sm font-semibold transition-colors ${
                    category === 'long' ? 'bg-white text-[#1877f2] shadow-sm' : 'text-[#65676b] hover:text-[#050505]'
                  }`}
                >
                  Largos
                </button>
              </div>
            </div>
            <VideoFeed key={key} category={category} />
          </div>
        </section>
      </div>
      <div className="hidden lg:block">
        <Footer />
      </div>
    </div>
  );
}
