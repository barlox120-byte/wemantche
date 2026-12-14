import { Auth } from './auth';

export interface VisitorGeo {
  country: string;
  country_code: string;
  region: string;
  city: string;
}

const GEO_CACHE_KEY = 'wm_geo_cache_v1';
const GEO_CACHE_TTL_MS = 30 * 60 * 1000;
const SESSION_KEY = 'wm_visit_sid_v1';
const VISITOR_KEY = 'wm_visitor_id_v1';

const TIMEZONE_GEO_FALLBACK: Record<string, { code: string; city: string }> = {
  'Africa/Porto-Novo': { code: 'BJ', city: 'Cotonou / Porto-Novo' },
  'Africa/Lome': { code: 'TG', city: 'Lomé' },
  'Africa/Abidjan': { code: 'CI', city: 'Abidjan' },
  'Africa/Dakar': { code: 'SN', city: 'Dakar' },
  'Africa/Ouagadougou': { code: 'BF', city: 'Ouagadougou' },
  'Africa/Bamako': { code: 'ML', city: 'Bamako' },
  'Africa/Niamey': { code: 'NE', city: 'Niamey' },
  'Africa/Conakry': { code: 'GN', city: 'Conakry' },
  'Africa/Douala': { code: 'CM', city: 'Douala / Yaoundé' },
  'Africa/Libreville': { code: 'GA', city: 'Libreville' },
  'Africa/Brazzaville': { code: 'CG', city: 'Brazzaville' },
  'Africa/Kinshasa': { code: 'CD', city: 'Kinshasa' },
  'Africa/Lubumbashi': { code: 'CD', city: 'Lubumbashi' },
  'Africa/Ndjamena': { code: 'TD', city: 'N’Djamena' },
  'Africa/Bangui': { code: 'CF', city: 'Bangui' },
  'Africa/Nouakchott': { code: 'MR', city: 'Nouakchott' },
  'Africa/Casablanca': { code: 'MA', city: 'Casablanca' },
  'Africa/Algiers': { code: 'DZ', city: 'Alger' },
  'Africa/Tunis': { code: 'TN', city: 'Tunis' },
  'Africa/Antananarivo': { code: 'MG', city: 'Antananarivo' },
  'Africa/Lagos': { code: 'NG', city: 'Lagos' },
  'Africa/Accra': { code: 'GH', city: 'Accra' },
  'Africa/Kigali': { code: 'RW', city: 'Kigali' },
  'Africa/Bujumbura': { code: 'BI', city: 'Bujumbura' },
  'Europe/Paris': { code: 'FR', city: 'Paris' },
  'Europe/Brussels': { code: 'BE', city: 'Bruxelles' },
  'Europe/Zurich': { code: 'CH', city: 'Zurich / Genève' },
  'Europe/London': { code: 'GB', city: 'Londres' },
  'Europe/Berlin': { code: 'DE', city: 'Berlin' },
  'Europe/Madrid': { code: 'ES', city: 'Madrid' },
  'Europe/Rome': { code: 'IT', city: 'Rome' },
  'America/Toronto': { code: 'CA', city: 'Toronto' },
  'America/Montreal': { code: 'CA', city: 'Montréal' },
  'America/New_York': { code: 'US', city: 'New York' },
  'America/Chicago': { code: 'US', city: 'Chicago' },
  'America/Los_Angeles': { code: 'US', city: 'Los Angeles' },
};

let geoInFlight: Promise<VisitorGeo> | null = null;
let lastTrackedKey = '';
let lastTrackedAt = 0;

function randomId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function getVisitSessionId(): string {
  try {
    const existing = sessionStorage.getItem(SESSION_KEY);
    if (existing) return existing;
    const created = randomId('sid');
    sessionStorage.setItem(SESSION_KEY, created);
    return created;
  } catch {
    return randomId('sid');
  }
}

export function getVisitorId(): string {
  try {
    const existing = localStorage.getItem(VISITOR_KEY);
    if (existing) return existing;
    const created = randomId('vis');
    localStorage.setItem(VISITOR_KEY, created);
    return created;
  } catch {
    return randomId('vis');
  }
}

function getCountryDisplayName(code: string): string {
  const upper = (code || '').trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(upper)) return '';
  try {
    const dn = new Intl.DisplayNames(['fr'], { type: 'region' });
    return dn.of(upper) || upper;
  } catch {
    return upper;
  }
}

function inferGeoFromTimezone(): VisitorGeo {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    const match = TIMEZONE_GEO_FALLBACK[tz];
    if (match) {
      return {
        country: getCountryDisplayName(match.code),
        country_code: match.code,
        region: '',
        city: match.city,
      };
    }
    const lang = navigator.language || '';
    const regionPart = lang.includes('-') ? lang.split('-')[1]?.toUpperCase() : '';
    if (/^[A-Z]{2}$/.test(regionPart)) {
      return {
        country: getCountryDisplayName(regionPart),
        country_code: regionPart,
        region: '',
        city: '',
      };
    }
  } catch {
    // Ignore Intl errors
  }
  return { country: 'Non déterminé', country_code: '', region: '', city: '' };
}

export async function resolveVisitorGeo(): Promise<VisitorGeo> {
  try {
    const cachedRaw = sessionStorage.getItem(GEO_CACHE_KEY);
    if (cachedRaw) {
      const parsed = JSON.parse(cachedRaw) as { data?: VisitorGeo; expiresAt?: number };
      if (parsed?.data?.country && (parsed.expiresAt || 0) > Date.now()) {
        return parsed.data;
      }
    }
  } catch {
    // Ignore cache read error
  }

  if (geoInFlight) return geoInFlight;

  geoInFlight = (async (): Promise<VisitorGeo> => {
    let geo: VisitorGeo = { country: '', country_code: '', region: '', city: '' };

    try {
      const res = await fetch('/geo', { cache: 'no-store' });
      if (res.ok) {
        const json = (await res.json()) as Partial<VisitorGeo>;
        if (json.country_code || json.country) {
          const code = String(json.country_code || '').toUpperCase();
          geo = {
            country: String(json.country || '') || getCountryDisplayName(code),
            country_code: code,
            region: String(json.region || ''),
            city: String(json.city || ''),
          };
        }
      }
    } catch {
      // Ignore server /geo failure
    }

    if (!geo.country_code) {
      try {
        const ctrl = new AbortController();
        const timer = window.setTimeout(() => ctrl.abort(), 2000);
        const res = await fetch('https://ipwho.is/?lang=fr', { signal: ctrl.signal });
        window.clearTimeout(timer);
        if (res.ok) {
          const json = (await res.json()) as any;
          if (json?.success && json?.country_code) {
            const code = String(json.country_code).toUpperCase();
            geo = {
              country: String(json.country || '') || getCountryDisplayName(code),
              country_code: code,
              region: String(json.region || ''),
              city: String(json.city || ''),
            };
          }
        }
      } catch {
        // Ignore client geo timeout
      }
    }

    if (!geo.country_code) {
      geo = inferGeoFromTimezone();
    } else if (!geo.country) {
      geo.country = getCountryDisplayName(geo.country_code);
    }

    try {
      sessionStorage.setItem(
        GEO_CACHE_KEY,
        JSON.stringify({ data: geo, expiresAt: Date.now() + GEO_CACHE_TTL_MS })
      );
    } catch {
      // Ignore cache write error
    }
    return geo;
  })().finally(() => {
    geoInFlight = null;
  });

  return geoInFlight;
}

export function detectDeviceType(ua: string = navigator.userAgent || ''): string {
  if (/(ipad|tablet|playbook|silk)|(android(?!.*mobi))/i.test(ua)) {
    return 'Tablette';
  }
  if (/(mobi|iphone|ipod|android.*mobile|opera mini|blackberry|iemobile)/i.test(ua)) {
    return 'Mobile';
  }
  return 'Ordinateur';
}

export function detectBrowser(ua: string = navigator.userAgent || ''): string {
  if (/Edg\//i.test(ua)) return 'Edge';
  if (/OPR\/|Opera/i.test(ua)) return 'Opera';
  if (/Firefox\/|FxiOS\//i.test(ua)) return 'Firefox';
  if (/Chrome\/|CriOS\//i.test(ua)) return 'Chrome';
  if (/Safari\//i.test(ua)) return 'Safari';
  return 'Autre';
}

export function detectOs(ua: string = navigator.userAgent || ''): string {
  if (/Android/i.test(ua)) return 'Android';
  if (/iPhone|iPad|iPod/i.test(ua)) return 'iOS';
  if (/Windows/i.test(ua)) return 'Windows';
  if (/Mac OS X|Macintosh/i.test(ua)) return 'macOS';
  if (/Linux/i.test(ua)) return 'Linux';
  return 'Autre';
}

export function normalizeReferrer(rawReferrer: string): string {
  const trimmed = (rawReferrer || '').trim();
  if (!trimmed) return 'Accès direct';
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.replace(/^www\./i, '').toLowerCase();
    if (!host || host === window.location.hostname.replace(/^www\./i, '').toLowerCase()) {
      return 'Accès direct';
    }
    if (host.includes('google.')) return 'Google';
    if (host.includes('bing.')) return 'Bing';
    if (host.includes('facebook.') || host === 'fb.com' || host.endsWith('.fb.com')) return 'Facebook';
    if (host.includes('instagram.')) return 'Instagram';
    if (host.includes('whatsapp.') || host === 'wa.me') return 'WhatsApp';
    if (host === 't.co' || host.includes('twitter.') || host.includes('x.com')) return 'X (Twitter)';
    if (host.includes('linkedin.')) return 'LinkedIn';
    if (host.includes('youtube.') || host === 'youtu.be') return 'YouTube';
    if (host.includes('tiktok.')) return 'TikTok';
    return host;
  } catch {
    return 'Accès direct';
  }
}

export function normalizeTrackedPath(pathname: string, search: string): string {
  const cleanPath = (pathname || '/').replace(/\.html$/i, '') || '/';
  if (cleanPath === '/index') return '/';
  if (search && (cleanPath === '/produit' || cleanPath === '/article' || cleanPath === '/catalogue')) {
    return `${cleanPath}${search}`;
  }
  return cleanPath;
}

export function isExcludedAdminRoute(pathname: string): boolean {
  const clean = (pathname || '').toLowerCase();
  return (
    clean.startsWith('/admin') ||
    clean === '/admin-login' ||
    clean === '/admin-login.html'
  );
}

export async function trackPageView(pathname: string, search: string): Promise<void> {
  if (typeof window === 'undefined') return;
  if (isExcludedAdminRoute(pathname)) return;

  const fullPath = normalizeTrackedPath(pathname, search);
  const now = Date.now();
  if (fullPath === lastTrackedKey && now - lastTrackedAt < 2500) {
    return;
  }
  lastTrackedKey = fullPath;
  lastTrackedAt = now;

  try {
    const geo = await resolveVisitorGeo();
    const session = Auth.session();
    const ua = navigator.userAgent || '';
    const screen =
      window.screen?.width && window.screen?.height
        ? `${window.screen.width}x${window.screen.height}`
        : '';

    const payload = {
      session_id: getVisitSessionId(),
      visitor_id: getVisitorId(),
      path: fullPath,
      page_title: (document.title || fullPath).slice(0, 140),
      referrer: normalizeReferrer(document.referrer || ''),
      country: geo.country || 'Non déterminé',
      country_code: geo.country_code || '',
      region: geo.region || '',
      city: geo.city || '',
      device_type: detectDeviceType(ua),
      browser: detectBrowser(ua),
      os: detectOs(ua),
      language: (navigator.language || 'fr').slice(0, 20),
      screen,
      user_email: session?.role === 'client' ? session.email : '',
      visited_ts: Date.now(),
    };

    await fetch('/tables/site_visits', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      keepalive: true,
    });
  } catch {
    // Non-blocking analytics failure
  }
}
