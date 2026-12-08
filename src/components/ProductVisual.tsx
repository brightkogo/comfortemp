import React, { useState } from 'react';

interface ProductVisualProps {
  imageUrl?: string;
  visualKey?: string;
  name: string;
  categoryName: string;
  className?: string;
}

export const ProductVisual: React.FC<ProductVisualProps> = ({
  imageUrl,
  visualKey,
  name,
  categoryName,
  className = '',
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  if (imageUrl && !imgFailed) {
    return (
      <img
        src={imageUrl}
        alt={`${name} — ${categoryName}`}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`w-full h-full object-cover ${className}`}
      />
    );
  }

  return (
    <div
      className={`w-full h-full relative overflow-hidden bg-gradient-to-br from-[#F3EFE8] via-[#EBE5DB] to-[#E2D9CB] flex flex-col items-center justify-center p-6 select-none ${className}`}
      aria-label={`${name} studio visual`}
    >
      <div className="absolute inset-4 border border-[#9A7B4F]/25 pointer-events-none" />
      {visualKey === 'footwear' ? (
        <svg
          viewBox="0 0 180 120"
          className="w-40 h-28 text-[#292524]"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          <path
            d="M22 84 C42 84, 58 64, 72 44 C78 36, 92 38, 102 48 C118 64, 138 68, 156 72 C164 74, 166 86, 154 88 L22 88 Z"
            fill="#1C1917"
            fillOpacity="0.92"
          />
          <path d="M18 88 H158 V95 H18 Z" fill="#9A7B4F" />
          <path d="M22 88 H46 V99 H22 Z" fill="#141413" />
          <path
            d="M78 52 C88 58, 104 64, 124 68"
            stroke="#D6C7B2"
            strokeWidth="1.75"
            strokeLinecap="round"
          />
          <rect x="86" y="47" width="16" height="5" rx="2.5" fill="#9A7B4F" />
        </svg>
      ) : visualKey === 'hair' ? (
        <svg
          viewBox="0 0 180 120"
          className="w-40 h-28"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          <path
            d="M42 74 C42 42, 74 28, 96 34 C118 40, 138 60, 136 80 C134 90, 120 92, 110 82 C98 70, 82 70, 70 82 C60 92, 42 88, 42 74 Z"
            fill="#6B4423"
            fillOpacity="0.88"
          />
          <path
            d="M58 62 C70 46, 106 46, 120 66"
            stroke="#E7D8C3"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <line x1="34" y1="96" x2="146" y2="30" stroke="#9A7B4F" strokeWidth="3.5" strokeLinecap="round" />
          <circle cx="146" cy="30" r="6" fill="#9A7B4F" />
        </svg>
      ) : (
        <svg
          viewBox="0 0 160 120"
          className="w-36 h-28"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          <rect x="44" y="26" width="72" height="72" rx="36" stroke="#9A7B4F" strokeWidth="1.5" />
          <rect x="58" y="40" width="44" height="44" rx="22" stroke="#141413" strokeWidth="1.5" />
          <circle cx="80" cy="62" r="6" fill="#9A7B4F" />
        </svg>
      )}
      <span className="mt-3 text-[11px] uppercase tracking-[0.22em] text-[#78716C] font-medium">
        {categoryName}
      </span>
    </div>
  );
};
