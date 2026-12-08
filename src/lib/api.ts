import type {
  Profile, Post, PostWithRelations, Comment, CommentWithProfile, Like,
  Notification, NotificationWithRelations, Friendship, FriendshipWithProfile,
  Product, ProductLike, ProductComment, ProductCommentWithProfile, ProductWithInteractions,
  Conversation, Message, ConversationWithOtherUser, Report, ReportWithRelations,
  FriendsListResponse,
  MerchantAccount, Order, OrderWithRelations, PaymentMethod,
  VideoCategory, Video, VideoWithUser, Ad, AdStatus,
  Donation, DonationPurpose,
} from '@/lib/types';

export type RecoveryRequest = {
  id: string;
  user_id: string;
  phone: string;
  document_photo: string;
  status: 'pending' | 'approved' | 'rejected';
  review_note: string;
  created_at: string;
  user: { id: string; display_name: string } | null;
};
import { apiUrl, apiPath, buildQuery } from '@/lib/config';

const TOKEN_KEY = 'facetoface_token';

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string): void {
  localStorage.setItem(TOKEN_KEY, token);
}

export function clearToken(): void {
  localStorage.removeItem(TOKEN_KEY);
}

async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<{ data: T | null; error: string | null }> {
  try {
    const token = getToken();
    const headers = new Headers(init.headers);
    if (token) headers.set('Authorization', `Bearer ${token}`);
    if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');

    const response = await fetch(apiUrl(path), { ...init, headers });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      return { data: null, error: body.error || `Error ${response.status}` };
    }
    return { data: body as T, error: null };
  } catch (e) {
    return { data: null, error: e instanceof Error ? e.message : 'Error de conexión' };
  }
}

// --- Auth ---
export const auth = {
  signUp: (data: { display_name: string; phone: string; password: string; account_type: 'adult' | 'youth'; youth_details?: { birth_date: string; guardian_name: string; guardian_phone: string }; is_private: boolean; official_id_type: string; official_id_number: string; official_id_photo: string }) =>
    apiFetch<{ token: string; user: { id: string; phone: string } }>('/api/auth/signup', {
      method: 'POST', body: JSON.stringify(data),
    }),

  signIn: (phone: string, password: string) =>
    apiFetch<{ token: string; user: { id: string; phone: string } }>('/api/auth/login', {
      method: 'POST', body: JSON.stringify({ phone, password }),
    }),

  resetPassword: (phone: string) =>
    apiFetch<{ message: string }>('/api/auth/reset', {
      method: 'POST', body: JSON.stringify({ phone }),
    }),

  // Métodos de verificación de identidad y recuperación de acceso
  verificationSend: (phone: string, purpose: 'signup' | 'recovery') =>
    apiFetch<{ message: string; sms_code: string | null }>('/api/auth/verification/send', {
      method: 'POST', body: JSON.stringify({ phone, purpose }),
    }),
  verificationCheck: (phone: string, code: string, purpose: 'signup' | 'recovery') =>
    apiFetch<{ verified: boolean; message: string }>('/api/auth/verification/check', {
      method: 'POST', body: JSON.stringify({ phone, code, purpose }),
    }),
  verificationById: (phone: string, officialIdNumber: string) =>
    apiFetch<{ verified: boolean; message: string }>('/api/auth/verification/id', {
      method: 'POST', body: JSON.stringify({ phone, official_id_number: officialIdNumber }),
    }),
  recoveryByDocument: (phone: string, documentPhoto: string) =>
    apiFetch<{ message: string }>('/api/auth/recovery/document', {
      method: 'POST', body: JSON.stringify({ phone, document_photo: documentPhoto }),
    }),
  recoveryStatus: (phone: string) =>
    apiFetch<{ request: { status: 'pending' | 'approved' | 'rejected'; review_note: string; created_at: string } | null }>(
      `/api/auth/recovery/status${buildQuery({ phone })}`,
    ),

  verify: () => apiFetch<{ user: { id: string; phone: string }; profile: Profile | null }>('/api/auth/verify'),
};

// --- Profile ---
export const profiles = {
  get: (id: string) => apiFetch<{ profile: Profile }>(`/api/profiles/${id}`),
  update: (data: Partial<Profile>) => apiFetch<{ profile: Profile }>('/api/profile', { method: 'PUT', body: JSON.stringify(data) }),
  updatePresence: (isActive: boolean) => apiFetch<{ success: boolean }>('/api/presence', { method: 'POST', body: JSON.stringify({ is_active: isActive }) }),
  search: (q: string) => apiFetch<{ results: Profile[] }>(`/api/search${buildQuery({ q })}`),
  contacts: () => apiFetch<{ contacts: Profile[] }>('/api/contacts'),
};

// --- Posts ---
export const posts = {
  list: (userId?: string, feed?: 'following') => apiFetch<{ posts: PostWithRelations[] }>(`/api/posts${buildQuery({ user_id: userId, feed })}`),
  create: (data: { content: string; image_url: string; video_url: string | null }) => apiFetch<{ post: Post }>('/api/posts', { method: 'POST', body: JSON.stringify(data) }),
  delete: (id: string) => apiFetch<{ success: boolean }>(`/api/posts/${id}`, { method: 'DELETE' }),
};

// --- Comments ---
export const comments = {
  create: (postId: string, content: string, parentId?: string | null) => apiFetch<{ comment: CommentWithProfile }>('/api/comments', { method: 'POST', body: JSON.stringify({ post_id: postId, content, parent_id: parentId || null }) }),
  delete: (id: string) => apiFetch<{ success: boolean }>(`/api/comments/${id}`, { method: 'DELETE' }),
};

// --- Likes ---
export const likes = {
  toggle: (postId: string) => apiFetch<{ liked: boolean }>('/api/likes', { method: 'POST', body: JSON.stringify({ post_id: postId }) }),
};

// --- Notifications ---
export const notifications = {
  list: () => apiFetch<{ notifications: NotificationWithRelations[] }>('/api/notifications'),
  markRead: () => apiFetch<{ success: boolean }>('/api/notifications/read', { method: 'POST' }),
};

// --- Friends ---
export const friends = {
  request: (addresseeId: string) => apiFetch<{ friendship: Friendship }>('/api/friends/request', { method: 'POST', body: JSON.stringify({ addressee_id: addresseeId }) }),
  accept: (requesterId: string) => apiFetch<{ friendship: Friendship }>('/api/friends/accept', { method: 'POST', body: JSON.stringify({ requester_id: requesterId }) }),
  decline: (requesterId: string) => apiFetch<{ success: boolean }>('/api/friends/decline', { method: 'POST', body: JSON.stringify({ requester_id: requesterId }) }),
  cancel: (addresseeId: string) => apiFetch<{ success: boolean }>('/api/friends/request', { method: 'DELETE', body: JSON.stringify({ addressee_id: addresseeId }) }),
  remove: (userId: string) => apiFetch<{ success: boolean }>('/api/friends', { method: 'DELETE', body: JSON.stringify({ user_id: userId }) }),
  list: () => apiFetch<FriendsListResponse>('/api/friends'),
};

// --- Products ---
export type MarketplaceProduct = {
  id: string;
  user_id: string;
  title: string;
  price: number;
  description: string;
  image_url: string;
  created_at: string;
  like_count: number;
  seller: { id: string; display_name: string; avatar_url: string; is_verified_merchant: boolean };
};

export const products = {
  list: (userId: string) => apiFetch<{ products: ProductWithInteractions[] }>(`/api/products${buildQuery({ user_id: userId })}`),
  listMarketplace: () => apiFetch<{ products: MarketplaceProduct[] }>(`/api/products${buildQuery({ marketplace: true })}`),
  create: (data: { title: string; price: number; description: string; image_url: string }) => apiFetch<{ product: Product }>('/api/products', { method: 'POST', body: JSON.stringify(data) }),
  delete: (id: string) => apiFetch<{ success: boolean }>(`/api/products/${id}`, { method: 'DELETE' }),
};

export const productLikes = {
  toggle: (productId: string) => apiFetch<{ liked: boolean }>('/api/product-likes', { method: 'POST', body: JSON.stringify({ product_id: productId }) }),
};

export const productComments = {
  create: (productId: string, content: string) => apiFetch<{ comment: ProductCommentWithProfile }>('/api/product-comments', { method: 'POST', body: JSON.stringify({ product_id: productId, content }) }),
  delete: (id: string) => apiFetch<{ success: boolean }>(`/api/product-comments/${id}`, { method: 'DELETE' }),
};

// --- Conversations & Messages ---
export const conversations = {
  list: () => apiFetch<{ conversations: ConversationWithOtherUser[] }>('/api/conversations'),
  create: (otherUserId: string, productId?: string | null) => apiFetch<{ conversation: Conversation }>('/api/conversations', { method: 'POST', body: JSON.stringify({ other_user_id: otherUserId, product_id: productId ?? null }) }),
  getMessages: (id: string) => apiFetch<{ messages: Message[] }>(`/api/conversations/${id}/messages`),
};

export const messages = {
  send: (conversationId: string, content: string) => apiFetch<{ message: Message }>('/api/messages', { method: 'POST', body: JSON.stringify({ conversation_id: conversationId, content }) }),
  markRead: (conversationId: string) => apiFetch<{ success: boolean }>('/api/messages/read', { method: 'POST', body: JSON.stringify({ conversation_id: conversationId }) }),
};

// --- Reports ---
export const reports = {
  create: (postId: string, reason: string) => apiFetch<{ success: boolean }>('/api/reports', { method: 'POST', body: JSON.stringify({ post_id: postId, reason }) }),
  list: (status?: string) => apiFetch<{ reports: ReportWithRelations[] }>(`/api/reports${status ? `?status=${status}` : ''}`),
  update: (id: string, status: string) => apiFetch<{ success: boolean }>(`/api/reports/${id}`, { method: 'PUT', body: JSON.stringify({ status }) }),
};

// --- Admin: user management ---
export const admin = {
  listUsers: (q?: string) => apiFetch<{ users: Profile[] }>(`/api/admin/users${buildQuery({ q })}`),
  listRecovery: (status?: string) => apiFetch<{ requests: RecoveryRequest[] }>(`/api/admin/recovery${buildQuery({ status })}`),
  reviewRecovery: (id: string, decision: 'approved' | 'rejected', reason?: string) =>
    apiFetch<{ success: boolean; temporary_password: string | null }>(`/api/admin/recovery/${id}/review`, { method: 'PUT', body: JSON.stringify({ decision, reason }) }),
  reviewIdentity: (id: string, decision: 'verified' | 'rejected') =>
    apiFetch<{ profile: Profile }>(`/api/admin/users/${id}/identity`, { method: 'PUT', body: JSON.stringify({ decision }) }),
  setUserStatus: (id: string, status: 'active' | 'suspended' | 'blocked', reason?: string) =>
    apiFetch<{ profile: Profile }>(`/api/admin/users/${id}/status`, { method: 'PUT', body: JSON.stringify({ status, reason }) }),
};

// --- Merchant verification ---
export const merchant = {
  apply: (data: { business_name: string; business_email: string; phone: string; tax_id: string }) =>
    apiFetch<{ account: MerchantAccount }>('/api/merchant/apply', { method: 'POST', body: JSON.stringify(data) }),
  myAccount: () => apiFetch<{ account: MerchantAccount | null }>('/api/merchant/me'),
  applications: (status?: string) => apiFetch<{ applications: (MerchantAccount & { user: { id: string; display_name: string; avatar_url: string; phone: string } })[] }>(`/api/merchant/applications${status ? `?status=${status}` : ''}`),
  review: (id: string, decision: 'approve' | 'reject' | 'suspend', reason?: string) =>
    apiFetch<{ account: MerchantAccount }>(`/api/merchant/${id}/review`, { method: 'PUT', body: JSON.stringify({ decision, reason }) }),
};

// --- Orders & protected payments ---
export const orders = {
  create: (data: { product_id: string; payment_method: PaymentMethod; card_last4?: string; shipping_address: string }) =>
    apiFetch<{ order: Order }>('/api/orders', { method: 'POST', body: JSON.stringify(data) }),
  list: (role?: 'buyer' | 'seller' | 'all') =>
    apiFetch<{ orders: OrderWithRelations[] }>(`/api/orders${role ? `?role=${role}` : ''}`),
  get: (id: string) => apiFetch<{ order: OrderWithRelations }>(`/api/orders/${id}`),
  updateStatus: (id: string, action: string, extra?: { tracking_number?: string; reason?: string }) =>
    apiFetch<{ order: Order }>(`/api/orders/${id}/status`, { method: 'PUT', body: JSON.stringify({ action, ...extra }) }),
};

// --- Videos ---
export type { VideoCategory, Video, VideoWithUser };

export const videos = {
  upload: (data: { file: File; category: VideoCategory; title: string; description: string; duration_seconds: number; post_id?: string; product_id?: string }): Promise<{ data: Video | null; error: string | null }> => {
    return new Promise((resolve) => {
      const token = getToken();
      const formData = new FormData();
      formData.append('video', data.file);
      formData.append('category', data.category);
      formData.append('title', data.title);
      formData.append('description', data.description);
      formData.append('duration_seconds', String(data.duration_seconds));
      if (data.post_id) formData.append('post_id', data.post_id);
      if (data.product_id) formData.append('product_id', data.product_id);

      fetch(apiUrl('/api/videos'), {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: formData,
      })
        .then(async (res) => {
          const body = await res.json().catch(() => ({}));
          if (!res.ok) resolve({ data: null, error: body.error || `Error ${res.status}` });
          else resolve({ data: body.video as Video, error: null });
        })
        .catch((e) => resolve({ data: null, error: e instanceof Error ? e.message : 'Error de conexión' }));
    });
  },
  list: (category?: VideoCategory, userId?: string) =>
    apiFetch<{ videos: VideoWithUser[] }>(`/api/videos${buildQuery({ category, user_id: userId })}`),
  streamUrl: (id: string) => apiUrl(apiPath('videos', id, 'stream')),
  delete: (id: string) => apiFetch<{ success: boolean }>(`/api/videos/${id}`, { method: 'DELETE' }),
};

// --- Ads: sponsored banners / videos (admin approval required) ---
export const ads = {
  create: (data: { business_name: string; title: string; body: string; image_url: string; video_url?: string | null; link_url: string }) =>
    apiFetch<{ ad: Ad }>('/api/ads', { method: 'POST', body: JSON.stringify(data) }),
  listApproved: () => apiFetch<{ ads: Ad[] }>('/api/ads'),
  listMine: () => apiFetch<{ ads: Ad[] }>('/api/ads/mine'),
  adminList: (status?: AdStatus) => apiFetch<{ ads: Ad[] }>(`/api/admin/ads${buildQuery({ status })}`),
  adminReview: (id: string, decision: 'approved' | 'rejected', reason?: string) =>
    apiFetch<{ ad: Ad }>(`/api/admin/ads/${id}/review`, { method: 'PUT', body: JSON.stringify({ decision, reason }) }),
};

// --- Donaciones voluntarias: mantenimiento del sitio y respaldo de anunciantes ---
export const donations = {
  create: (data: { amount: number; purpose: DonationPurpose; ad_id?: string | null; message?: string }) =>
    apiFetch<{ donation: Donation }>('/api/donations', { method: 'POST', body: JSON.stringify(data) }),
  listMine: () => apiFetch<{ donations: Donation[] }>('/api/donations/mine'),
  adminList: () => apiFetch<{ donations: Donation[] }>('/api/admin/donations'),
};

// --- Series y documentales: temporadas y capítulos secuenciales ---
export const series = {
  create: (data: { title: string; description: string; content_type: 'serie' | 'documental'; cover_url: string }) =>
    apiFetch<{ series: Series }>('/api/series', { method: 'POST', body: JSON.stringify(data) }),
  list: () => apiFetch<{ series: Series[] }>('/api/series'),
  listMine: () => apiFetch<{ series: Series[] }>('/api/series/mine'),
  createEpisode: (seriesId: string, data: { title: string; description: string; video_url: string; thumbnail_url: string; season?: number }) =>
    apiFetch<{ episode: SeriesEpisode }>(`/api/series/${seriesId}/episodios`, { method: 'POST', body: JSON.stringify(data) }),
  deleteEpisode: (id: string) => apiFetch<{ success: boolean }>(`/api/episodios/${id}`, { method: 'DELETE' }),
  adminList: (status?: SeriesStatus) => apiFetch<{ series: Series[] }>(`/api/admin/series${buildQuery({ status })}`),
  adminReview: (id: string, decision: 'approved' | 'rejected', reason?: string) =>
    apiFetch<{ series: Series }>(`/api/admin/series/${id}/review`, { method: 'PUT', body: JSON.stringify({ decision, reason }) }),
  adminReviewEpisode: (id: string, decision: 'approved' | 'rejected', reason?: string) =>
    apiFetch<{ episode: SeriesEpisode }>(`/api/admin/episodios/${id}/review`, { method: 'PUT', body: JSON.stringify({ decision, reason }) }),
};

// --- Realtime via SSE ---
export function subscribeToRealtime(handlers: {
  onPostCreated?: () => void;
  onPostDeleted?: () => void;
  onCommentChanged?: (postId: string) => void;
  onLikeChanged?: (postId: string) => void;
  onNotification?: () => void;
  onMessage?: (conversationId: string) => void;
  onFriendshipUpdate?: () => void;
  onPresenceUpdate?: (userId: string, isActive: boolean) => void;
}): () => void {
  const token = getToken();
  if (!token) return () => {};

  const es = new EventSource(apiUrl(`/api/realtime${buildQuery({ token })}`));

  es.addEventListener('post_created', () => handlers.onPostCreated?.());
  es.addEventListener('post_deleted', () => handlers.onPostDeleted?.());
  es.addEventListener('comment_created', (e) => {
    const data = JSON.parse((e as MessageEvent).data);
    handlers.onCommentChanged?.(data.post_id);
  });
  es.addEventListener('comment_deleted', (e) => {
    const data = JSON.parse((e as MessageEvent).data);
    handlers.onCommentChanged?.(data.post_id);
  });
  es.addEventListener('like_changed', (e) => {
    const data = JSON.parse((e as MessageEvent).data);
    handlers.onLikeChanged?.(data.post_id);
  });
  es.addEventListener('notification', () => handlers.onNotification?.());
  es.addEventListener('message', (e) => {
    const data = JSON.parse((e as MessageEvent).data);
    handlers.onMessage?.(data.conversation_id);
  });
  es.addEventListener('friendship_update', () => handlers.onFriendshipUpdate?.());
  es.addEventListener('presence_update', (e) => {
    const data = JSON.parse((e as MessageEvent).data);
    handlers.onPresenceUpdate?.(data.user_id, data.is_active);
  });

  return () => es.close();
}
