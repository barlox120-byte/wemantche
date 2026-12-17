import {
  bigint,
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  text,
} from 'drizzle-orm/pg-core';

export const products = pgTable(
  'products',
  {
    id: text('id').primaryKey(),
    title: text('title').notNull(),
    short_description: text('short_description').default(''),
    description: text('description').notNull().default(''),
    category: text('category').notNull(),
    subcategory: text('subcategory').default(''),
    type: text('type').notNull(),
    price: integer('price').notNull().default(0),
    promo_price: integer('promo_price').default(0),
    is_free: boolean('is_free').default(false),
    image_url: text('image_url').default(''),
    image_thumb: text('image_thumb').default(''),
    gallery: jsonb('gallery').$type<string[]>().default([]),
    advantages: jsonb('advantages').$type<string[]>().default([]),
    extra_info: text('extra_info').default(''),
    formats: jsonb('formats').$type<string[]>().default([]),
    format: text('format').default(''),
    author: text('author').default(''),
    pages: integer('pages').notNull().default(1),
    level: text('level').notNull().default('Tous niveaux'),
    school_class: text('school_class').default(''),
    language: text('language').notNull().default('Français'),
    rating: doublePrecision('rating').notNull().default(0),
    reviews_count: integer('reviews_count').notNull().default(0),
    downloads: integer('downloads').notNull().default(0),
    icon: text('icon').default('fa-file'),
    color: text('color').default('indigo'),
    tags: jsonb('tags').$type<string[]>().default([]),
    featured: boolean('featured').default(false),
    status: text('status').notNull().default('publié'),
    created_at: bigint('created_at', { mode: 'number' }),
    updated_at: bigint('updated_at', { mode: 'number' }),
    deleted: boolean('deleted').default(false),
  },
  t => [
    index('idx_products_category').on(t.category),
    index('idx_products_status').on(t.status),
    index('idx_products_status_deleted').on(t.status, t.deleted),
    index('idx_products_featured').on(t.featured),
  ]
);

export const categories = pgTable(
  'categories',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    slug: text('slug').notNull(),
    group: text('group').default('Académique'),
    icon: text('icon').default('fa-folder'),
    description: text('description').default(''),
    color: text('color').default('indigo'),
    promo_enabled: boolean('promo_enabled').default(false),
    promo_price: integer('promo_price').default(0),
    active: boolean('active').default(true),
    created_at: bigint('created_at', { mode: 'number' }),
    updated_at: bigint('updated_at', { mode: 'number' }),
    deleted: boolean('deleted').default(false),
  },
  t => [
    index('idx_categories_slug').on(t.slug),
    index('idx_categories_active').on(t.active),
  ]
);

export const docTypes = pgTable(
  'doc_types',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    icon: text('icon').default('fa-file'),
    fixed_price: integer('fixed_price').notNull().default(0),
    page_threshold: integer('page_threshold').notNull().default(0),
    extra_page_fee: integer('extra_page_fee').notNull().default(0),
    min_pages: integer('min_pages').notNull().default(1),
    max_pages: integer('max_pages').notNull().default(100),
    delay_express: text('delay_express').default(''),
    delay_standard: text('delay_standard').default(''),
    delay_prolonge: text('delay_prolonge').default(''),
    sort_order: integer('sort_order').notNull().default(0),
    active: boolean('active').notNull().default(true),
    created_at: bigint('created_at', { mode: 'number' }),
    updated_at: bigint('updated_at', { mode: 'number' }),
    deleted: boolean('deleted').default(false),
  },
  t => [index('idx_doc_types_active_sort').on(t.active, t.sort_order)]
);

export const docTypeConfigs = pgTable(
  'doc_type_configs',
  {
    id: text('id').primaryKey(),
    doc_type_id: text('doc_type_id').notNull(),
    doc_type_name: text('doc_type_name').default(''),
    schema_version: integer('schema_version').notNull().default(2),
    description: text('description').default(''),
    indicative_quote: boolean('indicative_quote').notNull().default(false),
    show_subject_field: boolean('show_subject_field').notNull().default(true),
    subject_label: text('subject_label').default(''),
    subject_placeholder: text('subject_placeholder').default(''),
    show_page_count: boolean('show_page_count').notNull().default(true),
    file_suggestions: jsonb('file_suggestions').$type<string[]>().notNull().default([]),
    levels: jsonb('levels').$type<string[]>().notNull().default([]),
    languages: jsonb('languages').$type<string[]>().notNull().default([]),
    formats: jsonb('formats').$type<string[]>().notNull().default([]),
    details: jsonb('details').$type<Record<string, any>[]>().notNull().default([]),
    sections: jsonb('sections').$type<Record<string, any>[]>().notNull().default([]),
    extras: jsonb('extras').$type<Record<string, any>[]>().notNull().default([]),
    pricing_rules: jsonb('pricing_rules').$type<Record<string, any>[]>().notNull().default([]),
    created_at: bigint('created_at', { mode: 'number' }),
    updated_at: bigint('updated_at', { mode: 'number' }),
    deleted: boolean('deleted').default(false),
  },
  t => [index('idx_doc_type_configs_doc_type').on(t.doc_type_id)]
);

export const deadlines = pgTable(
  'deadlines',
  {
    id: text('id').primaryKey(),
    label: text('label').notNull(),
    badge: text('badge').default(''),
    description: text('description').default(''),
    icon: text('icon').default('fa-clock'),
    fee_percent: integer('fee_percent').notNull().default(0),
    fee_fixed: integer('fee_fixed').notNull().default(0),
    sort_order: integer('sort_order').notNull().default(0),
    active: boolean('active').notNull().default(true),
    created_at: bigint('created_at', { mode: 'number' }),
    updated_at: bigint('updated_at', { mode: 'number' }),
    deleted: boolean('deleted').default(false),
  },
  t => [index('idx_deadlines_active_sort').on(t.active, t.sort_order)]
);

export const orders = pgTable(
  'orders',
  {
    id: text('id').primaryKey(),
    order_number: text('order_number').notNull(),
    customer_name: text('customer_name').notNull(),
    customer_email: text('customer_email').notNull(),
    customer_phone: text('customer_phone').default(''),
    items: jsonb('items').$type<string[]>().notNull().default([]),
    subtotal: integer('subtotal').notNull().default(0),
    discount: integer('discount').notNull().default(0),
    tax: integer('tax').notNull().default(0),
    total: integer('total').notNull().default(0),
    coupon_code: text('coupon_code').default(''),
    payment_method: text('payment_method').notNull().default('Mobile Money'),
    payment_ref: text('payment_ref').default(''),
    status: text('status').notNull().default('en attente'),
    assigned_writer_id: text('assigned_writer_id').default(''),
    assigned_to: text('assigned_to').default(''),
    created_at: bigint('created_at', { mode: 'number' }),
    updated_at: bigint('updated_at', { mode: 'number' }),
    deleted: boolean('deleted').default(false),
  },
  t => [
    index('idx_orders_number').on(t.order_number),
    index('idx_orders_email').on(t.customer_email),
    index('idx_orders_status').on(t.status),
    index('idx_orders_writer').on(t.assigned_writer_id),
  ]
);

export const customOrders = pgTable(
  'custom_orders',
  {
    id: text('id').primaryKey(),
    order_number: text('order_number').notNull(),
    customer_name: text('customer_name').notNull(),
    customer_email: text('customer_email').notNull(),
    phone: text('phone').notNull(),
    doc_type_id: text('doc_type_id').default(''),
    doc_type: text('doc_type').notNull(),
    subject: text('subject').notNull(),
    level: text('level').notNull(),
    language: text('language').notNull().default('Français'),
    pages: integer('pages').notNull().default(1),
    deadline_id: text('deadline_id').default(''),
    deadline: text('deadline').notNull(),
    format: text('format').notNull().default('PDF + Word'),
    options: jsonb('options').$type<string[]>().notNull().default([]),
    instructions: text('instructions').notNull().default(''),
    city: text('city').default(''),
    preferred_contact: text('preferred_contact').default(''),
    indicative_quote: boolean('indicative_quote').default(false),
    answers: jsonb('answers').$type<Record<string, any>>().notNull().default({}),
    sections_snapshot: jsonb('sections_snapshot').$type<Record<string, any>[]>().notNull().default([]),
    applied_rules: jsonb('applied_rules').$type<Record<string, any>[]>().notNull().default([]),
    status_history: jsonb('status_history').$type<Record<string, any>[]>().notNull().default([]),
    estimated_price: integer('estimated_price').notNull().default(0),
    status: text('status').notNull().default('reçue'),
    payment_status: text('payment_status').default(''),
    payment_method: text('payment_method').default(''),
    payment_ref: text('payment_ref').default(''),
    assigned_writer_id: text('assigned_writer_id').default(''),
    assigned_to: text('assigned_to').default(''),
    max_downloads: integer('max_downloads').default(0),
    created_at: bigint('created_at', { mode: 'number' }),
    updated_at: bigint('updated_at', { mode: 'number' }),
    deleted: boolean('deleted').default(false),
  },
  t => [
    index('idx_custom_orders_number').on(t.order_number),
    index('idx_custom_orders_email').on(t.customer_email),
    index('idx_custom_orders_status').on(t.status),
    index('idx_custom_orders_doc_type').on(t.doc_type_id),
    index('idx_custom_orders_deadline').on(t.deadline_id),
    index('idx_custom_orders_writer').on(t.assigned_writer_id),
  ]
);

export const orderFiles = pgTable(
  'order_files',
  {
    id: text('id').primaryKey(),
    order_id: text('order_id').notNull(),
    order_kind: text('order_kind').notNull(),
    file_name: text('file_name').notNull(),
    file_ext: text('file_ext').notNull(),
    file_size: bigint('file_size', { mode: 'number' }).notNull().default(0),
    file_data: text('file_data').notNull().default(''),
    version: integer('version').notNull().default(1),
    is_current: boolean('is_current').notNull().default(true),
    downloads_used: integer('downloads_used').notNull().default(0),
    uploaded_by: text('uploaded_by').default(''),
    uploaded_at: bigint('uploaded_at', { mode: 'number' }),
    created_at: bigint('created_at', { mode: 'number' }),
    updated_at: bigint('updated_at', { mode: 'number' }),
    deleted: boolean('deleted').default(false),
  },
  t => [index('idx_order_files_order').on(t.order_id, t.is_current)]
);

export const productFiles = pgTable(
  'product_files',
  {
    id: text('id').primaryKey(),
    product_id: text('product_id').notNull(),
    title: text('title').notNull(),
    description: text('description').default(''),
    file_name: text('file_name').notNull(),
    file_ext: text('file_ext').notNull(),
    file_size: bigint('file_size', { mode: 'number' }).notNull().default(0),
    file_data: text('file_data').notNull().default(''),
    cover_image: text('cover_image').default(''),
    sort_order: integer('sort_order').notNull().default(0),
    created_at: bigint('created_at', { mode: 'number' }),
    updated_at: bigint('updated_at', { mode: 'number' }),
    deleted: boolean('deleted').default(false),
  },
  t => [index('idx_product_files_product').on(t.product_id, t.sort_order)]
);

export const reviews = pgTable(
  'reviews',
  {
    id: text('id').primaryKey(),
    product_id: text('product_id').notNull(),
    author: text('author').notNull(),
    rating: doublePrecision('rating').notNull().default(5),
    comment: text('comment').notNull(),
    approved: boolean('approved').notNull().default(false),
    created_at: bigint('created_at', { mode: 'number' }),
    updated_at: bigint('updated_at', { mode: 'number' }),
    deleted: boolean('deleted').default(false),
  },
  t => [index('idx_reviews_product').on(t.product_id, t.approved)]
);

export const testimonials = pgTable(
  'testimonials',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    role: text('role').default(''),
    message: text('message').notNull(),
    rating: doublePrecision('rating').notNull().default(5),
    photo: text('photo').default(''),
    date_ts: bigint('date_ts', { mode: 'number' }),
    sort_order: integer('sort_order').default(0),
    visible: boolean('visible').notNull().default(true),
    created_at: bigint('created_at', { mode: 'number' }),
    updated_at: bigint('updated_at', { mode: 'number' }),
    deleted: boolean('deleted').default(false),
  },
  t => [index('idx_testimonials_visible_sort').on(t.visible, t.sort_order)]
);

export const blogPosts = pgTable(
  'blog_posts',
  {
    id: text('id').primaryKey(),
    title: text('title').notNull(),
    slug: text('slug').notNull(),
    excerpt: text('excerpt').default(''),
    content: text('content').notNull().default(''),
    category: text('category').notNull(),
    tags: jsonb('tags').$type<string[]>().default([]),
    author: text('author').notNull(),
    icon: text('icon').default('fa-newspaper'),
    color: text('color').default('indigo'),
    image_url: text('image_url').default(''),
    gallery: jsonb('gallery').$type<string[]>().default([]),
    seo_title: text('seo_title').default(''),
    seo_description: text('seo_description').default(''),
    published: boolean('published').notNull().default(true),
    is_draft: boolean('is_draft').default(false),
    created_at: bigint('created_at', { mode: 'number' }),
    updated_at: bigint('updated_at', { mode: 'number' }),
    deleted: boolean('deleted').default(false),
  },
  t => [
    index('idx_blog_posts_slug').on(t.slug),
    index('idx_blog_posts_published').on(t.published, t.is_draft),
  ]
);

export const messages = pgTable(
  'messages',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    email: text('email').notNull(),
    subject: text('subject').notNull(),
    message: text('message').notNull(),
    status: text('status').notNull().default('nouveau'),
    created_at: bigint('created_at', { mode: 'number' }),
    updated_at: bigint('updated_at', { mode: 'number' }),
    deleted: boolean('deleted').default(false),
  },
  t => [
    index('idx_messages_email').on(t.email),
    index('idx_messages_status').on(t.status),
  ]
);

export const messageReplies = pgTable(
  'message_replies',
  {
    id: text('id').primaryKey(),
    message_id: text('message_id').notNull(),
    sender: text('sender').notNull(),
    sender_name: text('sender_name').notNull(),
    body: text('body').notNull(),
    created_ts: bigint('created_ts', { mode: 'number' }).notNull(),
    created_at: bigint('created_at', { mode: 'number' }),
    updated_at: bigint('updated_at', { mode: 'number' }),
    deleted: boolean('deleted').default(false),
  },
  t => [index('idx_message_replies_msg').on(t.message_id)]
);

export const users = pgTable(
  'users',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    first_name: text('first_name').default(''),
    email: text('email').notNull(),
    phone: text('phone').default(''),
    photo: text('photo').default(''),
    country: text('country').default(''),
    city: text('city').default(''),
    password_hash: text('password_hash').default(''),
    role: text('role').notNull().default('client'),
    status: text('status').notNull().default('actif'),
    reset_code: text('reset_code').default(''),
    must_reset: boolean('must_reset').default(false),
    last_login_ts: bigint('last_login_ts', { mode: 'number' }),
    downloads_count: integer('downloads_count').default(0),
    created_at: bigint('created_at', { mode: 'number' }),
    updated_at: bigint('updated_at', { mode: 'number' }),
    deleted: boolean('deleted').default(false),
  },
  t => [
    index('idx_users_email').on(t.email),
    index('idx_users_role').on(t.role),
  ]
);

export const notifications = pgTable(
  'notifications',
  {
    id: text('id').primaryKey(),
    user_email: text('user_email').notNull(),
    title: text('title').notNull(),
    message: text('message').notNull(),
    link: text('link').default(''),
    read: boolean('read').notNull().default(false),
    created_ts: bigint('created_ts', { mode: 'number' }).notNull(),
    created_at: bigint('created_at', { mode: 'number' }),
    updated_at: bigint('updated_at', { mode: 'number' }),
    deleted: boolean('deleted').default(false),
  },
  t => [
    index('idx_notifications_email').on(t.user_email),
    index('idx_notifications_read').on(t.read),
  ]
);

export const adminLogs = pgTable(
  'admin_logs',
  {
    id: text('id').primaryKey(),
    admin_email: text('admin_email').notNull(),
    action: text('action').notNull(),
    target: text('target').default(''),
    details: text('details').default(''),
    created_ts: bigint('created_ts', { mode: 'number' }).notNull(),
    created_at: bigint('created_at', { mode: 'number' }),
    updated_at: bigint('updated_at', { mode: 'number' }),
    deleted: boolean('deleted').default(false),
  },
  t => [index('idx_admin_logs_email').on(t.admin_email)]
);

export const settings = pgTable(
  'settings',
  {
    id: text('id').primaryKey(),
    key: text('key').notNull(),
    value: text('value').notNull(),
    label: text('label').default(''),
    created_at: bigint('created_at', { mode: 'number' }),
    updated_at: bigint('updated_at', { mode: 'number' }),
    deleted: boolean('deleted').default(false),
  },
  t => [index('idx_settings_key').on(t.key)]
);

export const siteVisits = pgTable(
  'site_visits',
  {
    id: text('id').primaryKey(),
    session_id: text('session_id').notNull(),
    visitor_id: text('visitor_id').default(''),
    path: text('path').notNull(),
    page_title: text('page_title').default(''),
    referrer: text('referrer').default('direct'),
    country: text('country').default(''),
    country_code: text('country_code').default(''),
    region: text('region').default(''),
    city: text('city').default(''),
    device_type: text('device_type').default('Ordinateur'),
    browser: text('browser').default('Autre'),
    os: text('os').default('Autre'),
    language: text('language').default('fr'),
    screen: text('screen').default(''),
    user_email: text('user_email').default(''),
    visited_ts: bigint('visited_ts', { mode: 'number' }).notNull(),
    created_at: bigint('created_at', { mode: 'number' }),
    updated_at: bigint('updated_at', { mode: 'number' }),
    deleted: boolean('deleted').default(false),
  },
  t => [
    index('idx_site_visits_ts').on(t.visited_ts),
    index('idx_site_visits_country').on(t.country_code),
    index('idx_site_visits_path').on(t.path),
  ]
);

export const fedapayTransactions = pgTable(
  'fedapay_transactions',
  {
    id: text('id').primaryKey(),
    order_id: text('order_id').notNull(),
    order_kind: text('order_kind').notNull(),
    order_number: text('order_number').default(''),
    tx_id: text('tx_id').default(''),
    amount: integer('amount').notNull().default(0),
    payment_method: text('payment_method').default(''),
    payment_status: text('payment_status').default('en attente'),
    created_at: bigint('created_at', { mode: 'number' }),
    updated_at: bigint('updated_at', { mode: 'number' }),
  },
  t => [
    index('idx_fedapay_tx_order').on(t.order_id, t.order_kind),
    index('idx_fedapay_tx_txid').on(t.tx_id),
  ]
);

export const authOtps = pgTable(
  'auth_otps',
  {
    id: text('id').primaryKey(),
    user_id: text('user_id').notNull(),
    email: text('email').notNull(),
    purpose: text('purpose').notNull().default('login'),
    code_hash: text('code_hash').notNull(),
    attempts: integer('attempts').notNull().default(0),
    expires_at: bigint('expires_at', { mode: 'number' }).notNull(),
    consumed: boolean('consumed').notNull().default(false),
    created_at: bigint('created_at', { mode: 'number' }),
    updated_at: bigint('updated_at', { mode: 'number' }),
  },
  t => [
    index('idx_auth_otps_email').on(t.email, t.purpose),
    index('idx_auth_otps_user').on(t.user_id),
  ]
);

export const emailCampaigns = pgTable(
  'email_campaigns',
  {
    id: text('id').primaryKey(),
    subject: text('subject').notNull(),
    preheader: text('preheader').default(''),
    heading: text('heading').default(''),
    banner_url: text('banner_url').default(''),
    campaign_type: text('campaign_type').default('marketing'),
    audience: text('audience').notNull().default('all_clients'),
    recipient_emails: jsonb('recipient_emails').$type<string[]>().notNull().default([]),
    body_html: text('body_html').notNull().default(''),
    body_text: text('body_text').default(''),
    cta_label: text('cta_label').default(''),
    cta_url: text('cta_url').default(''),
    recipients_count: integer('recipients_count').notNull().default(0),
    sent_count: integer('sent_count').notNull().default(0),
    failed_count: integer('failed_count').notNull().default(0),
    status: text('status').notNull().default('brouillon'),
    sent_by: text('sent_by').default(''),
    sent_at: bigint('sent_at', { mode: 'number' }),
    created_at: bigint('created_at', { mode: 'number' }),
    updated_at: bigint('updated_at', { mode: 'number' }),
    deleted: boolean('deleted').default(false),
  },
  t => [index('idx_email_campaigns_sent_at').on(t.sent_at)]
);

export const emailLogs = pgTable(
  'email_logs',
  {
    id: text('id').primaryKey(),
    campaign_id: text('campaign_id').default(''),
    recipient_email: text('recipient_email').notNull(),
    recipient_name: text('recipient_name').default(''),
    template: text('template').notNull().default('custom'),
    subject: text('subject').notNull(),
    status: text('status').notNull().default('envoyé'),
    error_message: text('error_message').default(''),
    sent_at: bigint('sent_at', { mode: 'number' }).notNull(),
    created_at: bigint('created_at', { mode: 'number' }),
    updated_at: bigint('updated_at', { mode: 'number' }),
    deleted: boolean('deleted').default(false),
  },
  t => [
    index('idx_email_logs_recipient').on(t.recipient_email),
    index('idx_email_logs_campaign').on(t.campaign_id),
    index('idx_email_logs_sent_at').on(t.sent_at),
  ]
);

export const newsletterSubscribers = pgTable(
  'newsletter_subscribers',
  {
    id: text('id').primaryKey(),
    email: text('email').notNull(),
    name: text('name').default(''),
    source: text('source').notNull().default('footer'),
    status: text('status').notNull().default('actif'),
    subscribed_at: bigint('subscribed_at', { mode: 'number' }).notNull(),
    created_at: bigint('created_at', { mode: 'number' }),
    updated_at: bigint('updated_at', { mode: 'number' }),
    deleted: boolean('deleted').default(false),
  },
  t => [
    index('idx_newsletter_subscribers_status').on(t.status, t.deleted),
  ]
);

export const TABLE_REGISTRY = {
  products,
  categories,
  doc_types: docTypes,
  doc_type_configs: docTypeConfigs,
  deadlines,
  orders,
  custom_orders: customOrders,
  order_files: orderFiles,
  product_files: productFiles,
  reviews,
  testimonials,
  blog_posts: blogPosts,
  messages,
  message_replies: messageReplies,
  users,
  notifications,
  admin_logs: adminLogs,
  settings,
  site_visits: siteVisits,
  email_campaigns: emailCampaigns,
  email_logs: emailLogs,
  newsletter_subscribers: newsletterSubscribers,
} as const;

export type TableName = keyof typeof TABLE_REGISTRY;
