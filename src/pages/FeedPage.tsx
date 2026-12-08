import { useState, useEffect, useCallback, useRef } from 'react';
import { posts as postsApi, subscribeToRealtime } from '@/lib/api';
import type { PostWithRelations } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import CreatePost from '@/components/CreatePost';
import PostCard from '@/components/PostCard';
import LeftSidebar from '@/components/LeftSidebar';
import RightSidebar from '@/components/RightSidebar';
import TopNav from '@/components/TopNav';
import AdCard, { useApprovedAds } from '@/components/AdCard';
import Footer from '@/components/Footer';
import CommerceColumn from '@/components/CommerceColumn';
import { useSlidingView, type SlideView } from '@/hooks/useSlidingView';
import { Loader2, MessageCircle, ShoppingBag, Users, Sparkles } from 'lucide-react';

const DEMO_PROFILE_ME = {
  id: 'demo-user-id',
  display_name: 'Usuario Demo',
  avatar_url: '',
  cover_url: '',
  bio: '',
  phone: '',
  account_type: 'adult' as const,
  is_active: true,
  is_admin: false,
  is_verified_merchant: false,
  verified_at: null,
  last_seen: new Date().toISOString(),
  created_at: new Date().toISOString(),
};

const DEMO_PROFILE_MARIA = {
  id: 'demo-user-id-2',
  display_name: 'María González',
  avatar_url: '',
  cover_url: '',
  bio: '',
  phone: '',
  account_type: 'adult' as const,
  is_active: false,
  is_admin: false,
  is_verified_merchant: false,
  verified_at: null,
  last_seen: new Date(Date.now() - 1000 * 60 * 10).toISOString(),
  created_at: new Date().toISOString(),
};

const DEMO_PROFILE_CARLOS = {
  id: 'demo-user-id-3',
  display_name: 'Carlos Ramírez',
  avatar_url: '',
  cover_url: '',
  bio: '',
  phone: '',
  account_type: 'adult' as const,
  is_active: true,
  is_admin: false,
  is_verified_merchant: false,
  verified_at: null,
  last_seen: new Date().toISOString(),
  created_at: new Date().toISOString(),
};

const DEMO_POSTS: PostWithRelations[] = [
  {
    id: 'demo-post-1',
    user_id: 'demo-user-id',
    content: '¡Bienvenido a FaceToFace! Esta es una publicación de demostración. Puedes darle "Me gusta" o escribir comentarios para probar la interfaz.',
    image_url: '',
    video_url: null,
    created_at: new Date(Date.now() - 1000 * 60 * 5).toISOString(),
    profiles: DEMO_PROFILE_ME,
    comments: [
      { id: 'dc1', user_id: 'demo-user-id-2', post_id: 'demo-post-1', content: '¡Qué buena pinta tiene esta red social!', created_at: new Date(Date.now() - 1000 * 60 * 3).toISOString() },
      { id: 'dc2', user_id: 'demo-user-id-3', post_id: 'demo-post-1', content: 'Me encanta el diseño, muy limpio.', created_at: new Date(Date.now() - 1000 * 60 * 2).toISOString() },
    ],
    likes: [
      { id: 'dl1', user_id: 'demo-user-id-2', post_id: 'demo-post-1', created_at: new Date().toISOString() },
      { id: 'dl2', user_id: 'demo-user-id-3', post_id: 'demo-post-1', created_at: new Date().toISOString() },
      { id: 'dl3', user_id: 'demo-user-id-4', post_id: 'demo-post-1', created_at: new Date().toISOString() },
    ],
  },
  {
    id: 'demo-post-2',
    user_id: 'demo-user-id-2',
    content: 'El diseño de esta red social quedó increíble. ¡Muy parecido a Facebook! ¿Qué opinan?',
    image_url: '',
    video_url: null,
    created_at: new Date(Date.now() - 1000 * 60 * 30).toISOString(),
    profiles: DEMO_PROFILE_MARIA,
    comments: [
      { id: 'dc3', user_id: 'demo-user-id-3', post_id: 'demo-post-2', content: 'Totalmente de acuerdo, se ve genial.', created_at: new Date(Date.now() - 1000 * 60 * 25).toISOString() },
    ],
    likes: [
      { id: 'dl4', user_id: 'demo-user-id', post_id: 'demo-post-2', created_at: new Date().toISOString() },
      { id: 'dl5', user_id: 'demo-user-id-3', post_id: 'demo-post-2', created_at: new Date().toISOString() },
    ],
  },
  {
    id: 'demo-post-3',
    user_id: 'demo-user-id-3',
    content: 'Compartiendo una foto del atardecer en la playa hoy. ¡Un día perfecto!',
    image_url: 'https://images.pexels.com/photos/3225517/pexels-photo-3225517.jpeg?auto=compress&cs=tinysrgb&w=800',
    video_url: null,
    created_at: new Date(Date.now() - 1000 * 60 * 60 * 2).toISOString(),
    profiles: DEMO_PROFILE_CARLOS,
    comments: [
      { id: 'dc4', user_id: 'demo-user-id-4', post_id: 'demo-post-3', content: '¡Hermosa foto! ¿Dónde la tomaste?', created_at: new Date(Date.now() - 1000 * 60 * 90).toISOString() },
      { id: 'dc5', user_id: 'demo-user-id-2', post_id: 'demo-post-3', content: '¡Qué envidia! Disfruta mucho.', created_at: new Date(Date.now() - 1000 * 60 * 80).toISOString() },
    ],
    likes: [
      { id: 'dl6', user_id: 'demo-user-id', post_id: 'demo-post-3', created_at: new Date().toISOString() },
      { id: 'dl7', user_id: 'demo-user-id-2', post_id: 'demo-post-3', created_at: new Date().toISOString() },
      { id: 'dl8', user_id: 'demo-user-id-4', post_id: 'demo-post-3', created_at: new Date().toISOString() },
    ],
  },
];

function SlideTabs({ view, switchTo }: { view: SlideView; switchTo: (v: SlideView) => void }) {
  return (
    <div className="bg-white border-b border-[#e4e6eb] sticky top-[56px] z-30 lg:hidden">
      <div className="flex items-center">
        <button
          onClick={() => switchTo('social')}
          className={`flex-1 flex items-center justify-center gap-2 py-3 text-sm font-semibold transition-all relative ${
            view === 'social' ? 'text-[#1877f2]' : 'text-[#65676b]'
          }`}
        >
          <MessageCircle className="w-4 h-4" />
          Social
          {view === 'social' && (
            <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#1877f2] rounded-t-full transition-all" />
          )}
        </button>
        <button
          onClick={() => switchTo('commerce')}
          className={`flex-1 flex items-center justify-center gap-2 py-3 text-sm font-semibold transition-all relative ${
            view === 'commerce' ? 'text-green-600' : 'text-[#65676b]'
          }`}
        >
          <ShoppingBag className="w-4 h-4" />
          Comercio
          {view === 'commerce' && (
            <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-green-600 rounded-t-full transition-all" />
          )}
        </button>
      </div>
    </div>
  );
}

type FeedTab = 'foryou' | 'following';

function FeedTabs({ tab, setTab }: { tab: FeedTab; setTab: (t: FeedTab) => void }) {
  return (
    <div className="bg-white rounded-xl shadow-sm mb-4 flex">
      <button
        onClick={() => setTab('foryou')}
        className={`flex-1 flex items-center justify-center gap-2 py-3 text-sm font-semibold rounded-xl transition-all relative ${
          tab === 'foryou' ? 'text-[#1877f2] bg-[#e7f3ff]' : 'text-[#65676b] hover:bg-[#f0f2f5]'
        }`}
      >
        <Sparkles className="w-4 h-4" />
        Para ti
      </button>
      <button
        onClick={() => setTab('following')}
        className={`flex-1 flex items-center justify-center gap-2 py-3 text-sm font-semibold rounded-xl transition-all relative ${
          tab === 'following' ? 'text-[#1877f2] bg-[#e7f3ff]' : 'text-[#65676b] hover:bg-[#f0f2f5]'
        }`}
      >
        <Users className="w-4 h-4" />
        Siguiendo
      </button>
    </div>
  );
}

export default function FeedPage() {
  const { isDemo } = useAuth();
  const [posts, setPosts] = useState<PostWithRelations[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedTab, setFeedTab] = useState<FeedTab>('foryou');
  const slide = useSlidingView();
  const containerRef = useRef<HTMLDivElement>(null);
  const approvedAds = useApprovedAds(2);

  const fetchPosts = useCallback(async () => {
    if (isDemo) {
      setPosts(DEMO_POSTS);
      setLoading(false);
      return;
    }

    const { data, error } = await postsApi.list(undefined, feedTab === 'following' ? 'following' : undefined);
    if (error || !data) {
      console.error('Error fetching posts:', error);
      setLoading(false);
      return;
    }
    setPosts(data.posts);
    setLoading(false);
  }, [isDemo, feedTab]);

  useEffect(() => {
    fetchPosts();

    if (isDemo) return;

    const unsubscribe = subscribeToRealtime({
      onPostCreated: () => fetchPosts(),
      onPostDeleted: () => fetchPosts(),
      onLikeChanged: () => fetchPosts(),
      onCommentChanged: () => fetchPosts(),
    });

    return () => unsubscribe();
  }, [fetchPosts, isDemo]);

  useEffect(() => {
    if (containerRef.current) {
      slide.setContainerWidth(containerRef.current.offsetWidth);
    }
  }, [slide]);

  // Mobile: slide between panels
  const mobileTranslate = slide.view === 'social' ? slide.translateX : slide.translateX;

  // Escritorio: muestra ambos paneles lado a lado con divisor deslizante
  const desktopSocialFlex = slide.view === 'social' ? '1' : '0.45';
  const desktopCommerceFlex = slide.view === 'social' ? '0.55' : '1';

  return (
    <div className="min-h-screen bg-[#f0f2f5] flex flex-col">
      <TopNav />
      <SlideTabs view={slide.view} switchTo={slide.switchTo} />

      {/* Desktop: side-by-side with sliding emphasis */}
      <div className="flex-1 w-full max-w-[1280px] mx-auto flex hidden lg:flex" ref={containerRef}>
        <LeftSidebar />

        {/* Social feed panel */}
        <section
          className="overflow-y-auto transition-all duration-500 ease-out"
          style={{
            flex: desktopSocialFlex,
            opacity: slide.view === 'social' ? 1 : 0.5,
            maxHeight: 'calc(100vh - 56px - 49px)',
            maxWidth: slide.view === 'social' ? '600px' : '360px',
          }}
        >
          <div className="py-4 px-2 sm:px-4">
            <FeedTabs tab={feedTab} setTab={setFeedTab} />
            {feedTab === 'foryou' && approvedAds.length > 0 && (
              <AdCard ad={approvedAds[0]} />
            )}
            <CreatePost onPostCreated={fetchPosts} />
            {loading ? (
              <div className="flex items-center justify-center py-20">
                <Loader2 className="w-8 h-8 animate-spin text-[#1877f2]" />
              </div>
            ) : posts.length === 0 ? (
              <div className="bg-white rounded-xl shadow-sm p-8 text-center">
                {feedTab === 'following' ? (
                  <>
                    <p className="text-[#65676b] text-lg">Aún no sigues a nadie o no han publicado.</p>
                    <p className="text-[#65676b] text-sm mt-2">Agrega amigos para ver sus publicaciones aquí.</p>
                  </>
                ) : (
                  <>
                    <p className="text-[#65676b] text-lg">No hay publicaciones todavía.</p>
                    <p className="text-[#65676b] text-sm mt-2">¡Sé el primero en compartir algo!</p>
                  </>
                )}
              </div>
            ) : (
              posts.map((post) => <PostCard key={post.id} post={post} />)
            )}
            {feedTab === 'foryou' && approvedAds.length > 1 && <AdCard ad={approvedAds[1]} />}
          </div>
        </section>

        {/* Sliding divider */}
        <div
          className="w-1 bg-[#dadde1] hover:bg-[#1877f2] cursor-ew-resize transition-colors shrink-0 relative group"
          onPointerDown={slide.onPointerDown}
          onPointerMove={slide.onPointerMove}
          onPointerUp={slide.onPointerUp}
        >
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-6 h-12 bg-white rounded-full shadow-md flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
            <div className="flex flex-col gap-0.5">
              <span className="w-1 h-1 bg-[#65676b] rounded-full" />
              <span className="w-1 h-1 bg-[#65676b] rounded-full" />
              <span className="w-1 h-1 bg-[#65676b] rounded-full" />
            </div>
          </div>
        </div>

        {/* Commerce panel */}
        <section
          className="bg-white border-x border-[#e4e6eb] overflow-hidden transition-all duration-500 ease-out"
          style={{
            flex: desktopCommerceFlex,
            opacity: slide.view === 'commerce' ? 1 : 0.5,
            maxHeight: 'calc(100vh - 56px - 49px)',
          }}
        >
          <CommerceColumn />
        </section>

        <RightSidebar />
      </div>

      {/* Mobile: sliding panels */}
      <div
        className="flex-1 flex lg:hidden overflow-hidden"
        ref={containerRef}
        onPointerDown={slide.onPointerDown}
        onPointerMove={slide.onPointerMove}
        onPointerUp={slide.onPointerUp}
        style={{ touchAction: 'pan-y' }}
      >
        <div
          className="w-full shrink-0 overflow-y-auto transition-transform duration-300 ease-out"
          style={{
            transform: `translateX(${slide.view === 'social' ? mobileTranslate : -window.innerWidth + mobileTranslate}px)`,
            transitionDuration: slide.isDragging ? '0ms' : '300ms',
          }}
        >
          <div className="py-4 px-2">
            <FeedTabs tab={feedTab} setTab={setFeedTab} />
            {feedTab === 'foryou' && approvedAds.length > 0 && (
              <AdCard ad={approvedAds[0]} />
            )}
            <CreatePost onPostCreated={fetchPosts} />
            {loading ? (
              <div className="flex items-center justify-center py-20">
                <Loader2 className="w-8 h-8 animate-spin text-[#1877f2]" />
              </div>
            ) : posts.length === 0 ? (
              <div className="bg-white rounded-xl shadow-sm p-8 text-center">
                {feedTab === 'following' ? (
                  <>
                    <p className="text-[#65676b] text-lg">Aún no sigues a nadie o no han publicado.</p>
                    <p className="text-[#65676b] text-sm mt-2">Agrega amigos para ver sus publicaciones aquí.</p>
                  </>
                ) : (
                  <>
                    <p className="text-[#65676b] text-lg">No hay publicaciones todavía.</p>
                    <p className="text-[#65676b] text-sm mt-2">¡Sé el primero en compartir algo!</p>
                  </>
                )}
              </div>
            ) : (
              posts.map((post) => <PostCard key={post.id} post={post} />)
            )}
            {feedTab === 'foryou' && approvedAds.length > 1 && <AdCard ad={approvedAds[1]} />}
          </div>
        </div>

        <div
          className="w-full shrink-0 bg-[#f0f2f5] overflow-y-auto transition-transform duration-300 ease-out"
          style={{
            transform: `translateX(${slide.view === 'social' ? window.innerWidth + mobileTranslate : mobileTranslate}px)`,
            transitionDuration: slide.isDragging ? '0ms' : '300ms',
          }}
        >
          <CommerceColumn />
        </div>
      </div>

      {/* Desktop footer */}
      <div className="hidden lg:block">
        <Footer />
      </div>
    </div>
  );
}
