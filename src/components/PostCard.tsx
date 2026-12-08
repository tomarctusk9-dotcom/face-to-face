import { useState, useEffect, useCallback } from 'react';
import { comments as commentsApi, likes as likesApi, posts as postsApi, reports as reportsApi, subscribeToRealtime } from '@/lib/api';
import type { PostWithRelations, CommentWithProfile } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { useNavigate } from 'react-router-dom';
import { getAvatarUrl, timeAgo } from '@/lib/utils';
import { profileRoute } from '@/lib/config';
import { ThumbsUp, MessageCircle, Share2, MoreHorizontal, Trash2, Send, Flag, X, Loader2, CornerDownRight, Ban } from 'lucide-react';
import { admin as adminApi } from '@/lib/api';

export default function PostCard({ post }: { post: PostWithRelations }) {
  const { user, profile, isDemo } = useAuth();
  const navigate = useNavigate();
  const [comments, setComments] = useState<CommentWithProfile[]>([]);
  const [likes, setLikes] = useState(post.likes || []);
  const [showComments, setShowComments] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [replyTo, setReplyTo] = useState<CommentWithProfile | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [postingComment, setPostingComment] = useState(false);
  const [likeAnimating, setLikeAnimating] = useState(false);
  const [likeBurst, setLikeBurst] = useState(false);
  const [showReport, setShowReport] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [reporting, setReporting] = useState(false);
  const [reported, setReported] = useState(false);

  const author = post.profiles;
  const isOwnPost = user?.id === post.user_id;
  const isAdminUser = Boolean(profile?.is_admin);
  const isLiked = likes.some((l) => l.user_id === user?.id);

  const fetchComments = useCallback(async () => {
    if (isDemo) {
      const demoComments = (post.comments || []).map((c) => {
        const author = c.user_id === post.user_id ? post.profiles : null;
        return { ...c, profiles: author } as CommentWithProfile;
      });
      setComments(demoComments);
      return;
    }
    const { data } = await postsApi.list();
    if (data) {
      const fullPost = data.posts.find((p) => p.id === post.id);
      if (fullPost) setComments(fullPost.comments as CommentWithProfile[]);
    }
  }, [post.id, isDemo, post.comments, post.profiles, post.user_id]);

  const fetchLikes = useCallback(async () => {
    if (isDemo) return;
    const { data } = await postsApi.list();
    if (data) {
      const fullPost = data.posts.find((p) => p.id === post.id);
      if (fullPost) setLikes(fullPost.likes);
    }
  }, [post.id, isDemo]);

  useEffect(() => {
    fetchComments();

    if (isDemo) return;

    const unsubscribe = subscribeToRealtime({
      onCommentChanged: (postId: string) => { if (postId === post.id) { fetchComments(); fetchLikes(); } },
      onLikeChanged: (postId: string) => { if (postId === post.id) fetchLikes(); },
    });

    return () => unsubscribe();
  }, [post.id, isDemo, fetchComments, fetchLikes]);

  const handleLike = async () => {
    if (!isLiked) {
      setLikeAnimating(true);
      setLikeBurst(true);
      setTimeout(() => setLikeAnimating(false), 300);
      setTimeout(() => setLikeBurst(false), 800);
    }

    if (isDemo) {
      if (isLiked) {
        setLikes(likes.filter((l) => l.user_id !== user?.id));
      } else {
        setLikes([...likes, { id: 'demo-like', user_id: user!.id, post_id: post.id, created_at: new Date().toISOString() }]);
      }
      return;
    }

    if (isLiked) {
      setLikes(likes.filter((l) => l.user_id !== user?.id));
      await likesApi.toggle(post.id);
    } else {
      setLikes([...likes, { id: 'temp', user_id: user!.id, post_id: post.id, created_at: new Date().toISOString() }]);
      const { error } = await likesApi.toggle(post.id);
      if (error) setLikes(likes.filter((l) => l.user_id !== user?.id));
    }
  };

  const handleComment = async () => {
    if (!commentText.trim()) return;

    const tempComment: CommentWithProfile = {
      id: 'temp-' + Date.now(),
      user_id: user!.id,
      post_id: post.id,
      content: replyTo ? `@${replyTo.profiles?.display_name || 'Usuario'} ${commentText.trim()}` : commentText.trim(),
      parent_id: replyTo ? (replyTo.parent_id || replyTo.id) : null,
      created_at: new Date().toISOString(),
      profiles: profile,
    };
    const parentRef = replyTo;
    setComments([...comments, tempComment]);
    setCommentText('');
    setReplyTo(null);
    setPostingComment(true);

    if (isDemo) {
      setPostingComment(false);
      return;
    }

    const { data, error } = await commentsApi.create(post.id, tempComment.content, parentRef ? (parentRef.parent_id || parentRef.id) : null);

    setPostingComment(false);

    if (error || !data) {
      setComments(comments);
      return;
    }

    setComments((prev) => {
      const filtered = prev.filter((c) => c.id !== tempComment.id);
      return [...filtered, data.comment];
    });
  };

  const handleDeleteComment = async (commentId: string) => {
    if (isDemo) {
      setComments(comments.filter((c) => c.id !== commentId));
      return;
    }

    const comment = comments.find((c) => c.id === commentId);
    if (!comment || comment.user_id !== user?.id) return;

    setComments(comments.filter((c) => c.id !== commentId));
    await commentsApi.delete(commentId);
  };

  const handleDeletePost = async () => {
    if (isDemo) {
      setMenuOpen(false);
      return;
    }
    await postsApi.delete(post.id);
    setMenuOpen(false);
    window.location.reload();
  };

  const handleAdminBlockAuthor = async () => {
    if (isDemo || !author) return;
    const reason = prompt('Motivo del bloqueo:');
    if (reason === null) return;
    setMenuOpen(false);
    await adminApi.setUserStatus(author.id, 'blocked', reason || undefined);
    window.location.reload();
  };

  const handleReport = async () => {
    if (!reportReason || !user) return;
    setReporting(true);
    const { error } = await reportsApi.create(post.id, reportReason);
    setReporting(false);
    if (!error) setReported(true);
  };

  return (
    <div className="bg-white rounded-xl shadow-sm mb-4 overflow-hidden">
      <div className="flex items-center justify-between p-4 pb-2">
        <div
          className="flex items-center gap-2.5 cursor-pointer"
          onClick={() => navigate(profileRoute(post.user_id))}
        >
          <div className="relative">
            <img
              src={getAvatarUrl(author?.avatar_url || '', author?.display_name || '')}
              alt={author?.display_name}
              className="w-10 h-10 rounded-full object-cover"
            />
            {author?.is_active && (
              <span className="absolute bottom-0 right-0 w-3 h-3 bg-green-500 rounded-full border-2 border-white"></span>
            )}
          </div>
          <div>
            <p className="font-semibold text-sm text-[#050505] hover:underline">{author?.display_name}</p>
            <p className="text-xs text-[#65676b]">{timeAgo(post.created_at)}</p>
          </div>
        </div>
        <div className="relative">
          <button
            onClick={() => setMenuOpen(!menuOpen)}
            className="p-2 rounded-full hover:bg-[#f0f2f5] transition-colors"
          >
            <MoreHorizontal className="w-5 h-5 text-[#65676b]" />
          </button>
          {menuOpen && (
            <div className="absolute right-0 top-10 w-48 bg-white rounded-lg shadow-lg border border-[#dadde1] py-1 z-10">
              {isOwnPost && !isDemo && (
                <button
                  onClick={handleDeletePost}
                  className="w-full flex items-center gap-2 px-4 py-2.5 hover:bg-[#f0f2f5] transition-colors text-left text-sm text-red-600 font-medium"
                >
                  <Trash2 className="w-4 h-4" />
                  Eliminar publicación
                </button>
              )}
              {!isOwnPost && !isDemo && (
                <button
                  onClick={() => { setShowReport(true); setMenuOpen(false); }}
                  className="w-full flex items-center gap-2 px-4 py-2.5 hover:bg-[#f0f2f5] transition-colors text-left text-sm text-[#65676b] font-medium"
                >
                  <Flag className="w-4 h-4" />
                  Reportar publicación
                </button>
              )}
              {isAdminUser && !isOwnPost && !isDemo && (
                <button
                  onClick={handleAdminBlockAuthor}
                  className="w-full flex items-center gap-2 px-4 py-2.5 hover:bg-red-50 transition-colors text-left text-sm text-red-600 font-medium border-t border-[#f0f2f5] mt-1 pt-2.5"
                >
                  <Ban className="w-4 h-4" />
                  Bloquear cuenta del autor
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {post.content && (
        <div className="px-4 pb-3">
          <p className="text-[#050505] text-[15px] whitespace-pre-wrap break-words">{post.content}</p>
        </div>
      )}

      {post.image_url && (
        <div className="w-full bg-black/5">
          <img src={post.image_url} alt="publicación" className="w-full max-h-[600px] object-cover" />
        </div>
      )}

      {post.video_url && (
        <div className="w-full bg-black">
          <video src={post.video_url} controls className="w-full max-h-[600px]" />
        </div>
      )}

      <div className="px-4 py-2 flex items-center justify-between text-sm text-[#65676b]">
        <div className="flex items-center gap-1">
          {likes.length > 0 && (
            <>
              <div className="flex -space-x-1">
                <span className="w-5 h-5 rounded-full bg-[#1877f2] flex items-center justify-center border-2 border-white">
                  <ThumbsUp className="w-3 h-3 text-white fill-white" />
                </span>
              </div>
              <span className="ml-1 hover:underline cursor-pointer">{likes.length} Me gusta</span>
            </>
          )}
        </div>
        {comments.length > 0 && (
          <button
            onClick={() => setShowComments(!showComments)}
            className="hover:underline"
          >
            {comments.length} comentario{comments.length !== 1 ? 's' : ''}
          </button>
        )}
      </div>

      <div className="mx-4 border-t border-[#dadde1] flex items-center justify-around py-1">
        <button
          onClick={handleLike}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg hover:bg-[#f0f2f5] transition-all text-sm font-semibold flex-1 justify-center relative ${
            isLiked ? 'text-[#1877f2]' : 'text-[#65676b]'
          }`}
        >
          <ThumbsUp
            className={`w-5 h-5 transition-all duration-300 ${
              likeAnimating ? 'scale-150 -translate-y-1' : 'scale-100'
            } ${likeBurst ? 'scale-125' : ''} ${isLiked ? 'fill-[#1877f2] text-[#1877f2]' : ''}`}
          />
          <span className="hidden sm:inline">{isLiked ? 'Te gusta' : 'Me gusta'}</span>
          {likeBurst && (
            <span className="absolute -top-2 left-1/2 -translate-x-1/2 text-[#1877f2] text-xs font-bold animate-ping">
              +1
            </span>
          )}
        </button>
        <button
          onClick={() => setShowComments(!showComments)}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg hover:bg-[#f0f2f5] transition-colors text-sm font-semibold flex-1 justify-center ${
            showComments ? 'text-[#1877f2]' : 'text-[#65676b]'
          }`}
        >
          <MessageCircle className="w-5 h-5" />
          <span className="hidden sm:inline">Comentar</span>
        </button>
        <button className="flex items-center gap-2 px-4 py-2 rounded-lg hover:bg-[#f0f2f5] transition-colors text-sm font-semibold text-[#65676b] flex-1 justify-center">
          <Share2 className="w-5 h-5" />
          <span className="hidden sm:inline">Compartir</span>
        </button>
      </div>

      {showReport && (
        <div
          className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4"
          onClick={() => { setShowReport(false); setReportReason(''); setReported(false); }}
        >
          <div
            className="bg-white rounded-xl w-full max-w-[400px] p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-[#050505] flex items-center gap-2">
                <Flag className="w-5 h-5 text-red-500" />
                Reportar publicación
              </h3>
              <button
                onClick={() => { setShowReport(false); setReportReason(''); setReported(false); }}
                className="p-2 rounded-full hover:bg-[#f0f2f5] transition-colors"
              >
                <X className="w-5 h-5 text-[#65676b]" />
              </button>
            </div>
            {reported ? (
              <div className="text-center py-4">
                <div className="w-12 h-12 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-3">
                  <Flag className="w-6 h-6 text-green-600" />
                </div>
                <p className="text-sm font-semibold text-[#050505]">Reporte enviado</p>
                <p className="text-xs text-[#65676b] mt-1">Gracias. Un administrador revisará esta publicación.</p>
              </div>
            ) : (
              <>
                <p className="text-sm text-[#65676b] mb-3">¿Por qué reportas esta publicación?</p>
                <div className="space-y-2">
                  {[
                    { value: 'spam', label: 'Spam o contenido engañoso' },
                    { value: 'acoso', label: 'Acoso o bullying' },
                    { value: 'contenido_inapropiado', label: 'Contenido inapropiado' },
                    { value: 'estafa', label: 'Estafa o fraude' },
                    { value: 'otro', label: 'Otro' },
                  ].map((opt) => (
                    <button
                      key={opt.value}
                      onClick={() => setReportReason(opt.value)}
                      className={`w-full text-left px-4 py-2.5 rounded-lg border transition-colors text-sm ${
                        reportReason === opt.value
                          ? 'border-[#1877f2] bg-[#e7f3ff] text-[#1877f2] font-semibold'
                          : 'border-[#dddfe2] text-[#050505] hover:bg-[#f0f2f5]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <button
                  onClick={handleReport}
                  disabled={!reportReason || reporting}
                  className="mt-4 w-full bg-red-500 hover:bg-red-600 text-white font-semibold text-sm py-2.5 rounded-lg transition-colors disabled:opacity-40 flex items-center justify-center gap-2"
                >
                  {reporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Flag className="w-4 h-4" />}
                  Enviar reporte
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {showComments && (
        <div className="px-4 py-3 border-t border-[#dadde1]">
          {replyTo && (
            <div className="flex items-center justify-between bg-[#e7f3ff] rounded-lg px-3 py-1.5 mb-2 text-xs text-[#1877f2]">
              <span>Respondiendo a {replyTo.profiles?.display_name || 'Usuario'}</span>
              <button onClick={() => setReplyTo(null)} className="font-semibold hover:underline">Cancelar</button>
            </div>
          )}
          {comments.filter((c) => !c.parent_id).length > 0 && (
            <div className="space-y-3 mb-3">
              {comments.filter((c) => !c.parent_id).map((comment) => {
                const replies = comments.filter((c) => c.parent_id === comment.id);
                const canDelete = comment.user_id === user?.id;
                return (
                <div key={comment.id} className="group flex gap-2">
                  <img
                    src={getAvatarUrl(comment.profiles?.avatar_url || '', comment.profiles?.display_name || '')}
                    alt={comment.profiles?.display_name}
                    className="w-8 h-8 rounded-full object-cover shrink-0 cursor-pointer"
                    onClick={() => navigate(profileRoute(comment.user_id))}
                  />
                  <div className="flex-1 min-w-0">
                    <div className="bg-[#f0f2f5] rounded-2xl px-3 py-2 inline-block max-w-full">
                      <p
                        className="font-semibold text-sm text-[#050505] cursor-pointer hover:underline"
                        onClick={() => navigate(profileRoute(comment.user_id))}
                      >
                        {comment.profiles?.display_name || 'Usuario'}
                      </p>
                      <p className="text-sm text-[#050505] break-words">{comment.content}</p>
                    </div>
                    <div className="flex items-center gap-3 mt-1 ml-3">
                      <p className="text-xs text-[#65676b]">{timeAgo(comment.created_at)}</p>
                      <button
                        onClick={() => setReplyTo(comment)}
                        className="text-xs text-[#65676b] hover:text-[#1877f2] font-medium"
                      >
                        Responder
                      </button>
                      {canDelete && (
                        <button
                          onClick={() => handleDeleteComment(comment.id)}
                          className="text-xs text-[#65676b] hover:text-red-600 font-medium opacity-0 group-hover:opacity-100 transition-opacity"
                        >
                          Eliminar
                        </button>
                      )}
                    </div>
                    {replies.length > 0 && (
                      <div className="mt-2 space-y-2 pl-3 border-l-2 border-[#e4e6eb]">
                        {replies.map((reply) => {
                          const replyAuthor = comments.find((c) => c.id === reply.parent_id && reply.parent_id !== comment.id);
                          return (
                            <div key={reply.id} className="group flex gap-2">
                              <CornerDownRight className="w-3 h-3 text-[#65676b] mt-2 shrink-0" />
                              <img
                                src={getAvatarUrl(reply.profiles?.avatar_url || '', reply.profiles?.display_name || '')}
                                alt={reply.profiles?.display_name}
                                className="w-6 h-6 rounded-full object-cover shrink-0 cursor-pointer"
                                onClick={() => navigate(profileRoute(reply.user_id))}
                              />
                              <div className="flex-1 min-w-0">
                                <div className="bg-[#f0f2f5] rounded-2xl px-2.5 py-1.5 inline-block max-w-full">
                                  <p
                                    className="font-semibold text-xs text-[#050505] cursor-pointer hover:underline"
                                    onClick={() => navigate(profileRoute(reply.user_id))}
                                  >
                                    {reply.profiles?.display_name || 'Usuario'}
                                    {replyAuthor && replyAuthor.user_id !== comment.user_id && (
                                      <span className="text-[#65676b] font-normal"> · respondió a {replyAuthor.profiles?.display_name || 'Usuario'}</span>
                                    )}
                                  </p>
                                  <p className="text-sm text-[#050505] break-words">{reply.content}</p>
                                </div>
                                <div className="flex items-center gap-3 mt-0.5 ml-2">
                                  <p className="text-xs text-[#65676b]">{timeAgo(reply.created_at)}</p>
                                  <button
                                    onClick={() => setReplyTo(reply)}
                                    className="text-xs text-[#65676b] hover:text-[#1877f2] font-medium"
                                  >
                                    Responder
                                  </button>
                                  {reply.user_id === user?.id && (
                                    <button
                                      onClick={() => handleDeleteComment(reply.id)}
                                      className="text-xs text-[#65676b] hover:text-red-600 font-medium opacity-0 group-hover:opacity-100 transition-opacity"
                                    >
                                      Eliminar
                                    </button>
                                  )}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
                );
              })}
            </div>
          )}

          <div className="flex gap-2 items-center mt-2">
            <img
              src={getAvatarUrl(profile?.avatar_url || '', profile?.display_name || '')}
              alt="perfil"
              className="w-8 h-8 rounded-full object-cover shrink-0"
            />
            <div className="flex-1 flex items-center bg-[#f0f2f5] rounded-2xl px-3 py-1.5 gap-2">
              <input
                type="text"
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleComment();
                  }
                }}
                placeholder={replyTo ? `Responder a ${replyTo.profiles?.display_name || 'Usuario'}...` : 'Escribe un comentario...'}
                className="flex-1 bg-transparent outline-none text-sm text-[#050505] placeholder:text-[#65676b]"
                autoFocus
              />
              <button
                onClick={handleComment}
                disabled={!commentText.trim() || postingComment}
                className="text-[#1877f2] disabled:opacity-40 hover:bg-white p-1.5 rounded-full transition-colors shrink-0"
                title="Enviar comentario"
              >
                {postingComment ? (
                  <div className="w-4 h-4 border-2 border-[#1877f2] border-t-transparent rounded-full animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
