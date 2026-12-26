import React from 'react';

interface FlagProps {
  className?: string;
}

export const MaldivesFlagSvg: React.FC<FlagProps> = ({ className = 'w-full h-full' }) => (
  <svg viewBox="0 0 720 480" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
    <rect width="720" height="480" fill="#D21034" />
    <rect x="120" y="120" width="480" height="240" fill="#007E3A" />
    <path d="M 405 161.42 A 80 80 0 1 0 405 318.58 A 80 80 0 0 1 405 161.42 Z" fill="#FFFFFF" />
  </svg>
);

export const MnsDefaultCrestSvg: React.FC<{ className?: string }> = ({ className = 'w-full h-full' }) => (
  <svg viewBox="0 0 120 120" className={className} aria-label="Maldives National Service Crest">
    <defs>
      <linearGradient id="mnsCrestGold" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor="#FFF3B0" />
        <stop offset="50%" stopColor="#D4AF37" />
        <stop offset="100%" stopColor="#9A7212" />
      </linearGradient>
    </defs>
    <path
      d="M60 6 L106 23 V58 C106 87 85 106 60 115 C35 106 14 87 14 58 V23 Z"
      fill="#007E3A"
      stroke="url(#mnsCrestGold)"
      strokeWidth="5"
    />
    <path d="M60 16 L96 30 V57 C96 81 79 97 60 105 C41 97 24 81 24 57 V30 Z" fill="#D21034" />
    <path d="M66 36 A18 18 0 1 0 66 72 A18 18 0 0 1 66 36 Z" fill="#FFFFFF" />
    <rect x="33" y="79" width="54" height="16" rx="4" fill="#0F172A" stroke="url(#mnsCrestGold)" strokeWidth="1.5" />
    <text
      x="60"
      y="90.5"
      textAnchor="middle"
      fill="#FFF3B0"
      fontFamily="Cinzel, Georgia, serif"
      fontWeight="800"
      fontSize="11"
      letterSpacing="2"
    >
      MNS
    </text>
  </svg>
);
