export interface Product {
  id: string;
  title: string;
  short_description?: string;
  description: string;
  category: string;
  subcategory?: string;
  type: string;
  price: number;
  promo_price?: number;
  is_free?: boolean;
  image_url?: string;
  image_thumb?: string;
  gallery?: string[];
  advantages?: string[];
  extra_info?: string;
  formats?: string[];
  format?: string;
  author?: string;
  pages: number;
  level: string;
  school_class?: string;
  language: string;
  rating: number;
  reviews_count: number;
  downloads: number;
  icon?: string;
  color?: string;
  tags?: string[];
  featured?: boolean;
  status: 'publié' | 'brouillon' | 'désactivé';
  created_at?: number;
  updated_at?: number;
  deleted?: boolean;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  group?: 'Académique' | 'Professionnel' | 'Scolaire';
  icon?: string;
  description?: string;
  color?: string;
  promo_enabled?: boolean;
  promo_price?: number;
  active?: boolean;
  created_at?: number;
  updated_at?: number;
  deleted?: boolean;
}

export interface DocType {
  id: string;
  name: string;
  icon?: string;
  fixed_price: number;
  page_threshold: number;
  extra_page_fee: number;
  min_pages: number;
  max_pages: number;
  delay_express?: string;
  delay_standard?: string;
  delay_prolonge?: string;
  sort_order: number;
  active: boolean;
  created_at?: number;
  updated_at?: number;
  deleted?: boolean;
}

export interface DocTypeConfigRecord {
  id: string;
  doc_type_id: string;
  doc_type_name?: string;
  schema_version: number;
  description?: string;
  indicative_quote: boolean;
  show_subject_field: boolean;
  subject_label?: string;
  subject_placeholder?: string;
  show_page_count: boolean;
  file_suggestions: string[];
  levels: string[];
  languages: string[];
  formats: string[];
  details: Array<Record<string, any>>;
  sections: Array<Record<string, any>>;
  extras: Array<Record<string, any>>;
  pricing_rules: Array<Record<string, any>>;
  created_at?: number;
  updated_at?: number;
  deleted?: boolean;
}

export interface Deadline {
  id: string;
  label: string;
  badge?: string;
  description?: string;
  icon?: string;
  fee_percent: number;
  fee_fixed: number;
  sort_order: number;
  active: boolean;
  deleted?: boolean;
}

export interface Order {
  id: string;
  order_number: string;
  customer_name: string;
  customer_email: string;
  customer_phone?: string;
  items: string[];
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  coupon_code?: string;
  payment_method: string;
  payment_ref?: string;
  status: string;
  assigned_writer_id?: string;
  assigned_to?: string;
  created_at?: number;
  deleted?: boolean;
}

export interface CustomOrder {
  id: string;
  order_number: string;
  customer_name: string;
  customer_email: string;
  phone: string;
  doc_type_id?: string;
  doc_type: string;
  subject: string;
  level: string;
  language: string;
  pages: number;
  deadline_id?: string;
  deadline: string;
  format: string;
  options: string[];
  instructions: string;
  city?: string;
  preferred_contact?: string;
  indicative_quote?: boolean;
  answers?: Record<string, any>;
  sections_snapshot?: Array<Record<string, any>>;
  applied_rules?: Array<{ id: string; label: string; amount: number }>;
  status_history?: Array<{ status: string; at: number; by?: string; note?: string }>;
  estimated_price: number;
  status: string;
  payment_status?: string;
  payment_method?: string;
  payment_ref?: string;
  assigned_writer_id?: string;
  assigned_to?: string;
  max_downloads?: number;
  created_at?: number;
  deleted?: boolean;
}

export interface OrderFile {
  id: string;
  order_id: string;
  order_kind: 'custom' | 'custom_ref' | 'catalog';
  file_name: string;
  file_ext: string;
  file_size: number;
  file_data: string;
  version: number;
  is_current: boolean;
  downloads_used: number;
  uploaded_by?: string;
  uploaded_at?: number;
  updated_at?: number;
  deleted?: boolean;
}

export interface ProductFile {
  id: string;
  product_id: string;
  title: string;
  description?: string;
  file_name: string;
  file_ext: string;
  file_size: number;
  file_data: string;
  cover_image?: string;
  sort_order: number;
  deleted?: boolean;
}

export interface Review {
  id: string;
  product_id: string;
  author: string;
  rating: number;
  comment: string;
  approved: boolean;
  created_at?: number;
  deleted?: boolean;
}

export interface Testimonial {
  id: string;
  name: string;
  role?: string;
  message: string;
  rating: number;
  photo?: string;
  date_ts?: number;
  sort_order?: number;
  visible: boolean;
  deleted?: boolean;
}

export interface BlogPost {
  id: string;
  title: string;
  slug: string;
  excerpt?: string;
  content: string;
  category: string;
  tags?: string[];
  author: string;
  icon?: string;
  color?: string;
  image_url?: string;
  gallery?: string[];
  seo_title?: string;
  seo_description?: string;
  published: boolean;
  is_draft?: boolean;
  created_at?: number;
  updated_at?: number;
  deleted?: boolean;
}

export interface Message {
  id: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  status: string;
  created_at?: number;
  deleted?: boolean;
}

export interface MessageReply {
  id: string;
  message_id: string;
  sender: 'admin' | 'client';
  sender_name: string;
  body: string;
  created_ts: number;
  deleted?: boolean;
}

export interface User {
  id: string;
  name: string;
  first_name?: string;
  email: string;
  phone?: string;
  photo?: string;
  country?: string;
  city?: string;
  password_hash?: string;
  role: string;
  status: string;
  reset_code?: string;
  must_reset?: boolean;
  last_login_ts?: number;
  downloads_count?: number;
  created_at?: number;
  deleted?: boolean;
}

export interface NotificationItem {
  id: string;
  user_email: string;
  title: string;
  message: string;
  link?: string;
  read: boolean;
  created_ts: number;
  deleted?: boolean;
}

export interface AdminLog {
  id: string;
  admin_email: string;
  action: string;
  target?: string;
  details?: string;
  created_ts: number;
  deleted?: boolean;
}

export interface SettingItem {
  id: string;
  key: string;
  value: string;
  label?: string;
  deleted?: boolean;
}

export interface CartItem {
  id: string;
  title: string;
  price: number;
  icon?: string;
  color?: string;
  type?: string;
  qty: number;
}

export interface SessionData {
  userId: string;
  name: string;
  email: string;
  role: string;
  at: number;
}

export interface SiteVisit {
  id: string;
  session_id: string;
  visitor_id?: string;
  path: string;
  page_title?: string;
  referrer?: string;
  country?: string;
  country_code?: string;
  region?: string;
  city?: string;
  device_type?: string;
  browser?: string;
  os?: string;
  language?: string;
  screen?: string;
  user_email?: string;
  visited_ts: number;
  created_at?: number;
  deleted?: boolean;
}

export interface EmailCampaign {
  id: string;
  subject: string;
  preheader?: string;
  heading?: string;
  banner_url?: string;
  campaign_type?: string;
  audience: string;
  recipient_emails?: string[];
  body_html: string;
  body_text?: string;
  cta_label?: string;
  cta_url?: string;
  recipients_count: number;
  sent_count: number;
  failed_count: number;
  status: string;
  sent_by?: string;
  sent_at?: number;
  created_at?: number;
  updated_at?: number;
  deleted?: boolean;
}

export interface EmailLogItem {
  id: string;
  campaign_id?: string;
  recipient_email: string;
  recipient_name?: string;
  template: string;
  subject: string;
  status: string;
  error_message?: string;
  sent_at: number;
  created_at?: number;
  updated_at?: number;
  deleted?: boolean;
}

export interface NewsletterSubscriber {
  id: string;
  email: string;
  name?: string;
  source: string;
  status: string;
  subscribed_at: number;
  created_at?: number;
  updated_at?: number;
  deleted?: boolean;
}

