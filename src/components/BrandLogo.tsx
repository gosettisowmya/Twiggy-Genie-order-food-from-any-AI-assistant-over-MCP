import React from 'react';
import { Bike } from 'lucide-react';

interface BrandLogoProps {
  compact?: boolean;
  onClick?: () => void;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ compact = false, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className="flex items-center gap-2.5 group focus:outline-none text-left"
  >
    <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-twiggy-600 to-twiggy-800 text-white flex items-center justify-center shadow-glow transition-transform group-hover:scale-105">
      <Bike className="w-5 h-5" strokeWidth={2.3} />
    </div>
    <div className="leading-none">
      <span className="text-xl font-extrabold tracking-tight text-slate-900">Twiggy</span>
      {!compact && <span className="text-xl font-extrabold tracking-tight text-twiggy-600 ml-1">Genie</span>}
    </div>
  </button>
);
