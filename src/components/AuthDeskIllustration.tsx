import React from 'react';

export function AuthDeskIllustration() {
  return (
    <svg
      className="auth-desk-svg"
      viewBox="0 0 460 320"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="deskTopGrad" x1="65" y1="212" x2="395" y2="212" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#637bff" />
          <stop offset="50%" stopColor="#4357e8" />
          <stop offset="100%" stopColor="#2f3fb5" />
        </linearGradient>
        <linearGradient id="deskLegGrad" x1="0" y1="216" x2="0" y2="302" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#293594" />
          <stop offset="100%" stopColor="#1b246e" />
        </linearGradient>
        <linearGradient id="skinGrad" x1="210" y1="92" x2="256" y2="148" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffe1d6" />
          <stop offset="100%" stopColor="#f5b9a8" />
        </linearGradient>
        <linearGradient id="hatGrad" x1="185" y1="74" x2="275" y2="105" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#f2a28b" />
          <stop offset="100%" stopColor="#c76855" />
        </linearGradient>
        <linearGradient id="shirtGrad" x1="185" y1="145" x2="285" y2="205" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="100%" stopColor="#d9e2ff" />
        </linearGradient>
        <linearGradient id="pantsGrad" x1="175" y1="195" x2="285" y2="262" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#273dc9" />
          <stop offset="100%" stopColor="#142282" />
        </linearGradient>
        <linearGradient id="monitorGrad" x1="100" y1="105" x2="185" y2="195" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#5d667a" />
          <stop offset="100%" stopColor="#323846" />
        </linearGradient>
        <linearGradient id="laptopGrad" x1="262" y1="126" x2="328" y2="188" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#d9534f" />
          <stop offset="100%" stopColor="#992927" />
        </linearGradient>
        <linearGradient id="plantGrad" x1="58" y1="224" x2="92" y2="286" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#98d88a" />
          <stop offset="100%" stopColor="#4f9b53" />
        </linearGradient>
        <radialGradient id="floorShadow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#192578" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#192578" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Soft ambient floor shadow */}
      <ellipse cx="230" cy="303" rx="185" ry="12" fill="url(#floorShadow)" />

      {/* Spark rays above monitor */}
      <g stroke="#ffffff" strokeWidth="3.2" strokeLinecap="round" opacity="0.88">
        <line x1="138" y1="88" x2="132" y2="73" />
        <line x1="150" y1="85" x2="152" y2="68" />
        <line x1="162" y1="90" x2="171" y2="77" />
      </g>

      {/* Rolling chair base & stem behind desk */}
      <g>
        <rect x="225" y="236" width="10" height="44" rx="5" fill="#dfe6ff" />
        <path d="M230 274 L204 292 M230 274 L256 292 M230 274 L230 296" stroke="#c8d4ff" strokeWidth="5" strokeLinecap="round" />
        <circle cx="203" cy="295" r="4.5" fill="#1e2a78" />
        <circle cx="230" cy="299" r="4.5" fill="#1e2a78" />
        <circle cx="257" cy="295" r="4.5" fill="#1e2a78" />
        <rect x="200" y="228" width="60" height="16" rx="8" fill="#d78780" />
      </g>

      {/* Character legs (joyful kick) */}
      <g>
        <path d="M206 196 L160 226 L176 244 L224 220 Z" fill="url(#pantsGrad)" />
        <path d="M254 196 L300 226 L284 244 L236 220 Z" fill="url(#pantsGrad)" />
        {/* Left sneaker */}
        <g transform="translate(142 228) rotate(-26)">
          <rect x="0" y="0" width="32" height="14" rx="7" fill="#3250e6" />
          <rect x="0" y="10" width="32" height="5" rx="2.5" fill="#ffffff" />
        </g>
        {/* Right sneaker */}
        <g transform="translate(287 215) rotate(26)">
          <rect x="0" y="0" width="32" height="14" rx="7" fill="#3250e6" />
          <rect x="0" y="10" width="32" height="5" rx="2.5" fill="#ffffff" />
        </g>
      </g>

      {/* Raised Victory Arm (right side) */}
      <g>
        <path d="M264 166 C284 152 296 126 300 100" stroke="url(#shirtGrad)" strokeWidth="18" strokeLinecap="round" />
        {/* Hand + peace fingers */}
        <circle cx="301" cy="95" r="9" fill="url(#skinGrad)" />
        <line x1="298" y1="88" x2="294" y2="73" stroke="#f7c4b4" strokeWidth="4.5" strokeLinecap="round" />
        <line x1="305" y1="88" x2="310" y2="74" stroke="#f7c4b4" strokeWidth="4.5" strokeLinecap="round" />
      </g>

      {/* Left Arm reaching keyboard */}
      <path d="M198 164 C184 176 184 194 196 202" stroke="url(#shirtGrad)" strokeWidth="18" strokeLinecap="round" />

      {/* Torso */}
      <rect x="188" y="150" width="84" height="56" rx="26" fill="url(#shirtGrad)" />

      {/* Head & Hat */}
      <g>
        {/* Neck */}
        <rect x="223" y="138" width="14" height="16" rx="6" fill="#ebb09f" />
        {/* Hat crown & brim */}
        <ellipse cx="230" cy="83" rx="24" ry="18" fill="#d8826e" />
        <ellipse cx="230" cy="94" rx="46" ry="11" fill="url(#hatGrad)" />
        {/* Ears */}
        <circle cx="201" cy="118" r="7" fill="#f3b6a4" />
        <circle cx="259" cy="118" r="7" fill="#f3b6a4" />
        {/* Face */}
        <rect x="203" y="96" width="54" height="46" rx="25" fill="url(#skinGrad)" />
        {/* Cheeks */}
        <circle cx="214" cy="122" r="5.5" fill="#f28d82" opacity="0.5" />
        <circle cx="246" cy="122" r="5.5" fill="#f28d82" opacity="0.5" />
        {/* Eyes & Smile */}
        <circle cx="220" cy="115" r="3" fill="#232946" />
        <circle cx="240" cy="115" r="3" fill="#232946" />
        <path d="M225 124 Q230 129 235 124" stroke="#232946" strokeWidth="2.4" strokeLinecap="round" fill="none" />
      </g>

      {/* Desk surface & legs */}
      <g>
        <rect x="86" y="216" width="10" height="84" rx="4" fill="url(#deskLegGrad)" />
        <rect x="364" y="216" width="10" height="84" rx="4" fill="url(#deskLegGrad)" />
        <ellipse cx="91" cy="300" rx="14" ry="4" fill="#1d2775" />
        <ellipse cx="369" cy="300" rx="14" ry="4" fill="#1d2775" />
        <rect x="64" y="206" width="332" height="12" rx="6" fill="url(#deskTopGrad)" />
        <rect x="74" y="216" width="312" height="5" rx="2.5" fill="#25349e" opacity="0.45" />
      </g>

      {/* Keyboard */}
      <rect x="190" y="200" width="76" height="6" rx="3" fill="#252c40" />

      {/* Desktop Monitor */}
      <g>
        <rect x="136" y="164" width="18" height="42" rx="4" fill="#d9dfe8" />
        <rect x="122" y="201" width="46" height="5" rx="2.5" fill="#bfc8d9" />
        <rect x="96" y="104" width="90" height="72" rx="8" fill="url(#monitorGrad)" />
        <rect x="102" y="110" width="78" height="60" rx="4" fill="#444c5e" />
        {/* Tiny sticky note on monitor */}
        <rect x="160" y="128" width="13" height="15" rx="2" fill="#f7f9fc" />
        <line x1="163" y1="133" x2="170" y2="133" stroke="#9aa6bf" strokeWidth="1.5" strokeLinecap="round" />
        <line x1="163" y1="137" x2="169" y2="137" stroke="#9aa6bf" strokeWidth="1.5" strokeLinecap="round" />
      </g>

      {/* Red Laptop on stand (right side of desk) */}
      <g>
        <rect x="284" y="184" width="24" height="22" rx="3" fill="#cbd3e3" />
        <rect x="274" y="201" width="44" height="5" rx="2.5" fill="#b4bfd4" />
        <rect x="262" y="132" width="66" height="52" rx="6" transform="rotate(-6 295 158)" fill="url(#laptopGrad)" />
        {/* Stickers on laptop */}
        <circle cx="282" cy="150" r="4.5" fill="#fde047" />
        <rect x="303" y="144" width="10" height="10" rx="2" transform="rotate(10 308 149)" fill="#60a5fa" />
      </g>

      {/* Hanging note paper on right desk edge */}
      <g transform="translate(332 214) rotate(8)">
        <rect x="0" y="0" width="14" height="18" rx="2" fill="#f8fafc" />
        <line x1="3" y1="6" x2="11" y2="6" stroke="#94a3b8" strokeWidth="1.5" strokeLinecap="round" />
        <line x1="3" y1="11" x2="9" y2="11" stroke="#94a3b8" strokeWidth="1.5" strokeLinecap="round" />
      </g>

      {/* Cute potted cactus/plant on bottom left */}
      <g>
        <path d="M58 282 L84 282 L80 301 L62 301 Z" fill="#cb544c" />
        <rect x="56" y="278" width="30" height="6" rx="3" fill="#de6860" />
        <path d="M71 278 C60 278 57 262 63 248 C68 237 78 237 82 248 C87 262 82 278 71 278 Z" fill="url(#plantGrad)" />
        <circle cx="80" cy="259" r="7.5" fill="#77bf6d" />
      </g>
    </svg>
  );
}
