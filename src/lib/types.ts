export type Profile = {
  id: string;
  display_name: string;
  avatar_url: string;
  cover_url: string;
  bio: string;
  phone: string;
  account_type: 'adult' | 'youth';
  is_active: boolean;
  is_admin: boolean;
  is_verified_merchant: boolean;
  verified_at: string | null;
  is_private: boolean;
  account_status?: 'active' | 'suspended' | 'blocked';
  status_reason?: string;
  // Identificación oficial (solo el propio usuario o un administrador la recibe)
  official_id_type?: string;
  official_id_number?: string;
  official_id_photo?: string;
  identity_verified?: 'pending' | 'verified' | 'rejected';
  last_seen: string;
  created_at: string;
};

export type Post = {
  id: string;
  user_id: string;
  content: string;
  image_url: string;
  video_url: string | null;
  video_id?: string | null;
  created_at: string;
};

export type Comment = {
  id: string;
  user_id: string;
  post_id: string;
  content: string;
  parent_id?: string | null;
  created_at: string;
};

export type CommentWithProfile = Comment & {
  profiles: Profile | null;
};

export type Like = {
  id: string;
  user_id: string;
  post_id: string;
  created_at: string;
};

export type PostWithRelations = Post & {
  profiles: Profile | null;
  comments: Comment[];
  likes: Like[];
};

export type VideoCategory = 'short' | 'long';

export type Video = {
  id: string;
  user_id: string;
  post_id: string | null;
  product_id: string | null;
  title: string;
  description: string;
  category: VideoCategory;
  duration_seconds: number;
  file_size: number;
  mime_type: string;
  view_count: number;
  created_at: string;
};

export type VideoWithUser = Video & {
  user: { id: string; display_name: string; avatar_url: string; is_verified_merchant: boolean };
};

export type Notification = {
  id: string;
  user_id: string;
  actor_id: string;
  post_id: string | null;
  type: 'like' | 'comment' | 'friend_request' | 'friend_accept' | 'purchase';
  read: boolean;
  created_at: string;
};

export type NotificationWithRelations = Notification & {
  actor: { id: string; display_name: string; avatar_url: string } | null;
  post: { id: string; content: string } | null;
};

export type FriendshipStatus = 'pending' | 'accepted' | 'declined';

export type Friendship = {
  id: string;
  requester_id: string;
  addressee_id: string;
  status: FriendshipStatus;
  created_at: string;
  updated_at: string;
};

export type FriendshipWithProfile = Friendship & {
  requester?: Profile | null;
  addressee?: Profile | null;
};

export type Product = {
  id: string;
  user_id: string;
  title: string;
  price: number;
  description: string;
  image_url: string;
  created_at: string;
};

export type ProductLike = {
  id: string;
  product_id: string;
  user_id: string;
  created_at: string;
};

export type ProductComment = {
  id: string;
  product_id: string;
  user_id: string;
  content: string;
  created_at: string;
};

export type ProductCommentWithProfile = ProductComment & {
  profiles: Profile | null;
};

export type ProductWithInteractions = Product & {
  likes: ProductLike[];
  comments: ProductCommentWithProfile[];
};

export type Conversation = {
  id: string;
  user1_id: string;
  user2_id: string;
  product_id: string | null;
  created_at: string;
  last_message_at: string;
};

export type Message = {
  id: string;
  conversation_id: string;
  sender_id: string;
  content: string;
  read: boolean;
  created_at: string;
};

export type ConversationWithOtherUser = Conversation & {
  other_user: Profile | null;
  last_message: Message | null;
  unread_count: number;
};

export type Report = {
  id: string;
  reporter_id: string;
  post_id: string;
  reason: string;
  status: 'pending' | 'reviewed' | 'dismissed';
  created_at: string;
};

export type ReportWithRelations = Report & {
  reporter: Profile | null;
  post: PostWithRelations | null;
};

export type AdStatus = 'pending' | 'approved' | 'rejected';

export type Ad = {
  id: string;
  user_id: string;
  business_name: string;
  title: string;
  body: string;
  image_url: string;
  video_url: string | null;
  link_url: string;
  status: AdStatus;
  review_note: string;
  reviewed_at: string | null;
  created_at: string;
  advertiser: { display_name: string } | null;
};

export type FriendsListResponse = {
  friends: Profile[];
  pendingReceived: FriendshipWithProfile[];
  pendingSent: FriendshipWithProfile[];
};

export type MerchantAccount = {
  id: string;
  user_id: string;
  business_name: string;
  business_email: string;
  phone: string;
  tax_id: string;
  status: 'pending' | 'approved' | 'rejected' | 'suspended';
  submitted_at: string;
  reviewed_at: string | null;
  reviewed_by: string | null;
  rejection_reason: string;
};

export type OrderStatus = 'pending' | 'escrow_held' | 'shipped' | 'delivered' | 'completed' | 'disputed' | 'refunded' | 'cancelled';

export type PaymentMethod = 'virtual_card' | 'bank_transfer' | 'wallet';

export type Order = {
  id: string;
  buyer_id: string;
  seller_id: string;
  product_id: string | null;
  amount: number;
  status: OrderStatus;
  payment_method: PaymentMethod;
  card_last4: string;
  shipping_address: string;
  tracking_number: string | null;
  escrow_release_at: string | null;
  created_at: string;
  updated_at: string;
};

export type OrderEvent = {
  id: string;
  order_id: string;
  actor_id: string | null;
  event: string;
  detail: string;
  created_at: string;
};

export type OrderWithRelations = Order & {
  product: { id: string; title: string; price: number; image_url: string } | null;
  buyer: { id: string; display_name: string; avatar_url: string } | null;
  seller: { id: string; display_name: string; avatar_url: string; is_verified_merchant: boolean } | null;
  events: OrderEvent[];
};

// Donaciones voluntarias para el mantenimiento del sitio (nunca obligatorias)
export type DonationPurpose = 'operations' | 'ads_support' | 'series_support';

export type Donation = {
  id: string;
  user_id: string | null;
  donor_name: string;
  donor_email: string;
  amount: number;
  purpose: DonationPurpose;
  ad_id: string | null;
  message: string;
  status: 'received' | 'confirmed';
  created_at: string;
};

// Series y documentales: temporadas y capítulos secuenciales
export type SeriesStatus = 'pending' | 'approved' | 'rejected';

export type SeriesEpisode = {
  id: string;
  series_id: string;
  season: number;
  episode_number: number;
  title: string;
  description: string;
  video_url: string;
  thumbnail_url: string;
  status: SeriesStatus;
  review_note: string;
  created_at: string;
};

export type Series = {
  id: string;
  user_id: string;
  title: string;
  description: string;
  content_type: 'serie' | 'documental';
  cover_url: string;
  status: SeriesStatus;
  review_note: string;
  created_at: string;
  author: { display_name: string } | null;
  episodes: SeriesEpisode[];
};
