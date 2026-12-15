import React from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import { Bookmark } from 'lucide-react';
import type { DocType } from '../types';

function DocTypeArt3D({ id, icon }: { id: string; icon?: string }) {
  const uid = id.replace(/[^a-z0-9]/gi, '') || 'doc';

  // Mémoire : Toque de diplômé 3D + parchemin
  if (id === 'dt-memoire' || icon === 'fa-graduation-cap') {
    return (
      <svg viewBox="0 0 150 130" className="cat-art-svg" aria-hidden="true">
        <defs>
          <linearGradient id={`capTop-${uid}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#2c3e7a" />
            <stop offset="100%" stopColor="#0d1536" />
          </linearGradient>
          <linearGradient id={`book-${uid}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="100%" stopColor="#dbeafe" />
          </linearGradient>
          <linearGradient id={`gold-${uid}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#fde047" />
            <stop offset="100%" stopColor="#d97706" />
          </linearGradient>
        </defs>
        <g transform="rotate(-12 78 96)">
          <rect x="26" y="84" width="96" height="24" rx="12" fill={`url(#book-${uid})`} />
          <ellipse cx="116" cy="96" rx="7" ry="12" fill="#bfdbfe" />
          <rect x="66" y="82" width="12" height="28" rx="4" fill="#ef4444" />
        </g>
        <path d="M40 52 L40 73 C40 82 110 82 110 73 L110 52 Z" fill="#172554" />
        <polygon points="75,18 134,44 75,70 16,44" fill={`url(#capTop-${uid})`} stroke="#60a5fa" strokeOpacity="0.4" strokeWidth="1.5" />
        <polygon points="16,44 75,70 75,75 16,49" fill="#09102b" />
        <polygon points="134,44 75,70 75,75 134,49" fill="#1e3a8a" />
        <circle cx="75" cy="43" r="4.5" fill={`url(#gold-${uid})`} />
        <path d="M75 43 Q106 49 114 73" stroke={`url(#gold-${uid})`} strokeWidth="3.2" fill="none" strokeLinecap="round" />
        <path d="M114 72 L109 87 L120 87 Z" fill={`url(#gold-${uid})`} />
      </svg>
    );
  }

  // Mini mémoire : Carnet relié 3D + marque-page
  if (id === 'dt-mini-memoire' || icon === 'fa-book') {
    return (
      <svg viewBox="0 0 150 130" className="cat-art-svg" aria-hidden="true">
        <defs>
          <linearGradient id={`mini-${uid}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="100%" stopColor="#e0f2fe" />
          </linearGradient>
        </defs>
        <g transform="rotate(-7 75 65)">
          <rect x="34" y="20" width="80" height="92" rx="14" fill="#0f172a" />
          <rect x="42" y="20" width="76" height="88" rx="12" fill={`url(#mini-${uid})`} />
          <rect x="42" y="20" width="14" height="88" rx="6" fill="#0284c7" />
          <rect x="64" y="36" width="42" height="14" rx="4" fill="#bae6fd" />
          <rect x="64" y="58" width="36" height="5" rx="2.5" fill="#94a3b8" />
          <rect x="64" y="69" width="28" height="5" rx="2.5" fill="#cbd5e1" />
          <polygon points="94,20 106,20 106,50 100,44 94,50" fill="#f59e0b" />
        </g>
      </svg>
    );
  }

  // Exposé / Présentation PowerPoint : Tableau / Slides 3D
  if (id === 'dt-expose' || id === 'dt-ppt' || icon === 'fa-chalkboard-user' || icon === 'fa-display') {
    return (
      <svg viewBox="0 0 150 130" className="cat-art-svg" aria-hidden="true">
        <defs>
          <linearGradient id={`screen-${uid}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="100%" stopColor="#e0e7ff" />
          </linearGradient>
        </defs>
        <path d="M52 90 L38 116 M98 90 L112 116 M75 90 L75 112" stroke="#1e293b" strokeWidth="6" strokeLinecap="round" />
        <rect x="22" y="24" width="106" height="70" rx="14" fill="#1e293b" />
        <rect x="28" y="30" width="94" height="58" rx="9" fill={`url(#screen-${uid})`} />
        <circle cx="52" cy="59" r="16" fill="#6366f1" />
        <path d="M52 59 L52 43 A16 16 0 0 1 67 64 Z" fill="#38bdf8" />
        <rect x="78" y="46" width="32" height="6" rx="3" fill="#4f46e5" />
        <rect x="78" y="57" width="24" height="5" rx="2.5" fill="#94a3b8" />
        <rect x="78" y="67" width="28" height="5" rx="2.5" fill="#cbd5e1" />
      </svg>
    );
  }

  // Thèse / Doctorat : Pile de livres + stylo plume doré
  if (id === 'dt-these' || icon === 'fa-scroll') {
    return (
      <svg viewBox="0 0 150 130" className="cat-art-svg" aria-hidden="true">
        <defs>
          <linearGradient id={`coverA-${uid}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#3b82f6" />
            <stop offset="100%" stopColor="#1e3a8a" />
          </linearGradient>
          <linearGradient id={`coverB-${uid}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#f43f5e" />
            <stop offset="100%" stopColor="#9f1239" />
          </linearGradient>
        </defs>
        <rect x="24" y="76" width="96" height="28" rx="8" fill={`url(#coverB-${uid})`} />
        <rect x="34" y="81" width="82" height="16" rx="4" fill="#fff1f2" />
        <g transform="rotate(-6 74 56)">
          <rect x="28" y="42" width="94" height="28" rx="8" fill={`url(#coverA-${uid})`} />
          <rect x="38" y="47" width="80" height="16" rx="4" fill="#eff6ff" />
          <rect x="38" y="42" width="12" height="28" rx="4" fill="#172554" />
        </g>
        <g transform="rotate(28 106 54)">
          <rect x="100" y="16" width="12" height="56" rx="6" fill="#0f172a" />
          <polygon points="100,72 112,72 106,90" fill="#fbbf24" />
          <rect x="99" y="28" width="14" height="5" rx="2" fill="#fbbf24" />
        </g>
      </svg>
    );
  }

  // Rapport de stage : Porte-documents 3D + fiches
  if (id === 'dt-rapport' || icon === 'fa-briefcase') {
    return (
      <svg viewBox="0 0 150 130" className="cat-art-svg" aria-hidden="true">
        <defs>
          <linearGradient id={`case-${uid}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#f59e0b" />
            <stop offset="100%" stopColor="#9a3412" />
          </linearGradient>
          <linearGradient id={`flap-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#fbbf24" />
            <stop offset="100%" stopColor="#d97706" />
          </linearGradient>
        </defs>
        <rect x="40" y="20" width="68" height="44" rx="7" transform="rotate(-7 74 42)" fill="#ffffff" />
        <rect x="46" y="28" width="44" height="5" rx="2.5" transform="rotate(-7 74 42)" fill="#93c5fd" />
        <rect x="46" y="38" width="32" height="4" rx="2" transform="rotate(-7 74 42)" fill="#cbd5e1" />
        <path d="M56 38 L56 29 C56 24 94 24 94 29 L94 38" stroke="#7c2d12" strokeWidth="7" fill="none" strokeLinecap="round" />
        <rect x="24" y="38" width="102" height="72" rx="16" fill={`url(#case-${uid})`} />
        <path d="M24 54 C24 44 32 38 42 38 L108 38 C118 38 126 44 126 54 L126 67 C126 73 120 77 112 77 L38 77 C30 77 24 73 24 67 Z" fill={`url(#flap-${uid})`} />
        <rect x="66" y="69" width="18" height="16" rx="5" fill="#fef3c7" stroke="#b45309" strokeWidth="2" />
        <circle cx="75" cy="77" r="2.5" fill="#92400e" />
      </svg>
    );
  }

  // Business plan : Fusée 3D / barres de croissance
  if (id === 'dt-bp' || icon === 'fa-rocket') {
    return (
      <svg viewBox="0 0 150 130" className="cat-art-svg" aria-hidden="true">
        <defs>
          <linearGradient id={`bar1-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#fde047" />
            <stop offset="100%" stopColor="#ca8a04" />
          </linearGradient>
          <linearGradient id={`bar2-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="100%" stopColor="#d1fae5" />
          </linearGradient>
        </defs>
        <rect x="26" y="70" width="22" height="38" rx="7" fill={`url(#bar2-${uid})`} />
        <rect x="56" y="52" width="22" height="56" rx="7" fill={`url(#bar2-${uid})`} />
        <rect x="86" y="30" width="22" height="78" rx="7" fill={`url(#bar1-${uid})`} />
        <path d="M24 58 L58 40 L76 48 L118 18" stroke="#0f172a" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        <path d="M24 58 L58 40 L76 48 L118 18" stroke="#38bdf8" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        <circle cx="118" cy="18" r="8" fill="#fef08a" stroke="#0f172a" strokeWidth="3" />
      </svg>
    );
  }

  // CV professionnel : Fiche CV 3D avec avatar et pastille vérifiée
  if (id === 'dt-cv' || icon === 'fa-id-card') {
    return (
      <svg viewBox="0 0 150 130" className="cat-art-svg" aria-hidden="true">
        <defs>
          <linearGradient id={`cv-${uid}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="100%" stopColor="#dbeafe" />
          </linearGradient>
        </defs>
        <g transform="rotate(-5 75 64)">
          <rect x="34" y="18" width="80" height="94" rx="14" fill={`url(#cv-${uid})`} />
          <circle cx="58" cy="42" r="13" fill="#1b64b0" />
          <circle cx="58" cy="39" r="5" fill="#ffffff" />
          <path d="M49 51 C51 45 65 45 67 51" fill="#ffffff" />
          <rect x="78" y="35" width="26" height="6" rx="3" fill="#0e1743" />
          <rect x="78" y="45" width="20" height="4" rx="2" fill="#60a5fa" />
          <rect x="45" y="66" width="58" height="5" rx="2.5" fill="#94a3b8" />
          <rect x="45" y="77" width="46" height="5" rx="2.5" fill="#cbd5e1" />
          <rect x="45" y="88" width="52" height="5" rx="2.5" fill="#cbd5e1" />
        </g>
        <circle cx="106" cy="92" r="14" fill="#10b981" stroke="#ffffff" strokeWidth="3" />
        <path d="M100 92 L104 96 L112 88" stroke="#ffffff" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      </svg>
    );
  }

  // Lettre de motivation : Enveloppe ouverte 3D + feuille + sceau
  if (id === 'dt-lm' || icon === 'fa-envelope-open-text') {
    return (
      <svg viewBox="0 0 150 130" className="cat-art-svg" aria-hidden="true">
        <defs>
          <linearGradient id={`env-${uid}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#fde68a" />
            <stop offset="100%" stopColor="#f59e0b" />
          </linearGradient>
        </defs>
        <polygon points="24,48 75,18 126,48 126,104 24,104" fill="#d97706" rx="12" />
        <rect x="36" y="22" width="78" height="62" rx="8" fill="#ffffff" />
        <rect x="48" y="33" width="46" height="5" rx="2.5" fill="#1b64b0" />
        <rect x="48" y="44" width="54" height="4" rx="2" fill="#94a3b8" />
        <rect x="48" y="53" width="40" height="4" rx="2" fill="#cbd5e1" />
        <path d="M24 48 L75 82 L126 48 L126 102 C126 108 121 112 114 112 L36 112 C29 112 24 108 24 102 Z" fill={`url(#env-${uid})`} />
        <circle cx="75" cy="80" r="11" fill="#e11d48" stroke="#ffffff" strokeWidth="2.5" />
      </svg>
    );
  }

  // Contrat juridique : Balance dorée 3D
  if (id === 'dt-contrat' || icon === 'fa-file-contract') {
    return (
      <svg viewBox="0 0 150 130" className="cat-art-svg" aria-hidden="true">
        <defs>
          <linearGradient id={`brass-${uid}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#fef08a" />
            <stop offset="50%" stopColor="#f59e0b" />
            <stop offset="100%" stopColor="#b45309" />
          </linearGradient>
        </defs>
        <rect x="46" y="98" width="58" height="14" rx="7" fill={`url(#brass-${uid})`} />
        <rect x="56" y="90" width="38" height="10" rx="5" fill="#d97706" />
        <rect x="70" y="24" width="10" height="68" rx="5" fill={`url(#brass-${uid})`} />
        <circle cx="75" cy="22" r="7" fill="#fef08a" />
        <rect x="26" y="34" width="98" height="8" rx="4" fill={`url(#brass-${uid})`} />
        <path d="M34 42 L20 74 M34 42 L48 74" stroke="#fde047" strokeWidth="2.5" />
        <path d="M18 74 C18 85 50 85 50 74 Z" fill={`url(#brass-${uid})`} />
        <path d="M116 42 L102 74 M116 42 L130 74" stroke="#fde047" strokeWidth="2.5" />
        <path d="M100 74 C100 85 132 85 132 74 Z" fill={`url(#brass-${uid})`} />
      </svg>
    );
  }

  // Étude de marché : Loupe 3D sur graphique
  if (id === 'dt-etude' || icon === 'fa-magnifying-glass-chart') {
    return (
      <svg viewBox="0 0 150 130" className="cat-art-svg" aria-hidden="true">
        <rect x="28" y="26" width="84" height="78" rx="14" fill="#ffffff" />
        <rect x="42" y="68" width="12" height="22" rx="4" fill="#bae6fd" />
        <rect x="60" y="54" width="12" height="36" rx="4" fill="#38bdf8" />
        <rect x="78" y="42" width="12" height="48" rx="4" fill="#0284c7" />
        {/* Loupe 3D */}
        <line x1="98" y1="86" x2="122" y2="110" stroke="#0f172a" strokeWidth="10" strokeLinecap="round" />
        <circle cx="80" cy="66" r="24" fill="#e0f2fe" fillOpacity="0.6" stroke="#0f172a" strokeWidth="6" />
        <path d="M68 56 A14 14 0 0 1 84 50" stroke="#ffffff" strokeWidth="3.5" strokeLinecap="round" fill="none" />
      </svg>
    );
  }

  // Projet tutoré : Organigramme / Cube collaboratif 3D
  if (id === 'dt-projet' || icon === 'fa-diagram-project') {
    return (
      <svg viewBox="0 0 150 130" className="cat-art-svg" aria-hidden="true">
        <path d="M75 34 L42 78 M75 34 L108 78 M42 78 L108 78" stroke="#ffffff" strokeWidth="5" strokeLinecap="round" />
        <rect x="55" y="18" width="40" height="28" rx="9" fill="#fef08a" stroke="#0f172a" strokeWidth="3" />
        <rect x="22" y="66" width="40" height="28" rx="9" fill="#ffffff" stroke="#0f172a" strokeWidth="3" />
        <rect x="88" y="66" width="40" height="28" rx="9" fill="#bae6fd" stroke="#0f172a" strokeWidth="3" />
      </svg>
    );
  }

  // Facture / Devis : Document officiel tamponné 3D
  if (id === 'dt-devis' || icon === 'fa-file-invoice') {
    return (
      <svg viewBox="0 0 150 130" className="cat-art-svg" aria-hidden="true">
        <rect x="36" y="20" width="78" height="90" rx="12" fill="#ffffff" />
        <rect x="48" y="34" width="38" height="7" rx="3.5" fill="#1b64b0" />
        <rect x="48" y="49" width="54" height="5" rx="2.5" fill="#94a3b8" />
        <rect x="48" y="60" width="42" height="5" rx="2.5" fill="#cbd5e1" />
        <rect x="48" y="71" width="50" height="5" rx="2.5" fill="#cbd5e1" />
        <circle cx="96" cy="88" r="16" fill="#f59e0b" stroke="#ffffff" strokeWidth="3" />
        <path d="M90 88 L94 92 L103 83" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      </svg>
    );
  }

  // Attestation : Certificat officiel avec ruban
  if (id === 'dt-attestation' || icon === 'fa-file-signature' || icon === 'fa-certificate') {
    return (
      <svg viewBox="0 0 150 130" className="cat-art-svg" aria-hidden="true">
        <rect x="28" y="22" width="94" height="74" rx="14" fill="#ffffff" />
        <rect x="36" y="30" width="78" height="58" rx="9" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="2" />
        <rect x="46" y="40" width="44" height="7" rx="3.5" fill="#0f172a" />
        <rect x="46" y="54" width="56" height="5" rx="2.5" fill="#94a3b8" />
        <rect x="46" y="64" width="40" height="5" rx="2.5" fill="#cbd5e1" />
        <polygon points="88,82 96,114 103,104 110,114 118,82" fill="#e11d48" />
        <circle cx="103" cy="76" r="15" fill="#fbbf24" stroke="#ffffff" strokeWidth="3" />
        <path d="M97 76 L101 80 L109 72" stroke="#ffffff" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      </svg>
    );
  }

  // Relecture + Correction : Page annotée + stylo correcteur
  if (id === 'dt-relecture' || icon === 'fa-check-double' || icon === 'fa-spell-check') {
    return (
      <svg viewBox="0 0 150 130" className="cat-art-svg" aria-hidden="true">
        <rect x="32" y="20" width="78" height="90" rx="14" fill="#ffffff" />
        <rect x="44" y="34" width="48" height="6" rx="3" fill="#0f172a" />
        <rect x="44" y="48" width="52" height="5" rx="2.5" fill="#94a3b8" />
        <rect x="44" y="59" width="38" height="5" rx="2.5" fill="#fca5a5" />
        <rect x="44" y="70" width="48" height="5" rx="2.5" fill="#cbd5e1" />
        <circle cx="102" cy="84" r="17" fill="#10b981" stroke="#ffffff" strokeWidth="3.5" />
        <path d="M94 84 L99 89 L110 78" stroke="#ffffff" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      </svg>
    );
  }

  // Mise en forme : Grille éditoriale + règle typographique
  if (id === 'dt-mise-en-forme' || icon === 'fa-wand-magic-sparkles' || icon === 'fa-align-left') {
    return (
      <svg viewBox="0 0 150 130" className="cat-art-svg" aria-hidden="true">
        <rect x="30" y="22" width="84" height="86" rx="14" fill="#ffffff" />
        <rect x="42" y="34" width="60" height="16" rx="5" fill="#6366f1" />
        <rect x="42" y="57" width="27" height="34" rx="5" fill="#dbeafe" />
        <rect x="75" y="57" width="27" height="14" rx="4" fill="#cbd5e1" />
        <rect x="75" y="77" width="27" height="14" rx="4" fill="#e2e8f0" />
        <circle cx="110" cy="34" r="14" fill="#fbbf24" stroke="#ffffff" strokeWidth="3" />
        <path d="M110 26 L112 32 L118 34 L112 36 L110 42 L108 36 L102 34 L108 32 Z" fill="#ffffff" />
      </svg>
    );
  }

  // Exposé (Livre / Œuvre) : Livre ouvert 3D
  if (id === 'dt-expose-livre' || icon === 'fa-book-open') {
    return (
      <svg viewBox="0 0 150 130" className="cat-art-svg" aria-hidden="true">
        <path d="M22 34 C42 26 62 30 75 40 L75 104 C62 94 42 90 22 98 Z" fill="#ffffff" stroke="#1e293b" strokeWidth="3" strokeLinejoin="round" />
        <path d="M128 34 C108 26 88 30 75 40 L75 104 C88 94 108 90 128 98 Z" fill="#eff6ff" stroke="#1e293b" strokeWidth="3" strokeLinejoin="round" />
        <rect x="32" y="47" width="28" height="5" rx="2.5" fill="#4f46e5" />
        <rect x="32" y="58" width="32" height="4" rx="2" fill="#94a3b8" />
        <rect x="32" y="67" width="26" height="4" rx="2" fill="#cbd5e1" />
        <rect x="86" y="47" width="30" height="5" rx="2.5" fill="#0284c7" />
        <rect x="86" y="58" width="26" height="4" rx="2" fill="#94a3b8" />
        <polygon points="104,31 114,31 114,56 109,50 104,56" fill="#f59e0b" />
      </svg>
    );
  }

  // Autre document : Dossier personnalisé 3D + étoile
  return (
    <svg viewBox="0 0 150 130" className="cat-art-svg" aria-hidden="true">
      <rect x="30" y="32" width="90" height="72" rx="16" fill="#0284c7" />
      <path d="M30 44 C30 34 36 28 46 28 L66 28 L76 38 L108 38 C115 38 120 43 120 50 L120 92 C120 99 114 104 106 104 L44 104 C36 104 30 99 30 92 Z" fill="#ffffff" />
      <rect x="46" y="54" width="48" height="6" rx="3" fill="#0284c7" />
      <rect x="46" y="67" width="34" height="5" rx="2.5" fill="#94a3b8" />
      <circle cx="106" cy="34" r="13" fill="#fbbf24" stroke="#ffffff" strokeWidth="2.5" />
      <path d="M106 27 L108 32 L113 34 L108 36 L106 41 L104 36 L99 34 L104 32 Z" fill="#ffffff" />
    </svg>
  );
}

const DOC_TYPE_THEMES: Record<string, string> = {
  'dt-expose': 'cat-theme-violet',
  'dt-mini-memoire': 'cat-theme-cyan',
  'dt-memoire': 'cat-theme-indigo',
  'dt-these': 'cat-theme-rose',
  'dt-rapport': 'cat-theme-amber',
  'dt-bp': 'cat-theme-emerald',
  'dt-cv': 'cat-theme-indigo',
  'dt-lm': 'cat-theme-rose',
  'dt-contrat': 'cat-theme-amber',
  'dt-ppt': 'cat-theme-violet',
  'dt-etude': 'cat-theme-cyan',
  'dt-projet': 'cat-theme-emerald',
  'dt-devis': 'cat-theme-indigo',
  'dt-attestation': 'cat-theme-rose',
  'dt-relecture': 'cat-theme-emerald',
  'dt-mise-en-forme': 'cat-theme-violet',
  'dt-expose-livre': 'cat-theme-amber',
  'dt-autre': 'cat-theme-cyan',
};

const FALLBACK_THEME_CYCLE = [
  'cat-theme-violet',
  'cat-theme-cyan',
  'cat-theme-indigo',
  'cat-theme-rose',
  'cat-theme-amber',
  'cat-theme-emerald',
];

function formatDocMeta(docType: DocType): string {
  if (docType.id === 'dt-autre') {
    return 'Sur mesure';
  }
  if (docType.page_threshold > 0) {
    return `Jusqu'à ${docType.page_threshold} pages`;
  }
  return 'Rédaction sur mesure';
}

interface DocTypeShowcaseCardProps {
  docType: DocType;
  index: number;
  hideKicker?: boolean;
}

export function DocTypeShowcaseCard({ docType, index, hideKicker = false }: DocTypeShowcaseCardProps) {
  const prefersReducedMotion = useReducedMotion();
  const themeClass = DOC_TYPE_THEMES[docType.id] || FALLBACK_THEME_CYCLE[index % FALLBACK_THEME_CYCLE.length];
  const metaLabel = formatDocMeta(docType);

  return (
    <motion.div
      className="cat-showcase-wrap"
      initial={prefersReducedMotion ? false : { opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: 0.4, delay: Math.min(index, 7) * 0.045, ease: [0.16, 1, 0.3, 1] }}
    >
      <Link
        to={`/commande-sur-mesure?type=${encodeURIComponent(docType.id)}`}
        className="cat-showcase-link"
        aria-label={hideKicker ? docType.name : `${docType.name} — ${metaLabel}`}
      >
        {/* Illustration 3D qui déborde au-dessus du bord supérieur */}
        <div className="cat-art-pop" aria-hidden="true">
          <DocTypeArt3D id={docType.id} icon={docType.icon} />
        </div>

        {/* Carte dégradée avec encoche concave en bas à droite */}
        <div className={`cat-showcase-card ${themeClass}`}>
          <span className="cat-bookmark-badge" aria-hidden="true">
            <Bookmark size={14} strokeWidth={2.2} />
          </span>

          <div className="cat-showcase-copy">
            {!hideKicker && <span className="cat-showcase-kicker">{metaLabel}</span>}
            <h3>{docType.name}</h3>
          </div>
        </div>

        {/* Pastille numérotée dans l'encoche */}
        <span className="cat-number-pill" aria-hidden="true">
          {index + 1}
        </span>
      </Link>
    </motion.div>
  );
}
