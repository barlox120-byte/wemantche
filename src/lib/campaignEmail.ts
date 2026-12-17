export type CampaignAudienceType =
  | 'everyone'
  | 'all_clients'
  | 'newsletter'
  | 'catalog_buyers'
  | 'custom_buyers'
  | 'prospects'
  | 'admins'
  | 'custom_list';

export type CampaignTypeKey =
  | 'marketing'
  | 'newsletter'
  | 'promo'
  | 'annonce'
  | 'relance'
  | 'editorial';

export const CAMPAIGN_TYPE_OPTIONS: Array<{ value: CampaignTypeKey; label: string }> = [
  { value: 'marketing', label: 'Campagne marketing' },
  { value: 'promo', label: 'Offre & Code promo' },
  { value: 'newsletter', label: 'Newsletter périodique' },
  { value: 'annonce', label: 'Annonce & Nouveauté' },
  { value: 'relance', label: 'Relance clients / prospects' },
  { value: 'editorial', label: 'Article & Conseils blog' },
];

export const AUDIENCE_OPTIONS: Array<{ value: CampaignAudienceType; label: string; desc: string }> = [
  {
    value: 'everyone',
    label: 'Toute la base (Clients + Newsletter)',
    desc: 'Tous les clients inscrits, acheteurs et abonnés actifs à la newsletter',
  },
  {
    value: 'all_clients',
    label: 'Tous les clients & acheteurs',
    desc: 'Comptes clients actifs + acheteurs catalogue & commandes sur mesure',
  },
  {
    value: 'newsletter',
    label: 'Abonnés Newsletter uniquement',
    desc: 'Visiteurs et clients inscrits via le formulaire newsletter du site',
  },
  {
    value: 'catalog_buyers',
    label: 'Acheteurs catalogue',
    desc: 'Clients ayant au moins une commande catalogue payée',
  },
  {
    value: 'custom_buyers',
    label: 'Clients sur mesure',
    desc: 'Clients ayant déposé une demande de rédaction sur mesure',
  },
  {
    value: 'prospects',
    label: 'Inscrits sans commande',
    desc: 'Comptes clients actifs n’ayant pas encore passé commande',
  },
  {
    value: 'admins',
    label: 'Équipe d’administration',
    desc: 'Administrateurs, rédacteurs, support et modérateurs',
  },
  {
    value: 'custom_list',
    label: 'Liste personnalisée uniquement',
    desc: 'Uniquement les adresses email saisies ou importées manuellement',
  },
];

export interface CampaignPreset {
  label: string;
  campaignType: CampaignTypeKey;
  audience: CampaignAudienceType;
  subject: string;
  preheader: string;
  heading: string;
  bodyText: string;
  ctaLabel: string;
  ctaUrl: string;
}

export const CAMPAIGN_PRESETS: CampaignPreset[] = [
  {
    label: 'Promo Catalogue',
    campaignType: 'promo',
    audience: 'everyone',
    subject: 'Offre spéciale {{nom}} : -10 % sur nos modèles WEMANTCHE',
    preheader: 'Profitez de -10 % immédiats avec le code WELCOME10 sur tout le catalogue',
    heading: 'Des modèles prêts à l’emploi pour gagner du temps',
    bodyText:
      "Bonjour {{nom}},\n\nProfitez d'une sélection de mémoires, rapports de stage, exposés et business plans rédigés par nos spécialistes et téléchargeables immédiatement en Word et PDF.\n\nUtilisez le code WELCOME10 lors de votre passage en caisse pour bénéficier de 10 % de réduction.",
    ctaLabel: 'Découvrir le catalogue',
    ctaUrl: '/catalogue',
  },
  {
    label: 'Rédaction Sur Mesure',
    campaignType: 'marketing',
    audience: 'all_clients',
    subject: 'Confiez-nous la rédaction de votre document sur mesure',
    preheader: 'Devis instantané en FCFA et délais Express, Standard ou Prolongé',
    heading: 'Votre document académique ou professionnel rédigé de A à Z',
    bodyText:
      'Bonjour {{nom}},\n\nVous préparez un mémoire, une thèse, un rapport de stage ou un business plan ? Notre équipe vous accompagne de la problématique jusqu’à la mise en forme finale avec contrôle anti-plagiat et révision gratuite sous 7 jours.\n\nObtenez votre estimation instantanée en ligne en moins de 2 minutes.',
    ctaLabel: 'Configurer ma commande',
    ctaUrl: '/commande-sur-mesure',
  },
  {
    label: 'Newsletter Mensuelle',
    campaignType: 'newsletter',
    audience: 'newsletter',
    subject: 'Newsletter WEMANTCHE : nouveaux modèles, guides & astuces',
    preheader: 'Les nouveautés académiques et professionnelles du mois chez WEMANTCHE REDACTION',
    heading: 'Les nouveautés de votre plateforme WEMANTCHE',
    bodyText:
      'Bonjour {{nom}},\n\nVoici les dernières nouveautés ajoutées ce mois-ci sur WEMANTCHE REDACTION : de nouveaux modèles vérifiés dans le catalogue, des fiches méthodologiques gratuites sur le blog et de nouveaux créneaux express pour vos urgences.\n\nParcourez nos ressources dès maintenant.',
    ctaLabel: 'Explorer les nouveautés',
    ctaUrl: '/catalogue',
  },
  {
    label: 'Nouvel Article Blog',
    campaignType: 'editorial',
    audience: 'everyone',
    subject: 'Nouveaux conseils méthodologiques sur le blog WEMANTCHE',
    preheader: 'Guides pratiques pour réussir votre soutenance, mémoire ou dossier financier',
    heading: 'Nos derniers guides pratiques pour réussir vos projets',
    bodyText:
      'Bonjour {{nom}},\n\nDécouvrez nos nouveaux articles méthodologiques rédigés par notre équipe à Cotonou : comment formuler une problématique solide, structurer un plan financier crédible et préparer sereinement votre soutenance.',
    ctaLabel: 'Lire le blog WEMANTCHE',
    ctaUrl: '/blog',
  },
  {
    label: 'Relance Prospects',
    campaignType: 'relance',
    audience: 'prospects',
    subject: '{{nom}}, finalisez votre projet avec -10 % sur votre première commande',
    preheader: 'Un coup de pouce pour démarrer votre mémoire, CV ou business plan',
    heading: 'Besoin d’un accompagnement pour votre document ?',
    bodyText:
      'Bonjour {{nom}},\n\nVous avez créé votre compte sur WEMANTCHE REDACTION et nous sommes prêts à vous accompagner. Que vous cherchiez un modèle prêt à adapter ou une rédaction 100 % personnalisée, notre équipe répond sous 24 heures.\n\nCode privilège : WELCOME10 (-10 % sur le catalogue).',
    ctaLabel: 'Démarrer maintenant',
    ctaUrl: '/commande-sur-mesure',
  },
  {
    label: 'Préparation Soutenance',
    campaignType: 'annonce',
    audience: 'catalog_buyers',
    subject: 'Préparez votre soutenance : PowerPoint, relecture & anti-plagiat',
    preheader: 'Transformez votre mémoire ou rapport en présentation percutante',
    heading: 'Passez votre soutenance en toute sérénité',
    bodyText:
      'Bonjour {{nom}},\n\nLa soutenance approche ? Complétez votre dossier avec nos prestations ciblées : conception de diapositives PowerPoint professionnelles, correction orthographique et stylistique, ou rapport d’originalité anti-plagiat.',
    ctaLabel: 'Commander une finition',
    ctaUrl: '/commande-sur-mesure',
  },
];

export function isValidCampaignEmail(email: string): boolean {
  const clean = String(email || '').trim();
  return clean.length > 3 && clean.length <= 180 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean);
}

export function parseEmailInputList(raw: string): string[] {
  return Array.from(
    new Set(
      String(raw || '')
        .split(/[\s,;]+/)
        .map(s => s.trim().toLowerCase())
        .filter(isValidCampaignEmail)
    )
  );
}

export function interpolateCampaignTokens(
  text: string,
  recipient: { name?: string; email?: string }
): string {
  const safeName = String(recipient.name || '').trim() || 'Client';
  const safeEmail = String(recipient.email || '').trim();
  return String(text || '')
    .replace(/\{\{\s*nom\s*\}\}/gi, safeName)
    .replace(/\{\{\s*email\s*\}\}/gi, safeEmail);
}

export function sanitizeCampaignUrl(rawUrl: string, appUrl = ''): string {
  const val = String(rawUrl || '').trim();
  if (!val) return '';
  if (val.startsWith('/') && !val.startsWith('//')) {
    const base = appUrl.replace(/\/+$/, '');
    return base ? `${base}${val}` : val;
  }
  try {
    const parsed = new URL(val);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    // Reject javascript:, data:, etc.
  }
  return '';
}
