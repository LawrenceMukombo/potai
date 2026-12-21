'use client';

import React, { useId } from 'react';

interface PotaiLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showTagline?: boolean;
  className?: string;
  brandPrimary?: string;
  brandAccent?: string;
  tagline?: string;
  primaryColor?: string;
  accentColor?: string;
  highlightColor?: string;
}

export function ZamBidLogoMark({
  className = 'h-9 w-9',
  primaryColor = '#198A00',
  accentColor = '#EF7D00',
  highlightColor = '#DE2010',
}: {
  className?: string;
  primaryColor?: string;
  accentColor?: string;
  highlightColor?: string;
}) {
  const uid = useId().replace(/:/g, '');
  const bgId = `potai-bg-${uid}`;
  const copperId = `potai-copper-${uid}`;
  const redId = `potai-red-${uid}`;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={bgId} x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={primaryColor} />
          <stop offset="65%" stopColor="#147300" />
          <stop offset="100%" stopColor="#0B3D00" />
        </linearGradient>
        <linearGradient id={copperId} x1="16" y1="12" x2="50" y2="40" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFB020" />
          <stop offset="100%" stopColor={accentColor} />
        </linearGradient>
        <linearGradient id={redId} x1="20" y1="12" x2="26" y2="52" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={highlightColor} />
          <stop offset="65%" stopColor={highlightColor} />
          <stop offset="100%" stopColor={accentColor} />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="60" height="60" rx="16" fill={`url(#${bgId})`} />
      {/* Bold Potai "P" Monogram in Zambian Flag Gradient Colors */}
      <rect x="17" y="13" width="10" height="38" rx="4" fill={`url(#${redId})`} />
      <path
        d="M23 13H37C44.5 13 49 17.5 49 24.5C49 31.5 44.5 36 37 36H23V28H36.5C39.2 28 41 26.6 41 24.5C41 22.4 39.2 21 36.5 21H23V13Z"
        fill={`url(#${copperId})`}
      />
      <circle cx="44.5" cy="45.5" r="5" fill="#111111" stroke="#FFB020" strokeWidth="2.2" />
    </svg>
  );
}

export function ZamBidLogo({
  size = 'md',
  showTagline = false,
  className = '',
  brandPrimary = 'Pot',
  brandAccent = 'ai',
  tagline = 'SecureTrade Zambia',
  primaryColor = '#198A00',
  accentColor = '#EF7D00',
  highlightColor = '#DE2010',
}: PotaiLogoProps) {
  const markSize = size === 'sm' ? 'h-7 w-7' : size === 'lg' ? 'h-12 w-12' : 'h-9 w-9';
  const textSize =
    size === 'sm'
      ? 'text-xl'
      : size === 'lg'
        ? 'text-4xl'
        : 'text-2xl sm:text-[28px]';

  return (
    <span className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <ZamBidLogoMark
        className={`${markSize} shrink-0 drop-shadow-[0_2px_4px_rgba(25,138,0,0.22)]`}
        primaryColor={primaryColor}
        accentColor={accentColor}
        highlightColor={highlightColor}
      />
      <span className="flex flex-col leading-none">
        <span className={`font-black tracking-tight ${textSize}`}>
          <span
            style={{
              backgroundImage: `linear-gradient(to right, ${primaryColor}, #0D5E00)`,
              WebkitBackgroundClip: 'text',
              color: 'transparent',
            }}
          >
            {brandPrimary}
          </span>
          {brandAccent && (
            <span
              style={{
                backgroundImage: `linear-gradient(to right, ${highlightColor}, ${accentColor}, #F59E0B)`,
                WebkitBackgroundClip: 'text',
                color: 'transparent',
              }}
            >
              {brandAccent}
            </span>
          )}
        </span>
        {showTagline && (
          <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#111111] mt-0.5">
            {tagline}
          </span>
        )}
      </span>
    </span>
  );
}

export const PotaiLogo = ZamBidLogo;
export const PotaiLogoMark = ZamBidLogoMark;
