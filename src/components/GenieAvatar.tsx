import React from 'react';

interface GenieAvatarProps {
  size?: 'sm' | 'md' | 'hero';
  className?: string;
}

export const GenieAvatar: React.FC<GenieAvatarProps> = ({ size = 'sm', className = '' }) => {
  if (size === 'hero') {
    return (
      <svg
        viewBox="0 0 340 340"
        className={`w-full max-w-[330px] h-auto drop-shadow-xl select-none ${className}`}
        aria-label="Twiggy Genie mascot"
      >
        {/* Glow behind mascot */}
        <defs>
          <radialGradient id="genieGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#C4B5FD" stopOpacity="0.65" />
            <stop offset="100%" stopColor="#EDE9FE" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="bodyGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="100%" stopColor="#E9E5FA" />
          </linearGradient>
          <linearGradient id="apronGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#7C3AED" />
            <stop offset="100%" stopColor="#5B21B6" />
          </linearGradient>
          <linearGradient id="clocheGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#F8FAFC" />
            <stop offset="55%" stopColor="#CBD5E1" />
            <stop offset="100%" stopColor="#94A3B8" />
          </linearGradient>
        </defs>

        <circle cx="170" cy="178" r="145" fill="url(#genieGlow)" />

        {/* Sparkles */}
        <path d="M58 95 L63 82 L68 95 L80 100 L68 105 L63 118 L58 105 L46 100 Z" fill="#7C3AED" opacity="0.7" />
        <path d="M278 72 L281 64 L284 72 L292 75 L284 78 L281 86 L278 78 L270 75 Z" fill="#A78BFA" />
        <circle cx="88" cy="242" r="5" fill="#8B5CF6" opacity="0.45" />
        <circle cx="272" cy="232" r="6" fill="#C4B5FD" />

        {/* Chef hat */}
        <g>
          <circle cx="145" cy="68" r="24" fill="#FFFFFF" stroke="#DDD6FE" strokeWidth="2" />
          <circle cx="176" cy="54" r="28" fill="#FFFFFF" stroke="#DDD6FE" strokeWidth="2" />
          <circle cx="206" cy="69" r="22" fill="#FFFFFF" stroke="#DDD6FE" strokeWidth="2" />
          <rect x="128" y="72" width="94" height="32" rx="10" fill="#FFFFFF" stroke="#DDD6FE" strokeWidth="2" />
          <rect x="128" y="92" width="94" height="10" rx="4" fill="#EDE9FE" />
        </g>

        {/* Headphones */}
        <rect x="92" y="132" width="22" height="44" rx="11" fill="#6D28D9" />
        <rect x="236" y="132" width="22" height="44" rx="11" fill="#6D28D9" />
        <path d="M104 134 C104 88 246 88 246 134" fill="none" stroke="#6D28D9" strokeWidth="6" />

        {/* Head */}
        <rect x="108" y="102" width="134" height="96" rx="44" fill="url(#bodyGrad)" stroke="#DDD6FE" strokeWidth="2.5" />
        {/* Visor */}
        <rect x="123" y="118" width="104" height="64" rx="28" fill="#0F172A" />
        {/* Glowing cyan eyes & smile */}
        <circle cx="152" cy="147" r="9" fill="#38BDF8" />
        <circle cx="198" cy="147" r="9" fill="#38BDF8" />
        <circle cx="155" cy="144" r="3" fill="#E0F2FE" />
        <circle cx="201" cy="144" r="3" fill="#E0F2FE" />
        <path d="M161 163 Q175 175 189 163" fill="none" stroke="#38BDF8" strokeWidth="4" strokeLinecap="round" />

        {/* Torso */}
        <rect x="118" y="202" width="114" height="102" rx="34" fill="url(#bodyGrad)" stroke="#DDD6FE" strokeWidth="2.5" />
        {/* Purple Apron */}
        <path d="M136 206 L214 206 L222 296 Q175 308 128 296 Z" fill="url(#apronGrad)" />
        <text x="175" y="264" textAnchor="middle" fill="#FFFFFF" fontSize="22" fontWeight="800" fontFamily="Plus Jakarta Sans, sans-serif">
          Twiggy
        </text>
        {/* Apron straps */}
        <rect x="142" y="198" width="10" height="22" rx="4" fill="#6D28D9" />
        <rect x="198" y="198" width="10" height="22" rx="4" fill="#6D28D9" />

        {/* Right arm waving */}
        <path d="M228 228 Q262 212 272 178" fill="none" stroke="#EDE9FE" strokeWidth="24" strokeLinecap="round" />
        <circle cx="274" cy="172" r="14" fill="#7C3AED" />

        {/* Left arm holding serving cloche */}
        <path d="M122 232 Q90 228 84 205" fill="none" stroke="#EDE9FE" strokeWidth="24" strokeLinecap="round" />
        <ellipse cx="78" cy="200" rx="42" ry="7" fill="#64748B" />
        <path d="M44 198 C44 162 112 162 112 198 Z" fill="url(#clocheGrad)" stroke="#94A3B8" strokeWidth="1.5" />
        <circle cx="78" cy="158" r="6" fill="#CBD5E1" stroke="#64748B" strokeWidth="1.5" />
        <ellipse cx="66" cy="178" rx="9" ry="4" fill="#FFFFFF" opacity="0.65" transform="rotate(-28 66 178)" />
      </svg>
    );
  }

  const px = size === 'md' ? 'w-11 h-11' : 'w-8 h-8';
  return (
    <div
      className={`${px} rounded-full bg-gradient-to-br from-twiggy-100 to-twiggy-200 border border-twiggy-300/70 flex items-center justify-center shrink-0 shadow-sm ${className}`}
    >
      <svg viewBox="0 0 64 64" className="w-[85%] h-[85%]">
        <circle cx="24" cy="16" r="7" fill="#FFFFFF" />
        <circle cx="32" cy="12" r="8" fill="#FFFFFF" />
        <circle cx="40" cy="16" r="7" fill="#FFFFFF" />
        <rect x="8" y="29" width="6" height="14" rx="3" fill="#6D28D9" />
        <rect x="50" y="29" width="6" height="14" rx="3" fill="#6D28D9" />
        <rect x="13" y="20" width="38" height="30" rx="14" fill="#FFFFFF" stroke="#DDD6FE" strokeWidth="2" />
        <rect x="18" y="26" width="28" height="19" rx="8" fill="#0F172A" />
        <circle cx="26" cy="35" r="3" fill="#38BDF8" />
        <circle cx="38" cy="35" r="3" fill="#38BDF8" />
        <path d="M27 40 Q32 44 37 40" fill="none" stroke="#38BDF8" strokeWidth="2" strokeLinecap="round" />
      </svg>
    </div>
  );
};
