CREATE TABLE "admin_logs" (
	"id" text PRIMARY KEY NOT NULL,
	"admin_email" text NOT NULL,
	"action" text NOT NULL,
	"target" text DEFAULT '',
	"details" text DEFAULT '',
	"created_ts" bigint NOT NULL,
	"created_at" bigint,
	"updated_at" bigint,
	"deleted" boolean DEFAULT false
);
--> statement-breakpoint
CREATE TABLE "blog_posts" (
	"id" text PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"slug" text NOT NULL,
	"excerpt" text DEFAULT '',
	"content" text DEFAULT '' NOT NULL,
	"category" text NOT NULL,
	"tags" jsonb DEFAULT '[]'::jsonb,
	"author" text NOT NULL,
	"icon" text DEFAULT 'fa-newspaper',
	"color" text DEFAULT 'indigo',
	"image_url" text DEFAULT '',
	"gallery" jsonb DEFAULT '[]'::jsonb,
	"seo_title" text DEFAULT '',
	"seo_description" text DEFAULT '',
	"published" boolean DEFAULT true NOT NULL,
	"is_draft" boolean DEFAULT false,
	"created_at" bigint,
	"updated_at" bigint,
	"deleted" boolean DEFAULT false
);
--> statement-breakpoint
CREATE TABLE "categories" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"group" text DEFAULT 'Académique',
	"icon" text DEFAULT 'fa-folder',
	"description" text DEFAULT '',
	"color" text DEFAULT 'indigo',
	"active" boolean DEFAULT true,
	"created_at" bigint,
	"updated_at" bigint,
	"deleted" boolean DEFAULT false
);
--> statement-breakpoint
CREATE TABLE "custom_orders" (
	"id" text PRIMARY KEY NOT NULL,
	"order_number" text NOT NULL,
	"customer_name" text NOT NULL,
	"customer_email" text NOT NULL,
	"phone" text NOT NULL,
	"doc_type" text NOT NULL,
	"subject" text NOT NULL,
	"level" text NOT NULL,
	"language" text DEFAULT 'Français' NOT NULL,
	"pages" integer DEFAULT 1 NOT NULL,
	"deadline" text NOT NULL,
	"format" text DEFAULT 'PDF + Word' NOT NULL,
	"options" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"instructions" text DEFAULT '' NOT NULL,
	"estimated_price" integer DEFAULT 0 NOT NULL,
	"status" text DEFAULT 'reçue' NOT NULL,
	"assigned_to" text DEFAULT '',
	"max_downloads" integer DEFAULT 0,
	"created_at" bigint,
	"updated_at" bigint,
	"deleted" boolean DEFAULT false
);
--> statement-breakpoint
CREATE TABLE "deadlines" (
	"id" text PRIMARY KEY NOT NULL,
	"label" text NOT NULL,
	"badge" text DEFAULT '',
	"description" text DEFAULT '',
	"icon" text DEFAULT 'fa-clock',
	"fee_percent" integer DEFAULT 0 NOT NULL,
	"fee_fixed" integer DEFAULT 0 NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" bigint,
	"updated_at" bigint,
	"deleted" boolean DEFAULT false
);
--> statement-breakpoint
CREATE TABLE "doc_types" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"icon" text DEFAULT 'fa-file',
	"fixed_price" integer DEFAULT 0 NOT NULL,
	"page_threshold" integer DEFAULT 0 NOT NULL,
	"extra_page_fee" integer DEFAULT 0 NOT NULL,
	"min_pages" integer DEFAULT 1 NOT NULL,
	"max_pages" integer DEFAULT 100 NOT NULL,
	"delay_express" text DEFAULT '',
	"delay_standard" text DEFAULT '',
	"delay_prolonge" text DEFAULT '',
	"sort_order" integer DEFAULT 0 NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" bigint,
	"updated_at" bigint,
	"deleted" boolean DEFAULT false
);
--> statement-breakpoint
CREATE TABLE "message_replies" (
	"id" text PRIMARY KEY NOT NULL,
	"message_id" text NOT NULL,
	"sender" text NOT NULL,
	"sender_name" text NOT NULL,
	"body" text NOT NULL,
	"created_ts" bigint NOT NULL,
	"created_at" bigint,
	"updated_at" bigint,
	"deleted" boolean DEFAULT false
);
--> statement-breakpoint
CREATE TABLE "messages" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"subject" text NOT NULL,
	"message" text NOT NULL,
	"status" text DEFAULT 'nouveau' NOT NULL,
	"created_at" bigint,
	"updated_at" bigint,
	"deleted" boolean DEFAULT false
);
--> statement-breakpoint
CREATE TABLE "notifications" (
	"id" text PRIMARY KEY NOT NULL,
	"user_email" text NOT NULL,
	"title" text NOT NULL,
	"message" text NOT NULL,
	"link" text DEFAULT '',
	"read" boolean DEFAULT false NOT NULL,
	"created_ts" bigint NOT NULL,
	"created_at" bigint,
	"updated_at" bigint,
	"deleted" boolean DEFAULT false
);
--> statement-breakpoint
CREATE TABLE "order_files" (
	"id" text PRIMARY KEY NOT NULL,
	"order_id" text NOT NULL,
	"order_kind" text NOT NULL,
	"file_name" text NOT NULL,
	"file_ext" text NOT NULL,
	"file_size" bigint DEFAULT 0 NOT NULL,
	"file_data" text DEFAULT '' NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"is_current" boolean DEFAULT true NOT NULL,
	"downloads_used" integer DEFAULT 0 NOT NULL,
	"uploaded_by" text DEFAULT '',
	"uploaded_at" bigint,
	"created_at" bigint,
	"updated_at" bigint,
	"deleted" boolean DEFAULT false
);
--> statement-breakpoint
CREATE TABLE "orders" (
	"id" text PRIMARY KEY NOT NULL,
	"order_number" text NOT NULL,
	"customer_name" text NOT NULL,
	"customer_email" text NOT NULL,
	"items" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"subtotal" integer DEFAULT 0 NOT NULL,
	"discount" integer DEFAULT 0 NOT NULL,
	"tax" integer DEFAULT 0 NOT NULL,
	"total" integer DEFAULT 0 NOT NULL,
	"coupon_code" text DEFAULT '',
	"payment_method" text DEFAULT 'Mobile Money' NOT NULL,
	"status" text DEFAULT 'en attente' NOT NULL,
	"created_at" bigint,
	"updated_at" bigint,
	"deleted" boolean DEFAULT false
);
--> statement-breakpoint
CREATE TABLE "product_files" (
	"id" text PRIMARY KEY NOT NULL,
	"product_id" text NOT NULL,
	"title" text NOT NULL,
	"description" text DEFAULT '',
	"file_name" text NOT NULL,
	"file_ext" text NOT NULL,
	"file_size" bigint DEFAULT 0 NOT NULL,
	"file_data" text DEFAULT '' NOT NULL,
	"cover_image" text DEFAULT '',
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" bigint,
	"updated_at" bigint,
	"deleted" boolean DEFAULT false
);
--> statement-breakpoint
CREATE TABLE "products" (
	"id" text PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"short_description" text DEFAULT '',
	"description" text DEFAULT '' NOT NULL,
	"category" text NOT NULL,
	"subcategory" text DEFAULT '',
	"type" text NOT NULL,
	"price" integer DEFAULT 0 NOT NULL,
	"promo_price" integer DEFAULT 0,
	"is_free" boolean DEFAULT false,
	"image_url" text DEFAULT '',
	"image_thumb" text DEFAULT '',
	"gallery" jsonb DEFAULT '[]'::jsonb,
	"advantages" jsonb DEFAULT '[]'::jsonb,
	"extra_info" text DEFAULT '',
	"formats" jsonb DEFAULT '[]'::jsonb,
	"format" text DEFAULT '',
	"author" text DEFAULT '',
	"pages" integer DEFAULT 1 NOT NULL,
	"level" text DEFAULT 'Tous niveaux' NOT NULL,
	"school_class" text DEFAULT '',
	"language" text DEFAULT 'Français' NOT NULL,
	"rating" double precision DEFAULT 5 NOT NULL,
	"reviews_count" integer DEFAULT 0 NOT NULL,
	"downloads" integer DEFAULT 0 NOT NULL,
	"icon" text DEFAULT 'fa-file',
	"color" text DEFAULT 'indigo',
	"tags" jsonb DEFAULT '[]'::jsonb,
	"featured" boolean DEFAULT false,
	"status" text DEFAULT 'publié' NOT NULL,
	"created_at" bigint,
	"updated_at" bigint,
	"deleted" boolean DEFAULT false
);
--> statement-breakpoint
CREATE TABLE "reviews" (
	"id" text PRIMARY KEY NOT NULL,
	"product_id" text NOT NULL,
	"author" text NOT NULL,
	"rating" double precision DEFAULT 5 NOT NULL,
	"comment" text NOT NULL,
	"approved" boolean DEFAULT false NOT NULL,
	"created_at" bigint,
	"updated_at" bigint,
	"deleted" boolean DEFAULT false
);
--> statement-breakpoint
CREATE TABLE "settings" (
	"id" text PRIMARY KEY NOT NULL,
	"key" text NOT NULL,
	"value" text NOT NULL,
	"label" text DEFAULT '',
	"created_at" bigint,
	"updated_at" bigint,
	"deleted" boolean DEFAULT false
);
--> statement-breakpoint
CREATE TABLE "testimonials" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"role" text DEFAULT '',
	"message" text NOT NULL,
	"rating" double precision DEFAULT 5 NOT NULL,
	"photo" text DEFAULT '',
	"date_ts" bigint,
	"sort_order" integer DEFAULT 0,
	"visible" boolean DEFAULT true NOT NULL,
	"created_at" bigint,
	"updated_at" bigint,
	"deleted" boolean DEFAULT false
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"first_name" text DEFAULT '',
	"email" text NOT NULL,
	"phone" text DEFAULT '',
	"photo" text DEFAULT '',
	"country" text DEFAULT '',
	"city" text DEFAULT '',
	"password_hash" text DEFAULT '',
	"role" text DEFAULT 'client' NOT NULL,
	"status" text DEFAULT 'actif' NOT NULL,
	"reset_code" text DEFAULT '',
	"must_reset" boolean DEFAULT false,
	"last_login_ts" bigint,
	"downloads_count" integer DEFAULT 0,
	"created_at" bigint,
	"updated_at" bigint,
	"deleted" boolean DEFAULT false
);
--> statement-breakpoint
CREATE INDEX "idx_admin_logs_email" ON "admin_logs" USING btree ("admin_email");--> statement-breakpoint
CREATE INDEX "idx_blog_posts_slug" ON "blog_posts" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "idx_categories_slug" ON "categories" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "idx_categories_active" ON "categories" USING btree ("active");--> statement-breakpoint
CREATE INDEX "idx_custom_orders_number" ON "custom_orders" USING btree ("order_number");--> statement-breakpoint
CREATE INDEX "idx_custom_orders_email" ON "custom_orders" USING btree ("customer_email");--> statement-breakpoint
CREATE INDEX "idx_custom_orders_status" ON "custom_orders" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_message_replies_msg" ON "message_replies" USING btree ("message_id");--> statement-breakpoint
CREATE INDEX "idx_messages_email" ON "messages" USING btree ("email");--> statement-breakpoint
CREATE INDEX "idx_messages_status" ON "messages" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_notifications_email" ON "notifications" USING btree ("user_email");--> statement-breakpoint
CREATE INDEX "idx_notifications_read" ON "notifications" USING btree ("read");--> statement-breakpoint
CREATE INDEX "idx_order_files_order" ON "order_files" USING btree ("order_id");--> statement-breakpoint
CREATE INDEX "idx_orders_number" ON "orders" USING btree ("order_number");--> statement-breakpoint
CREATE INDEX "idx_orders_email" ON "orders" USING btree ("customer_email");--> statement-breakpoint
CREATE INDEX "idx_product_files_product" ON "product_files" USING btree ("product_id");--> statement-breakpoint
CREATE INDEX "idx_products_category" ON "products" USING btree ("category");--> statement-breakpoint
CREATE INDEX "idx_products_status" ON "products" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_reviews_product" ON "reviews" USING btree ("product_id");--> statement-breakpoint
CREATE INDEX "idx_settings_key" ON "settings" USING btree ("key");--> statement-breakpoint
CREATE INDEX "idx_users_email" ON "users" USING btree ("email");--> statement-breakpoint
CREATE INDEX "idx_users_role" ON "users" USING btree ("role");