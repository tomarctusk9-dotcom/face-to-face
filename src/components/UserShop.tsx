import { useState, useEffect, useCallback } from 'react';
import { products as productsApi, productLikes, productComments } from '@/lib/api';
import type { Product, ProductLike, ProductCommentWithProfile, Profile } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { getAvatarUrl, formatPrice } from '@/lib/utils';
import { Plus, X, Loader2, ShoppingBag, Trash2, MessageCircle, Tag, Heart, Send, ShieldCheck, ShoppingCart, Lock } from 'lucide-react';
import ChatModal from '@/components/ChatModal';
import CheckoutModal from '@/components/CheckoutModal';
import VerifiedBadge from '@/components/VerifiedBadge';

type Props = {
  userId: string;
  isOwnProfile: boolean;
  isDemo: boolean;
  profile: Profile | null;
};

type ProductCardData = Product & {
  likes: ProductLike[];
  comments: ProductCommentWithProfile[];
};

export default function UserShop({ userId, isOwnProfile, isDemo, profile }: Props) {
  const { user, profile: currentProfile } = useAuth();
  const [products, setProducts] = useState<ProductCardData[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [expandedComments, setExpandedComments] = useState<Set<string>>(new Set());
  const [commentTexts, setCommentTexts] = useState<Record<string, string>>({});
  const [likeAnimating, setLikeAnimating] = useState<string | null>(null);
  const [chatProduct, setChatProduct] = useState<{ productId: string; productTitle: string } | null>(null);
  const [checkoutProduct, setCheckoutProduct] = useState<Product | null>(null);

  const [title, setTitle] = useState('');
  const [price, setPrice] = useState('');
  const [description, setDescription] = useState('');
  const [imageFile, setImageFile] = useState<string>('');
  const [imagePreview, setImagePreview] = useState<string>('');

  const fetchProducts = useCallback(async () => {
    if (isDemo) {
      setProducts([]);
      setLoading(false);
      return;
    }
    const { data } = await productsApi.list(userId);
    if (data) {
      setProducts(data.products as unknown as ProductCardData[]);
    }
    setLoading(false);
  }, [userId, isDemo]);

  useEffect(() => {
    fetchProducts();
  }, [fetchProducts]);

  const handleImageFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      alert('La imagen no puede pesar más de 5 MB');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setImageFile(reader.result as string);
      setImagePreview(reader.result as string);
    };
    reader.readAsDataURL(file);
  };

  const resetForm = () => {
    setTitle('');
    setPrice('');
    setDescription('');
    setImageFile('');
    setImagePreview('');
    setShowForm(false);
  };

  const handleSave = async () => {
    if (!title.trim() || !price.trim()) {
      alert('Por favor completa el título y el precio');
      return;
    }
    const priceNum = parseFloat(price);
    if (isNaN(priceNum) || priceNum < 0) {
      alert('El precio debe ser un número válido');
      return;
    }

    setSaving(true);

    if (isDemo) {
      const demoProduct: ProductCardData = {
        id: crypto.randomUUID(),
        user_id: userId,
        title: title.trim(),
        price: priceNum,
        description: description.trim(),
        image_url: imageFile,
        created_at: new Date().toISOString(),
        likes: [],
        comments: [],
      };
      setProducts((prev) => [demoProduct, ...prev]);
      setSaving(false);
      resetForm();
      return;
    }

    const { data, error } = await productsApi.create({
      title: title.trim(),
      price: priceNum,
      description: description.trim(),
      image_url: imageFile,
    });

    if (!error && data) {
      const newProduct: ProductCardData = { ...data.product, likes: [], comments: [] };
      setProducts((prev) => [newProduct, ...prev]);
      resetForm();
    } else if (error) {
      alert('Error al publicar el producto: ' + error);
    }
    setSaving(false);
  };

  const handleDelete = async (productId: string) => {
    setDeletingId(productId);
    if (isDemo) {
      setProducts((prev) => prev.filter((p) => p.id !== productId));
      setDeletingId(null);
      return;
    }
    const { error } = await productsApi.delete(productId);
    if (!error) {
      setProducts((prev) => prev.filter((p) => p.id !== productId));
    }
    setDeletingId(null);
  };

  const handleLike = async (productId: string) => {
    if (!user) return;
    const product = products.find((p) => p.id === productId);
    if (!product) return;
    const isLiked = product.likes.some((l) => l.user_id === user.id);

    setLikeAnimating(productId);
    setTimeout(() => setLikeAnimating(null), 400);

    if (isDemo) {
      if (isLiked) {
        setProducts((prev) =>
          prev.map((p) =>
            p.id === productId
              ? { ...p, likes: p.likes.filter((l) => l.user_id !== user.id) }
              : p,
          ),
        );
      } else {
        setProducts((prev) =>
          prev.map((p) =>
            p.id === productId
              ? { ...p, likes: [...p.likes, { id: 'demo', product_id: productId, user_id: user.id, created_at: new Date().toISOString() }] }
              : p,
          ),
        );
      }
      return;
    }

    if (isLiked) {
      setProducts((prev) =>
        prev.map((p) =>
          p.id === productId
            ? { ...p, likes: p.likes.filter((l) => l.user_id !== user.id) }
            : p,
        ),
      );
      await productLikes.toggle(productId);
    } else {
      setProducts((prev) =>
        prev.map((p) =>
          p.id === productId
            ? { ...p, likes: [...p.likes, { id: 'temp', product_id: productId, user_id: user.id, created_at: new Date().toISOString() }] }
            : p,
        ),
      );
      const { error } = await productLikes.toggle(productId);
      if (error) {
        setProducts((prev) =>
          prev.map((p) =>
            p.id === productId
              ? { ...p, likes: p.likes.filter((l) => l.user_id !== user.id) }
              : p,
          ),
        );
      }
    }
  };

  const handleComment = async (productId: string) => {
    const text = commentTexts[productId]?.trim();
    if (!text || !user) return;

    if (isDemo) {
      const tempComment: ProductCommentWithProfile = {
        id: 'demo-' + Date.now(),
        product_id: productId,
        user_id: user.id,
        content: text,
        created_at: new Date().toISOString(),
        profiles: { id: user.id, display_name: profile?.display_name ?? 'Tú', avatar_url: '', cover_url: '', bio: '', phone: '', account_type: 'adult', is_admin: false, is_verified_merchant: false, verified_at: null, is_active: true, last_seen: '', created_at: '' },
      };
      setProducts((prev) =>
        prev.map((p) =>
          p.id === productId ? { ...p, comments: [...p.comments, tempComment] } : p,
        ),
      );
      setCommentTexts((prev) => ({ ...prev, [productId]: '' }));
      setExpandedComments((prev) => new Set([...prev, productId]));
      return;
    }

    const tempComment: ProductCommentWithProfile = {
      id: 'temp-' + Date.now(),
      product_id: productId,
      user_id: user.id,
      content: text,
      created_at: new Date().toISOString(),
      profiles: null,
    };
    setProducts((prev) =>
      prev.map((p) =>
        p.id === productId ? { ...p, comments: [...p.comments, tempComment] } : p,
      ),
    );
    setCommentTexts((prev) => ({ ...prev, [productId]: '' }));
    setExpandedComments((prev) => new Set([...prev, productId]));

    const { data, error } = await productComments.create(productId, text);

    if (!error && data) {
      setProducts((prev) =>
        prev.map((p) =>
          p.id === productId
            ? {
                ...p,
                comments: p.comments.map((c) =>
                  c.id === tempComment.id ? data.comment : c,
                ),
              }
            : p,
        ),
      );
    } else if (error) {
      setProducts((prev) =>
        prev.map((p) =>
          p.id === productId
            ? { ...p, comments: p.comments.filter((c) => c.id !== tempComment.id) }
            : p,
        ),
      );
    }
  };

  const handleDeleteComment = async (productId: string, commentId: string) => {
    if (isDemo) {
      setProducts((prev) =>
        prev.map((p) =>
          p.id === productId
            ? { ...p, comments: p.comments.filter((c) => c.id !== commentId) }
            : p,
        ),
      );
      return;
    }
    setProducts((prev) =>
      prev.map((p) =>
        p.id === productId
          ? { ...p, comments: p.comments.filter((c) => c.id !== commentId) }
          : p,
      ),
    );
    await productComments.delete(commentId);
  };

  const toggleComments = (productId: string) => {
    setExpandedComments((prev) => {
      const next = new Set(prev);
      if (next.has(productId)) next.delete(productId);
      else next.add(productId);
      return next;
    });
  };

  const handleContact = (productId: string, productTitle: string) => {
    setChatProduct({ productId, productTitle });
  };

  const handleBuy = (product: Product) => {
    setCheckoutProduct(product);
  };

  const formatTimeAgo = (dateStr: string) => {
    const diff = Date.now() - new Date(dateStr).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return 'ahora';
    if (mins < 60) return `${mins}min`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h`;
    const days = Math.floor(hours / 24);
    if (days < 7) return `${days}d`;
    return new Date(dateStr).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
  };

  return (
    <div>
      {/* Header with publish button */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <ShoppingBag className="w-5 h-5 text-[#1877f2]" />
          <h2 className="text-lg font-bold text-[#050505]">Mi Tienda</h2>
          <span className="text-sm text-[#65676b]">({products.length})</span>
          {profile?.is_verified_merchant && <VerifiedBadge size="sm" showText />}
        </div>
        {isOwnProfile && currentProfile?.account_type !== 'youth' && (
          <button
            onClick={() => setShowForm(true)}
            className="bg-[#1877f2] hover:bg-[#166fe5] text-white font-semibold text-sm px-4 py-2 rounded-lg flex items-center gap-2 transition-colors"
          >
            <Plus className="w-4 h-4" />
            Publicar producto
          </button>
        )}
      </div>

      {/* Loading state */}
      {loading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="w-6 h-6 animate-spin text-[#1877f2]" />
        </div>
      ) : products.length === 0 ? (
        <div className="bg-white rounded-xl shadow-sm p-8 text-center">
          <ShoppingBag className="w-12 h-12 mx-auto text-[#dadde1] mb-3" />
          {isOwnProfile && currentProfile?.account_type === 'youth' ? (
            <div className="text-sm text-[#65676b]">
              <p className="font-semibold text-[#050505]">La tienda está desactivada para tu Cuenta Juvenil.</p>
              <p className="mt-1">Puedes explorar la comunidad, pero no publicar productos ni iniciar conversaciones comerciales directas.</p>
            </div>
          ) : (
            <p className="text-[#65676b] text-base">
              {isOwnProfile ? 'Aún no has publicado productos en tu tienda.' : 'Esta tienda aún no tiene productos.'}
            </p>
          )}
          {isOwnProfile && currentProfile?.account_type !== 'youth' && (
            <button
              onClick={() => setShowForm(true)}
              className="mt-4 bg-[#1877f2] hover:bg-[#166fe5] text-white font-semibold text-sm px-4 py-2 rounded-lg inline-flex items-center gap-2 transition-colors"
            >
              <Plus className="w-4 h-4" />
              Publicar mi primer producto
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
          {products.map((product) => {
            const isLiked = product.likes.some((l) => l.user_id === user?.id);
            const showComments = expandedComments.has(product.id);
            return (
              <div
                key={product.id}
                className="bg-white rounded-xl shadow-sm overflow-hidden flex flex-col group hover:shadow-md transition-shadow"
              >
                {/* Product image */}
                <div className="aspect-square bg-[#f0f2f5] overflow-hidden relative">
                  {product.image_url ? (
                    <img
                      src={product.image_url}
                      alt={product.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <Tag className="w-10 h-10 text-[#dadde1]" />
                    </div>
                  )}
                  {isOwnProfile && currentProfile?.account_type !== 'youth' && (
                    <button
                      onClick={() => handleDelete(product.id)}
                      disabled={deletingId === product.id}
                      className="absolute top-2 right-2 bg-black/60 hover:bg-black/80 text-white p-1.5 rounded-full transition-colors disabled:opacity-50 z-10"
                      title="Eliminar producto"
                    >
                      {deletingId === product.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="w-3.5 h-3.5" />
                      )}
                    </button>
                  )}
                </div>

                {/* Product info */}
                <div className="p-3 flex flex-col flex-1">
                  <h3 className="font-semibold text-sm text-[#050505] line-clamp-1">{product.title}</h3>
                  <p className="text-[#65676b] text-xs line-clamp-2 mt-1 flex-1">
                    {product.description || 'Sin descripción'}
                  </p>
                  <p className="text-[#1877f2] font-bold text-base mt-2">{formatPrice(product.price)}</p>

                  {/* Interaction bar - TikTok Shop style */}
                  <div className="flex items-center gap-3 mt-3 pt-3 border-t border-[#f0f2f5]">
                    {/* Like button */}
                    <button
                      onClick={() => handleLike(product.id)}
                      className="flex items-center gap-1 group/like"
                    >
                      <span
                        className={`relative inline-flex items-center justify-center w-8 h-8 rounded-full transition-all ${
                          likeAnimating === product.id ? 'scale-125' : ''
                        }`}
                      >
                        <Heart
                          className={`w-4.5 h-4.5 transition-all ${
                            isLiked
                              ? 'fill-red-500 text-red-500'
                              : 'text-[#65676b] group-hover/like:text-red-500'
                          }`}
                        />
                      </span>
                      <span className={`text-xs font-medium ${isLiked ? 'text-red-500' : 'text-[#65676b]'}`}>
                        {product.likes.length}
                      </span>
                    </button>

                    {/* Comment button */}
                    <button
                      onClick={() => toggleComments(product.id)}
                      className="flex items-center gap-1 group/comment"
                    >
                      <span className="inline-flex items-center justify-center w-8 h-8 rounded-full">
                        <MessageCircle className="w-4 h-4 text-[#65676b] group-hover/comment:text-[#1877f2] transition-colors" />
                      </span>
                      <span className="text-xs font-medium text-[#65676b] group-hover/comment:text-[#1877f2] transition-colors">
                        {product.comments.length}
                      </span>
                    </button>

                    {/* Buy & Contact buttons for buyers */}
                    {!isOwnProfile && currentProfile?.account_type !== 'youth' && profile?.account_type !== 'youth' && (
                      <div className="ml-auto flex items-center gap-1.5">
                        {profile?.is_verified_merchant && (
                          <button
                            onClick={() => handleBuy(product)}
                            className="bg-green-600 hover:bg-green-700 text-white font-semibold text-xs px-3 py-1.5 rounded-lg flex items-center gap-1 transition-colors"
                            title="Pagar con protección de depósito de garantía"
                          >
                            <ShoppingCart className="w-3.5 h-3.5" />
                            Comprar
                          </button>
                        )}
                        <button
                          onClick={() => handleContact(product.id, product.title)}
                          className="bg-[#1877f2] hover:bg-[#166fe5] text-white font-semibold text-xs px-3 py-1.5 rounded-lg flex items-center gap-1 transition-colors"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          Contactar
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Comments section */}
                  {showComments && (
                    <div className="mt-3 space-y-2">
                      {/* Existing comments */}
                      {product.comments.length > 0 && (
                        <div className="space-y-2 max-h-40 overflow-y-auto">
                          {product.comments.map((comment) => (
                            <div key={comment.id} className="flex items-start gap-2">
                              <img
                                src={getAvatarUrl(comment.profiles?.avatar_url ?? '', comment.profiles?.display_name ?? 'U')}
                                alt={comment.profiles?.display_name ?? 'Usuario'}
                                className="w-6 h-6 rounded-full object-cover flex-shrink-0 mt-0.5"
                              />
                              <div className="flex-1 min-w-0">
                                <div className="bg-[#f0f2f5] rounded-2xl px-3 py-1.5">
                                  <p className="text-xs font-semibold text-[#050505]">
                                    {comment.profiles?.display_name ?? 'Usuario'}
                                  </p>
                                  <p className="text-xs text-[#050505] break-words">{comment.content}</p>
                                </div>
                                <div className="flex items-center gap-2 mt-0.5 px-1">
                                  <span className="text-[10px] text-[#65676b]">{formatTimeAgo(comment.created_at)}</span>
                                  {comment.user_id === user?.id && (
                                    <button
                                      onClick={() => handleDeleteComment(product.id, comment.id)}
                                      className="text-[10px] text-[#65676b] hover:text-red-500 transition-colors"
                                    >
                                      Eliminar
                                    </button>
                                  )}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Comment input */}
                      {user && (
                        <div className="flex items-center gap-2">
                          <img
                            src={getAvatarUrl(
                              (isOwnProfile ? profile?.avatar_url : '') ?? '',
                              (isOwnProfile ? profile?.display_name : user.phone) ?? 'U',
                            )}
                            alt="Tú"
                            className="w-6 h-6 rounded-full object-cover flex-shrink-0"
                          />
                          <input
                            type="text"
                            value={commentTexts[product.id] ?? ''}
                            onChange={(e) =>
                              setCommentTexts((prev) => ({ ...prev, [product.id]: e.target.value }))
                            }
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') handleComment(product.id);
                            }}
                            placeholder="Escribe un comentario..."
                            className="flex-1 bg-[#f0f2f5] rounded-full px-3 py-1.5 text-xs outline-none focus:ring-1 focus:ring-[#1877f2] transition-all"
                          />
                          <button
                            onClick={() => handleComment(product.id)}
                            disabled={!commentTexts[product.id]?.trim()}
                            className="p-1.5 rounded-full hover:bg-[#e4e6eb] transition-colors disabled:opacity-40"
                          >
                            <Send className="w-3.5 h-3.5 text-[#1877f2]" />
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Chat modal */}
      {chatProduct && profile && (
        <ChatModal
          otherUser={profile}
          productId={chatProduct.productId}
          productTitle={chatProduct.productTitle}
          isDemo={isDemo}
          onClose={() => setChatProduct(null)}
        />
      )}

      {/* Checkout modal */}
      {checkoutProduct && profile && (
        <CheckoutModal
          product={checkoutProduct}
          sellerName={profile.display_name}
          isVerifiedMerchant={Boolean(profile.is_verified_merchant)}
          onClose={() => setCheckoutProduct(null)}
          onSuccess={() => {
            setCheckoutProduct(null);
            alert('¡Pedido creado con éxito! Tu pago está protegido por depósito de garantía. Puedes ver el estado en "Mis pedidos".');
          }}
        />
      )}

      {/* Publish product modal */}
      {showForm && (
        <div
          className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4"
          onClick={resetForm}
        >
          <div
            className="bg-white rounded-xl w-full max-w-[500px] max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between p-4 border-b border-[#dadde1] sticky top-0 bg-white z-10">
              <h2 className="text-xl font-bold text-[#050505]">Publicar producto</h2>
              <button onClick={resetForm} className="p-2 rounded-full hover:bg-[#f0f2f5] transition-colors">
                <X className="w-5 h-5 text-[#65676b]" />
              </button>
            </div>

            <div className="p-4 space-y-5">
              {/* Image upload */}
              <div>
                <label className="text-sm font-semibold text-[#050505] block mb-2">Imagen del producto</label>
                <div className="relative h-40 rounded-lg overflow-hidden bg-[#f0f2f5] border-2 border-dashed border-[#dadde1]">
                  {imagePreview ? (
                    <img src={imagePreview} alt="producto" className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center text-[#65676b]">
                      <Tag className="w-10 h-10 mb-2 text-[#dadde1]" />
                      <p className="text-sm">Haz clic para subir una imagen</p>
                    </div>
                  )}
                  <label className="absolute inset-0 cursor-pointer flex items-end justify-center pb-3">
                    <span className="bg-white/90 hover:bg-white px-3 py-1.5 rounded-lg text-sm font-semibold text-[#050505] shadow-sm transition-colors">
                      {imagePreview ? 'Cambiar imagen' : 'Subir imagen'}
                    </span>
                    <input type="file" accept="image/*" className="hidden" onChange={handleImageFile} />
                  </label>
                  {imagePreview && (
                    <button
                      onClick={() => {
                        setImageFile('');
                        setImagePreview('');
                      }}
                      className="absolute top-2 right-2 bg-black/60 text-white p-1.5 rounded-full hover:bg-black/80 transition-colors"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              {/* Title */}
              <div>
                <label className="text-sm font-semibold text-[#050505] block mb-2">Título</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ej: Bicicleta de montaña"
                  className="w-full px-3 py-2.5 border border-[#dddfe2] rounded-lg text-base outline-none focus:border-[#1877f2] focus:ring-1 focus:ring-[#1877f2]"
                />
              </div>

              {/* Price */}
              <div>
                <label className="text-sm font-semibold text-[#050505] block mb-2">Precio (MXN)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  placeholder="0.00"
                  className="w-full px-3 py-2.5 border border-[#dddfe2] rounded-lg text-base outline-none focus:border-[#1877f2] focus:ring-1 focus:ring-[#1877f2]"
                />
              </div>

              {/* Description */}
              <div>
                <label className="text-sm font-semibold text-[#050505] block mb-2">Descripción</label>
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe tu producto..."
                  rows={4}
                  className="w-full px-3 py-2.5 border border-[#dddfe2] rounded-lg text-base outline-none focus:border-[#1877f2] focus:ring-1 focus:ring-[#1877f2] resize-none"
                />
              </div>
            </div>

            <div className="p-4 border-t border-[#dadde1] flex justify-end gap-2 sticky bottom-0 bg-white">
              <button
                onClick={resetForm}
                className="px-4 py-2 rounded-lg font-semibold text-[#050505] hover:bg-[#f0f2f5] transition-colors"
              >
                Cancelar
              </button>
              <button
                onClick={handleSave}
                disabled={saving}
                className="bg-[#1877f2] hover:bg-[#166fe5] text-white font-semibold px-5 py-2 rounded-lg transition-colors disabled:opacity-60 flex items-center gap-2"
              >
                {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                Publicar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
