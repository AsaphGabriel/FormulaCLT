import React from 'react';

interface IconProps {
  className?: string;
}

/** Vetor de volante de kart / F1 no padrão stroke 24x24 do lucide-react */
export const SteeringWheelIcon: React.FC<IconProps> = ({ className = 'h-4 w-4' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={2}
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <circle cx="12" cy="12" r="9" />
    <circle cx="12" cy="12" r="2.2" />
    <path d="M3.5 10.5h6.3" />
    <path d="M14.2 10.5h6.3" />
    <path d="M12 14.2v6.8" />
    <path d="M8.5 5.2a8 8 0 0 1 7 0" />
  </svg>
);

/** Vetor de garrafa de espumante / champanhe de pódio estourando */
export const ChampagneIcon: React.FC<IconProps> = ({ className = 'h-4 w-4' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={2}
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M9.5 14.5 5 19a2.1 2.1 0 0 0 3 3l4.5-4.5" />
    <path d="M9.5 14.5 14 10l2-3.5-1.5-1.5L11 7 6.5 11.5" />
    <path d="M15.5 5.5 17 4" />
    <path d="M18 8l2-.5" />
    <path d="M14 3l.5-1.5" />
    <circle cx="19.5" cy="4.5" r="0.8" fill="currentColor" stroke="none" />
    <circle cx="20.5" cy="11" r="0.8" fill="currentColor" stroke="none" />
  </svg>
);
