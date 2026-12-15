import type {
  ConditionalPricingRule,
  DocTypeDetailField,
  QuestionnaireField,
  QuestionnaireSection
} from '../lib/customConfig';

export interface DocTypeDefaultTemplate {
  description: string;
  indicativeQuote: boolean;
  showSubjectField: boolean;
  subjectLabel: string;
  subjectPlaceholder: string;
  showPageCount: boolean;
  fileSuggestions: string[];
  levels: string[];
  languages: string[];
  formats: string[];
  details: DocTypeDetailField[];
  sections: QuestionnaireSection[];
  pricingRules: ConditionalPricingRule[];
}

const DEFAULT_LANGUAGES = ['Français', 'Anglais', 'Bilingue'];

const ACADEMIC_LEVELS = ['Scolaire', 'Licence', 'Master', 'Doctorat', 'Professionnel'];
const UNIV_LEVELS = ['Licence', 'Master', 'Doctorat', 'Professionnel'];
const ALL_FORMATS = [
  'PDF + Word',
  'PDF uniquement',
  'Word uniquement',
  'PDF + Word + PowerPoint',
  'PDF + Word + Excel'
];

// ============================================================================
// 4.11 BUSINESS PLAN — 16 SECTEURS + ÉTAPES A À J
// ============================================================================
const BP_SECTORS = [
  'Commerce et distribution',
  'Prestations de services',
  'Industrie et transformation',
  'Agriculture et élevage',
  'Restauration et hôtellerie',
  'Technologies et numérique',
  'BTP et immobilier',
  'Transport et logistique',
  'Beauté et bien-être',
  'Mode et artisanat',
  'Éducation et formation',
  'Santé et services de santé',
  'Tourisme et loisirs',
  'Énergie et environnement',
  'Communication et médias',
  'Autre activité'
];

function buildBusinessPlanSections(): QuestionnaireSection[] {
  return [
    {
      id: 'bp-secteur',
      title: 'A. Secteur(s) d’activité du projet',
      description: 'Sélectionnez un ou plusieurs secteurs. Les questions spécialisées s’afficheront automatiquement ci-dessous.',
      fields: [
        {
          id: 'secteurs_activite',
          label: 'Quel type d’activité souhaitez-vous développer ?',
          type: 'checkbox_group',
          choices: BP_SECTORS,
          required: true,
          helpText: 'Plusieurs secteurs peuvent être cochés si votre projet comporte plusieurs branches.'
        }
      ]
    },
    {
      id: 'bp-identite',
      title: 'B. Identification du projet entrepreneurial',
      fields: [
        { id: 'bp_nom_entreprise', label: 'Quel est le nom du projet ou de l’entreprise ?', type: 'text', placeholder: 'Nom commercial ou nom provisoire', required: true },
        { id: 'bp_statut_activite', label: 'Le projet est-il nouveau ou l’activité existe-t-elle déjà ?', type: 'radio', choices: ['Nouveau projet (création)', 'Activité déjà existante (développement / extension)', 'À déterminer'], required: true },
        { id: 'bp_implantation', label: 'Où sera implantée l’activité ?', type: 'text', placeholder: 'Ville, commune, quartier, pays…', required: true },
        { id: 'bp_forme_juridique', label: 'Quelle est la forme juridique envisagée ?', type: 'select', choices: ['Entreprise individuelle', 'SARL', 'SAS / SASU', 'SA', 'Société coopérative', 'Association / ONG', 'À déterminer'], allowUnknown: true },
        { id: 'bp_promoteur', label: 'Qui est le promoteur ?', type: 'text', placeholder: 'Nom, profil et expérience du porteur', required: true },
        { id: 'bp_nb_participants', label: 'Combien de personnes participent au projet ?', type: 'quantity', placeholder: 'Ex : 3 associés', allowUnknown: true },
        { id: 'bp_capital_initial', label: 'Quel est le montant du capital initial, si disponible ?', type: 'currency', placeholder: 'Ex : 2 500 000 FCFA', allowUnknown: true },
        { id: 'bp_date_lancement', label: 'Quelle est la date prévue de lancement ?', type: 'date', allowUnknown: true }
      ]
    },
    {
      id: 'bp-presentation',
      title: 'C. Présentation de l’activité',
      fields: [
        { id: 'bp_idee', label: 'Décrivez votre idée d’entreprise', type: 'textarea', placeholder: 'Activité principale, vision et fonctionnement global…', required: true },
        { id: 'bp_probleme', label: 'Quel problème souhaitez-vous résoudre ?', type: 'textarea', allowUnknown: true },
        { id: 'bp_offres', label: 'Quels produits ou services allez-vous proposer ?', type: 'textarea', required: true },
        { id: 'bp_proposition_valeur', label: 'Quelle est votre proposition de valeur ?', type: 'textarea', allowUnknown: true },
        { id: 'bp_differenciation', label: 'Qu’est-ce qui différencie votre entreprise de ses concurrents ?', type: 'textarea', allowUnknown: true },
        { id: 'bp_positionnement', label: 'Quel est votre positionnement sur le marché ?', type: 'select', choices: ['Entrée de gamme / Accessibilité', 'Milieu de gamme / Qualité-prix', 'Haut de gamme / Premium', 'Niche spécialisée', 'À déterminer'], allowUnknown: true },
        { id: 'bp_objectifs_commerciaux', label: 'Quels sont vos objectifs commerciaux ?', type: 'textarea', placeholder: 'Ex : Objectifs à 1 an, 3 ans, nombre de clients…', allowUnknown: true }
      ]
    },
    {
      id: 'bp-marche',
      title: 'D. Étude de marché',
      fields: [
        { id: 'bp_clients_cibles', label: 'Qui sont vos clients cibles ?', type: 'textarea', placeholder: 'Particuliers, entreprises, institutions, tranche d’âge…', required: true },
        { id: 'bp_zone_comm', label: 'Quelle est votre zone de commercialisation ?', type: 'text', placeholder: 'Locale, nationale, régionale, internationale…', allowUnknown: true },
        { id: 'bp_taille_marche', label: 'Quelle est la taille approximative de votre marché ?', type: 'text', allowUnknown: true },
        { id: 'bp_besoins_clients', label: 'Quels sont les besoins de votre clientèle ?', type: 'textarea', allowUnknown: true },
        { id: 'bp_concurrents', label: 'Qui sont vos principaux concurrents ?', type: 'textarea', allowUnknown: true },
        { id: 'bp_prix_marche', label: 'Quels sont les prix pratiqués sur le marché ?', type: 'text', allowUnknown: true },
        { id: 'bp_etude_realisee', label: 'Avez-vous déjà réalisé une étude de marché ?', type: 'radio', choices: ['Oui', 'Partiellement', 'Non', 'J\'ai besoin d\'accompagnement'] },
        { id: 'bp_donnees_stats', label: 'Disposez-vous de données statistiques ou d’enquêtes ?', type: 'radio', choices: ['Oui (je les joindrai à l\'étape 3)', 'Non', 'À rechercher par WEMANTCHE'] }
      ]
    },
    // --- E. Questions spécialisées par secteur ---
    {
      id: 'bp-sec-agri',
      title: 'E1. Questions spécialisées — Agriculture et élevage',
      showWhen: { fieldId: 'secteurs_activite', operator: 'includes_any', value: ['Agriculture et élevage'] },
      fields: [
        { id: 'bp_agri_type', label: 'Quelle activité agricole envisagez-vous ?', type: 'text', placeholder: 'Maraîchage, aviculture, pisciculture, agro-industrie…', allowUnknown: true },
        { id: 'bp_agri_espece', label: 'Quelle culture ou espèce souhaitez-vous exploiter ?', type: 'text', allowUnknown: true },
        { id: 'bp_agri_superficie', label: 'Quelle superficie sera exploitée ?', type: 'text', placeholder: 'Ex : 5 hectares, 1 000 m²…', allowUnknown: true },
        { id: 'bp_agri_terrain', label: 'Disposez-vous d’un terrain ?', type: 'radio', choices: ['Oui', 'En cours d\'acquisition', 'Location envisagée', 'Non'] },
        { id: 'bp_agri_site', label: 'Où se trouve le site ?', type: 'text', allowUnknown: true },
        { id: 'bp_agri_statut_terrain', label: 'Quel est le statut du terrain ?', type: 'select', choices: ['Titre foncier', 'Convention / Bail', 'Propriété familiale', 'À régulariser', 'À déterminer'], allowUnknown: true },
        { id: 'bp_agri_irrigation', label: 'Quel système d’irrigation envisagez-vous ?', type: 'text', placeholder: 'Goutte-à-goutte, forage, aspersion, pluvial…', allowUnknown: true },
        { id: 'bp_agri_equipements', label: 'Quels équipements seront nécessaires ?', type: 'textarea', allowUnknown: true },
        { id: 'bp_agri_capacite', label: 'Quelle capacité de production ciblez-vous ?', type: 'text', allowUnknown: true },
        { id: 'bp_agri_calendrier', label: 'Quel sera le calendrier de production ?', type: 'textarea', allowUnknown: true },
        { id: 'bp_agri_couts_intrants', label: 'Quels sont les coûts des intrants ?', type: 'text', allowUnknown: true },
        { id: 'bp_agri_debouches', label: 'Quels sont les débouchés commerciaux ?', type: 'textarea', allowUnknown: true },
        { id: 'bp_agri_acheteurs', label: 'Avez-vous identifié des acheteurs ?', type: 'radio', choices: ['Oui', 'En prospection', 'Non'] },
        { id: 'bp_agri_contraintes', label: 'Quelles sont les contraintes climatiques ou techniques à prendre en compte ?', type: 'textarea', allowUnknown: true }
      ]
    },
    {
      id: 'bp-sec-commerce',
      title: 'E2. Questions spécialisées — Commerce et distribution',
      showWhen: { fieldId: 'secteurs_activite', operator: 'includes_any', value: ['Commerce et distribution'] },
      fields: [
        { id: 'bp_com_produits', label: 'Quels produits souhaitez-vous commercialiser ?', type: 'textarea', allowUnknown: true },
        { id: 'bp_com_canal', label: 'Vente en gros, en détail ou en ligne ?', type: 'checkbox_group', choices: ['Vente en détail', 'Vente en gros / demi-gros', 'Vente en ligne (e-commerce)'] },
        { id: 'bp_com_lieu', label: 'Où sera situé le commerce ?', type: 'text', allowUnknown: true },
        { id: 'bp_com_local', label: 'Disposez-vous déjà d’un local ?', type: 'radio', choices: ['Oui', 'En recherche', 'Non (en ligne uniquement)'] },
        { id: 'bp_com_fournisseurs', label: 'Qui seront vos fournisseurs ?', type: 'textarea', allowUnknown: true },
        { id: 'bp_com_stock', label: 'Quel stock initial prévoyez-vous ?', type: 'text', allowUnknown: true },
        { id: 'bp_com_prix_moyen', label: 'Quel sera le prix moyen de vente ?', type: 'currency', allowUnknown: true },
        { id: 'bp_com_volume', label: 'Quel volume de ventes mensuel envisagez-vous ?', type: 'text', allowUnknown: true },
        { id: 'bp_com_livraison', label: 'Comment seront gérées les livraisons ?', type: 'text', allowUnknown: true },
        { id: 'bp_com_concurrents', label: 'Quels sont vos principaux concurrents ?', type: 'textarea', allowUnknown: true }
      ]
    },
    {
      id: 'bp-sec-industrie',
      title: 'E3. Questions spécialisées — Industrie et transformation',
      showWhen: { fieldId: 'secteurs_activite', operator: 'includes_any', value: ['Industrie et transformation'] },
      fields: [
        { id: 'bp_ind_produits', label: 'Quels produits souhaitez-vous fabriquer ?', type: 'textarea', allowUnknown: true },
        { id: 'bp_ind_matieres', label: 'Quelles matières premières seront utilisées ?', type: 'textarea', allowUnknown: true },
        { id: 'bp_ind_capacite', label: 'Quelle sera votre capacité de production ?', type: 'text', allowUnknown: true },
        { id: 'bp_ind_machines', label: 'Quels équipements et machines seront nécessaires ?', type: 'textarea', allowUnknown: true },
        { id: 'bp_ind_unite', label: 'Où sera implantée l’unité de production ?', type: 'text', allowUnknown: true },
        { id: 'bp_ind_processus', label: 'Quel sera le processus de fabrication ?', type: 'textarea', allowUnknown: true },
        { id: 'bp_ind_travailleurs', label: 'Combien de travailleurs seront nécessaires ?', type: 'quantity', allowUnknown: true },
        { id: 'bp_ind_normes', label: 'Quelles normes de qualité devront être respectées ?', type: 'text', allowUnknown: true },
        { id: 'bp_ind_couts', label: 'Quels seront les coûts de production ?', type: 'text', allowUnknown: true },
        { id: 'bp_ind_distribution', label: 'Quels seront vos circuits de distribution ?', type: 'textarea', allowUnknown: true }
      ]
    },
    {
      id: 'bp-sec-resto',
      title: 'E4. Questions spécialisées — Restauration et hôtellerie',
      showWhen: { fieldId: 'secteurs_activite', operator: 'includes_any', value: ['Restauration et hôtellerie'] },
      fields: [
        { id: 'bp_res_type', label: 'Quel type d’établissement souhaitez-vous créer ?', type: 'text', placeholder: 'Restaurant, fast-food, hôtel, auberge, traiteur…', allowUnknown: true },
        { id: 'bp_res_specialite', label: 'Quelle sera votre spécialité ?', type: 'text', allowUnknown: true },
        { id: 'bp_res_lieu', label: 'Où sera situé l’établissement ?', type: 'text', allowUnknown: true },
        { id: 'bp_res_local', label: 'Disposez-vous d’un local ?', type: 'radio', choices: ['Oui', 'En cours d\'acquisition / location', 'Non'] },
        { id: 'bp_res_capacite', label: 'Quelle sera sa capacité d’accueil ?', type: 'text', allowUnknown: true },
        { id: 'bp_res_places', label: 'Combien de places ou chambres seront disponibles ?', type: 'quantity', allowUnknown: true },
        { id: 'bp_res_livraison', label: 'Proposerez-vous la livraison ?', type: 'radio', choices: ['Oui', 'Non', 'À déterminer'] },
        { id: 'bp_res_equipements', label: 'Quels équipements seront nécessaires ?', type: 'textarea', allowUnknown: true },
        { id: 'bp_res_personnel', label: 'Combien de personnes seront recrutées ?', type: 'quantity', allowUnknown: true },
        { id: 'bp_res_ticket', label: 'Quel sera le prix moyen d’une prestation ou d’un repas ?', type: 'currency', allowUnknown: true },
        { id: 'bp_res_clients_jour', label: 'Combien de clients prévoyez-vous recevoir quotidiennement ?', type: 'quantity', allowUnknown: true },
        { id: 'bp_res_fournisseurs', label: 'Quels seront vos principaux fournisseurs ?', type: 'textarea', allowUnknown: true }
      ]
    },
    {
      id: 'bp-sec-tech',
      title: 'E5. Questions spécialisées — Technologies et numérique',
      showWhen: { fieldId: 'secteurs_activite', operator: 'includes_any', value: ['Technologies et numérique'] },
      fields: [
        { id: 'bp_tech_probleme', label: 'Quel problème votre solution numérique souhaite-t-elle résoudre ?', type: 'textarea', allowUnknown: true },
        { id: 'bp_tech_format', label: 'S’agit-il d’un site web, d’une application, d’un logiciel ou d’une plateforme ?', type: 'checkbox_group', choices: ['Site web', 'Application mobile', 'Logiciel SaaS', 'Plateforme multi-acteurs', 'Autre'] },
        { id: 'bp_tech_users', label: 'Qui sont les utilisateurs cibles ?', type: 'text', allowUnknown: true },
        { id: 'bp_tech_features', label: 'Quelles sont les fonctionnalités principales ?', type: 'textarea', allowUnknown: true },
        { id: 'bp_tech_prototype', label: 'Disposez-vous déjà d’un prototype ?', type: 'radio', choices: ['Oui (MVP / maquette)', 'En cours', 'Non'] },
        { id: 'bp_tech_modele', label: 'Quel est votre modèle économique ?', type: 'checkbox_group', choices: ['Abonnement', 'Licence', 'Commission', 'Publicité', 'Vente directe', 'À déterminer'] },
        { id: 'bp_tech_budget_dev', label: 'Quel budget de développement envisagez-vous ?', type: 'currency', allowUnknown: true },
        { id: 'bp_tech_hebergement', label: 'Quels seront les coûts d’hébergement et de maintenance ?', type: 'text', allowUnknown: true },
        { id: 'bp_tech_acquisition', label: 'Comment allez-vous acquérir vos utilisateurs ?', type: 'textarea', allowUnknown: true },
        { id: 'bp_tech_support', label: 'Quel sera votre dispositif de support technique ?', type: 'text', allowUnknown: true }
      ]
    },
    {
      id: 'bp-sec-btp',
      title: 'E6. Questions spécialisées — BTP et immobilier',
      showWhen: { fieldId: 'secteurs_activite', operator: 'includes_any', value: ['BTP et immobilier'] },
      fields: [
        { id: 'bp_btp_type', label: 'Quel type d’activité envisagez-vous ?', type: 'checkbox_group', choices: ['Construction', 'Rénovation', 'Promotion immobilière', 'Lotissement', 'Aménagement', 'Gestion locative / Agence'] },
        { id: 'bp_btp_lieu', label: 'Où sera situé le projet ?', type: 'text', allowUnknown: true },
        { id: 'bp_btp_terrain', label: 'Disposez-vous d’un terrain ?', type: 'radio', choices: ['Oui', 'En cours', 'Non'] },
        { id: 'bp_btp_superficie', label: 'Quelle est la superficie concernée ?', type: 'text', allowUnknown: true },
        { id: 'bp_btp_programme', label: 'Quel est le programme de construction ?', type: 'textarea', allowUnknown: true },
        { id: 'bp_btp_plans', label: 'Disposez-vous de plans architecturaux ?', type: 'radio', choices: ['Oui', 'Non', 'En cours'] },
        { id: 'bp_btp_materiaux', label: 'Quels équipements et matériaux seront nécessaires ?', type: 'textarea', allowUnknown: true },
        { id: 'bp_btp_cout', label: 'Quel est le coût prévisionnel des travaux ?', type: 'currency', allowUnknown: true },
        { id: 'bp_btp_duree', label: 'Quelle sera la durée de réalisation ?', type: 'text', allowUnknown: true },
        { id: 'bp_btp_clients', label: 'Qui seront les clients ou bénéficiaires ?', type: 'text', allowUnknown: true }
      ]
    },
    {
      id: 'bp-sec-transport',
      title: 'E7. Questions spécialisées — Transport et logistique',
      showWhen: { fieldId: 'secteurs_activite', operator: 'includes_any', value: ['Transport et logistique'] },
      fields: [
        { id: 'bp_tr_type', label: 'Quel type de transport envisagez-vous ?', type: 'radio', choices: ['Transport de personnes', 'Transport de marchandises', 'Mixte / Logistique & Messagerie'] },
        { id: 'bp_tr_zone', label: 'Quelle zone géographique sera desservie ?', type: 'text', allowUnknown: true },
        { id: 'bp_tr_vehicules', label: 'Quels véhicules seront nécessaires ?', type: 'text', allowUnknown: true },
        { id: 'bp_tr_nb_vehicules', label: 'Combien de véhicules prévoyez-vous ?', type: 'quantity', allowUnknown: true },
        { id: 'bp_tr_couts', label: 'Quels seront les coûts d’acquisition et d’entretien ?', type: 'text', allowUnknown: true },
        { id: 'bp_tr_capacite', label: 'Quelle sera la capacité de transport ?', type: 'text', allowUnknown: true },
        { id: 'bp_tr_tarifs', label: 'Quelle politique tarifaire envisagez-vous ?', type: 'text', allowUnknown: true },
        { id: 'bp_tr_clients', label: 'Quels seront les principaux clients ?', type: 'textarea', allowUnknown: true },
        { id: 'bp_tr_gestion', label: 'Comment sera organisée la gestion des opérations ?', type: 'textarea', allowUnknown: true }
      ]
    },
    {
      id: 'bp-sec-beaute',
      title: 'E8. Questions spécialisées — Beauté et bien-être',
      showWhen: { fieldId: 'secteurs_activite', operator: 'includes_any', value: ['Beauté et bien-être'] },
      fields: [
        { id: 'bp_beau_type', label: 'Quel type de structure souhaitez-vous créer ?', type: 'text', placeholder: 'Salon de coiffure, institut de beauté, spa, cosmétiques…', allowUnknown: true },
        { id: 'bp_beau_services', label: 'Quels services seront proposés ?', type: 'textarea', allowUnknown: true },
        { id: 'bp_beau_lieu', label: 'Où sera implantée l’activité ?', type: 'text', allowUnknown: true },
        { id: 'bp_beau_local', label: 'Disposez-vous d’un local ?', type: 'radio', choices: ['Oui', 'En recherche', 'Non / À domicile'] },
        { id: 'bp_beau_equipements', label: 'Quels équipements seront nécessaires ?', type: 'textarea', allowUnknown: true },
        { id: 'bp_beau_staff', label: 'Combien de professionnels seront recrutés ?', type: 'quantity', allowUnknown: true },
        { id: 'bp_beau_produits', label: 'Quels produits seront utilisés ?', type: 'text', allowUnknown: true },
        { id: 'bp_beau_tarifs', label: 'Quels seront les tarifs des prestations ?', type: 'text', allowUnknown: true },
        { id: 'bp_beau_cible', label: 'Quelle clientèle ciblez-vous ?', type: 'text', allowUnknown: true },
        { id: 'bp_beau_fidelisation', label: 'Comment comptez-vous fidéliser vos clients ?', type: 'textarea', allowUnknown: true }
      ]
    },
    {
      id: 'bp-sec-mode',
      title: 'E9. Questions spécialisées — Mode et artisanat',
      showWhen: { fieldId: 'secteurs_activite', operator: 'includes_any', value: ['Mode et artisanat'] },
      fields: [
        { id: 'bp_mode_produits', label: 'Quels produits souhaitez-vous fabriquer ou commercialiser ?', type: 'textarea', allowUnknown: true },
        { id: 'bp_mode_specialite', label: 'Quelle sera votre spécialité ?', type: 'text', allowUnknown: true },
        { id: 'bp_mode_production', label: 'Production artisanale ou industrielle ?', type: 'radio', choices: ['Artisanale', 'Semi-industrielle', 'Industrielle', 'À déterminer'] },
        { id: 'bp_mode_materiaux', label: 'Quels matériaux seront utilisés ?', type: 'text', allowUnknown: true },
        { id: 'bp_mode_capacite', label: 'Quelle capacité de production envisagez-vous ?', type: 'text', allowUnknown: true },
        { id: 'bp_mode_atelier', label: 'Où sera situé l’atelier ?', type: 'text', allowUnknown: true },
        { id: 'bp_mode_equipements', label: 'Quels équipements seront nécessaires ?', type: 'textarea', allowUnknown: true },
        { id: 'bp_mode_canaux', label: 'Quels seront vos canaux de vente ?', type: 'text', allowUnknown: true },
        { id: 'bp_mode_prix', label: 'Quel sera votre positionnement tarifaire ?', type: 'text', allowUnknown: true }
      ]
    },
    {
      id: 'bp-sec-education',
      title: 'E10. Questions spécialisées — Éducation et formation',
      showWhen: { fieldId: 'secteurs_activite', operator: 'includes_any', value: ['Éducation et formation'] },
      fields: [
        { id: 'bp_edu_type', label: 'Quel type d’établissement ou de service souhaitez-vous créer ?', type: 'text', allowUnknown: true },
        { id: 'bp_edu_niveaux', label: 'Quels niveaux ou formations seront proposés ?', type: 'textarea', allowUnknown: true },
        { id: 'bp_edu_apprenants', label: 'Qui seront les apprenants cibles ?', type: 'text', allowUnknown: true },
        { id: 'bp_edu_capacite', label: 'Quelle sera la capacité d’accueil ?', type: 'quantity', allowUnknown: true },
        { id: 'bp_edu_equipements', label: 'Quels équipements pédagogiques seront nécessaires ?', type: 'textarea', allowUnknown: true },
        { id: 'bp_edu_formateurs', label: 'Quel sera le nombre de formateurs ?', type: 'quantity', allowUnknown: true },
        { id: 'bp_edu_tarification', label: 'Quel sera le modèle de tarification ?', type: 'text', allowUnknown: true },
        { id: 'bp_edu_autorisations', label: 'Quelles autorisations ou reconnaissances seront nécessaires ?', type: 'text', allowUnknown: true }
      ]
    },
    {
      id: 'bp-sec-sante',
      title: 'E11. Questions spécialisées — Santé et services de santé',
      showWhen: { fieldId: 'secteurs_activite', operator: 'includes_any', value: ['Santé et services de santé'] },
      fields: [
        { id: 'bp_san_type', label: 'Quel type de structure ou de service envisagez-vous ?', type: 'text', allowUnknown: true },
        { id: 'bp_san_services', label: 'Quels services seront proposés ?', type: 'textarea', allowUnknown: true },
        { id: 'bp_san_pop', label: 'Quelle sera la population cible ?', type: 'text', allowUnknown: true },
        { id: 'bp_san_lieu', label: 'Où sera implantée la structure ?', type: 'text', allowUnknown: true },
        { id: 'bp_san_equipements', label: 'Quels équipements seront nécessaires ?', type: 'textarea', allowUnknown: true },
        { id: 'bp_san_pros', label: 'Quels professionnels devront être recrutés ?', type: 'textarea', allowUnknown: true },
        { id: 'bp_san_partenariats', label: 'Quels partenariats sont envisagés ?', type: 'text', allowUnknown: true },
        { id: 'bp_san_autorisations', label: 'Quelles autorisations réglementaires seront nécessaires ?', type: 'text', allowUnknown: true }
      ]
    },
    {
      id: 'bp-sec-tourisme',
      title: 'E12. Questions spécialisées — Tourisme et loisirs',
      showWhen: { fieldId: 'secteurs_activite', operator: 'includes_any', value: ['Tourisme et loisirs'] },
      fields: [
        { id: 'bp_tou_type', label: 'Quel type d’activité touristique envisagez-vous ?', type: 'text', allowUnknown: true },
        { id: 'bp_tou_site', label: 'Quel est le site concerné ?', type: 'text', allowUnknown: true },
        { id: 'bp_tou_infra', label: 'Disposez-vous déjà d’une infrastructure ?', type: 'radio', choices: ['Oui', 'Partiellement', 'Non'] },
        { id: 'bp_tou_cible', label: 'Quelle clientèle ciblez-vous ?', type: 'text', allowUnknown: true },
        { id: 'bp_tou_capacite', label: 'Quelle capacité d’accueil prévoyez-vous ?', type: 'text', allowUnknown: true },
        { id: 'bp_tou_services', label: 'Quels services complémentaires seront proposés ?', type: 'textarea', allowUnknown: true },
        { id: 'bp_tou_freq', label: 'Quelle fréquentation envisagez-vous ?', type: 'text', allowUnknown: true },
        { id: 'bp_tou_partenariats', label: 'Quels partenariats touristiques sont prévus ?', type: 'text', allowUnknown: true }
      ]
    },
    {
      id: 'bp-sec-energie',
      title: 'E13. Questions spécialisées — Énergie et environnement',
      showWhen: { fieldId: 'secteurs_activite', operator: 'includes_any', value: ['Énergie et environnement'] },
      fields: [
        { id: 'bp_ene_probleme', label: 'Quel problème énergétique ou environnemental souhaitez-vous traiter ?', type: 'textarea', allowUnknown: true },
        { id: 'bp_ene_solution', label: 'Quelle solution proposez-vous ?', type: 'textarea', allowUnknown: true },
        { id: 'bp_ene_zone', label: 'Quelle zone sera concernée ?', type: 'text', allowUnknown: true },
        { id: 'bp_ene_equipements', label: 'Quels équipements seront nécessaires ?', type: 'textarea', allowUnknown: true },
        { id: 'bp_ene_capacite', label: 'Quelle capacité d’intervention envisagez-vous ?', type: 'text', allowUnknown: true },
        { id: 'bp_ene_beneficiaires', label: 'Quels seront les bénéficiaires ?', type: 'text', allowUnknown: true },
        { id: 'bp_ene_modele', label: 'Quel modèle économique sera utilisé ?', type: 'text', allowUnknown: true },
        { id: 'bp_ene_contraintes', label: 'Quelles contraintes environnementales et réglementaires doivent être prises en compte ?', type: 'textarea', allowUnknown: true }
      ]
    },
    {
      id: 'bp-sec-comm',
      title: 'E14. Questions spécialisées — Communication et médias',
      showWhen: { fieldId: 'secteurs_activite', operator: 'includes_any', value: ['Communication et médias'] },
      fields: [
        { id: 'bp_comm_activite', label: 'Quelle activité souhaitez-vous développer ?', type: 'select', choices: ['Agence de communication', 'Média / Web TV / Radio', 'Production audiovisuelle', 'Publicité / Régie', 'Autre'], allowUnknown: true },
        { id: 'bp_comm_services', label: 'Quels services seront proposés ?', type: 'textarea', allowUnknown: true },
        { id: 'bp_comm_cible', label: 'Quelle clientèle ciblez-vous ?', type: 'text', allowUnknown: true },
        { id: 'bp_comm_equipements', label: 'Quels équipements seront nécessaires ?', type: 'textarea', allowUnknown: true },
        { id: 'bp_comm_remuneration', label: 'Quel sera votre modèle de rémunération ?', type: 'text', allowUnknown: true },
        { id: 'bp_comm_canaux', label: 'Quels canaux de communication utiliserez-vous ?', type: 'text', allowUnknown: true },
        { id: 'bp_comm_concurrents', label: 'Quels seront vos principaux concurrents ?', type: 'textarea', allowUnknown: true }
      ]
    },
    {
      id: 'bp-sec-services',
      title: 'E15. Questions spécialisées — Prestations de services',
      showWhen: { fieldId: 'secteurs_activite', operator: 'includes_any', value: ['Prestations de services'] },
      fields: [
        { id: 'bp_srv_nature', label: 'Quelles prestations de services proposez-vous précisément ?', type: 'textarea', allowUnknown: true },
        { id: 'bp_srv_clients', label: 'Ciblez-vous des particuliers (B2C), des entreprises (B2B) ou des institutions ?', type: 'checkbox_group', choices: ['Particuliers (B2C)', 'Entreprises (B2B)', 'Institutions / ONG'] },
        { id: 'bp_srv_tarification', label: 'Quel mode de facturation prévoyez-vous (forfait, abonnement, prestation unitaire) ?', type: 'text', allowUnknown: true },
        { id: 'bp_srv_moyens', label: 'Quels moyens matériels et humains sont nécessaires pour exécuter les prestations ?', type: 'textarea', allowUnknown: true }
      ]
    },
    {
      id: 'bp-sec-autre',
      title: 'E16. Questions spécialisées — Autre activité',
      showWhen: { fieldId: 'secteurs_activite', operator: 'includes_any', value: ['Autre activité'] },
      fields: [
        { id: 'bp_autre_description', label: 'Décrivez précisément le secteur, le fonctionnement de l’activité, les produits ou services et les besoins particuliers', type: 'textarea', required: true }
      ]
    },
    // --- F. Organisation opérationnelle ---
    {
      id: 'bp-operations',
      title: 'F. Organisation opérationnelle',
      fields: [
        { id: 'bp_op_lieu', label: 'Où sera implantée l’entreprise ?', type: 'text', allowUnknown: true },
        { id: 'bp_op_local_terrain', label: 'Disposez-vous d’un local ou d’un terrain ?', type: 'radio', choices: ['Oui', 'En cours', 'Non', 'À déterminer'] },
        { id: 'bp_op_equipements', label: 'Quels équipements seront nécessaires ?', type: 'textarea', allowUnknown: true },
        { id: 'bp_op_fournisseurs', label: 'Quels seront les principaux fournisseurs ?', type: 'textarea', allowUnknown: true },
        { id: 'bp_op_salaries', label: 'Combien de salariés seront nécessaires ?', type: 'quantity', allowUnknown: true },
        { id: 'bp_op_org_admin', label: 'Quelle sera l’organisation administrative ?', type: 'textarea', allowUnknown: true },
        { id: 'bp_op_quotidien', label: 'Comment seront gérées les opérations quotidiennes ?', type: 'textarea', allowUnknown: true },
        { id: 'bp_op_contraintes', label: 'Quelles sont les principales contraintes de fonctionnement ?', type: 'textarea', allowUnknown: true }
      ]
    },
    // --- G. Stratégie commerciale ---
    {
      id: 'bp-strategie',
      title: 'G. Stratégie commerciale',
      fields: [
        { id: 'bp_st_prix', label: 'Quelle sera votre politique de prix ?', type: 'text', allowUnknown: true },
        { id: 'bp_st_canaux', label: 'Quels seront vos canaux de distribution ?', type: 'textarea', allowUnknown: true },
        { id: 'bp_st_acquisition', label: 'Comment comptez-vous attirer vos clients ?', type: 'textarea', allowUnknown: true },
        { id: 'bp_st_budget_comm', label: 'Quel budget prévoyez-vous pour la communication ?', type: 'currency', allowUnknown: true },
        { id: 'bp_st_partenaires', label: 'Avez-vous déjà des partenaires commerciaux ?', type: 'radio', choices: ['Oui', 'En discussion', 'Non', 'À déterminer'] },
        { id: 'bp_st_fidelisation', label: 'Quelle sera votre stratégie de fidélisation ?', type: 'textarea', allowUnknown: true }
      ]
    },
    // --- H. Plan financier ---
    {
      id: 'bp-financier-invest',
      title: 'H1. Plan financier — Investissements initiaux',
      description: 'Indiquez un montant connu/estimé ou choisissez « À déterminer » / « Besoin d’accompagnement » sans jamais inventer de chiffres.',
      fields: [
        { id: 'bp_inv_terrain', label: 'Acquisition ou aménagement du terrain', type: 'financial_item', allowUnknown: true },
        { id: 'bp_inv_local', label: 'Construction ou aménagement du local', type: 'financial_item', allowUnknown: true },
        { id: 'bp_inv_materiel', label: 'Matériel et équipements', type: 'financial_item', allowUnknown: true },
        { id: 'bp_inv_mobilier', label: 'Mobilier et installations', type: 'financial_item', allowUnknown: true },
        { id: 'bp_inv_informatique', label: 'Matériel informatique', type: 'financial_item', allowUnknown: true },
        { id: 'bp_inv_admin', label: 'Frais administratifs et juridiques', type: 'financial_item', allowUnknown: true },
        { id: 'bp_inv_lancement', label: 'Frais de lancement', type: 'financial_item', allowUnknown: true },
        { id: 'bp_inv_bfr', label: 'Fonds de roulement', type: 'financial_item', allowUnknown: true },
        { id: 'bp_inv_autres', label: 'Autres investissements', type: 'financial_item', allowUnknown: true }
      ]
    },
    {
      id: 'bp-financier-charges',
      title: 'H2. Plan financier — Charges d’exploitation mensuelles',
      description: 'Sélectionnez « À déterminer » si vous souhaitez que WEMANTCHE construise les hypothèses avec vous.',
      fields: [
        { id: 'bp_ch_salaires', label: 'Salaires et rémunérations', type: 'financial_item', allowUnknown: true },
        { id: 'bp_ch_loyer', label: 'Loyer', type: 'financial_item', allowUnknown: true },
        { id: 'bp_ch_eau_elec', label: 'Eau et électricité', type: 'financial_item', allowUnknown: true },
        { id: 'bp_ch_transport', label: 'Transport', type: 'financial_item', allowUnknown: true },
        { id: 'bp_ch_appro', label: 'Approvisionnement', type: 'financial_item', allowUnknown: true },
        { id: 'bp_ch_matieres', label: 'Matières premières', type: 'financial_item', allowUnknown: true },
        { id: 'bp_ch_maintenance', label: 'Maintenance', type: 'financial_item', allowUnknown: true },
        { id: 'bp_ch_communication', label: 'Communication', type: 'financial_item', allowUnknown: true },
        { id: 'bp_ch_assurances', label: 'Assurances', type: 'financial_item', allowUnknown: true },
        { id: 'bp_ch_autres', label: 'Autres charges', type: 'financial_item', allowUnknown: true }
      ]
    },
    {
      id: 'bp-financier-sources',
      title: 'H3. Plan de financement et prévisions',
      fields: [
        { id: 'bp_fin_apport_perso', label: 'Apport personnel', type: 'financial_item', allowUnknown: true },
        { id: 'bp_fin_associes', label: 'Apport des associés', type: 'financial_item', allowUnknown: true },
        { id: 'bp_fin_pret_bancaire', label: 'Prêt bancaire', type: 'financial_item', allowUnknown: true },
        { id: 'bp_fin_microfinance', label: 'Microfinance', type: 'financial_item', allowUnknown: true },
        { id: 'bp_fin_investisseur', label: 'Investisseur privé', type: 'financial_item', allowUnknown: true },
        { id: 'bp_fin_subvention', label: 'Subvention', type: 'financial_item', allowUnknown: true },
        { id: 'bp_fin_crowdfunding', label: 'Financement participatif', type: 'financial_item', allowUnknown: true },
        { id: 'bp_fin_autre', label: 'Autre source de financement', type: 'financial_item', allowUnknown: true },
        { id: 'bp_prev_ca_mensuel', label: 'Chiffre d’affaires mensuel envisagé', type: 'financial_item', allowUnknown: true },
        { id: 'bp_prev_charges_mensuelles', label: 'Charges mensuelles estimées', type: 'financial_item', allowUnknown: true },
        { id: 'bp_prev_marge', label: 'Marge prévisionnelle', type: 'financial_item', allowUnknown: true },
        { id: 'bp_prev_roi', label: 'Durée de retour sur investissement souhaitée', type: 'text', placeholder: 'Ex : 18 mois, 3 ans…', allowUnknown: true },
        { id: 'bp_prev_besoin_total', label: 'Besoin total de financement', type: 'financial_item', allowUnknown: true }
      ]
    },
    // --- I & J. Niveau de document et d'accompagnement ---
    {
      id: 'bp-niveau-accompagnement',
      title: 'I & J. Niveau de document et d’accompagnement souhaité',
      fields: [
        {
          id: 'bp_destinataire',
          label: 'À qui votre business plan est-il destiné ?',
          type: 'select',
          choices: [
            'Usage personnel et organisation interne',
            'Banque ou institution financière',
            'Investisseur privé',
            'Partenaire stratégique',
            'Programme de financement',
            'Concours entrepreneurial',
            'Autre'
          ],
          required: true
        },
        {
          id: 'bp_niveau_document',
          label: 'Quel niveau de document souhaitez-vous ?',
          type: 'select',
          choices: [
            'Business plan simplifié',
            'Business plan professionnel complet',
            'Business plan avec étude de marché approfondie',
            'Business plan avec prévisions financières détaillées',
            'Business plan destiné à une demande de financement',
            'Business plan destiné à un investisseur'
          ],
          required: true
        },
        {
          id: 'bp_niveau_accompagnement',
          label: 'Quel est votre niveau de préparation / d’accompagnement souhaité ?',
          type: 'radio',
          choices: [
            'J\'ai déjà toutes les informations',
            'J\'ai quelques informations',
            'J\'ai seulement une idée'
          ],
          required: true,
          helpText: 'Ce choix permet à WEMANTCHE d’ajuster l’accompagnement méthodologique et le devis final sous 24h.'
        }
      ]
    }
  ];
}

// ============================================================================
// 4.13 PROJET — 18 CATÉGORIES + ÉTAPES A À J
// ============================================================================
const PROJET_CATEGORIES = [
  'Projet social et communautaire',
  'Projet éducatif et pédagogique',
  'Projet sanitaire et de santé publique',
  'Projet agricole et de développement rural',
  'Projet environnemental et climatique',
  "Projet d'infrastructure et d'aménagement",
  'Projet culturel et événementiel',
  'Projet technologique et numérique',
  "Projet d'autonomisation et d'entrepreneuriat",
  'Projet touristique et de valorisation du patrimoine',
  'Projet humanitaire',
  'Projet de recherche scientifique',
  'Projet sportif',
  'Projet religieux',
  'Projet de développement économique',
  'Projet de communication et de sensibilisation',
  'Projet institutionnel',
  'Autre type de projet'
];

function buildProjetSections(): QuestionnaireSection[] {
  return [
    {
      id: 'proj-nature',
      title: 'A. Nature et catégorie du projet',
      description: 'Sélectionnez une ou plusieurs catégories si le projet est transversal.',
      fields: [
        {
          id: 'types_projet',
          label: 'Quel type de projet souhaitez-vous élaborer ?',
          type: 'checkbox_group',
          choices: PROJET_CATEGORIES,
          required: true
        }
      ]
    },
    {
      id: 'proj-porteur',
      title: 'B. Identification du porteur de projet',
      fields: [
        { id: 'proj_titre', label: 'Quel est le titre du projet ?', type: 'text', required: true },
        { id: 'proj_porteur_nom', label: 'Qui est le porteur du projet ?', type: 'text', required: true },
        { id: 'proj_statut_porteur', label: 'Type de structure porteuse', type: 'select', choices: ['Particulier', 'Association', 'ONG', 'Fondation', 'Entreprise', 'Institution / Collectivité', 'Établissement scolaire'], required: true },
        { id: 'proj_structure_nom', label: 'Quel est le nom de la structure ?', type: 'text', allowUnknown: true },
        { id: 'proj_structure_adresse', label: 'Quelle est son adresse ?', type: 'text', allowUnknown: true },
        { id: 'proj_responsable', label: 'Quel est le nom du responsable ?', type: 'text', allowUnknown: true },
        { id: 'proj_zone', label: 'Quelle est la zone géographique d’intervention ?', type: 'text', required: true },
        { id: 'proj_etat', label: 'Le projet est-il nouveau ou déjà en cours ?', type: 'radio', choices: ['Nouveau projet', 'Projet déjà en cours (extension / consolidation)', 'À déterminer'] },
        { id: 'proj_duree', label: 'Quelle est la durée prévisionnelle ?', type: 'text', placeholder: 'Ex : 12 mois, 3 ans…', allowUnknown: true },
        { id: 'proj_date_debut', label: 'À quelle date souhaitez-vous commencer ?', type: 'date', allowUnknown: true }
      ]
    },
    {
      id: 'proj-contexte',
      title: 'C. Contexte et justification',
      fields: [
        { id: 'proj_probleme', label: 'Quel problème souhaitez-vous résoudre ?', type: 'textarea', required: true },
        { id: 'proj_situation', label: 'Quelle est la situation actuelle dans la zone concernée ?', type: 'textarea', allowUnknown: true },
        { id: 'proj_necessite', label: 'Pourquoi ce projet est-il nécessaire ?', type: 'textarea', allowUnknown: true },
        { id: 'proj_besoins', label: 'Quels sont les besoins identifiés ?', type: 'textarea', allowUnknown: true },
        { id: 'proj_populations', label: 'Quelles populations sont concernées ?', type: 'text', allowUnknown: true },
        { id: 'proj_etudes_dispo', label: 'Disposez-vous d’études, de statistiques ou de rapports ?', type: 'radio', choices: ['Oui (je les joindrai à l\'étape 3)', 'Partiellement', 'Non'] },
        { id: 'proj_initiatives_similaires', label: 'Existe-t-il des initiatives similaires ?', type: 'textarea', allowUnknown: true },
        { id: 'proj_valeur_ajoutee', label: 'Quelle est la valeur ajoutée de votre projet ?', type: 'textarea', allowUnknown: true }
      ]
    },
    {
      id: 'proj-objectifs',
      title: 'D. Objectifs et résultats attendus',
      fields: [
        { id: 'proj_obj_general', label: 'Quel est l’objectif général ?', type: 'textarea', required: true },
        { id: 'proj_obj_specifiques', label: 'Quels sont les objectifs spécifiques ?', type: 'textarea', allowUnknown: true },
        { id: 'proj_resultats', label: 'Quels résultats souhaitez-vous obtenir ?', type: 'textarea', allowUnknown: true },
        { id: 'proj_changements', label: 'Quels changements souhaitez-vous produire ?', type: 'textarea', allowUnknown: true },
        { id: 'proj_mesure', label: 'Comment mesurerez-vous les résultats ?', type: 'textarea', allowUnknown: true },
        { id: 'proj_indicateurs', label: 'Quels indicateurs permettront d’évaluer les réalisations ?', type: 'textarea', allowUnknown: true }
      ]
    },
    {
      id: 'proj-beneficiaires',
      title: 'E. Bénéficiaires',
      fields: [
        { id: 'proj_ben_directs', label: 'Qui sont les bénéficiaires directs ?', type: 'textarea', allowUnknown: true },
        { id: 'proj_ben_indirects', label: 'Qui sont les bénéficiaires indirects ?', type: 'textarea', allowUnknown: true },
        { id: 'proj_ben_nombre', label: 'Combien de personnes seront concernées ?', type: 'quantity', allowUnknown: true },
        { id: 'proj_ben_age', label: 'Quelle est leur tranche d’âge ?', type: 'text', allowUnknown: true },
        { id: 'proj_ben_zone', label: 'Quelle est leur zone de résidence ?', type: 'text', allowUnknown: true },
        { id: 'proj_ben_besoins', label: 'Quels sont leurs besoins particuliers ?', type: 'textarea', allowUnknown: true },
        { id: 'proj_ben_selection', label: 'Comment seront-elles sélectionnées ?', type: 'textarea', allowUnknown: true }
      ]
    },
    {
      id: 'proj-activites',
      title: 'F. Activités et mise en œuvre',
      fields: [
        { id: 'proj_act_principales', label: 'Quelles sont les principales activités prévues ?', type: 'textarea', allowUnknown: true },
        { id: 'proj_act_org', label: 'Comment seront-elles organisées ?', type: 'textarea', allowUnknown: true },
        { id: 'proj_act_phases', label: 'Quelles sont les différentes phases de réalisation ?', type: 'textarea', allowUnknown: true },
        { id: 'proj_act_responsables', label: 'Qui sera responsable de chaque activité ?', type: 'textarea', allowUnknown: true },
        { id: 'proj_act_humains', label: 'Quels moyens humains seront nécessaires ?', type: 'textarea', allowUnknown: true },
        { id: 'proj_act_equipements', label: 'Quels équipements seront nécessaires ?', type: 'textarea', allowUnknown: true },
        { id: 'proj_act_partenaires', label: 'Quels partenaires seront impliqués ?', type: 'textarea', allowUnknown: true },
        { id: 'proj_act_resultats_etape', label: 'Quels résultats sont attendus à chaque étape ?', type: 'textarea', allowUnknown: true }
      ]
    },
    // --- G. Questions spécialisées par nature de projet (18 sections) ---
    {
      id: 'proj-g1-social',
      title: 'G1. Questions spécialisées — Projet social et communautaire',
      showWhen: { fieldId: 'types_projet', operator: 'includes_any', value: ['Projet social et communautaire'] },
      fields: [
        { id: 'pg1_problematique', label: 'Quelle problématique sociale souhaitez-vous résoudre ?', type: 'textarea', allowUnknown: true },
        { id: 'pg1_vulnerables', label: 'Quels groupes vulnérables sont concernés ?', type: 'text', allowUnknown: true },
        { id: 'pg1_nb_ben', label: 'Combien de bénéficiaires seront accompagnés ?', type: 'quantity', allowUnknown: true },
        { id: 'pg1_services', label: 'Quels services ou accompagnements seront proposés ?', type: 'textarea', allowUnknown: true },
        { id: 'pg1_sensibilisation', label: 'Des activités de sensibilisation sont-elles prévues ?', type: 'radio', choices: ['Oui', 'Non', 'À déterminer'] },
        { id: 'pg1_acteurs', label: 'Quels acteurs communautaires seront impliqués ?', type: 'text', allowUnknown: true },
        { id: 'pg1_protection', label: 'Quels dispositifs de protection seront nécessaires ?', type: 'textarea', allowUnknown: true }
      ]
    },
    {
      id: 'proj-g2-educatif',
      title: 'G2. Questions spécialisées — Projet éducatif et pédagogique',
      showWhen: { fieldId: 'types_projet', operator: 'includes_any', value: ['Projet éducatif et pédagogique'] },
      fields: [
        { id: 'pg2_probleme', label: 'Quel problème éducatif souhaitez-vous résoudre ?', type: 'textarea', allowUnknown: true },
        { id: 'pg2_niveaux', label: 'Quels niveaux scolaires sont concernés ?', type: 'text', allowUnknown: true },
        { id: 'pg2_apprenants', label: 'Combien d’apprenants seront bénéficiaires ?', type: 'quantity', allowUnknown: true },
        { id: 'pg2_etablissements', label: 'Quels établissements sont concernés ?', type: 'text', allowUnknown: true },
        { id: 'pg2_formations', label: 'Quelles formations ou activités pédagogiques seront organisées ?', type: 'textarea', allowUnknown: true },
        { id: 'pg2_materiels', label: 'Quels matériels pédagogiques seront nécessaires ?', type: 'textarea', allowUnknown: true },
        { id: 'pg2_enseignants', label: 'Combien d’enseignants ou de formateurs seront mobilisés ?', type: 'quantity', allowUnknown: true },
        { id: 'pg2_resultats', label: 'Quels résultats scolaires ou éducatifs sont attendus ?', type: 'textarea', allowUnknown: true }
      ]
    },
    {
      id: 'proj-g3-sante',
      title: 'G3. Questions spécialisées — Projet sanitaire et de santé publique',
      showWhen: { fieldId: 'types_projet', operator: 'includes_any', value: ['Projet sanitaire et de santé publique'] },
      fields: [
        { id: 'pg3_problematique', label: 'Quelle problématique sanitaire est ciblée ?', type: 'textarea', allowUnknown: true },
        { id: 'pg3_population', label: 'Quelle population sera concernée ?', type: 'text', allowUnknown: true },
        { id: 'pg3_zone', label: 'Quelle zone géographique sera couverte ?', type: 'text', allowUnknown: true },
        { id: 'pg3_prevention', label: 'Quelles activités de prévention ou de sensibilisation sont prévues ?', type: 'textarea', allowUnknown: true },
        { id: 'pg3_structures', label: 'Quelles structures sanitaires seront partenaires ?', type: 'text', allowUnknown: true },
        { id: 'pg3_pros', label: 'Quels professionnels seront mobilisés ?', type: 'text', allowUnknown: true },
        { id: 'pg3_equipements', label: 'Quels équipements seront nécessaires ?', type: 'textarea', allowUnknown: true },
        { id: 'pg3_indicateurs', label: 'Quels indicateurs sanitaires permettront d’évaluer le projet ?', type: 'textarea', allowUnknown: true }
      ]
    },
    {
      id: 'proj-g4-agricole',
      title: 'G4. Questions spécialisées — Projet agricole et de développement rural',
      showWhen: { fieldId: 'types_projet', operator: 'includes_any', value: ['Projet agricole et de développement rural'] },
      fields: [
        { id: 'pg4_activite', label: 'Quelle activité agricole est concernée ?', type: 'text', allowUnknown: true },
        { id: 'pg4_superficie', label: 'Quelle superficie sera exploitée ?', type: 'text', allowUnknown: true },
        { id: 'pg4_culture', label: 'Quelle culture ou activité d’élevage est envisagée ?', type: 'text', allowUnknown: true },
        { id: 'pg4_terrain', label: 'Disposez-vous d’un terrain ?', type: 'radio', choices: ['Oui', 'En cours', 'Non'] },
        { id: 'pg4_intrants', label: 'Quels intrants seront nécessaires ?', type: 'textarea', allowUnknown: true },
        { id: 'pg4_equipements', label: 'Quels équipements seront utilisés ?', type: 'textarea', allowUnknown: true },
        { id: 'pg4_capacite', label: 'Quelle sera la capacité de production ?', type: 'text', allowUnknown: true },
        { id: 'pg4_periode', label: 'Quelle est la période de production ?', type: 'text', allowUnknown: true },
        { id: 'pg4_beneficiaires', label: 'Quels seront les bénéficiaires ?', type: 'text', allowUnknown: true },
        { id: 'pg4_debouches', label: 'Quels débouchés commerciaux sont prévus ?', type: 'textarea', allowUnknown: true }
      ]
    },
    {
      id: 'proj-g5-env',
      title: 'G5. Questions spécialisées — Projet environnemental et climatique',
      showWhen: { fieldId: 'types_projet', operator: 'includes_any', value: ['Projet environnemental et climatique'] },
      fields: [
        { id: 'pg5_problematique', label: 'Quelle problématique environnementale est concernée ?', type: 'textarea', allowUnknown: true },
        { id: 'pg5_zone', label: 'Quelle zone sera touchée ?', type: 'text', allowUnknown: true },
        { id: 'pg5_nature_action', label: 'Domaine d’action prioritaire', type: 'checkbox_group', choices: ['Reboisement', 'Gestion des déchets', 'Assainissement', 'Protection des ressources naturelles', 'Énergies propres / résilience'] },
        { id: 'pg5_facteurs', label: 'Quels sont les principaux facteurs de dégradation ?', type: 'textarea', allowUnknown: true },
        { id: 'pg5_actions', label: 'Quelles actions seront mises en œuvre ?', type: 'textarea', allowUnknown: true },
        { id: 'pg5_acteurs', label: 'Quels acteurs environnementaux seront associés ?', type: 'text', allowUnknown: true },
        { id: 'pg5_indicateurs', label: 'Quels indicateurs permettront de mesurer l’impact ?', type: 'textarea', allowUnknown: true },
        { id: 'pg5_perennite', label: 'Comment les résultats seront-ils maintenus ?', type: 'textarea', allowUnknown: true }
      ]
    },
    {
      id: 'proj-g6-infra',
      title: "G6. Questions spécialisées — Projet d'infrastructure et d'aménagement",
      showWhen: { fieldId: 'types_projet', operator: 'includes_any', value: ["Projet d'infrastructure et d'aménagement"] },
      fields: [
        { id: 'pg6_infra', label: 'Quelle infrastructure souhaitez-vous réaliser ?', type: 'text', allowUnknown: true },
        { id: 'pg6_lieu', label: 'Où sera située l’infrastructure ?', type: 'text', allowUnknown: true },
        { id: 'pg6_terrain', label: 'Disposez-vous d’un terrain ?', type: 'radio', choices: ['Oui', 'En cours', 'Non'] },
        { id: 'pg6_superficie', label: 'Quelle est la superficie concernée ?', type: 'text', allowUnknown: true },
        { id: 'pg6_plans', label: 'Disposez-vous de plans techniques ?', type: 'radio', choices: ['Oui', 'Non', 'En cours'] },
        { id: 'pg6_faisabilite', label: 'Une étude de faisabilité a-t-elle été réalisée ?', type: 'radio', choices: ['Oui', 'Non', 'En cours'] },
        { id: 'pg6_travaux', label: 'Quels travaux sont prévus ?', type: 'textarea', allowUnknown: true },
        { id: 'pg6_materiaux', label: 'Quels matériaux seront nécessaires ?', type: 'textarea', allowUnknown: true },
        { id: 'pg6_cout', label: 'Quel est le coût estimatif ?', type: 'currency', allowUnknown: true },
        { id: 'pg6_duree', label: 'Quelle sera la durée des travaux ?', type: 'text', allowUnknown: true },
        { id: 'pg6_autorisations', label: 'Quelles autorisations seront nécessaires ?', type: 'text', allowUnknown: true }
      ]
    },
    {
      id: 'proj-g7-culture',
      title: 'G7. Questions spécialisées — Projet culturel et événementiel',
      showWhen: { fieldId: 'types_projet', operator: 'includes_any', value: ['Projet culturel et événementiel'] },
      fields: [
        { id: 'pg7_nom', label: 'Quel est le nom de l’événement ou du projet culturel ?', type: 'text', allowUnknown: true },
        { id: 'pg7_theme', label: 'Quelle est sa thématique ?', type: 'text', allowUnknown: true },
        { id: 'pg7_lieu', label: 'Où se déroulera-t-il ?', type: 'text', allowUnknown: true },
        { id: 'pg7_date', label: 'Quelle est la date prévue ?', type: 'date', allowUnknown: true },
        { id: 'pg7_duree', label: 'Quelle sera sa durée ?', type: 'text', allowUnknown: true },
        { id: 'pg7_participants', label: 'Combien de participants sont attendus ?', type: 'quantity', allowUnknown: true },
        { id: 'pg7_artistes', label: 'Quels artistes, intervenants ou invités seront mobilisés ?', type: 'textarea', allowUnknown: true },
        { id: 'pg7_programme', label: 'Quel programme est envisagé ?', type: 'textarea', allowUnknown: true },
        { id: 'pg7_logistique', label: 'Quels besoins logistiques sont prévus ?', type: 'textarea', allowUnknown: true },
        { id: 'pg7_sponsors', label: 'Quels partenaires et sponsors sont recherchés ?', type: 'text', allowUnknown: true },
        { id: 'pg7_retombees', label: 'Quelles retombées sont attendues ?', type: 'textarea', allowUnknown: true }
      ]
    },
    {
      id: 'proj-g8-tech',
      title: 'G8. Questions spécialisées — Projet technologique et numérique',
      showWhen: { fieldId: 'types_projet', operator: 'includes_any', value: ['Projet technologique et numérique'] },
      fields: [
        { id: 'pg8_probleme', label: 'Quel problème souhaitez-vous résoudre ?', type: 'textarea', allowUnknown: true },
        { id: 'pg8_solution', label: 'Quelle solution numérique envisagez-vous ?', type: 'textarea', allowUnknown: true },
        { id: 'pg8_type', label: 'S’agit-il d’un site, d’une application, d’une plateforme ou d’un logiciel ?', type: 'select', choices: ['Site web', 'Application mobile', 'Plateforme collaborative', 'Logiciel métier', 'Autre'], allowUnknown: true },
        { id: 'pg8_cibles', label: 'Quels sont les utilisateurs cibles ?', type: 'text', allowUnknown: true },
        { id: 'pg8_fonctionnalites', label: 'Quelles fonctionnalités sont prévues ?', type: 'textarea', allowUnknown: true },
        { id: 'pg8_prototype', label: 'Disposez-vous d’un prototype ?', type: 'radio', choices: ['Oui', 'En cours', 'Non'] },
        { id: 'pg8_ressources', label: 'Quels équipements et ressources techniques seront nécessaires ?', type: 'textarea', allowUnknown: true },
        { id: 'pg8_budget_dev', label: 'Quel budget de développement est prévu ?', type: 'currency', allowUnknown: true },
        { id: 'pg8_maintenance', label: 'Comment sera assurée la maintenance ?', type: 'text', allowUnknown: true }
      ]
    },
    {
      id: 'proj-g9-autonomisation',
      title: "G9. Questions spécialisées — Projet d'autonomisation et d'entrepreneuriat",
      showWhen: { fieldId: 'types_projet', operator: 'includes_any', value: ["Projet d'autonomisation et d'entrepreneuriat"] },
      fields: [
        { id: 'pg9_public', label: 'Quel public souhaitez-vous accompagner ?', type: 'text', allowUnknown: true },
        { id: 'pg9_nb', label: 'Combien de bénéficiaires seront concernés ?', type: 'quantity', allowUnknown: true },
        { id: 'pg9_metiers', label: 'Quels métiers ou compétences seront développés ?', type: 'textarea', allowUnknown: true },
        { id: 'pg9_formations', label: 'Quelles formations seront organisées ?', type: 'textarea', allowUnknown: true },
        { id: 'pg9_acc_entrep', label: 'Un accompagnement entrepreneurial est-il prévu ?', type: 'radio', choices: ['Oui', 'Non', 'À déterminer'] },
        { id: 'pg9_fin_equip', label: 'Un financement ou un équipement sera-t-il accordé aux bénéficiaires ?', type: 'radio', choices: ['Oui', 'Non', 'À déterminer'] },
        { id: 'pg9_insertion', label: 'Comment sera organisée leur insertion professionnelle ?', type: 'textarea', allowUnknown: true },
        { id: 'pg9_resultats', label: 'Quels résultats économiques sont attendus ?', type: 'textarea', allowUnknown: true }
      ]
    },
    {
      id: 'proj-g10-tourisme',
      title: 'G10. Questions spécialisées — Projet touristique et de valorisation du patrimoine',
      showWhen: { fieldId: 'types_projet', operator: 'includes_any', value: ['Projet touristique et de valorisation du patrimoine'] },
      fields: [
        { id: 'pg10_site', label: 'Quel site ou patrimoine souhaitez-vous valoriser ?', type: 'text', allowUnknown: true },
        { id: 'pg10_lieu', label: 'Où se situe-t-il ?', type: 'text', allowUnknown: true },
        { id: 'pg10_potentiel', label: 'Quel est son potentiel touristique ?', type: 'textarea', allowUnknown: true },
        { id: 'pg10_clientele', label: 'Quelle clientèle ciblez-vous ?', type: 'text', allowUnknown: true },
        { id: 'pg10_infra', label: 'Quelles infrastructures seront nécessaires ?', type: 'textarea', allowUnknown: true },
        { id: 'pg10_activites', label: 'Quelles activités touristiques seront développées ?', type: 'textarea', allowUnknown: true },
        { id: 'pg10_acteurs', label: 'Quels acteurs locaux seront impliqués ?', type: 'text', allowUnknown: true },
        { id: 'pg10_preservation', label: 'Comment préserver le patrimoine concerné ?', type: 'textarea', allowUnknown: true }
      ]
    },
    {
      id: 'proj-g11-humanitaire',
      title: 'G11. Questions spécialisées — Projet humanitaire',
      showWhen: { fieldId: 'types_projet', operator: 'includes_any', value: ['Projet humanitaire'] },
      fields: [
        { id: 'pg11_situation', label: 'Quelle situation humanitaire motive le projet ?', type: 'textarea', allowUnknown: true },
        { id: 'pg11_pop', label: 'Quelle population est concernée ?', type: 'text', allowUnknown: true },
        { id: 'pg11_zone', label: 'Quelle zone d’intervention est prévue ?', type: 'text', allowUnknown: true },
        { id: 'pg11_besoins', label: 'Quels besoins prioritaires ont été identifiés ?', type: 'textarea', allowUnknown: true },
        { id: 'pg11_assistance', label: 'Quelle assistance sera apportée ?', type: 'textarea', allowUnknown: true },
        { id: 'pg11_nb', label: 'Combien de personnes seront accompagnées ?', type: 'quantity', allowUnknown: true },
        { id: 'pg11_partenaires', label: 'Quels partenaires humanitaires sont envisagés ?', type: 'text', allowUnknown: true },
        { id: 'pg11_distribution', label: 'Comment sera assurée la distribution ou l’assistance ?', type: 'textarea', allowUnknown: true },
        { id: 'pg11_suivi', label: 'Quels mécanismes de suivi et de protection seront mis en place ?', type: 'textarea', allowUnknown: true }
      ]
    },
    {
      id: 'proj-g12-recherche',
      title: 'G12. Questions spécialisées — Projet de recherche scientifique',
      showWhen: { fieldId: 'types_projet', operator: 'includes_any', value: ['Projet de recherche scientifique'] },
      fields: [
        { id: 'pg12_domaine', label: 'Quel est le domaine scientifique ?', type: 'text', allowUnknown: true },
        { id: 'pg12_sujet', label: 'Quel est le sujet de recherche ?', type: 'textarea', allowUnknown: true },
        { id: 'pg12_problematique', label: 'Quelle est la problématique ?', type: 'textarea', allowUnknown: true },
        { id: 'pg12_objectifs', label: 'Quels sont les objectifs scientifiques ?', type: 'textarea', allowUnknown: true },
        { id: 'pg12_methodologie', label: 'Quelle méthodologie sera utilisée ?', type: 'textarea', allowUnknown: true },
        { id: 'pg12_terrain', label: 'Quel est le terrain d’étude ?', type: 'text', allowUnknown: true },
        { id: 'pg12_donnees', label: 'Quelles données seront collectées ?', type: 'textarea', allowUnknown: true },
        { id: 'pg12_moyens', label: 'Quels moyens techniques et humains seront nécessaires ?', type: 'textarea', allowUnknown: true },
        { id: 'pg12_resultats', label: 'Quels résultats scientifiques sont attendus ?', type: 'textarea', allowUnknown: true }
      ]
    },
    {
      id: 'proj-g13-sportif',
      title: 'G13. Questions spécialisées — Projet sportif',
      showWhen: { fieldId: 'types_projet', operator: 'includes_any', value: ['Projet sportif'] },
      fields: [
        { id: 'pg13_discipline', label: 'Quelle discipline sportive est concernée ?', type: 'text', allowUnknown: true },
        { id: 'pg13_cible', label: 'Quel est le public cible ?', type: 'text', allowUnknown: true },
        { id: 'pg13_lieu', label: 'Où se dérouleront les activités ?', type: 'text', allowUnknown: true },
        { id: 'pg13_nb', label: 'Combien de participants sont attendus ?', type: 'quantity', allowUnknown: true },
        { id: 'pg13_equipements', label: 'Quels équipements seront nécessaires ?', type: 'textarea', allowUnknown: true },
        { id: 'pg13_encadreurs', label: 'Quels encadreurs seront mobilisés ?', type: 'text', allowUnknown: true },
        { id: 'pg13_competitions', label: 'Des compétitions ou manifestations sont-elles prévues ?', type: 'radio', choices: ['Oui', 'Non', 'À déterminer'] },
        { id: 'pg13_resultats', label: 'Quels résultats sportifs ou sociaux sont recherchés ?', type: 'textarea', allowUnknown: true }
      ]
    },
    {
      id: 'proj-g14-religieux',
      title: 'G14. Questions spécialisées — Projet religieux',
      showWhen: { fieldId: 'types_projet', operator: 'includes_any', value: ['Projet religieux'] },
      fields: [
        { id: 'pg14_titre', label: 'Quel est le titre ou le thème du projet ?', type: 'text', allowUnknown: true },
        { id: 'pg14_structure', label: 'Quelle structure porte le projet ?', type: 'text', allowUnknown: true },
        { id: 'pg14_objectif', label: 'Quel est son objectif ?', type: 'textarea', allowUnknown: true },
        { id: 'pg14_public', label: 'Quel public est concerné ?', type: 'text', allowUnknown: true },
        { id: 'pg14_activites', label: 'Quelles activités sont prévues ?', type: 'textarea', allowUnknown: true },
        { id: 'pg14_duree', label: 'Quelle est la durée ?', type: 'text', allowUnknown: true },
        { id: 'pg14_lieu', label: 'Quel est le lieu d’intervention ?', type: 'text', allowUnknown: true },
        { id: 'pg14_moyens', label: 'Quels moyens humains et matériels sont nécessaires ?', type: 'textarea', allowUnknown: true },
        { id: 'pg14_partenaires', label: 'Quels partenaires sont envisagés ?', type: 'text', allowUnknown: true }
      ]
    },
    {
      id: 'proj-g15-eco',
      title: 'G15. Questions spécialisées — Projet de développement économique',
      showWhen: { fieldId: 'types_projet', operator: 'includes_any', value: ['Projet de développement économique'] },
      fields: [
        { id: 'pg15_secteur', label: 'Quel secteur économique est concerné ?', type: 'text', allowUnknown: true },
        { id: 'pg15_activite', label: 'Quelle activité sera développée ?', type: 'textarea', allowUnknown: true },
        { id: 'pg15_zone', label: 'Quelle zone géographique est ciblée ?', type: 'text', allowUnknown: true },
        { id: 'pg15_acteurs', label: 'Quels acteurs économiques sont concernés ?', type: 'text', allowUnknown: true },
        { id: 'pg15_emplois', label: 'Quels emplois seront créés ?', type: 'text', allowUnknown: true },
        { id: 'pg15_invest', label: 'Quels investissements sont nécessaires ?', type: 'textarea', allowUnknown: true },
        { id: 'pg15_resultats', label: 'Quels résultats économiques sont attendus ?', type: 'textarea', allowUnknown: true },
        { id: 'pg15_perennisation', label: 'Quelle stratégie de pérennisation est envisagée ?', type: 'textarea', allowUnknown: true }
      ]
    },
    {
      id: 'proj-g16-comm',
      title: 'G16. Questions spécialisées — Projet de communication et de sensibilisation',
      showWhen: { fieldId: 'types_projet', operator: 'includes_any', value: ['Projet de communication et de sensibilisation'] },
      fields: [
        { id: 'pg16_sujet', label: 'Quel est le sujet de la campagne ?', type: 'text', allowUnknown: true },
        { id: 'pg16_changement', label: 'Quel changement de comportement souhaitez-vous encourager ?', type: 'textarea', allowUnknown: true },
        { id: 'pg16_public', label: 'Quel public ciblez-vous ?', type: 'text', allowUnknown: true },
        { id: 'pg16_canaux', label: 'Quels canaux seront utilisés ?', type: 'text', allowUnknown: true },
        { id: 'pg16_supports', label: 'Quels supports de communication seront produits ?', type: 'textarea', allowUnknown: true },
        { id: 'pg16_duree', label: 'Quelle sera la durée de la campagne ?', type: 'text', allowUnknown: true },
        { id: 'pg16_budget', label: 'Quel budget de communication est prévu ?', type: 'currency', allowUnknown: true },
        { id: 'pg16_mesure', label: 'Comment mesurerez-vous les résultats ?', type: 'textarea', allowUnknown: true }
      ]
    },
    {
      id: 'proj-g17-instit',
      title: 'G17. Questions spécialisées — Projet institutionnel',
      showWhen: { fieldId: 'types_projet', operator: 'includes_any', value: ['Projet institutionnel'] },
      fields: [
        { id: 'pg17_institution', label: 'Quelle institution porte le projet ?', type: 'text', allowUnknown: true },
        { id: 'pg17_mandat', label: 'Quel est son mandat ?', type: 'textarea', allowUnknown: true },
        { id: 'pg17_probleme', label: 'Quel problème organisationnel ou institutionnel souhaitez-vous résoudre ?', type: 'textarea', allowUnknown: true },
        { id: 'pg17_services', label: 'Quels services sont concernés ?', type: 'text', allowUnknown: true },
        { id: 'pg17_objectifs', label: 'Quels objectifs institutionnels sont visés ?', type: 'textarea', allowUnknown: true },
        { id: 'pg17_ressources', label: 'Quelles ressources seront mobilisées ?', type: 'textarea', allowUnknown: true },
        { id: 'pg17_partenaires', label: 'Quels partenaires institutionnels seront associés ?', type: 'text', allowUnknown: true },
        { id: 'pg17_indicateurs', label: 'Quels indicateurs permettront d’évaluer les résultats ?', type: 'textarea', allowUnknown: true }
      ]
    },
    {
      id: 'proj-g18-autre',
      title: 'G18. Questions spécialisées — Autre type de projet',
      showWhen: { fieldId: 'types_projet', operator: 'includes_any', value: ['Autre type de projet'] },
      fields: [
        { id: 'pg18_autre_details', label: 'Décrivez la nature du projet, son domaine, ses objectifs, ses bénéficiaires et les besoins particuliers', type: 'textarea', required: true }
      ]
    },
    // --- H. Budget et financement ---
    {
      id: 'proj-budget',
      title: 'H. Budget prévisionnel et sources de financement',
      description: 'Renseignez les montants disponibles ou choisissez « À déterminer ».',
      fields: [
        { id: 'proj_b_rh', label: 'Ressources humaines', type: 'financial_item', allowUnknown: true },
        { id: 'proj_b_materiels', label: 'Matériels et équipements', type: 'financial_item', allowUnknown: true },
        { id: 'proj_b_fournitures', label: 'Fournitures et consommables', type: 'financial_item', allowUnknown: true },
        { id: 'proj_b_transport', label: 'Transport et déplacement', type: 'financial_item', allowUnknown: true },
        { id: 'proj_b_comm', label: 'Communication et sensibilisation', type: 'financial_item', allowUnknown: true },
        { id: 'proj_b_formation', label: 'Formation et ateliers', type: 'financial_item', allowUnknown: true },
        { id: 'proj_b_prestations', label: 'Prestations techniques', type: 'financial_item', allowUnknown: true },
        { id: 'proj_b_construction', label: 'Construction et aménagement', type: 'financial_item', allowUnknown: true },
        { id: 'proj_b_suivi', label: 'Suivi et évaluation', type: 'financial_item', allowUnknown: true },
        { id: 'proj_b_admin', label: 'Frais administratifs', type: 'financial_item', allowUnknown: true },
        { id: 'proj_b_autres', label: 'Autres dépenses', type: 'financial_item', allowUnknown: true },
        {
          id: 'proj_sources_financement',
          label: 'Sources de financement envisagées',
          type: 'checkbox_group',
          choices: [
            'Autofinancement',
            'Sponsors',
            'Partenaires',
            'Bailleurs de fonds',
            'Subventions publiques',
            'Organisations internationales',
            'Fondations',
            'Financement participatif',
            'Autres ressources'
          ]
        },
        { id: 'proj_budget_global', label: 'Quel est le budget global estimé ?', type: 'financial_item', allowUnknown: true },
        { id: 'proj_montant_dispo', label: 'Quel montant est déjà disponible ?', type: 'financial_item', allowUnknown: true },
        { id: 'proj_montant_recherche', label: 'Quel montant recherchez-vous ?', type: 'financial_item', allowUnknown: true },
        { id: 'proj_partenaires_fin', label: 'Avez-vous déjà des partenaires financiers ?', type: 'radio', choices: ['Oui', 'En discussion', 'Non'] },
        { id: 'proj_devis_dispo', label: 'Disposez-vous de devis ou d’estimations ?', type: 'radio', choices: ['Oui (à joindre à l\'étape 3)', 'Partiellement', 'Non'] }
      ]
    },
    // --- I & J. Niveau de document & accompagnement ---
    {
      id: 'proj-niveau-accompagnement',
      title: 'I & J. Niveau de document et d’accompagnement souhaité',
      fields: [
        {
          id: 'proj_niveau_document',
          label: 'Quel type / niveau de document souhaitez-vous ?',
          type: 'select',
          choices: [
            'Fiche de projet',
            'Note conceptuelle',
            'Document de projet complet',
            'Projet institutionnel',
            'Projet destiné à un bailleur de fonds',
            'Projet destiné à un appel à projets',
            'Projet de demande de financement',
            'Projet de développement avec cadre logique et budget détaillé'
          ],
          required: true
        },
        {
          id: 'proj_niveau_accompagnement',
          label: 'Quel niveau d’accompagnement souhaitez-vous ?',
          type: 'radio',
          choices: [
            'J\'ai déjà toutes les informations',
            'J\'ai quelques informations et j\'ai besoin d\'accompagnement',
            'J\'ai seulement une idée et je souhaite être accompagné depuis le début'
          ],
          required: true
        }
      ]
    }
  ];
}

// ============================================================================
// REGISTRE COMPLET DES 16 PRESTATIONS (+ LEGACY FALLBACKS)
// ============================================================================
const TEMPLATES_BY_ID: Record<string, DocTypeDefaultTemplate> = {
  // 1. EXPOSÉ
  'dt-expose': {
    description: 'Rédaction structurée et documentée pour exposés scolaires ou universitaires, avec possibilité de PowerPoint associé.',
    indicativeQuote: false,
    showSubjectField: true,
    subjectLabel: "Thème / Sujet de l'exposé",
    subjectPlaceholder: 'Ex : La transition énergétique en Afrique de l’Ouest',
    showPageCount: true,
    fileSuggestions: ['Consignes', 'Plan', 'Cours'],
    levels: ACADEMIC_LEVELS,
    languages: DEFAULT_LANGUAGES,
    formats: ['PDF + Word', 'PDF + Word + PowerPoint', 'PDF uniquement', 'Word uniquement'],
    details: [
      { id: 'matiere', label: 'Matière concernée', type: 'text', required: true },
      { id: 'classe_filiere', label: 'Classe ou filière', type: 'text', required: false }
    ],
    sections: [
      {
        id: 'expose-infos',
        title: 'Informations académiques de l’exposé',
        fields: [
          { id: 'classe_filiere', label: 'Quelle est votre classe ou votre filière ?', type: 'text', placeholder: 'Ex : Terminale D, Licence 2 Économie…', required: true },
          { id: 'etablissement', label: 'Quel est le nom de votre établissement ?', type: 'text', placeholder: 'Lycée, collège, université ou institut', allowUnknown: true },
          { id: 'matiere', label: 'Quelle est la matière concernée ?', type: 'text', placeholder: 'Ex : Histoire-Géographie, Droit des affaires…', required: true },
          { id: 'plan_impose', label: 'Avez-vous un plan imposé par votre enseignant ?', type: 'radio', choices: ['Oui', 'Non', 'Je ne sais pas encore'], required: true },
          {
            id: 'plan_impose_details',
            label: 'Précisez le plan imposé par votre enseignant',
            type: 'textarea',
            placeholder: 'Saisissez les parties et sous-parties demandées…',
            showWhen: { fieldId: 'plan_impose', operator: 'equals', value: 'Oui' }
          },
          {
            id: 'plan_impose_fichier',
            label: 'Joindre le document du plan imposé (facultatif ici, ou à l’étape 3)',
            type: 'file',
            showWhen: { fieldId: 'plan_impose', operator: 'equals', value: 'Oui' }
          },
          { id: 'docs_reference', label: 'Disposez-vous de documents de référence ?', type: 'radio', choices: ['Oui (à joindre à l\'étape 3)', 'Non', 'Quelques notes de cours'] },
          { id: 'souhaite_ppt', label: 'Souhaitez-vous également une présentation PowerPoint ?', type: 'radio', choices: ['Oui', 'Non', 'À déterminer'], required: true },
          {
            id: 'ppt_slides',
            label: 'Combien de diapositives souhaitez-vous ?',
            type: 'quantity',
            placeholder: 'Ex : 12 diapositives',
            allowUnknown: true,
            showWhen: { fieldId: 'souhaite_ppt', operator: 'equals', value: 'Oui' }
          },
          {
            id: 'ppt_style',
            label: 'Quel style de présentation souhaitez-vous ?',
            type: 'select',
            choices: ['Académique sobre', 'Moderne et visuel', 'Épuré et minimaliste', 'À déterminer'],
            allowUnknown: true,
            showWhen: { fieldId: 'souhaite_ppt', operator: 'equals', value: 'Oui' }
          },
          { id: 'date_limite_expose', label: 'Quelle est la date limite de livraison ?', type: 'date', allowUnknown: true }
        ]
      }
    ],
    pricingRules: [
      {
        id: 'rule-expose-ppt',
        label: 'Supplément présentation PowerPoint associée',
        active: true,
        condition: { fieldId: 'souhaite_ppt', operator: 'equals', value: 'Oui' },
        addAmount: 8000
      }
    ]
  },

  // 2. MINI MÉMOIRE
  'dt-mini-memoire': {
    description: 'Accompagnement complet ou ciblé pour mini mémoire : rédaction, plan, recherche documentaire, correction ou mise en forme.',
    indicativeQuote: false,
    showSubjectField: true,
    subjectLabel: 'Thème du mini mémoire',
    subjectPlaceholder: 'Ex : L’impact du mobile money sur la trésorerie des PME',
    showPageCount: true,
    fileSuggestions: ['Thème', 'Consignes', 'Références'],
    levels: UNIV_LEVELS,
    languages: DEFAULT_LANGUAGES,
    formats: ['PDF + Word', 'Word uniquement', 'PDF uniquement', 'PDF + Word + PowerPoint'],
    details: [
      { id: 'filiere', label: 'Filière / Spécialité', type: 'text', required: true }
    ],
    sections: [
      {
        id: 'mini-prestation',
        title: 'Type de prestation demandé',
        fields: [
          {
            id: 'type_prestation',
            label: 'Quel type de prestation souhaitez-vous ?',
            type: 'select',
            choices: [
              'Rédaction complète',
              'Élaboration du plan',
              "Rédaction d'une partie",
              'Recherche documentaire',
              'Correction',
              'Mise en forme'
            ],
            required: true
          }
        ]
      },
      {
        id: 'mini-infos',
        title: 'Informations académiques et scientifiques',
        fields: [
          { id: 'filiere', label: 'Quelle est votre filière ?', type: 'text', placeholder: 'Ex : Finance, Informatique, Droit…', required: true },
          { id: 'etablissement', label: 'Quel est votre établissement ?', type: 'text', allowUnknown: true },
          { id: 'sujet_recherche', label: 'Quel est votre sujet de recherche ?', type: 'textarea', placeholder: 'Précisez le sujet validé ou envisagé…', required: true },
          { id: 'problematique', label: 'Avez-vous une problématique ?', type: 'textarea', placeholder: 'Saisissez votre problématique si disponible', allowUnknown: true },
          { id: 'plan_dispo', label: 'Disposez-vous d’un plan ?', type: 'radio', choices: ['Oui', 'Non', 'À déterminer'], required: true },
          {
            id: 'plan_texte',
            label: 'Précisez votre plan existant',
            type: 'textarea',
            showWhen: { fieldId: 'plan_dispo', operator: 'equals', value: 'Oui' }
          },
          { id: 'methodologie', label: 'Quelle méthodologie souhaitez-vous utiliser ?', type: 'select', choices: ['Quantitative (enquête/données)', 'Qualitative (entretiens/observation)', 'Mixte (Quali + Quanti)', 'Documentaire / Bibliographique', 'À déterminer'], allowUnknown: true },
          { id: 'docs_reference', label: 'Disposez-vous de documents de référence ?', type: 'radio', choices: ['Oui (à joindre à l\'étape 3)', 'Quelques références', 'Non'] },
          { id: 'date_limite', label: 'Quelle est la date limite ?', type: 'date', allowUnknown: true }
        ]
      },
      {
        id: 'mini-comp-redac',
        title: 'Précisions — Rédaction complète',
        showWhen: { fieldId: 'type_prestation', operator: 'equals', value: 'Rédaction complète' },
        fields: [
          { id: 'mini_norme_biblio', label: 'Norme bibliographique exigée', type: 'select', choices: ['APA 7e édition', 'ISO 690', 'Chicago', 'Selon guide établissement', 'À déterminer'], allowUnknown: true },
          { id: 'mini_enquete', label: 'Une enquête terrain ou étude de cas est-elle prévue ?', type: 'radio', choices: ['Oui', 'Non', 'À déterminer'] }
        ]
      },
      {
        id: 'mini-comp-plan',
        title: 'Précisions — Élaboration du plan',
        showWhen: { fieldId: 'type_prestation', operator: 'equals', value: 'Élaboration du plan' },
        fields: [
          { id: 'mini_attentes_plan', label: 'Directives du directeur de mémoire pour le plan', type: 'textarea', allowUnknown: true }
        ]
      },
      {
        id: 'mini-comp-partie',
        title: "Précisions — Rédaction d'une partie",
        showWhen: { fieldId: 'type_prestation', operator: 'equals', value: "Rédaction d'une partie" },
        fields: [
          { id: 'mini_partie_cible', label: 'Quelle partie ou quel chapitre faut-il rédiger ?', type: 'textarea', required: true }
        ]
      },
      {
        id: 'mini-comp-doc',
        title: 'Précisions — Recherche documentaire',
        showWhen: { fieldId: 'type_prestation', operator: 'equals', value: 'Recherche documentaire' },
        fields: [
          { id: 'mini_axes_biblio', label: 'Thématiques, mots-clés et nombre de références souhaitées', type: 'textarea', allowUnknown: true }
        ]
      },
      {
        id: 'mini-comp-corr',
        title: 'Précisions — Correction',
        showWhen: { fieldId: 'type_prestation', operator: 'equals', value: 'Correction' },
        fields: [
          { id: 'mini_nature_corr', label: 'Nature des corrections attendues', type: 'checkbox_group', choices: ['Orthographe & grammaire', 'Style académique', 'Reformulation anti-plagiat', 'Cohérence scientifique'] }
        ]
      },
      {
        id: 'mini-comp-mef',
        title: 'Précisions — Mise en forme',
        showWhen: { fieldId: 'type_prestation', operator: 'equals', value: 'Mise en forme' },
        fields: [
          { id: 'mini_normes_mef', label: 'Normes de présentation exigées (polices, marges, sommaire, page de garde)', type: 'textarea', allowUnknown: true }
        ]
      }
    ],
    pricingRules: []
  },

  // 3. MÉMOIRE
  'dt-memoire': {
    description: 'Questionnaire universitaire approfondi pour mémoire de Licence, Master ou diplôme d’ingénieur.',
    indicativeQuote: true,
    showSubjectField: true,
    subjectLabel: 'Thème du mémoire',
    subjectPlaceholder: 'Ex : Gouvernance financière et performance des institutions de microfinance',
    showPageCount: true,
    fileSuggestions: ['Plan validé', 'Données', 'Questionnaire', 'Bibliographie'],
    levels: UNIV_LEVELS,
    languages: DEFAULT_LANGUAGES,
    formats: ['PDF + Word', 'Word uniquement', 'PDF uniquement', 'PDF + Word + PowerPoint'],
    details: [
      { id: 'filiere', label: 'Filière / Spécialité', type: 'text', required: true },
      { id: 'etablissement', label: 'Établissement', type: 'text', required: false }
    ],
    sections: [
      {
        id: 'mem-accompagnement',
        title: "Type d'accompagnement",
        fields: [
          {
            id: 'type_accompagnement',
            label: 'Quel type d’accompagnement souhaitez-vous ?',
            type: 'select',
            choices: [
              'Rédaction complète',
              "Rédaction d'un chapitre",
              'Élaboration du plan',
              'Recherche documentaire',
              'Analyse des données',
              'Correction et amélioration',
              'Mise en forme'
            ],
            required: true
          }
        ]
      },
      {
        id: 'mem-identification',
        title: 'Identification académique',
        fields: [
          { id: 'filiere', label: 'Quelle est votre filière ou spécialité ?', type: 'text', placeholder: 'Ex : Audit & Contrôle de gestion, Génie Civil…', required: true },
          { id: 'etablissement', label: 'Quel est le nom de votre établissement ?', type: 'text', placeholder: 'Ex : UAC, ENEAM, UCAO, Pigier…', required: true },
          { id: 'diplome_prepare', label: 'Quel est le diplôme préparé ?', type: 'select', choices: ['Licence professionnelle', 'Licence académique', 'Master 1', 'Master 2', 'Diplôme d’ingénieur', 'BTS / DTS', 'Autre'], required: true },
          { id: 'sujet_recherche', label: 'Quel est votre sujet de recherche ?', type: 'textarea', required: true }
        ]
      },
      {
        id: 'mem-scientifique',
        title: 'Informations scientifiques',
        fields: [
          { id: 'problematique_validee', label: 'Avez-vous une problématique validée ?', type: 'textarea', placeholder: 'Indiquez la problématique validée ou sélectionnez une option ci-dessous', allowUnknown: true },
          { id: 'objectifs_recherche', label: 'Quels sont les objectifs de recherche ?', type: 'textarea', allowUnknown: true },
          { id: 'hypotheses', label: 'Avez-vous défini des hypothèses ?', type: 'textarea', allowUnknown: true },
          { id: 'plan_valide', label: 'Disposez-vous d’un plan validé ?', type: 'radio', choices: ['Oui', 'Provisoire', 'Non', 'J\'ai besoin d\'accompagnement'], required: true },
          { id: 'methodologie', label: 'Quelle méthodologie utilisez-vous ?', type: 'select', choices: ['Quantitative', 'Qualitative', 'Mixte (Quali + Quanti)', 'Étude de cas / Comparative', 'À déterminer'], allowUnknown: true },
          { id: 'enquete_realisee', label: 'Avez-vous réalisé une enquête ?', type: 'radio', choices: ['Oui', 'En cours', 'Non', 'Non applicable'] },
          { id: 'donnees_analyser', label: 'Disposez-vous de données à analyser ?', type: 'radio', choices: ['Oui (Excel / SPSS / CSV à joindre à l\'étape 3)', 'Non', 'À collecter'] },
          { id: 'bibliographie_dispo', label: 'Avez-vous une bibliographie ou des références scientifiques ?', type: 'radio', choices: ['Oui', 'Quelques références', 'Non'] }
        ]
      },
      {
        id: 'mem-pratique',
        title: 'Informations pratiques',
        fields: [
          { id: 'date_soutenance', label: 'Quelle est la date de soutenance ?', type: 'date', allowUnknown: true },
          { id: 'guide_redaction', label: 'Disposez-vous du guide de rédaction de votre établissement ?', type: 'radio', choices: ['Oui (à joindre à l\'étape 3)', 'Non', 'Je ne sais pas encore'] }
        ]
      },
      {
        id: 'mem-comp-chapitre',
        title: "Complément — Rédaction d'un chapitre",
        showWhen: { fieldId: 'type_accompagnement', operator: 'equals', value: "Rédaction d'un chapitre" },
        fields: [
          { id: 'mem_chapitre_cible', label: 'Quel chapitre ou partie faut-il rédiger et quelles consignes suivre ?', type: 'textarea', required: true }
        ]
      },
      {
        id: 'mem-comp-analyse',
        title: 'Complément — Analyse des données',
        showWhen: { fieldId: 'type_accompagnement', operator: 'equals', value: 'Analyse des données' },
        fields: [
          { id: 'mem_logiciel_analyse', label: 'Outils / logiciels souhaités', type: 'checkbox_group', choices: ['SPSS', 'Excel', 'R / Python', 'STATA', 'Analyse qualitative thématique', 'À déterminer'] },
          { id: 'mem_taille_echantillon', label: 'Taille de l’échantillon ou volume des données', type: 'text', allowUnknown: true }
        ]
      },
      {
        id: 'mem-comp-plan',
        title: 'Complément — Élaboration du plan',
        showWhen: { fieldId: 'type_accompagnement', operator: 'equals', value: 'Élaboration du plan' },
        fields: [
          { id: 'mem_attentes_directeur', label: 'Exigences ou orientations du directeur de mémoire', type: 'textarea', allowUnknown: true }
        ]
      },
      {
        id: 'mem-comp-doc',
        title: 'Complément — Recherche documentaire',
        showWhen: { fieldId: 'type_accompagnement', operator: 'equals', value: 'Recherche documentaire' },
        fields: [
          { id: 'mem_criteres_biblio', label: 'Norme bibliographique, langue et période des sources souhaitées', type: 'textarea', allowUnknown: true }
        ]
      },
      {
        id: 'mem-comp-corr',
        title: 'Complément — Correction et amélioration',
        showWhen: { fieldId: 'type_accompagnement', operator: 'equals', value: 'Correction et amélioration' },
        fields: [
          { id: 'mem_axes_correction', label: 'Axes à corriger en priorité (orthographe, style, anti-plagiat, fond)', type: 'textarea', allowUnknown: true }
        ]
      },
      {
        id: 'mem-comp-mef',
        title: 'Complément — Mise en forme',
        showWhen: { fieldId: 'type_accompagnement', operator: 'equals', value: 'Mise en forme' },
        fields: [
          { id: 'mem_consignes_mef', label: 'Éléments à mettre en page (sommaire, listes des figures/tableaux, normes)', type: 'textarea', allowUnknown: true }
        ]
      }
    ],
    pricingRules: [
      {
        id: 'rule-mem-analyse',
        label: 'Traitement & analyse approfondie des données',
        active: true,
        condition: { fieldId: 'type_accompagnement', operator: 'equals', value: 'Analyse des données' },
        addAmount: 15000
      }
    ]
  },

  // 4. THÈSE
  'dt-these': {
    description: 'Accompagnement scientifique rigoureux pour travaux de recherche doctorale et protocoles de thèse.',
    indicativeQuote: true,
    showSubjectField: true,
    subjectLabel: 'Titre provisoire de la thèse',
    subjectPlaceholder: 'Ex : Résilience économique des systèmes agroalimentaires en Afrique subsaharienne',
    showPageCount: true,
    fileSuggestions: ['Protocole', 'Travaux antérieurs', 'Données'],
    levels: ['Doctorat', 'Master', 'Professionnel'],
    languages: DEFAULT_LANGUAGES,
    formats: ['PDF + Word', 'Word uniquement', 'PDF uniquement', 'PDF + Word + PowerPoint'],
    details: [
      { id: 'domaine_scientifique', label: 'Domaine scientifique', type: 'text', required: true }
    ],
    sections: [
      {
        id: 'these-identification',
        title: 'Identification doctorale',
        fields: [
          { id: 'domaine_scientifique', label: 'Domaine scientifique', type: 'text', placeholder: 'Ex : Sciences économiques, Droit public, Santé publique…', required: true },
          { id: 'universite', label: 'Université ou établissement / École doctorale', type: 'text', required: true },
          { id: 'discipline_specialite', label: 'Discipline et spécialité', type: 'text', required: true },
          { id: 'directeur_these', label: 'Directeur de thèse', type: 'text', allowUnknown: true }
        ]
      },
      {
        id: 'these-scientifique',
        title: 'Cadre théorique et méthodologique',
        fields: [
          { id: 'problematique', label: 'Problématique', type: 'textarea', required: true },
          { id: 'objectifs_scientifiques', label: 'Objectifs scientifiques', type: 'textarea', allowUnknown: true },
          { id: 'hypotheses_recherche', label: 'Hypothèses de recherche', type: 'textarea', allowUnknown: true },
          { id: 'protocole_dispo', label: 'Protocole de recherche disponible ?', type: 'radio', choices: ['Oui', 'En cours d\'élaboration', 'Non'], required: true },
          {
            id: 'protocole_fichier',
            label: 'Joindre le protocole de recherche (facultatif ici, ou à l’étape 3)',
            type: 'file',
            showWhen: { fieldId: 'protocole_dispo', operator: 'equals', value: 'Oui' }
          },
          { id: 'methodologie_utilisee', label: 'Méthodologie utilisée', type: 'textarea', allowUnknown: true },
          { id: 'etat_avancement', label: 'État d’avancement de la recherche', type: 'select', choices: ['Démarrage / Protocole', 'Revue de littérature', 'Collecte / Traitement de données', 'Rédaction en cours', 'Finalisation avant soutenance'], allowUnknown: true },
          { id: 'terrain_population', label: 'Terrain ou population étudiée', type: 'textarea', allowUnknown: true },
          { id: 'donnees_dispo', label: 'Données disponibles', type: 'radio', choices: ['Oui (données collectées)', 'Partiellement', 'Non'] },
          { id: 'travaux_anterieurs_fichier', label: 'Joindre travaux antérieurs ou documents scientifiques (optionnel)', type: 'file' }
        ]
      },
      {
        id: 'these-calendrier',
        title: 'Volume de travail et soutenance',
        fields: [
          { id: 'volume_travail_attendu', label: 'Volume de travail attendu (chapitres, articles, analyses…)', type: 'textarea', allowUnknown: true },
          { id: 'date_soutenance_prev', label: 'Date prévisionnelle de soutenance', type: 'date', allowUnknown: true }
        ]
      }
    ],
    pricingRules: []
  },

  // 5. CV (4 WORKFLOWS CONDITIONNELS)
  'dt-cv': {
    description: 'Création sur mesure, amélioration, refonte complète ou traduction professionnelle de CV optimisé ATS.',
    indicativeQuote: false,
    showSubjectField: true,
    subjectLabel: 'Poste ou objectif professionnel ciblé',
    subjectPlaceholder: 'Ex : Responsable Financier, Développeur Full-Stack, Stage audit…',
    showPageCount: false,
    fileSuggestions: ['Ancien CV', 'Diplômes', 'Attestations', 'Photo'],
    levels: ['Professionnel', 'Licence', 'Master', 'Doctorat', 'Scolaire'],
    languages: DEFAULT_LANGUAGES,
    formats: ['PDF + Word', 'PDF uniquement', 'Word uniquement'],
    details: [],
    sections: [
      {
        id: 'cv-prestation',
        title: 'Choix de la prestation CV',
        fields: [
          {
            id: 'prestation_cv',
            label: 'Quelle prestation souhaitez-vous ?',
            type: 'radio',
            choices: [
              "Création d'un nouveau CV",
              "Amélioration d'un CV existant",
              'Refonte complète',
              'Traduction du CV'
            ],
            required: true
          }
        ]
      },
      // Cas 1 : Création
      {
        id: 'cv-creation',
        title: 'Cas 1 — Informations pour la création de votre CV',
        showWhen: { fieldId: 'prestation_cv', operator: 'equals', value: "Création d'un nouveau CV" },
        fields: [
          { id: 'cv_nom_prenoms', label: 'Nom et prénoms', type: 'text', required: true },
          { id: 'cv_adresse_ville', label: 'Adresse ou ville de résidence', type: 'text', required: true },
          { id: 'cv_telephone', label: 'Téléphone', type: 'tel', required: true },
          { id: 'cv_email', label: 'Adresse email', type: 'email', required: true },
          { id: 'cv_poste_recherche', label: 'Poste recherché', type: 'text', required: true },
          { id: 'cv_profil', label: 'Profil professionnel (résumé de votre parcours)', type: 'textarea', allowUnknown: true },
          { id: 'cv_formations', label: 'Formations et diplômes', type: 'textarea', placeholder: 'Année, diplôme, établissement, ville…', required: true },
          { id: 'cv_experiences', label: 'Expériences professionnelles', type: 'textarea', placeholder: 'Postes, entreprises, dates, missions…', allowUnknown: true },
          { id: 'cv_comp_techniques', label: 'Compétences techniques', type: 'textarea', allowUnknown: true },
          { id: 'cv_comp_personnelles', label: 'Compétences personnelles (soft skills)', type: 'textarea', allowUnknown: true },
          { id: 'cv_langues', label: 'Langues (et niveau)', type: 'text', placeholder: 'Ex : Français (courant), Anglais (intermédiaire)', allowUnknown: true },
          { id: 'cv_interets', label: 'Centres d’intérêt', type: 'text', allowUnknown: true },
          { id: 'cv_references', label: 'Références professionnelles (facultatif)', type: 'textarea' },
          { id: 'cv_photo', label: 'Photo professionnelle (facultatif)', type: 'file' }
        ]
      },
      // Cas 2 : Amélioration ou Refonte
      {
        id: 'cv-amelioration',
        title: 'Cas 2 — Amélioration ou refonte complète',
        showWhen: { fieldId: 'prestation_cv', operator: 'includes_any', value: ["Amélioration d'un CV existant", 'Refonte complète'] },
        fields: [
          { id: 'cv_existant_fichier', label: 'Téléverser le CV existant (ou joindre à l’étape 3)', type: 'file' },
          { id: 'cv_amelio_poste', label: 'Quel poste recherchez-vous ?', type: 'text', required: true },
          { id: 'cv_infos_actualiser', label: 'Quelles informations souhaitez-vous actualiser ?', type: 'textarea', allowUnknown: true },
          { id: 'cv_conserver_structure', label: 'Souhaitez-vous conserver la structure actuelle ?', type: 'radio', choices: ['Oui', 'Non', 'À l\'appréciation de WEMANTCHE'] },
          { id: 'cv_nouvelle_presentation', label: 'Souhaitez-vous une nouvelle présentation ?', type: 'radio', choices: ['Oui (design moderne)', 'Non (rester sobre)', 'À déterminer'] },
          { id: 'cv_infos_sup', label: 'Quelles informations supplémentaires souhaitez-vous intégrer ?', type: 'textarea', allowUnknown: true }
        ]
      },
      // Cas 3 : Traduction
      {
        id: 'cv-traduction',
        title: 'Cas 3 — Traduction du CV',
        showWhen: { fieldId: 'prestation_cv', operator: 'equals', value: 'Traduction du CV' },
        fields: [
          { id: 'cv_trad_fichier', label: 'Téléverser le CV à traduire (ou joindre à l’étape 3)', type: 'file' },
          { id: 'cv_langue_source', label: 'Langue source', type: 'select', choices: ['Français', 'Anglais', 'Espagnol', 'Allemand', 'Autre'], required: true },
          { id: 'cv_langue_cible', label: 'Langue cible', type: 'select', choices: ['Anglais', 'Français', 'Espagnol', 'Allemand', 'Autre'], required: true },
          { id: 'cv_trad_type', label: 'Traduction simple ou adaptation professionnelle ?', type: 'radio', choices: ['Traduction fidèle', 'Traduction avec adaptation culturelle et professionnelle (CV international)'], required: true },
          { id: 'cv_trad_mise_en_page', label: 'Souhaitez-vous conserver la mise en page ?', type: 'radio', choices: ['Oui', 'Non (moderniser la mise en page)', 'À déterminer'] }
        ]
      }
    ],
    pricingRules: [
      {
        id: 'rule-cv-refonte',
        label: 'Refonte complète & design sur mesure',
        active: true,
        condition: { fieldId: 'prestation_cv', operator: 'equals', value: 'Refonte complète' },
        addAmount: 3000
      },
      {
        id: 'rule-cv-traduction',
        label: 'Traduction professionnelle du CV',
        active: true,
        condition: { fieldId: 'prestation_cv', operator: 'equals', value: 'Traduction du CV' },
        addAmount: 3000
      }
    ]
  },

  // 6. LETTRE DE MOTIVATION
  'dt-lm': {
    description: 'Rédaction personnalisée de lettre de motivation adaptée au poste, stage, formation ou candidature spontanée.',
    indicativeQuote: false,
    showSubjectField: true,
    subjectLabel: 'Objet de la lettre / Poste ciblé',
    subjectPlaceholder: 'Ex : Candidature au poste d’Assistant Comptable',
    showPageCount: false,
    fileSuggestions: ['CV', 'Annonce ou offre'],
    levels: ACADEMIC_LEVELS,
    languages: DEFAULT_LANGUAGES,
    formats: ['PDF + Word', 'Word uniquement', 'PDF uniquement'],
    details: [],
    sections: [
      {
        id: 'lm-questions',
        title: 'Informations pour la lettre de motivation',
        fields: [
          { id: 'lm_objet', label: 'Quel est l’objet de la lettre ?', type: 'text', required: true },
          { id: 'lm_nature', label: 'S’agit-il d’un emploi, d’un stage, d’une formation ou d’une candidature spontanée ?', type: 'radio', choices: ['Emploi', 'Stage', 'Formation / Bourse / Université', 'Candidature spontanée'], required: true },
          { id: 'lm_poste_programme', label: 'Quel poste ou programme ciblez-vous ?', type: 'text', required: true },
          { id: 'lm_entreprise', label: 'Quel est le nom de l’entreprise ou de l’établissement ?', type: 'text', required: true },
          { id: 'lm_destinataire', label: 'À qui la lettre doit-elle être adressée ?', type: 'text', placeholder: 'Nom, titre ou service (ex : Directeur RH)', allowUnknown: true },
          { id: 'lm_motivation', label: 'Pourquoi souhaitez-vous intégrer cette structure ?', type: 'textarea', allowUnknown: true },
          { id: 'lm_qualifications', label: 'Quelles sont vos principales qualifications ?', type: 'textarea', required: true },
          { id: 'lm_cv_dispo', label: 'Disposez-vous d’un CV ?', type: 'radio', choices: ['Oui (à joindre à l\'étape 3)', 'Non'] },
          { id: 'lm_annonce_dispo', label: 'Disposez-vous d’une annonce ou d’une offre de référence ?', type: 'radio', choices: ['Oui (à joindre à l\'étape 3)', 'Non'] },
          { id: 'lm_date_limite', label: 'Quelle est la date limite ?', type: 'date', allowUnknown: true }
        ]
      }
    ],
    pricingRules: []
  },

  // 7. RAPPORT DE STAGE
  'dt-rapport': {
    description: 'Rédaction complète et professionnelle de rapport de stage académique ou professionnel.',
    indicativeQuote: false,
    showSubjectField: true,
    subjectLabel: 'Thème du rapport de stage',
    subjectPlaceholder: 'Ex : Gestion du recouvrement client au sein de la direction financière',
    showPageCount: true,
    fileSuggestions: ['Notes', 'Consignes', 'Documents de stage'],
    levels: ['Scolaire', 'Licence', 'Master', 'Professionnel'],
    languages: DEFAULT_LANGUAGES,
    formats: ['PDF + Word', 'Word uniquement', 'PDF uniquement', 'PDF + Word + PowerPoint'],
    details: [
      { id: 'structure_accueil', label: "Structure d'accueil", type: 'text', required: true }
    ],
    sections: [
      {
        id: 'rapport-academique',
        title: 'Identification académique et entreprise d’accueil',
        fields: [
          { id: 'rap_filiere', label: 'Quelle est votre filière ?', type: 'text', required: true },
          { id: 'rap_etablissement', label: 'Quel est le nom de votre établissement ?', type: 'text', required: true },
          { id: 'rap_structure_accueil', label: 'Quel est le nom de la structure d’accueil ?', type: 'text', required: true },
          { id: 'rap_service', label: 'Dans quel service avez-vous effectué le stage ?', type: 'text', allowUnknown: true },
          { id: 'rap_periode', label: 'Quelle est la période du stage ?', type: 'text', placeholder: 'Ex : Du 1er mars au 31 mai (3 mois)', required: true }
        ]
      },
      {
        id: 'rapport-contenu',
        title: 'Missions, difficultés, compétences et exigences',
        fields: [
          { id: 'rap_missions', label: 'Quelles sont les missions effectuées ?', type: 'textarea', placeholder: 'Détaillez vos tâches quotidiennes et projets confiés…', required: true },
          { id: 'rap_difficultes', label: 'Quelles difficultés avez-vous rencontrées ?', type: 'textarea', allowUnknown: true },
          { id: 'rap_competences', label: 'Quelles compétences avez-vous acquises ?', type: 'textarea', allowUnknown: true },
          { id: 'rap_plan_impose', label: 'Disposez-vous d’un plan imposé ?', type: 'radio', choices: ['Oui', 'Non', 'À déterminer'], required: true },
          {
            id: 'rap_plan_details',
            label: 'Précisez le plan imposé (ou joignez le guide à l’étape 3)',
            type: 'textarea',
            showWhen: { fieldId: 'rap_plan_impose', operator: 'equals', value: 'Oui' }
          },
          { id: 'rap_date_depot', label: 'Quelle est la date de dépôt ?', type: 'date', allowUnknown: true }
        ]
      }
    ],
    pricingRules: []
  },

  // 8. CONTRAT
  'dt-contrat': {
    description: 'Rédaction juridique sur mesure adaptée au droit applicable (notamment droit béninois et espace OHADA).',
    indicativeQuote: true,
    showSubjectField: true,
    subjectLabel: 'Intitulé / Objet du contrat',
    subjectPlaceholder: 'Ex : Contrat de bail commercial à Cotonou',
    showPageCount: true,
    fileSuggestions: ['Modèle existant', 'Documents des parties'],
    levels: [],
    languages: DEFAULT_LANGUAGES,
    formats: ['Word uniquement', 'PDF + Word', 'PDF uniquement'],
    details: [],
    sections: [
      {
        id: 'contrat-type',
        title: 'Type de contrat et droit applicable',
        fields: [
          {
            id: 'type_contrat',
            label: 'Quel type de contrat souhaitez-vous établir ?',
            type: 'select',
            choices: [
              "Contrat de bail à usage d'habitation",
              'Contrat de bail professionnel ou commercial',
              'Contrat de travail',
              'Contrat de prestation de services',
              'Contrat de partenariat',
              'Contrat de vente',
              'Convention',
              'Autre'
            ],
            required: true
          },
          {
            id: 'droit_applicable',
            label: 'Pays / Droit applicable au contrat',
            type: 'select',
            choices: ['Droit béninois (Bénin / OHADA)', 'Autre pays espace OHADA', 'Droit français / européen', 'Autre juridiction', 'À déterminer'],
            required: true
          }
        ]
      },
      // Spécifique Contrat de bail
      {
        id: 'contrat-bail',
        title: 'Informations spécifiques au contrat de bail',
        showWhen: {
          fieldId: 'type_contrat',
          operator: 'includes_any',
          value: ["Contrat de bail à usage d'habitation", 'Contrat de bail professionnel ou commercial']
        },
        fields: [
          { id: 'bail_bailleur', label: 'Identité du bailleur (nom, qualité, adresse, contact)', type: 'textarea', required: true },
          { id: 'bail_locataire', label: 'Identité du locataire (nom, profession, adresse, contact)', type: 'textarea', required: true },
          { id: 'bail_adresse_logement', label: 'Adresse complète du logement ou local', type: 'text', required: true },
          { id: 'bail_nature_logement', label: 'Nature et description du logement / local', type: 'textarea', placeholder: 'Nombre de pièces, équipements, superficie…', allowUnknown: true },
          { id: 'bail_loyer', label: 'Montant du loyer mensuel', type: 'currency', required: true, allowUnknown: true },
          { id: 'bail_caution', label: 'Caution et modalités de versement (avances, dépôt de garantie)', type: 'text', allowUnknown: true },
          { id: 'bail_duree', label: 'Durée du bail', type: 'text', placeholder: 'Ex : 1 an, 2 ans renouvelables…', allowUnknown: true },
          { id: 'bail_charges', label: 'Charges locatives (eau, électricité, entretien, gardiennage…)', type: 'textarea', allowUnknown: true },
          { id: 'bail_renouvellement', label: 'Conditions de renouvellement', type: 'textarea', allowUnknown: true },
          { id: 'bail_resiliation', label: 'Conditions de résiliation et préavis', type: 'textarea', allowUnknown: true }
        ]
      },
      // Spécifique Contrat de travail
      {
        id: 'contrat-travail',
        title: 'Informations spécifiques au contrat de travail',
        showWhen: { fieldId: 'type_contrat', operator: 'equals', value: 'Contrat de travail' },
        fields: [
          { id: 'trav_forme', label: 'Nature du contrat de travail', type: 'select', choices: ['CDI', 'CDD', 'Contrat de stage / apprentissage', 'Consultant / CDD renouvelable', 'À déterminer'] },
          { id: 'trav_poste', label: 'Intitulé du poste et missions principales', type: 'textarea', required: true },
          { id: 'trav_remuneration', label: 'Rémunération brute/nette et avantages', type: 'text', allowUnknown: true },
          { id: 'trav_periode_essai', label: 'Durée de la période d’essai et horaires de travail', type: 'text', allowUnknown: true }
        ]
      },
      // Informations communes
      {
        id: 'contrat-communes',
        title: 'Informations communes et clauses',
        showWhen: {
          fieldId: 'type_contrat',
          operator: 'not_equals',
          value: ["Contrat de bail à usage d'habitation", 'Contrat de bail professionnel ou commercial']
        },
        fields: [
          { id: 'ctr_identite_parties', label: 'Identité des parties (personnes physiques ou sociétés, RCCM/IFU)', type: 'textarea', required: true },
          { id: 'ctr_coordonnees_parties', label: 'Coordonnées des parties', type: 'textarea', allowUnknown: true },
          { id: 'ctr_adresse_parties', label: 'Adresse des parties', type: 'textarea', allowUnknown: true },
          { id: 'ctr_objet', label: 'Objet précis du contrat', type: 'textarea', required: true },
          { id: 'ctr_date_effet', label: 'Date de prise d’effet', type: 'date', allowUnknown: true },
          { id: 'ctr_duree', label: 'Durée du contrat', type: 'text', allowUnknown: true },
          { id: 'ctr_obligations', label: 'Obligations de chaque partie', type: 'textarea', allowUnknown: true },
          { id: 'ctr_conditions_fin', label: 'Conditions financières', type: 'textarea', allowUnknown: true },
          { id: 'ctr_paiement', label: 'Modalités de paiement', type: 'textarea', allowUnknown: true },
          { id: 'ctr_resiliation', label: 'Conditions de résiliation', type: 'textarea', allowUnknown: true }
        ]
      },
      {
        id: 'contrat-clauses-docs',
        title: 'Clauses particulières et pièces de référence',
        fields: [
          { id: 'ctr_clauses_particulieres', label: 'Clauses particulières (confidentialité, exclusivité, pénalités, arbitrage…)', type: 'textarea', allowUnknown: true },
          { id: 'ctr_docs_reference', label: 'Disposez-vous de documents de référence (ancien contrat, pièces d’identité, statuts) ?', type: 'radio', choices: ['Oui (à joindre à l\'étape 3)', 'Non'] }
        ]
      }
    ],
    pricingRules: []
  },

  // 9. FACTURE / DEVIS
  'dt-devis': {
    description: 'Élaboration professionnelle de facture ou devis avec tableau détaillé des produits/prestations, remises, taxes et charte entreprise.',
    indicativeQuote: false,
    showSubjectField: true,
    subjectLabel: 'Objet ou référence de la facture / du devis',
    subjectPlaceholder: 'Ex : Devis de prestation informatique pour Société ABC',
    showPageCount: false,
    fileSuggestions: ['Logo', 'Liste des produits et services'],
    levels: [],
    languages: DEFAULT_LANGUAGES,
    formats: ['PDF + Word', 'PDF + Word + Excel', 'PDF uniquement'],
    details: [],
    sections: [
      {
        id: 'fd-type',
        title: 'Nature du document',
        fields: [
          { id: 'type_document_compta', label: 'Quel document souhaitez-vous établir ?', type: 'radio', choices: ['Facture', 'Devis'], required: true }
        ]
      },
      {
        id: 'fd-parties',
        title: 'Émetteur et client',
        fields: [
          { id: 'fd_entreprise', label: 'Nom de l’entreprise ou du prestataire', type: 'text', required: true },
          { id: 'fd_adresse_pro', label: 'Adresse professionnelle (et IFU / RCCM si applicable)', type: 'text', required: true },
          { id: 'fd_coord_pro', label: 'Coordonnées professionnelles (téléphone, email, site)', type: 'text', required: true },
          { id: 'fd_client_nom', label: 'Nom du client (particulier ou société)', type: 'text', required: true },
          { id: 'fd_client_adresse', label: 'Adresse du client', type: 'text', allowUnknown: true }
        ]
      },
      {
        id: 'fd-lignes',
        title: 'Produits / Prestations, remises et taxes',
        description: 'Ajoutez autant de lignes de produits ou prestations que nécessaire.',
        fields: [
          {
            id: 'fd_lignes_prestations',
            label: 'Détail des produits ou prestations (description, quantité, prix unitaire, remise)',
            type: 'line_items',
            required: true
          },
          { id: 'fd_remise_globale', label: 'Remise globale éventuelle', type: 'text', placeholder: 'Ex : 5 % ou 10 000 FCFA ou Aucune', allowUnknown: true },
          { id: 'fd_taxes', label: 'Taxes applicables', type: 'text', placeholder: 'Ex : TVA 18 %, Exonéré, À déterminer…', allowUnknown: true },
          { id: 'fd_conditions_paiement', label: 'Conditions de paiement', type: 'textarea', placeholder: 'Ex : 50 % à la commande, 50 % à la livraison, Mobile Money / Virement…', allowUnknown: true },
          { id: 'fd_logo', label: 'Logo de l’entreprise (facultatif ici, ou à l’étape 3)', type: 'file' },
          { id: 'fd_style', label: 'Style de présentation souhaité', type: 'select', choices: ['Corporate classique', 'Moderne & coloré', 'Épuré / Minimaliste', 'À déterminer'], allowUnknown: true }
        ]
      }
    ],
    pricingRules: []
  },

  // 10. ATTESTATION
  'dt-attestation': {
    description: 'Rédaction soignée d’attestation officielle (travail, stage, formation, participation, résidence, présence…).',
    indicativeQuote: false,
    showSubjectField: true,
    subjectLabel: 'Objet de l’attestation',
    subjectPlaceholder: 'Ex : Attestation de fin de stage de Mlle Kossi',
    showPageCount: false,
    fileSuggestions: ['Modèle', 'Logo', 'Informations utiles'],
    levels: [],
    languages: DEFAULT_LANGUAGES,
    formats: ['PDF + Word', 'Word uniquement', 'PDF uniquement'],
    details: [],
    sections: [
      {
        id: 'att-type',
        title: 'Type d’attestation',
        fields: [
          {
            id: 'type_attestation',
            label: 'Quel type d’attestation souhaitez-vous ?',
            type: 'select',
            choices: [
              'Attestation de travail',
              'Attestation de stage',
              'Attestation de formation',
              'Attestation de participation',
              'Attestation de résidence',
              'Attestation de présence',
              'Autre'
            ],
            required: true
          },
          {
            id: 'att_autre_precis',
            label: 'Précisez le type d’attestation souhaité',
            type: 'text',
            showWhen: { fieldId: 'type_attestation', operator: 'equals', value: 'Autre' }
          }
        ]
      },
      {
        id: 'att-details',
        title: 'Informations à faire figurer sur l’attestation',
        fields: [
          { id: 'att_beneficiaire', label: 'Nom et prénoms du bénéficiaire', type: 'text', required: true },
          { id: 'att_structure', label: 'Nom de la structure émettrice', type: 'text', required: true },
          { id: 'att_fonction_benef', label: 'Fonction ou qualité du bénéficiaire', type: 'text', allowUnknown: true },
          { id: 'att_objet', label: 'Objet précis de l’attestation', type: 'textarea', required: true },
          { id: 'att_periode', label: 'Période concernée', type: 'text', placeholder: 'Ex : Du 1er juin au 31 août 2026', allowUnknown: true },
          { id: 'att_date_etablissement', label: 'Date d’établissement souhaitée', type: 'date', allowUnknown: true },
          { id: 'att_signataire_nom', label: 'Nom du signataire', type: 'text', allowUnknown: true },
          { id: 'att_signataire_fonction', label: 'Fonction du signataire', type: 'text', placeholder: 'Ex : Directeur Général, Chef du personnel…', allowUnknown: true },
          { id: 'att_logo_cachet', label: 'Logo et cachet éventuels (facultatif ici, ou à l’étape 3)', type: 'file' }
        ]
      }
    ],
    pricingRules: []
  },

  // 11. BUSINESS PLAN (MODULE PROFESSIONNEL APPROFONDI)
  'dt-bp': {
    description: 'Module professionnel approfondi adapté à votre secteur d’activité (16 secteurs), plan financier guidé et dossier bancaire ou investisseur.',
    indicativeQuote: true,
    showSubjectField: true,
    subjectLabel: 'Nom du projet ou de l’entreprise',
    subjectPlaceholder: 'Ex : GreenFoods Bénin — Unité de transformation agroalimentaire',
    showPageCount: true,
    fileSuggestions: ['Étude de marché', 'Devis', 'Données financières'],
    levels: [],
    languages: DEFAULT_LANGUAGES,
    formats: ['PDF + Word + Excel', 'PDF + Word', 'PDF + Word + PowerPoint', 'PDF uniquement'],
    details: [],
    sections: buildBusinessPlanSections(),
    pricingRules: [
      {
        id: 'rule-bp-complet',
        label: 'Accompagnement complet depuis la structuration de l’idée',
        active: true,
        condition: { fieldId: 'bp_niveau_accompagnement', operator: 'equals', value: 'J\'ai seulement une idée' },
        addAmount: 25000
      },
      {
        id: 'rule-bp-financement',
        label: 'Dossier bancaire / investisseur avec prévisions détaillées',
        active: true,
        condition: {
          fieldId: 'bp_niveau_document',
          operator: 'includes_any',
          value: [
            'Business plan avec prévisions financières détaillées',
            'Business plan destiné à une demande de financement',
            'Business plan destiné à un investisseur'
          ]
        },
        addAmount: 15000
      }
    ]
  },

  // 12. PRÉSENTATION
  'dt-ppt': {
    description: 'Conception de présentations PowerPoint percutantes (soutenances, pitch decks, séminaires) avec fichier modifiable.',
    indicativeQuote: false,
    showSubjectField: true,
    subjectLabel: 'Thème de la présentation',
    subjectPlaceholder: 'Ex : Soutenance de fin de Master en Finance',
    showPageCount: false,
    fileSuggestions: ['Document source', 'Logo', 'Images'],
    levels: ACADEMIC_LEVELS,
    languages: DEFAULT_LANGUAGES,
    formats: ['PDF + Word + PowerPoint', 'PDF uniquement'],
    details: [],
    sections: [
      {
        id: 'ppt-questions',
        title: 'Paramètres de la présentation',
        fields: [
          { id: 'ppt_objectif', label: 'Quel est l’objectif de la présentation ?', type: 'textarea', required: true },
          { id: 'ppt_public', label: 'À quel public est-elle destinée ?', type: 'text', placeholder: 'Jury universitaire, investisseurs, équipe de direction, clients…', required: true },
          { id: 'ppt_contexte', label: 'Dans quel contexte sera-t-elle présentée ?', type: 'select', choices: ['Soutenance académique', 'Réunion professionnelle / Pitch', 'Séminaire / Conférence', 'Cours / Formation', 'Autre'], required: true },
          { id: 'ppt_nb_diapos', label: 'Combien de diapositives souhaitez-vous ?', type: 'quantity', placeholder: 'Ex : 15 diapositives', required: true, allowUnknown: true },
          { id: 'ppt_duree', label: 'Quelle est la durée de présentation prévue ?', type: 'text', placeholder: 'Ex : 15 minutes', allowUnknown: true },
          { id: 'ppt_style', label: 'Quel style graphique préférez-vous ?', type: 'select', choices: ['Corporate & institutionnel', 'Moderne & créatif', 'Minimaliste & épuré', 'Académique sobre', 'À déterminer'], allowUnknown: true },
          { id: 'ppt_source_dispo', label: 'Disposez-vous d’un document source ?', type: 'radio', choices: ['Oui (à joindre à l\'étape 3)', 'Non, contenu à concevoir'] },
          { id: 'ppt_animations', label: 'Souhaitez-vous des animations ?', type: 'radio', choices: ['Oui (sobres et professionnelles)', 'Non (statique)', 'À déterminer'] },
          { id: 'ppt_medias', label: 'Souhaitez-vous intégrer des vidéos, images ou graphiques ?', type: 'checkbox_group', choices: ['Images & icônes', 'Graphiques & tableaux de données', 'Vidéos intégrées', 'Aucun média particulier'] },
          { id: 'ppt_modifiable', label: 'Souhaitez-vous un fichier PowerPoint modifiable (.pptx) ?', type: 'radio', choices: ['Oui (.pptx + PDF)', 'Non (PDF suffit)'], required: true }
        ]
      }
    ],
    pricingRules: []
  },

  // 13. PROJET (MODULE PROFESSIONNEL DE MONTAGE DE PROJETS)
  'dt-projet': {
    description: 'Module complet de montage et structuration de projets (18 catégories spécialisées, cadre logique, budget et financement).',
    indicativeQuote: true,
    showSubjectField: true,
    subjectLabel: 'Titre du projet',
    subjectPlaceholder: 'Ex : Projet d’accès à l’eau potable dans la commune de Tori-Bossito',
    showPageCount: true,
    fileSuggestions: ['Note conceptuelle', 'Études', 'Budget', 'Rapports'],
    levels: [],
    languages: DEFAULT_LANGUAGES,
    formats: ['PDF + Word', 'PDF + Word + Excel', 'PDF + Word + PowerPoint', 'Word uniquement'],
    details: [],
    sections: buildProjetSections(),
    pricingRules: [
      {
        id: 'rule-projet-cadre-logique',
        label: 'Dossier complet bailleur / cadre logique & budget détaillé',
        active: true,
        condition: {
          fieldId: 'proj_niveau_document',
          operator: 'includes_any',
          value: [
            'Projet destiné à un bailleur de fonds',
            'Projet de développement avec cadre logique et budget détaillé'
          ]
        },
        addAmount: 20000
      },
      {
        id: 'rule-projet-idee-seule',
        label: 'Accompagnement intégral depuis le montage de l’idée',
        active: true,
        condition: {
          fieldId: 'proj_niveau_accompagnement',
          operator: 'equals',
          value: 'J\'ai seulement une idée et je souhaite être accompagné depuis le début'
        },
        addAmount: 20000
      }
    ]
  },

  // 14. RELECTURE + CORRECTION
  'dt-relecture': {
    description: 'Correction orthographique, grammaticale, syntaxique, reformulation et vérification de la cohérence de tout document.',
    indicativeQuote: false,
    showSubjectField: true,
    subjectLabel: 'Titre ou thème du document à corriger',
    subjectPlaceholder: 'Ex : Mémoire de Master en Droit des Affaires',
    showPageCount: true,
    fileSuggestions: ['Document à corriger'],
    levels: ACADEMIC_LEVELS,
    languages: DEFAULT_LANGUAGES,
    formats: ['Word uniquement', 'PDF + Word', 'PDF uniquement'],
    details: [],
    sections: [
      {
        id: 'rel-questions',
        title: 'Détails de la relecture et correction',
        fields: [
          { id: 'rel_type_doc', label: 'Quel type de document souhaitez-vous faire corriger ?', type: 'text', placeholder: 'Mémoire, rapport, article, roman, dossier professionnel…', required: true },
          { id: 'rel_langue_doc', label: 'Dans quelle langue est-il rédigé ?', type: 'select', choices: ['Français', 'Anglais', 'Espagnol', 'Autre'], required: true },
          {
            id: 'rel_types_correction',
            label: 'Quel type de correction souhaitez-vous ? (choix multiples)',
            type: 'checkbox_group',
            choices: [
              'Correction orthographique',
              'Correction grammaticale',
              'Correction syntaxique',
              'Amélioration du style rédactionnel',
              'Reformulation',
              'Amélioration de la cohérence',
              'Vérification de la structure',
              'Correction complète'
            ],
            required: true
          },
          { id: 'rel_conserver_contenu', label: 'Souhaitez-vous conserver intégralement le contenu ?', type: 'radio', choices: ['Oui (correction sans modifier le fond)', 'Non (reformulation / enrichissement autorisé)', 'À déterminer'], required: true },
          { id: 'rel_conserver_structure', label: 'Souhaitez-vous conserver la structure actuelle ?', type: 'radio', choices: ['Oui', 'Non (réorganisation possible)', 'À déterminer'] },
          { id: 'rel_guide_dispo', label: 'Disposez-vous d’un guide de rédaction ?', type: 'radio', choices: ['Oui (à joindre à l\'étape 3)', 'Non'] },
          { id: 'rel_date_limite', label: 'Quelle est la date limite ?', type: 'date', allowUnknown: true }
        ]
      }
    ],
    pricingRules: [
      {
        id: 'rule-rel-reformulation',
        label: 'Reformulation approfondie & amélioration stylistique',
        active: true,
        condition: { fieldId: 'rel_types_correction', operator: 'includes_any', value: ['Reformulation', 'Correction complète'] },
        addAmount: 5000
      }
    ]
  },

  // 15. MISE EN FORME
  'dt-mise-en-forme': {
    description: 'Mise en page professionnelle, page de garde, sommaire automatique, tableaux, graphiques et en-têtes/pieds de page.',
    indicativeQuote: false,
    showSubjectField: true,
    subjectLabel: 'Titre du document à mettre en forme',
    subjectPlaceholder: 'Ex : Rapport d’activités annuel 2025',
    showPageCount: true,
    fileSuggestions: ['Document original', 'Guide de rédaction'],
    levels: ACADEMIC_LEVELS,
    languages: DEFAULT_LANGUAGES,
    formats: ['Word et PDF', 'Word', 'PDF'],
    details: [],
    sections: [
      {
        id: 'mef-questions',
        title: 'Paramètres de mise en forme',
        fields: [
          { id: 'mef_type_doc', label: 'Quel type de document souhaitez-vous mettre en forme ?', type: 'text', placeholder: 'Mémoire, thèse, rapport, livre, manuel de procédures…', required: true },
          { id: 'mef_redige', label: 'Le contenu est-il entièrement rédigé ?', type: 'radio', choices: ['Oui', 'Partiellement', 'Non'], required: true },
          { id: 'mef_guide', label: 'Disposez-vous d’un guide de présentation ?', type: 'radio', choices: ['Oui (à joindre à l\'étape 3)', 'Non'] },
          { id: 'mef_page_garde', label: 'Souhaitez-vous une page de garde ?', type: 'radio', choices: ['Oui', 'Non'] },
          { id: 'mef_tdm', label: 'Souhaitez-vous une table des matières automatique ?', type: 'radio', choices: ['Oui', 'Non'] },
          { id: 'mef_tableaux', label: 'Faut-il intégrer des tableaux ?', type: 'radio', choices: ['Oui', 'Non', 'À vérifier selon le texte'] },
          { id: 'mef_graphiques', label: 'Faut-il intégrer des graphiques ?', type: 'radio', choices: ['Oui', 'Non', 'À vérifier selon le texte'] },
          { id: 'mef_images', label: 'Faut-il intégrer des images ?', type: 'radio', choices: ['Oui', 'Non'] },
          { id: 'mef_entetes', label: 'Faut-il ajouter des en-têtes et pieds de page ?', type: 'radio', choices: ['Oui (avec numérotation de pages)', 'Non'] },
          { id: 'mef_format_final', label: 'Quel format final souhaitez-vous ?', type: 'radio', choices: ['Word', 'PDF', 'Word et PDF'], required: true }
        ]
      }
    ],
    pricingRules: []
  },

  // 16. EXPOSÉ (LIVRE / ŒUVRE)
  'dt-expose-livre': {
    description: 'Résumé structuré, analyse littéraire, commentaire ou étude critique d’un livre ou d’une œuvre au programme.',
    indicativeQuote: false,
    showSubjectField: true,
    subjectLabel: "Titre du livre ou de l'œuvre",
    subjectPlaceholder: 'Ex : Sous l’orage de Seydou Badian',
    showPageCount: true,
    fileSuggestions: ['Livre', 'Œuvre', 'Consignes'],
    levels: ['Scolaire', 'Licence', 'Master', 'Professionnel'],
    languages: DEFAULT_LANGUAGES,
    formats: ['PDF + Word', 'PDF + Word + PowerPoint', 'PDF uniquement', 'Word uniquement'],
    details: [
      { id: 'auteur_oeuvre', label: "Auteur de l'œuvre", type: 'text', required: true }
    ],
    sections: [
      {
        id: 'livre-questions',
        title: "Informations sur le livre ou l'œuvre",
        fields: [
          { id: 'oeuvre_auteur', label: 'Qui est l’auteur ?', type: 'text', required: true },
          { id: 'oeuvre_nature', label: 'Quelle est la nature de l’œuvre ?', type: 'select', choices: ['Roman', 'Pièce de théâtre', 'Recueil de poésie', 'Nouvelle / Conte', 'Essai / Biographie', 'Œuvre cinématographique / artistique', 'Autre'], required: true },
          { id: 'oeuvre_matiere', label: 'Quelle est la matière concernée ?', type: 'text', placeholder: 'Ex : Français, Littérature, Philosophie…', required: true },
          {
            id: 'oeuvre_type_travail',
            label: 'Quel type de travail est attendu ?',
            type: 'checkbox_group',
            choices: ['Résumé', 'Analyse littéraire', 'Commentaire', 'Étude thématique', 'Étude critique'],
            required: true
          },
          { id: 'oeuvre_pdf_dispo', label: 'Disposez-vous du livre en PDF ?', type: 'radio', choices: ['Oui (à joindre à l\'étape 3)', 'Non'] },
          { id: 'oeuvre_plan_impose', label: 'Avez-vous un plan imposé ?', type: 'radio', choices: ['Oui', 'Non', 'Je ne sais pas encore'], required: true },
          {
            id: 'oeuvre_plan_details',
            label: 'Précisez le plan imposé par votre enseignant',
            type: 'textarea',
            showWhen: { fieldId: 'oeuvre_plan_impose', operator: 'equals', value: 'Oui' }
          },
          { id: 'oeuvre_date_limite', label: 'Quelle est la date limite ?', type: 'date', allowUnknown: true }
        ]
      }
    ],
    pricingRules: []
  },

  // FALLBACKS COMPATIBILITÉ LEGACY (si présents dans une ancienne base)
  'dt-etude': {
    description: 'Étude sectorielle, analyse de marché, benchmark concurrentiel et recommandations opérationnelles.',
    indicativeQuote: true,
    showSubjectField: true,
    subjectLabel: "Objet de l'étude de marché",
    subjectPlaceholder: 'Ex : Lancement d’une marque de jus naturels à Cotonou',
    showPageCount: true,
    fileSuggestions: ['Cahier des charges', 'Données existantes'],
    levels: ['Professionnel', 'Master', 'Licence'],
    languages: DEFAULT_LANGUAGES,
    formats: ['PDF + Word + Excel', 'PDF + Word', 'PDF uniquement'],
    details: [
      { id: 'zone_geo', label: 'Zone géographique étudiée', type: 'text', required: true }
    ],
    sections: [
      {
        id: 'etude-questions',
        title: 'Périmètre de l’étude',
        fields: [
          { id: 'etude_zone', label: 'Zone géographique étudiée', type: 'text', required: true },
          { id: 'etude_cible', label: 'Clientèle / Segment cible', type: 'textarea', allowUnknown: true },
          { id: 'etude_objectifs', label: 'Objectifs et décisions attendues de l’étude', type: 'textarea', required: true }
        ]
      }
    ],
    pricingRules: []
  }
};

export function getDefaultQuestionnaireTemplate(docTypeId: string, docTypeName = ''): DocTypeDefaultTemplate {
  const id = String(docTypeId || '').trim().toLowerCase();
  if (TEMPLATES_BY_ID[id]) {
    return TEMPLATES_BY_ID[id];
  }

  const name = String(docTypeName || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  if (name.includes('livre') || name.includes('oeuvre')) return TEMPLATES_BY_ID['dt-expose-livre'];
  if (name.includes('mini memoire')) return TEMPLATES_BY_ID['dt-mini-memoire'];
  if (name.includes('memoire')) return TEMPLATES_BY_ID['dt-memoire'];
  if (name.includes('these') || name.includes('doctorat')) return TEMPLATES_BY_ID['dt-these'];
  if (name.includes('expose')) return TEMPLATES_BY_ID['dt-expose'];
  if (name.includes('business plan')) return TEMPLATES_BY_ID['dt-bp'];
  if (name === 'cv' || name.includes('cv ')) return TEMPLATES_BY_ID['dt-cv'];
  if (name.includes('motivation')) return TEMPLATES_BY_ID['dt-lm'];
  if (name.includes('rapport')) return TEMPLATES_BY_ID['dt-rapport'];
  if (name.includes('contrat') || name.includes('juridique')) return TEMPLATES_BY_ID['dt-contrat'];
  if (name.includes('facture') || name.includes('devis')) return TEMPLATES_BY_ID['dt-devis'];
  if (name.includes('attestation')) return TEMPLATES_BY_ID['dt-attestation'];
  if (name.includes('presentation') || name.includes('powerpoint')) return TEMPLATES_BY_ID['dt-ppt'];
  if (name.includes('projet')) return TEMPLATES_BY_ID['dt-projet'];
  if (name.includes('relecture') || name.includes('correction')) return TEMPLATES_BY_ID['dt-relecture'];
  if (name.includes('mise en forme')) return TEMPLATES_BY_ID['dt-mise-en-forme'];
  if (name.includes('etude')) return TEMPLATES_BY_ID['dt-etude'];

  return {
    description: 'Document personnalisé rédigé selon vos consignes précises.',
    indicativeQuote: false,
    showSubjectField: true,
    subjectLabel: 'Sujet ou intitulé du document',
    subjectPlaceholder: 'Décrivez l’objet principal de votre document',
    showPageCount: true,
    fileSuggestions: ['Consignes', 'Documents de référence'],
    levels: ACADEMIC_LEVELS,
    languages: DEFAULT_LANGUAGES,
    formats: ALL_FORMATS,
    details: [],
    sections: [
      {
        id: 'custom-general',
        title: 'Informations sur votre document',
        fields: [
          { id: 'contexte_domaine', label: 'Domaine / Secteur concerné', type: 'text', allowUnknown: true },
          { id: 'objectif_doc', label: 'Objectif principal du document', type: 'textarea', required: true },
          { id: 'date_limite', label: 'Date limite souhaitée', type: 'date', allowUnknown: true }
        ]
      }
    ],
    pricingRules: []
  };
}
