-- ============================================================================
-- WEMANTCHE REDACTION - Script SQL complet (17 tables + donnees initiales)
-- Base cible : c2723721c_redaction (PostgreSQL / phpPgAdmin LWS)
-- ============================================================================

CREATE TABLE IF NOT EXISTS "admin_logs" (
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

CREATE TABLE IF NOT EXISTS "blog_posts" (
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

CREATE TABLE IF NOT EXISTS "categories" (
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

CREATE TABLE IF NOT EXISTS "custom_orders" (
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

CREATE TABLE IF NOT EXISTS "deadlines" (
	"id" text PRIMARY KEY NOT NULL,
	"label" text NOT NULL,
	"icon" text DEFAULT 'fa-clock',
	"fee_percent" integer DEFAULT 0 NOT NULL,
	"fee_fixed" integer DEFAULT 0 NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" bigint,
	"updated_at" bigint,
	"deleted" boolean DEFAULT false
);

CREATE TABLE IF NOT EXISTS "doc_types" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"icon" text DEFAULT 'fa-file',
	"fixed_price" integer DEFAULT 0 NOT NULL,
	"page_threshold" integer DEFAULT 0 NOT NULL,
	"extra_page_fee" integer DEFAULT 0 NOT NULL,
	"min_pages" integer DEFAULT 1 NOT NULL,
	"max_pages" integer DEFAULT 100 NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" bigint,
	"updated_at" bigint,
	"deleted" boolean DEFAULT false
);

CREATE TABLE IF NOT EXISTS "message_replies" (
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

CREATE TABLE IF NOT EXISTS "messages" (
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

CREATE TABLE IF NOT EXISTS "notifications" (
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

CREATE TABLE IF NOT EXISTS "order_files" (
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

CREATE TABLE IF NOT EXISTS "orders" (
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

CREATE TABLE IF NOT EXISTS "product_files" (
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

CREATE TABLE IF NOT EXISTS "products" (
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

CREATE TABLE IF NOT EXISTS "reviews" (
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

CREATE TABLE IF NOT EXISTS "settings" (
	"id" text PRIMARY KEY NOT NULL,
	"key" text NOT NULL,
	"value" text NOT NULL,
	"label" text DEFAULT '',
	"created_at" bigint,
	"updated_at" bigint,
	"deleted" boolean DEFAULT false
);

CREATE TABLE IF NOT EXISTS "testimonials" (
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

CREATE TABLE IF NOT EXISTS "users" (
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

CREATE INDEX IF NOT EXISTS "idx_admin_logs_email" ON "admin_logs" USING btree ("admin_email");
CREATE INDEX IF NOT EXISTS "idx_blog_posts_slug" ON "blog_posts" USING btree ("slug");
CREATE INDEX IF NOT EXISTS "idx_categories_slug" ON "categories" USING btree ("slug");
CREATE INDEX IF NOT EXISTS "idx_categories_active" ON "categories" USING btree ("active");
CREATE INDEX IF NOT EXISTS "idx_custom_orders_number" ON "custom_orders" USING btree ("order_number");
CREATE INDEX IF NOT EXISTS "idx_custom_orders_email" ON "custom_orders" USING btree ("customer_email");
CREATE INDEX IF NOT EXISTS "idx_custom_orders_status" ON "custom_orders" USING btree ("status");
CREATE INDEX IF NOT EXISTS "idx_message_replies_msg" ON "message_replies" USING btree ("message_id");
CREATE INDEX IF NOT EXISTS "idx_messages_email" ON "messages" USING btree ("email");
CREATE INDEX IF NOT EXISTS "idx_messages_status" ON "messages" USING btree ("status");
CREATE INDEX IF NOT EXISTS "idx_notifications_email" ON "notifications" USING btree ("user_email");
CREATE INDEX IF NOT EXISTS "idx_notifications_read" ON "notifications" USING btree ("read");
CREATE INDEX IF NOT EXISTS "idx_order_files_order" ON "order_files" USING btree ("order_id");
CREATE INDEX IF NOT EXISTS "idx_orders_number" ON "orders" USING btree ("order_number");
CREATE INDEX IF NOT EXISTS "idx_orders_email" ON "orders" USING btree ("customer_email");
CREATE INDEX IF NOT EXISTS "idx_product_files_product" ON "product_files" USING btree ("product_id");
CREATE INDEX IF NOT EXISTS "idx_products_category" ON "products" USING btree ("category");
CREATE INDEX IF NOT EXISTS "idx_products_status" ON "products" USING btree ("status");
CREATE INDEX IF NOT EXISTS "idx_reviews_product" ON "reviews" USING btree ("product_id");
CREATE INDEX IF NOT EXISTS "idx_settings_key" ON "settings" USING btree ("key");
CREATE INDEX IF NOT EXISTS "idx_users_email" ON "users" USING btree ("email");
CREATE INDEX IF NOT EXISTS "idx_users_role" ON "users" USING btree ("role");

-- ============================================================================
-- DONNEES INITIALES
-- ============================================================================

INSERT INTO "products" ("id", "title", "short_description", "description", "category", "subcategory", "type", "price", "promo_price", "is_free", "image_url", "image_thumb", "gallery", "advantages", "extra_info", "formats", "format", "author", "pages", "level", "school_class", "language", "rating", "reviews_count", "downloads", "icon", "color", "tags", "featured", "status", "created_at", "updated_at", "deleted") VALUES
  ('prod-001', 'Mémoire Master : Impact du e-commerce sur la croissance des PME en Afrique de l’Ouest', 'Mémoire complet validé avec mention Très Bien, incluant enquête terrain, analyse SPSS et bibliographie APA.', '<p>Un mémoire de fin de cycle Master II complet et rigoureusement structuré selon les normes académiques CAMES et APA. Il analyse les leviers numériques, les freins logistiques et les stratégies de paiement mobile adoptées par les PME ouest-africaines.</p><h4>Plan détaillé inclus</h4><ul><li>Introduction générale, problématique et hypothèses</li><li>Revue de littérature exhaustive et cadre théorique</li><li>Méthodologie quantitative (échantillon de 120 PME)</li><li>Analyse des résultats, recommandations et annexes</li></ul>', 'memoires', 'Marketing digital & E-commerce', 'Mémoire', 18000, 14000, false, '', '', '[]'::jsonb, '["Plan académique CAMES validé","Questionnaire d’enquête et tableaux SPSS inclus","Bibliographie complète aux normes APA","Modifiable librement sous Word"]'::jsonb, 'Document destiné à servir de modèle de référence méthodologique et rédactionnel.', '["PDF","Word"]'::jsonb, 'PDF + Word', 'Dr. Arnaud Gbédo', 84, 'Master', '', 'Français', 4.9, 28, 342, 'fa-graduation-cap', 'indigo', '["mémoire","e-commerce","PME","master","marketing"]'::jsonb, true, 'publié', 1795793150781, 1797002750784, false),
  ('prod-002', 'Business Plan Agro-Industrie : Transformation de mangues et ananas bio (Modèle Financier 5 ans)', 'Dossier bancaire complet avec compte de résultat prévisionnel, plan de trésorerie et seuil de rentabilité.', '<p>Ce business plan clé en main est conçu pour convaincre les banques et investisseurs. Il comprend une étude de marché régionale, un plan opérationnel détaillé et un classeur Excel automatisé sur 5 ans.</p>', 'business', 'Agro-industrie', 'Business plan', 25000, 0, false, '', '', '[]'::jsonb, '["Prévisionnel financier Excel automatisé sur 5 ans","Calcul automatique du TRI, VAN et BFR","Format conforme aux banques UEMOA"]'::jsonb, 'Inclut le document rédactionnel Word et le fichier financier Excel.', '["PDF","Word","Excel"]'::jsonb, 'PDF + Word + Excel', 'Cabinet Émeraude Conseil', 48, 'Professionnel', '', 'Français', 4.8, 19, 285, 'fa-rocket', 'emerald', '["business plan","agro-industrie","financement","excel"]'::jsonb, true, 'publié', 1795965950781, 1797002750784, false),
  ('prod-003', 'Pack 5 Modèles de CV Modernes + Lettres de Motivation (Optimisés ATS)', '5 designs épurés prêts à personnaliser sous Word et PowerPoint, adaptés aux recruteurs francophones.', '<p>Démarquez-vous dès le premier regard grâce à cette collection de 5 CV professionnels conçus pour passer les filtres automatiques (ATS) tout en restant élégants et lisibles.</p>', 'cv', 'Recrutement & Carrière', 'CV', 5000, 3500, false, '', '', '[]'::jsonb, '["Compatible Microsoft Word & Google Docs","Guide de rédaction de lettre inclus","Icônes vectorielles modifiables"]'::jsonb, 'Livré en archive ZIP avec polices libres de droits.', '["Word","PDF","ZIP"]'::jsonb, 'Word + PDF + ZIP', 'Équipe RH WEMANTCHE REDACTION', 12, 'Tous niveaux', '', 'Français', 4.9, 54, 618, 'fa-id-card', 'amber', '["CV","lettre de motivation","emploi","carrière"]'::jsonb, true, 'publié', 1796138750781, 1797002750784, false),
  ('prod-004', 'Rapport de stage Licence Banque & Finance : Gestion du risque de crédit PME', 'Rapport complet effectué au sein d’une banque commerciale, avec cas pratique d’analyse de dossier.', '<p>Un exemple concret de rapport de stage en établissement bancaire présentant l’organisation de la direction des engagements, l’analyse financière d’une PME et des recommandations opérationnelles.</p>', 'rapports', 'Banque & Microfinance', 'Rapport de stage', 10000, 0, false, '', '', '[]'::jsonb, '["Étude de cas réelle anonymisée","Grille d’analyse des ratios bancaires","Diaporama de soutenance offert"]'::jsonb, 'Idéal pour les étudiants en Licence 3 Banque, Finance ou Comptabilité.', '["PDF","Word","PowerPoint"]'::jsonb, 'PDF + Word + PowerPoint', 'Sébastien Houngbédji', 42, 'Licence', '', 'Français', 4.7, 15, 214, 'fa-briefcase', 'cyan', '["rapport de stage","banque","crédit","licence"]'::jsonb, false, 'publié', 1796225150781, 1797002750784, false),
  ('prod-005', 'Pack Juridique Entreprise : 8 Contrats OHADA (Travail, Prestation, Bail, NDA)', 'Modèles conformes au droit OHADA révisé, rédigés par des juristes d’affaires.', '<p>Sécurisez vos relations commerciales et sociales avec ce pack de 8 contrats essentiels : CDI, CDD, contrat de prestation de services, accord de confidentialité (NDA), bail commercial et convention de partenariat.</p>', 'juridique', 'Droit des affaires OHADA', 'Contrat', 15000, 12000, false, '', '', '[]'::jsonb, '["Clauses actualisées OHADA","Zones à compléter clairement balisées","Note explicative pour chaque contrat"]'::jsonb, 'Modèles généraux à adapter selon votre situation spécifique.', '["Word","PDF"]'::jsonb, 'Word + PDF', 'Maître Nadège Tossou', 38, 'Professionnel', '', 'Français', 4.9, 22, 196, 'fa-file-contract', 'rose', '["contrat","OHADA","juridique","entreprise"]'::jsonb, true, 'publié', 1796311550781, 1797002750784, false),
  ('prod-006', 'Guide Gratuit : Méthodologie complète du Mémoire et de la Soutenance', 'E-book pratique gratuit : problématique, revue de littérature, normes APA et oral de soutenance.', '<p>Téléchargez gratuitement notre guide méthodologique de 22 pages pour éviter les pièges classiques lors de la rédaction de votre mémoire de Licence ou Master.</p>', 'memoires', 'Méthodologie', 'Mémoire', 0, 0, true, '', '', '[]'::jsonb, '["100 % gratuit et téléchargeable immédiatement","Checklist anti-plagiat incluse","Exemples de plans et de problématiques"]'::jsonb, 'Offert par l’équipe pédagogique WEMANTCHE REDACTION.', '["PDF"]'::jsonb, 'PDF', 'Équipe WEMANTCHE REDACTION', 22, 'Tous niveaux', '', 'Français', 5, 41, 890, 'fa-book-open', 'emerald', '["gratuit","méthodologie","mémoire","soutenance"]'::jsonb, false, 'publié', 1796397950781, 1797002750784, false),
  ('prod-007', 'Pitch Deck Investisseurs — Modèle PowerPoint 20 Slides (Startup & PME)', 'Présentation professionnelle structurée pour levée de fonds et concours d’entrepreneuriat.', '<p>Un deck de 20 diapositives entièrement animées et modifiables : problème, solution, taille du marché, modèle économique, traction, équipe et besoin financier.</p>', 'presentations', 'Levée de fonds', 'Présentation', 9000, 0, false, '', '', '[]'::jsonb, '["Ratio 16:9 haute définition","Graphiques liés à Excel","Guide de storytelling slide par slide"]'::jsonb, '', '["PowerPoint","PDF"]'::jsonb, 'PowerPoint + PDF', 'Studio WEMANTCHE REDACTION', 20, 'Professionnel', '', 'Français', 4.8, 14, 175, 'fa-display', 'violet', '["pitch deck","powerpoint","startup","présentation"]'::jsonb, false, 'publié', 1796484350781, 1797002750784, false),
  ('prod-008', 'Exposé Terminale : Les enjeux géopolitiques et économiques de la transition énergétique', 'Exposé structuré avec introduction, problématique, cartes mentales et conclusion pour le lycée.', '<p>Un exposé clair, documenté et prêt à être présenté en classe de Terminale ou Première, avec fiches synthétiques pour l’oral.</p>', 'scolaire-exposes', 'Histoire-Géographie', 'Exposé', 3500, 0, false, '', '', '[]'::jsonb, '["Adapté au programme de Terminale","Lexique des notions clés inclus","Version PDF imprimable + Word modifiable"]'::jsonb, '', '["PDF","Word"]'::jsonb, 'PDF + Word', 'Prof. Alain Dossou', 14, 'Scolaire', 'Terminale', 'Français', 4.6, 9, 128, 'fa-school', 'amber', '["exposé","terminale","lycée","transition énergétique"]'::jsonb, false, 'publié', 1796570750781, 1797002750784, false),
  ('prod-009', 'Modèle Gratuit de Facture & Devis Automatisé Excel (TVA 18 % + Suivi Clients)', 'Classeur Excel gratuit avec calcul automatique de TVA, remise et conversion en PDF.', '<p>Générez vos devis et factures professionnels en 2 minutes avec ce modèle Excel gratuit prêt à personnaliser avec votre logo et vos coordonnées.</p>', 'factures-devis', 'Facturation', 'Facture', 0, 0, true, '', '', '[]'::jsonb, '["Calculs automatiques HT, TVA et TTC","Onglet registre des factures inclus","Prêt pour impression A4"]'::jsonb, '', '["Excel","PDF"]'::jsonb, 'Excel + PDF', 'Équipe WEMANTCHE REDACTION', 4, 'Professionnel', '', 'Français', 4.9, 33, 520, 'fa-file-invoice-dollar', 'emerald', '["gratuit","facture","devis","excel"]'::jsonb, false, 'publié', 1796657150781, 1797002750784, false),
  ('prod-010', 'Projet Tutoré Informatique : Conception d’une plateforme de télémédecine (UML & Architecture)', 'Dossier complet d’analyse et conception : diagrammes UML, MCD/MLD, maquettes et sécurité RGPD.', '<p>Dossier technique complet pour étudiants en Génie Logiciel ou Systèmes d’Information. Couvre le cahier des charges, l’expression des besoins, les diagrammes UML complets et le plan de tests.</p>', 'informatique', 'Génie logiciel', 'Projet', 14000, 11500, false, '', '', '[]'::jsonb, '["12 diagrammes UML haute résolution","Script SQL de base de données inclus","Architecture API REST détaillée"]'::jsonb, '', '["PDF","Word","ZIP"]'::jsonb, 'PDF + Word + ZIP', 'Ing. Brice Agossou', 62, 'Licence', '', 'Français', 4.8, 11, 164, 'fa-laptop-code', 'cyan', '["informatique","UML","projet","télémédecine"]'::jsonb, false, 'publié', 1796743550781, 1797002750784, false)
ON CONFLICT ("id") DO NOTHING;
INSERT INTO "categories" ("id", "name", "slug", "group", "icon", "description", "color", "active", "created_at", "updated_at", "deleted") VALUES
  ('cat-memoires', 'Mémoires', 'memoires', 'Académique', 'fa-graduation-cap', 'Licence, Master & Doctorat — plans structurés et bibliographie', 'indigo', true, 1797002750785, 1797002750785, false),
  ('cat-rapports', 'Rapports de stage', 'rapports', 'Académique', 'fa-briefcase', 'Entreprise, banque, santé, ingénierie et comptabilité', 'cyan', true, 1797002750785, 1797002750785, false),
  ('cat-exposes', 'Exposés universitaires', 'exposes', 'Académique', 'fa-chalkboard-user', 'Synthèses claires et argumentées prêtes à soutenir', 'violet', true, 1797002750785, 1797002750785, false),
  ('cat-theses', 'Thèses & Projets de recherche', 'theses', 'Académique', 'fa-book-open', 'Protocoles de recherche, revues de littérature et thèses', 'indigo', true, 1797002750785, 1797002750785, false),
  ('cat-droit-acad', 'Droit & Sciences politiques', 'droit-academique', 'Académique', 'fa-scale-balanced', 'Commentaires d’arrêt, dissertations juridiques et mémoires', 'rose', true, 1797002750785, 1797002750785, false),
  ('cat-eco-gestion', 'Économie & Gestion', 'economie-gestion', 'Académique', 'fa-chart-line', 'Études macroéconomiques, finance d’entreprise et audit', 'emerald', true, 1797002750785, 1797002750785, false),
  ('cat-marketing-acad', 'Marketing & Communication', 'marketing-academique', 'Académique', 'fa-bullhorn', 'Stratégies digitales, comportement du consommateur', 'amber', true, 1797002750785, 1797002750785, false),
  ('cat-informatique', 'Informatique & Data', 'informatique', 'Académique', 'fa-laptop-code', 'Génie logiciel, IA, cybersécurité et architecture SI', 'cyan', true, 1797002750785, 1797002750785, false),
  ('cat-sante', 'Médecine & Santé publique', 'sante', 'Académique', 'fa-stethoscope', 'Mémoires en soins infirmiers, épidémiologie et pharmacie', 'rose', true, 1797002750785, 1797002750785, false),
  ('cat-agronomie', 'Agronomie & Environnement', 'agronomie', 'Académique', 'fa-seedling', 'Développement durable, filières agricoles et climat', 'emerald', true, 1797002750785, 1797002750785, false),
  ('cat-genie-civil', 'Génie civil & BTP', 'genie-civil', 'Académique', 'fa-helmet-safety', 'Calculs de structures, études géotechniques et chantiers', 'amber', true, 1797002750785, 1797002750785, false),
  ('cat-lettres', 'Lettres & Sciences humaines', 'lettres-humaines', 'Académique', 'fa-feather', 'Sociologie, psychologie, histoire et littérature', 'violet', true, 1797002750785, 1797002750785, false),
  ('cat-education', 'Sciences de l’éducation', 'education', 'Académique', 'fa-user-graduate', 'Pédagogie, didactique et politiques éducatives', 'indigo', true, 1797002750785, 1797002750785, false),
  ('cat-logistique', 'Transport & Logistique', 'logistique', 'Académique', 'fa-truck-fast', 'Supply chain, transit portuaire et gestion des stocks', 'cyan', true, 1797002750785, 1797002750785, false),
  ('cat-rh-acad', 'Ressources humaines', 'rh-academique', 'Académique', 'fa-users', 'GPEC, motivation au travail et climat social', 'violet', true, 1797002750785, 1797002750785, false),
  ('cat-projets-tutores', 'Projets tutorés', 'projets', 'Académique', 'fa-diagram-project', 'Dossiers de fin de cycle, cahiers des charges et soutenances', 'indigo', true, 1797002750785, 1797002750785, false),
  ('cat-business', 'Business plans', 'business', 'Professionnel', 'fa-rocket', 'Modèles financiers, prévisionnels et dossiers bancaires', 'emerald', true, 1797002750785, 1797002750785, false),
  ('cat-cv', 'CV & Lettres', 'cv', 'Professionnel', 'fa-id-card', 'Modèles modernes optimisés ATS et lettres percutantes', 'amber', true, 1797002750785, 1797002750785, false),
  ('cat-juridique', 'Contrats & Attestations', 'juridique', 'Professionnel', 'fa-file-contract', 'Contrats de travail, prestation, bail et attestations', 'rose', true, 1797002750785, 1797002750785, false),
  ('cat-presentations', 'Présentations PowerPoint', 'presentations', 'Professionnel', 'fa-display', 'Pitch decks, soutenances et comités de direction', 'violet', true, 1797002750785, 1797002750785, false),
  ('cat-factures-devis', 'Factures & Devis', 'factures-devis', 'Professionnel', 'fa-file-invoice-dollar', 'Modèles Excel/Word automatisés avec TVA et mentions', 'emerald', true, 1797002750785, 1797002750785, false),
  ('cat-etude-marche', 'Études de marché', 'etude-marche', 'Professionnel', 'fa-magnifying-glass-chart', 'Analyses sectorielles, benchmark et segmentation', 'cyan', true, 1797002750785, 1797002750785, false),
  ('cat-appels-offres', 'Appels d’offres & DAO', 'appels-offres', 'Professionnel', 'fa-folder-open', 'Mémoires techniques, offres financières et soumissions', 'indigo', true, 1797002750785, 1797002750785, false),
  ('cat-statuts', 'Création d’entreprise', 'creation-entreprise', 'Professionnel', 'fa-building', 'Statuts SARL/SAS, pactes d’associés et PV d’AG', 'violet', true, 1797002750785, 1797002750785, false),
  ('cat-compta', 'Comptabilité & Tableaux Excel', 'comptabilite-excel', 'Professionnel', 'fa-table', 'Suivi de trésorerie, paie, amortissements SYSCOHADA', 'emerald', true, 1797002750785, 1797002750785, false),
  ('cat-ong', 'Projets ONG & Subventions', 'projets-ong', 'Professionnel', 'fa-hand-holding-heart', 'Notes conceptuelles, cadres logiques et demandes de dons', 'cyan', true, 1797002750785, 1797002750785, false),
  ('cat-manuel-proc', 'Manuels de procédures', 'manuels-procedures', 'Professionnel', 'fa-list-check', 'Gouvernance interne, audit qualité et fiches de poste', 'indigo', true, 1797002750785, 1797002750785, false),
  ('cat-comm-corp', 'Dossiers de presse & Comm', 'communication-pro', 'Professionnel', 'fa-newspaper', 'Communiqués, dossiers de sponsoring et plans média', 'amber', true, 1797002750785, 1797002750785, false),
  ('cat-immo', 'Immobilier & Gestion locative', 'immobilier', 'Professionnel', 'fa-house-chimney', 'Baux d’habitation, états des lieux et mandats', 'rose', true, 1797002750785, 1797002750785, false),
  ('cat-import-export', 'Import-Export & Douane', 'import-export', 'Professionnel', 'fa-ship', 'Factures proforma, connaissements et incoterms', 'cyan', true, 1797002750785, 1797002750785, false),
  ('cat-freelance', 'Kit Freelance & Consultant', 'freelance', 'Professionnel', 'fa-laptop', 'Propositions commerciales, CGV et bons de commande', 'violet', true, 1797002750785, 1797002750785, false),
  ('cat-certifs', 'Courriers administratifs', 'courriers-admin', 'Professionnel', 'fa-envelope-open-text', 'Demandes officielles, réclamations et mises en demeure', 'amber', true, 1797002750785, 1797002750785, false),
  ('cat-scol-exposes', 'Exposés Collège & Lycée', 'scolaire-exposes', 'Scolaire', 'fa-school', 'De la 6ème à la Terminale — clairs et illustrés', 'amber', true, 1797002750785, 1797002750785, false),
  ('cat-scol-dissert', 'Dissertations & Commentaires', 'scolaire-dissertations', 'Scolaire', 'fa-pen-nib', 'Français, Philosophie, Histoire-Géo (BEPC & BAC)', 'indigo', true, 1797002750785, 1797002750785, false),
  ('cat-scol-sciences', 'Fiches Maths & Physique', 'scolaire-sciences', 'Scolaire', 'fa-square-root-variable', 'Résumés de cours, formules et exercices corrigés', 'cyan', true, 1797002750785, 1797002750785, false),
  ('cat-scol-svt', 'Fiches SVT & Écologie', 'scolaire-svt', 'Scolaire', 'fa-dna', 'Schémas commentés et synthèses de programmes', 'emerald', true, 1797002750785, 1797002750785, false),
  ('cat-scol-langues', 'Fiches Anglais & Espagnol', 'scolaire-langues', 'Scolaire', 'fa-language', 'Vocabulaire thématique, grammaire et essais guidés', 'violet', true, 1797002750785, 1797002750785, false),
  ('cat-scol-annales', 'Préparation BEPC & BAC', 'scolaire-examens', 'Scolaire', 'fa-award', 'Sujets types corrigés et méthodologie d’examen', 'rose', true, 1797002750785, 1797002750785, false)
ON CONFLICT ("id") DO NOTHING;
INSERT INTO "doc_types" ("id", "name", "icon", "fixed_price", "page_threshold", "extra_page_fee", "min_pages", "max_pages", "sort_order", "active", "created_at", "updated_at", "deleted") VALUES
  ('dt-expose', 'Exposé', 'fa-chalkboard-user', 10000, 15, 500, 1, 30, 1, true, 1797002750785, 1797002750785, false),
  ('dt-mini-memoire', 'Mini mémoire', 'fa-book', 45000, 35, 1000, 15, 60, 2, true, 1797002750785, 1797002750785, false),
  ('dt-memoire', 'Mémoire', 'fa-graduation-cap', 80000, 70, 1200, 30, 200, 3, true, 1797002750785, 1797002750785, false),
  ('dt-these', 'Thèse / Doctorat', 'fa-scroll', 250000, 180, 1500, 80, 400, 4, true, 1797002750785, 1797002750785, false),
  ('dt-rapport', 'Rapport de stage', 'fa-briefcase', 35000, 30, 800, 10, 80, 5, true, 1797002750785, 1797002750785, false),
  ('dt-bp', 'Business plan', 'fa-rocket', 65000, 35, 1000, 10, 100, 6, true, 1797002750785, 1797002750785, false),
  ('dt-cv', 'CV professionnel', 'fa-id-card', 5000, 0, 0, 1, 4, 7, true, 1797002750785, 1797002750785, false),
  ('dt-lm', 'Lettre de motivation', 'fa-envelope-open-text', 4000, 0, 0, 1, 2, 8, true, 1797002750785, 1797002750785, false),
  ('dt-contrat', 'Contrat juridique', 'fa-file-contract', 25000, 10, 1000, 2, 30, 9, true, 1797002750785, 1797002750785, false),
  ('dt-ppt', 'Présentation PowerPoint', 'fa-display', 18000, 20, 750, 5, 60, 10, true, 1797002750785, 1797002750785, false),
  ('dt-etude', 'Étude de marché', 'fa-magnifying-glass-chart', 55000, 30, 1000, 10, 90, 11, true, 1797002750785, 1797002750785, false),
  ('dt-projet', 'Projet tutoré', 'fa-diagram-project', 40000, 35, 800, 15, 80, 12, true, 1797002750785, 1797002750785, false),
  ('dt-devis', 'Devis / Facture / Attestation', 'fa-file-invoice', 7500, 0, 0, 1, 10, 13, true, 1797002750785, 1797002750785, false),
  ('dt-autre', 'Autre document', 'fa-file-circle-question', 20000, 20, 700, 1, 150, 14, true, 1797002750785, 1797002750785, false)
ON CONFLICT ("id") DO NOTHING;
INSERT INTO "deadlines" ("id", "label", "icon", "fee_percent", "fee_fixed", "sort_order", "active", "created_at", "updated_at", "deleted") VALUES
  ('dl-6h', '6 heures', 'fa-bolt', 100, 0, 1, true, 1797002750786, 1797002750786, false),
  ('dl-12h', '12 heures', 'fa-bolt', 80, 0, 2, true, 1797002750786, 1797002750786, false),
  ('dl-24h', '24 heures', 'fa-gauge-high', 60, 0, 3, true, 1797002750786, 1797002750786, false),
  ('dl-48h', '48 heures', 'fa-gauge-high', 40, 0, 4, true, 1797002750786, 1797002750786, false),
  ('dl-72h', '72 heures', 'fa-clock', 30, 0, 5, true, 1797002750786, 1797002750786, false),
  ('dl-5j', '5 jours', 'fa-clock', 20, 0, 6, true, 1797002750786, 1797002750786, false),
  ('dl-7j', '7 jours', 'fa-regular fa-clock', 10, 0, 7, true, 1797002750786, 1797002750786, false),
  ('dl-10j', '10 jours', 'fa-regular fa-calendar', 0, 0, 8, true, 1797002750786, 1797002750786, false),
  ('dl-15j', '15 jours', 'fa-regular fa-calendar-check', 0, 0, 9, true, 1797002750786, 1797002750786, false)
ON CONFLICT ("id") DO NOTHING;
INSERT INTO "orders" ("id", "order_number", "customer_name", "customer_email", "items", "subtotal", "discount", "tax", "total", "coupon_code", "payment_method", "status", "created_at", "updated_at", "deleted") VALUES
  ('ord-001', 'WM-2026-4812', 'Koffi Mensah', 'koffi.mensah@exemple.com', '["{\"id\":\"prod-002\",\"title\":\"Business Plan Agro-Industrie : Transformation de mangues et ananas bio\",\"price\":25000,\"qty\":1}"]'::jsonb, 25000, 0, 4500, 29500, '', 'Mobile Money', 'payée', 1796743550781, 1797002750786, false),
  ('ord-002', 'WM-2026-4905', 'Amina Diallo', 'amina.diallo@exemple.com', '["{\"id\":\"prod-001\",\"title\":\"Mémoire Master : Impact du e-commerce sur la croissance des PME\",\"price\":14000,\"qty\":1}"]'::jsonb, 14000, 1400, 2268, 14868, 'WELCOME10', 'Fedapay', 'payée', 1796916350781, 1797002750786, false)
ON CONFLICT ("id") DO NOTHING;
INSERT INTO "custom_orders" ("id", "order_number", "customer_name", "customer_email", "phone", "doc_type", "subject", "level", "language", "pages", "deadline", "format", "options", "instructions", "estimated_price", "status", "assigned_to", "max_downloads", "created_at", "updated_at", "deleted") VALUES
  ('cust-001', 'WM-SM-2026-2041', 'Amina Diallo', 'amina.diallo@exemple.com', '+221 77 456 78 90', 'Mémoire', 'L’inclusion financière par le mobile money dans l’espace UEMOA', 'Master', 'Français', 75, '10 jours', 'PDF + Word', '["Rapport anti-plagiat"]'::jsonb, 'Normes APA 7e édition, étude empirique sur les données BCEAO.', 91000, 'en rédaction', 'Dr. Arnaud Gbédo', 0, 1796829950781, 1797002750786, false)
ON CONFLICT ("id") DO NOTHING;
INSERT INTO "product_files" ("id", "product_id", "title", "description", "file_name", "file_ext", "file_size", "file_data", "cover_image", "sort_order", "created_at", "updated_at", "deleted") VALUES
  ('pf-001', 'prod-001', 'Mémoire complet (version Word éditable)', 'Texte intégral, tableaux et bibliographie APA', 'Memoire_Ecommerce_PME.docx', 'docx', 842000, '', '', 1, 1797002750786, 1797002750786, false),
  ('pf-002', 'prod-001', 'Mémoire prêt à imprimer (PDF)', 'Mise en page verrouillée avec sommaire cliquable', 'Memoire_Ecommerce_PME.pdf', 'pdf', 1450000, '', '', 2, 1797002750786, 1797002750786, false),
  ('pf-003', 'prod-002', 'Dossier rédactionnel Business Plan', 'Étude de marché, stratégie et plan opérationnel', 'Business_Plan_Agro.docx', 'docx', 620000, '', '', 1, 1797002750786, 1797002750786, false),
  ('pf-004', 'prod-002', 'Modèle financier automatisé 5 ans', 'Bilan, compte de résultat, BFR et trésorerie', 'Previsionnel_5ans.xlsx', 'xlsx', 310000, '', '', 2, 1797002750786, 1797002750786, false)
ON CONFLICT ("id") DO NOTHING;
INSERT INTO "reviews" ("id", "product_id", "author", "rating", "comment", "approved", "created_at", "updated_at", "deleted") VALUES
  ('rev-001', 'prod-001', 'Clarisse A.', 5, 'Plan extrêmement rigoureux et bibliographie impeccable. Cela m’a énormément aidée à structurer mon propre mémoire de Master.', true, 1796484350781, 1797002750786, false),
  ('rev-002', 'prod-001', 'Jean-Marc K.', 5, 'La partie méthodologie et analyse des données est très claire. Téléchargement immédiat après paiement.', true, 1796657150781, 1797002750786, false),
  ('rev-003', 'prod-002', 'Fadila B.', 5, 'Le fichier Excel financier nous a permis de présenter un dossier solide à notre banque en moins d’une semaine.', true, 1796743550781, 1797002750786, false),
  ('rev-004', 'prod-003', 'Rodrigue T.', 5, 'Des CV vraiment modernes et faciles à modifier sous Word. J’ai décroché deux entretiens dès la première semaine.', true, 1796829950781, 1797002750786, false)
ON CONFLICT ("id") DO NOTHING;
INSERT INTO "testimonials" ("id", "name", "role", "message", "rating", "photo", "date_ts", "sort_order", "visible", "created_at", "updated_at", "deleted") VALUES
  ('tem-001', 'Amina Diallo', 'Étudiante en Master Finance, Dakar', 'Grâce à l’accompagnement sur mesure de WEMANTCHE REDACTION, j’ai structuré mon mémoire et obtenu la mention Très Bien devant le jury.', 5, '', 1795274750781, 1, true, 1797002750786, 1797002750786, false),
  ('tem-002', 'Koffi Mensah', 'Fondateur de GreenFoods SARL, Cotonou', 'Le modèle de business plan et le prévisionnel financier Excel nous ont fait gagner des semaines pour notre dossier bancaire.', 5, '', 1795706750781, 2, true, 1797002750786, 1797002750786, false),
  ('tem-003', 'Nadine Sossou', 'Chargée RH, Lomé', 'Les modèles de contrats OHADA sont clairs, complets et immédiatement exploitables. Service client très réactif.', 4.5, '', 1796138750781, 3, true, 1797002750786, 1797002750786, false),
  ('tem-004', 'Moussa Traoré', 'Étudiant en Licence Informatique, Abidjan', 'La commande sur mesure a été livrée avant la date prévue, avec zéro plagiat et un support disponible pour les retouches.', 5, '', 1796570750781, 4, true, 1797002750786, 1797002750786, false)
ON CONFLICT ("id") DO NOTHING;
INSERT INTO "blog_posts" ("id", "title", "slug", "excerpt", "content", "category", "tags", "author", "icon", "color", "image_url", "gallery", "seo_title", "seo_description", "published", "is_draft", "created_at", "updated_at", "deleted") VALUES
  ('blog-001', 'Comment rédiger un mémoire de Licence ou Master sans stress en 6 étapes', 'comment-rediger-memoire-licence-master', 'De la formulation de la problématique à la soutenance : la méthode complète pour réussir votre mémoire académique.', '<p>Rédiger un mémoire est souvent perçu comme une épreuve redoutable. Pourtant, avec une méthode rigoureuse et un rétroplanning réaliste, vous pouvez avancer sereinement.</p><h3>1. Choisir un sujet précis et faisable</h3><p>Évitez les sujets trop vastes. Délimitez clairement votre champ géographique, temporel et sectoriel dès le départ.</p><h3>2. Formuler une problématique claire</h3><p>Votre problématique est le fil conducteur de tout le document : chaque chapitre doit apporter un élément de réponse concret.</p><h3>3. Construire la revue de littérature</h3><p>Appuyez-vous sur des sources académiques fiables et citez vos références de manière homogène (normes APA ou ISO).</p><h3>4. Soigner l’analyse et la mise en forme</h3><p>Un document aéré, doté de graphiques lisibles et d’un sommaire automatique inspire immédiatement confiance au jury.</p>', 'Méthodologie', '["mémoire","méthodologie","soutenance","APA"]'::jsonb, 'Équipe WEMANTCHE REDACTION', 'fa-graduation-cap', 'indigo', '', '[]'::jsonb, 'Rédiger un mémoire en 6 étapes — Guide WEMANTCHE REDACTION', 'Méthode complète pour réussir votre mémoire de Licence ou Master.', true, false, 1795447550781, 1797002750786, false),
  ('blog-002', 'Les 7 éléments indispensables d’un Business Plan convaincant pour les banques', 'reussir-business-plan-investisseurs', 'Ce que les banquiers et investisseurs regardent en priorité avant de financer votre projet entrepreneurial.', '<p>Un bon business plan ne se limite pas à de belles idées : il démontre la viabilité commerciale, opérationnelle et financière de votre entreprise.</p><h3>L’Executive Summary</h3><p>En deux pages maximum, présentez le besoin client, votre solution, l’équipe et le montant recherché.</p><h3>Les prévisions financières réalistes</h3><p>Chiffrez vos hypothèses de ventes, votre besoin en fonds de roulement (BFR) et votre point mort sur 3 à 5 ans.</p>', 'Entrepreneuriat', '["business plan","financement","PME","banque"]'::jsonb, 'Cabinet Émeraude Conseil', 'fa-rocket', 'emerald', '', '[]'::jsonb, 'Réussir son business plan — WEMANTCHE REDACTION', 'Les 7 éléments clés d’un business plan bancable.', true, false, 1796052350781, 1797002750786, false),
  ('blog-003', 'Optimiser son CV pour passer les logiciels de recrutement (ATS)', 'optimiser-cv-lettre-motivation', 'Pourquoi des candidatures qualifiées sont rejetées automatiquement et comment structurer un CV efficace.', '<p>De plus en plus d’entreprises utilisent des logiciels de tri automatique (ATS). Voici comment optimiser la lisibilité et les mots-clés de votre CV.</p><h3>Misez sur une structure claire</h3><p>Utilisez des rubriques standards : Expériences professionnelles, Formation, Compétences, Langues.</p><h3>Quantifiez vos réalisations</h3><p>Remplacez les descriptions vagues par des résultats mesurables (+25 % de chiffre d’affaires, gestion d’une équipe de 8 personnes…).</p>', 'Carrière', '["CV","recrutement","emploi","ATS"]'::jsonb, 'Équipe RH WEMANTCHE REDACTION', 'fa-id-card', 'amber', '', '[]'::jsonb, 'Optimiser son CV pour les ATS — WEMANTCHE REDACTION', 'Conseils pratiques pour un CV moderne et percutant.', true, false, 1796484350781, 1797002750786, false),
  ('blog-004', 'Réussir son rapport de stage et sa soutenance orale', 'reussir-rapport-stage-soutenance', 'Comment transformer votre expérience en entreprise en un rapport structuré et une présentation orale fluide.', '<p>Le rapport de stage n’est pas un simple journal de bord : il doit montrer votre prise de recul et les compétences acquises.</p><h3>Relier théorie et pratique</h3><p>Montrez comment vos cours ont éclairé les missions réalisées et formulez des recommandations concrètes pour l’entreprise d’accueil.</p>', 'Conseils', '["rapport de stage","soutenance","étudiant"]'::jsonb, 'Équipe WEMANTCHE REDACTION', 'fa-briefcase', 'cyan', '', '[]'::jsonb, 'Réussir son rapport de stage — WEMANTCHE REDACTION', 'Structure et conseils pour un rapport de stage réussi.', true, false, 1796829950781, 1797002750786, false)
ON CONFLICT ("id") DO NOTHING;
INSERT INTO "messages" ("id", "name", "email", "subject", "message", "status", "created_at", "updated_at", "deleted") VALUES
  ('msg-001', 'Koffi Mensah', 'koffi.mensah@exemple.com', 'Question sur le prévisionnel financier', 'Bonjour, est-il possible d’adapter la durée d’amortissement dans le fichier Excel du business plan ?', 'lu', 1796829950781, 1797002750786, false)
ON CONFLICT ("id") DO NOTHING;
INSERT INTO "message_replies" ("id", "message_id", "sender", "sender_name", "body", "created_ts", "created_at", "updated_at", "deleted") VALUES
  ('rep-001', 'msg-001', 'admin', 'Équipe WEMANTCHE REDACTION', 'Bonjour Koffi, oui tout à fait ! L’onglet « Hypothèses » vous permet de modifier directement les durées d’amortissement.', 1796916350781, 1797002750786, 1797002750786, false)
ON CONFLICT ("id") DO NOTHING;
INSERT INTO "users" ("id", "name", "first_name", "email", "phone", "photo", "country", "city", "password_hash", "role", "status", "reset_code", "must_reset", "last_login_ts", "downloads_count", "created_at", "updated_at", "deleted") VALUES
  ('usr-admin-001', 'Administrateur WEMANTCHE REDACTION', '', 'admin@wemantche.com', '+229 01 97 00 00 00', '', 'Bénin', 'Cotonou', '', 'super_admin', 'actif', '', false, 1796995550781, 0, 1794410750781, 1797002750786, false),
  ('usr-admin-002', 'Admin WEMANTCHE', '', 'adminwema.wemantche.com', '', '', 'Bénin', 'Cotonou', '747dfb1cd27b4d2423bf6484f965337a39bde62f37bf52bb581f87d7f49548aa', 'super_admin', 'actif', '', false, 0, 0, 1797002750786, 1797002750786, false),
  ('usr-cli-001', 'Mensah', 'Koffi', 'koffi.mensah@exemple.com', '+229 97 11 22 33', '', 'Bénin', 'Cotonou', 'dff10576d9541100fa4fdf3c8b546cbd68d1ab9619bd6416e9e6565ae44209f6', 'client', 'actif', '', false, 1796916350781, 2, 1795965950781, 1797002750786, false),
  ('usr-cli-002', 'Diallo', 'Amina', 'amina.diallo@exemple.com', '+221 77 456 78 90', '', 'Sénégal', 'Dakar', 'dff10576d9541100fa4fdf3c8b546cbd68d1ab9619bd6416e9e6565ae44209f6', 'client', 'actif', '', false, 1796743550781, 1, 1796657150781, 1797002750786, false)
ON CONFLICT ("id") DO NOTHING;
INSERT INTO "notifications" ("id", "user_email", "title", "message", "link", "read", "created_ts", "created_at", "updated_at", "deleted") VALUES
  ('notif-001', 'admin@wemantche.com', 'Nouvelle commande WM-2026-4905', 'Amina Diallo a passé une commande de 14 868 FCFA via Fedapay.', '/admin', false, 1796916350781, 1797002750786, 1797002750786, false)
ON CONFLICT ("id") DO NOTHING;
INSERT INTO "settings" ("id", "key", "value", "label", "created_at", "updated_at", "deleted") VALUES
  ('set-max-dl', 'max_downloads', '3', 'Nombre maximal de téléchargements par document livré', 1797002750786, 1797002750786, false)
ON CONFLICT ("id") DO NOTHING;
