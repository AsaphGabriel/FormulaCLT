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

/** Vetor de mãos batendo palma (aplauso / torcida) nítido em 16px–24px */
export const ClapIcon: React.FC<IconProps> = ({ className = 'h-4 w-4' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.9}
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    {/* Raios de aplauso no topo */}
    <path d="M12 2.5v2" />
    <path d="M7.5 4.2l1.2 1.6" />
    <path d="M16.5 4.2l-1.2 1.6" />
    {/* Mão da frente */}
    <path d="M6.8 14.2 11.4 9.6a1.4 1.4 0 0 1 2 2l-2.6 2.6" />
    <path d="M9.6 11.4 13.4 7.6a1.4 1.4 0 0 1 2 2l-3.4 3.4" />
    <path d="M12.6 12.4 15.8 9.2a1.4 1.4 0 0 1 2 2l-3.6 3.6" />
    <path d="M14.8 14.6 17.4 12a1.4 1.4 0 0 1 2 2l-4.5 4.5a5 5 0 0 1-7.1 0l-1.6-1.6a4.5 4.5 0 0 1 .6-6.9l2.4-2.4a1.3 1.3 0 0 1 1.9 1.8" />
  </svg>
);
