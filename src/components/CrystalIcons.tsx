import { memo, useId } from 'react';
import { SessionKind, SubjectId } from '../types';

interface DockIconProps {
  active?: boolean;
  className?: string;
}

/**
 * Custom 3D Multi-Layer Liquid Crystal Vector SVG Icons (v6.0.0)
 * Volumetric beveled gradients, top specular catchlights, and zero-collision SVG IDs.
 */

export const CrystalHomeIcon = memo(function CrystalHomeIcon({
  active = false,
  className = 'h-[21px] w-[21px]',
}: DockIconProps) {
  const uid = useId();
  const fillId = `crystHomeFill-${uid}`;
  const sheenId = `crystHomeSheen-${uid}`;
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={fillId} x1="3" y1="3" x2="21" y2="21" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#34D399" stopOpacity={active ? '0.96' : '0.38'} />
          <stop offset="52%" stopColor="#22D3EE" stopOpacity={active ? '0.96' : '0.40'} />
          <stop offset="100%" stopColor="#F59E0B" stopOpacity={active ? '0.90' : '0.32'} />
        </linearGradient>
        <linearGradient id={sheenId} x1="4" y1="3" x2="14" y2="14" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity={active ? '0.78' : '0.35'} />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path
        d="M3.5 10.6L12 3.2L20.5 10.6V19.2C20.5 20.1 19.8 20.8 18.9 20.8H5.1C4.2 20.8 3.5 20.1 3.5 19.2V10.6Z"
        fill={`url(#${fillId})`}
        stroke="currentColor"
        strokeWidth={active ? '1.85' : '1.55'}
        strokeLinejoin="round"
      />
      <path
        d="M4.6 10.7L12 4.3L19.4 10.7V13.4C14.5 11.4 9.5 11.4 4.6 13.4V10.7Z"
        fill={`url(#${sheenId})`}
      />
      <path
        d="M9.4 20.8V14.2C9.4 13.4 10.1 12.8 10.9 12.8H13.1C13.9 12.8 14.6 13.4 14.6 14.2V20.8"
        fill={active ? '#FFFFFF' : 'currentColor'}
        fillOpacity={active ? '0.52' : '0.20'}
        stroke="currentColor"
        strokeWidth="1.45"
        strokeLinejoin="round"
      />
      <circle
        cx="12"
        cy="8.6"
        r={active ? '1.65' : '1.2'}
        fill={active ? '#FFFFFF' : 'currentColor'}
        fillOpacity={active ? '0.98' : '0.58'}
      />
    </svg>
  );
});

export const CrystalTimetableIcon = memo(function CrystalTimetableIcon({
  active = false,
  className = 'h-[21px] w-[21px]',
}: DockIconProps) {
  const uid = useId();
  const fillId = `crystGridFill-${uid}`;
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={fillId} x1="3" y1="4" x2="21" y2="21" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0EA5E9" stopOpacity={active ? '0.94' : '0.36'} />
          <stop offset="100%" stopColor="#22D3EE" stopOpacity={active ? '0.92' : '0.28'} />
        </linearGradient>
      </defs>
      <rect
        x="3.2"
        y="4.4"
        width="17.6"
        height="16.4"
        rx="4.2"
        fill={`url(#${fillId})`}
        stroke="currentColor"
        strokeWidth={active ? '1.85' : '1.55'}
      />
      <path d="M4.2 5.4H19.8V8.8H4.2V5.4Z" fill="#FFFFFF" fillOpacity={active ? '0.36' : '0.16'} />
      <path d="M3.5 9.4H20.5" stroke="currentColor" strokeWidth="1.5" />
      <path d="M8.2 2.8V5.6M15.8 2.8V5.6" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
      <rect x="6.5" y="11.6" width="4.4" height="3.3" rx="1.1" fill="#10B981" fillOpacity={active ? '0.96' : '0.52'} />
      <rect x="13" y="11.6" width="4.5" height="6" rx="1.2" fill="#F59E0B" fillOpacity={active ? '0.96' : '0.48'} />
      <rect x="6.5" y="16.1" width="4.4" height="2.3" rx="1" fill="#FFFFFF" fillOpacity={active ? '0.88' : '0.38'} />
    </svg>
  );
});

export const CrystalPlannerIcon = memo(function CrystalPlannerIcon({
  active = false,
  className = 'h-[21px] w-[21px]',
}: DockIconProps) {
  const uid = useId();
  const fillId = `crystStackA-${uid}`;
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={fillId} x1="4" y1="3" x2="20" y2="14" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#10B981" stopOpacity={active ? '0.96' : '0.42'} />
          <stop offset="100%" stopColor="#22D3EE" stopOpacity={active ? '0.90' : '0.32'} />
        </linearGradient>
      </defs>
      <path
        d="M12 3.2L20.5 7.7L12 12.2L3.5 7.7L12 3.2Z"
        fill={`url(#${fillId})`}
        stroke="currentColor"
        strokeWidth={active ? '1.8' : '1.55'}
        strokeLinejoin="round"
      />
      <path d="M12 3.7L18.5 7.1L12 8.2L5.5 7.1L12 3.7Z" fill="#FFFFFF" fillOpacity={active ? '0.42' : '0.18'} />
      <path
        d="M4.2 12.1L12 16.2L19.8 12.1"
        stroke="currentColor"
        strokeWidth={active ? '1.8' : '1.55'}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M4.2 16.3L12 20.4L19.8 16.3"
        stroke={active ? '#F59E0B' : 'currentColor'}
        strokeWidth={active ? '2' : '1.55'}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
});

export const CrystalClassesIcon = memo(function CrystalClassesIcon({
  active = false,
  className = 'h-[21px] w-[21px]',
}: DockIconProps) {
  const uid = useId();
  const fillId = `crystClassesFill-${uid}`;
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={fillId} x1="3" y1="4" x2="21" y2="16" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38BDF8" stopOpacity={active ? '0.96' : '0.42'} />
          <stop offset="55%" stopColor="#6366F1" stopOpacity={active ? '0.94' : '0.34'} />
          <stop offset="100%" stopColor="#22D3EE" stopOpacity={active ? '0.92' : '0.32'} />
        </linearGradient>
      </defs>
      <path
        d="M12 3.8L21 8.2L12 12.6L3 8.2L12 3.8Z"
        fill={`url(#${fillId})`}
        stroke="currentColor"
        strokeWidth={active ? '1.8' : '1.55'}
        strokeLinejoin="round"
      />
      <path
        d="M6.4 10.4V15.6C6.4 17.4 8.9 19.1 12 19.1C15.1 19.1 17.6 17.4 17.6 15.6V10.4"
        fill={`url(#${fillId})`}
        fillOpacity={active ? '0.45' : '0.22'}
        stroke="currentColor"
        strokeWidth={active ? '1.75' : '1.5'}
        strokeLinecap="round"
      />
      <path
        d="M19.5 9.2V15.8"
        stroke={active ? '#F59E0B' : 'currentColor'}
        strokeWidth={active ? '1.9' : '1.5'}
        strokeLinecap="round"
      />
      <circle cx="19.5" cy="16.4" r={active ? '1.35' : '1'} fill={active ? '#FBBF24' : 'currentColor'} />
    </svg>
  );
});

export const CrystalMissedIcon = memo(function CrystalMissedIcon({
  active = false,
  className = 'h-[21px] w-[21px]',
}: DockIconProps) {
  const uid = useId();
  const fillId = `crystMissedFill-${uid}`;
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={fillId} x1="3" y1="4" x2="21" y2="20" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FBBF24" stopOpacity={active ? '0.95' : '0.38'} />
          <stop offset="100%" stopColor="#F97316" stopOpacity={active ? '0.90' : '0.28'} />
        </linearGradient>
      </defs>
      <rect
        x="3.2"
        y="4.2"
        width="17.6"
        height="15.6"
        rx="4.6"
        fill={`url(#${fillId})`}
        stroke="currentColor"
        strokeWidth={active ? '1.85' : '1.55'}
      />
      <path
        d="M4.5 5.4H19.5C16.2 7.5 8.5 7.5 4.5 5.4Z"
        fill="#FFFFFF"
        fillOpacity={active ? '0.45' : '0.18'}
      />
      <path
        d="M10.1 8.8L16.1 12L10.1 15.2V8.8Z"
        fill={active ? '#FFFFFF' : 'currentColor'}
        fillOpacity={active ? '0.96' : '0.70'}
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
    </svg>
  );
});

export const CrystalPapersIcon = memo(function CrystalPapersIcon({
  active = false,
  className = 'h-[21px] w-[21px]',
}: DockIconProps) {
  const uid = useId();
  const fillId = `crystPapersFill-${uid}`;
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={fillId} x1="4" y1="3" x2="20" y2="21" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#22D3EE" stopOpacity={active ? '0.94' : '0.36'} />
          <stop offset="100%" stopColor="#10B981" stopOpacity={active ? '0.90' : '0.28'} />
        </linearGradient>
      </defs>
      <rect
        x="4.2"
        y="3.2"
        width="15.6"
        height="17.6"
        rx="3.8"
        fill={`url(#${fillId})`}
        stroke="currentColor"
        strokeWidth={active ? '1.85' : '1.55'}
      />
      <path
        d="M8.3 15.8V13M12 15.8V9.4M15.7 15.8V11.2"
        stroke={active ? '#FFFFFF' : 'currentColor'}
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      <circle cx="15.7" cy="7.4" r="1.35" fill="#F59E0B" />
    </svg>
  );
});

/* =====================================================================
 * 3D CUSTOM CRYSTAL ICON SUITE (Replaces all UI Emojis for v6.0.0)
 * ===================================================================== */

export const CrystalGemIcon = memo(function CrystalGemIcon({
  className = 'h-4 w-4',
}: {
  className?: string;
}) {
  const uid = useId();
  const gradTop = `gemTop-${uid}`;
  const gradSide = `gemSide-${uid}`;
  return (
    <svg viewBox="0 0 24 24" fill="none" className={`inline-block shrink-0 ${className}`} aria-hidden="true">
      <defs>
        <linearGradient id={gradTop} x1="4" y1="3" x2="20" y2="12" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#E0F7FE" />
          <stop offset="48%" stopColor="#38BDF8" />
          <stop offset="100%" stopColor="#0284C7" />
        </linearGradient>
        <linearGradient id={gradSide} x1="3" y1="9" x2="21" y2="21" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#22D3EE" />
          <stop offset="55%" stopColor="#0EA5E9" />
          <stop offset="100%" stopColor="#1D4ED8" />
        </linearGradient>
      </defs>
      <path
        d="M6.8 4.2H17.2L21.2 9.4L12 20.4L2.8 9.4L6.8 4.2Z"
        fill={`url(#${gradSide})`}
        stroke="#BAE6FD"
        strokeWidth="1.25"
        strokeLinejoin="round"
      />
      <path d="M6.8 4.2H17.2L15.1 9.4H8.9L6.8 4.2Z" fill={`url(#${gradTop})`} />
      <path d="M8.9 9.4L12 20.4L15.1 9.4H8.9Z" fill="#67E8F9" fillOpacity="0.45" />
      <path d="M2.8 9.4H21.2M6.8 4.2L8.9 9.4L12 20.4M17.2 4.2L15.1 9.4L12 20.4" stroke="#E0F7FE" strokeOpacity="0.72" strokeWidth="1" />
      <path d="M7.6 5.2H12.2L10.8 7.6H7.2L7.6 5.2Z" fill="#FFFFFF" fillOpacity="0.72" />
    </svg>
  );
});

export const CrystalFlameIcon = memo(function CrystalFlameIcon({
  className = 'h-4 w-4',
}: {
  className?: string;
}) {
  const uid = useId();
  const outerId = `flameOut-${uid}`;
  const innerId = `flameIn-${uid}`;
  return (
    <svg viewBox="0 0 24 24" fill="none" className={`inline-block shrink-0 ${className}`} aria-hidden="true">
      <defs>
        <linearGradient id={outerId} x1="6" y1="2" x2="19" y2="21" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FDE047" />
          <stop offset="55%" stopColor="#F97316" />
          <stop offset="100%" stopColor="#DC2626" />
        </linearGradient>
        <linearGradient id={innerId} x1="12" y1="9" x2="12" y2="20" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FEF9C3" />
          <stop offset="100%" stopColor="#FBBF24" />
        </linearGradient>
      </defs>
      <path
        d="M12.9 2.6C13.6 6.2 17.8 8.3 18.2 13.4C18.5 17.5 15.6 20.8 12 20.8C8.1 20.8 5.5 17.7 5.8 13.7C6.1 10.6 7.8 8.5 8.8 7.5C8.9 9.2 9.8 10.1 10.7 10.1C10.5 7.4 11.4 4.7 12.9 2.6Z"
        fill={`url(#${outerId})`}
        stroke="#FDE68A"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <path
        d="M12.2 11.1C13.7 13 14.8 14.5 14.7 16.6C14.6 18.5 13.4 19.7 12 19.7C10.4 19.7 9.4 18.4 9.5 16.5C9.6 14.9 10.7 13.4 12.2 11.1Z"
        fill={`url(#${innerId})`}
      />
    </svg>
  );
});

export const CrystalSwordIcon = memo(function CrystalSwordIcon({
  className = 'h-4 w-4',
}: {
  className?: string;
}) {
  const uid = useId();
  const bladeA = `swordA-${uid}`;
  const bladeB = `swordB-${uid}`;
  return (
    <svg viewBox="0 0 24 24" fill="none" className={`inline-block shrink-0 ${className}`} aria-hidden="true">
      <defs>
        <linearGradient id={bladeA} x1="4" y1="4" x2="19" y2="19" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#E0F2FE" />
          <stop offset="55%" stopColor="#38BDF8" />
          <stop offset="100%" stopColor="#0284C7" />
        </linearGradient>
        <linearGradient id={bladeB} x1="20" y1="4" x2="5" y2="19" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFE4E6" />
          <stop offset="55%" stopColor="#FB7185" />
          <stop offset="100%" stopColor="#E11D48" />
        </linearGradient>
      </defs>
      <path d="M19.8 4.2L17.4 9.2L9.2 17.4L6.6 14.8L14.8 6.6L19.8 4.2Z" fill={`url(#${bladeB})`} stroke="#FECDD3" strokeWidth="1.1" strokeLinejoin="round" />
      <path d="M4.2 4.2L9.2 6.6L17.4 14.8L14.8 17.4L6.6 9.2L4.2 4.2Z" fill={`url(#${bladeA})`} stroke="#BAE6FD" strokeWidth="1.1" strokeLinejoin="round" />
      <path d="M5.2 15.8L8.2 18.8M4.2 19.8L6.7 17.3M18.8 15.8L15.8 18.8M19.8 19.8L17.3 17.3" stroke="#F59E0B" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
});

export const CrystalLockIcon = memo(function CrystalLockIcon({
  className = 'h-4 w-4',
}: {
  className?: string;
}) {
  const uid = useId();
  const bodyId = `lockBody-${uid}`;
  return (
    <svg viewBox="0 0 24 24" fill="none" className={`inline-block shrink-0 ${className}`} aria-hidden="true">
      <defs>
        <linearGradient id={bodyId} x1="5" y1="10" x2="19" y2="21" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#34D399" />
          <stop offset="55%" stopColor="#0EA5E9" />
          <stop offset="100%" stopColor="#0369A1" />
        </linearGradient>
      </defs>
      <path
        d="M8 10.5V7.8C8 5.5 9.8 3.8 12 3.8C14.2 3.8 16 5.5 16 7.8V10.5"
        stroke="#67E8F9"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      <rect x="5.2" y="10.2" width="13.6" height="10.4" rx="3.2" fill={`url(#${bodyId})`} stroke="#A7F3D0" strokeWidth="1.25" />
      <path d="M6.4 11.4H17.6V13.4C13.5 12.2 10.5 12.2 6.4 13.4V11.4Z" fill="#FFFFFF" fillOpacity="0.42" />
      <circle cx="12" cy="14.9" r="1.5" fill="#FFFFFF" />
      <path d="M12 16.1V17.9" stroke="#FFFFFF" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
});

export const CrystalCommuteIcon = memo(function CrystalCommuteIcon({
  className = 'h-4 w-4',
}: {
  className?: string;
}) {
  const uid = useId();
  const bodyId = `commuteBody-${uid}`;
  return (
    <svg viewBox="0 0 24 24" fill="none" className={`inline-block shrink-0 ${className}`} aria-hidden="true">
      <defs>
        <linearGradient id={bodyId} x1="3" y1="6" x2="21" y2="18" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#60A5FA" />
          <stop offset="100%" stopColor="#0284C7" />
        </linearGradient>
      </defs>
      <path
        d="M5.4 11.2L7.2 6.4C7.6 5.4 8.5 4.8 9.6 4.8H14.4C15.5 4.8 16.4 5.4 16.8 6.4L18.6 11.2L19.8 12.4V17.2C19.8 17.9 19.2 18.5 18.5 18.5H17.2C16.5 18.5 16 18 16 17.3V16.6H8V17.3C8 18 7.5 18.5 6.8 18.5H5.5C4.8 18.5 4.2 17.9 4.2 17.2V12.4L5.4 11.2Z"
        fill={`url(#${bodyId})`}
        stroke="#BAE6FD"
        strokeWidth="1.25"
        strokeLinejoin="round"
      />
      <path d="M7.6 10.6L8.7 6.8H15.3L16.4 10.6H7.6Z" fill="#E0F2FE" fillOpacity="0.88" />
      <circle cx="7.4" cy="13.7" r="1.15" fill="#FDE047" />
      <circle cx="16.6" cy="13.7" r="1.15" fill="#FDE047" />
    </svg>
  );
});

export const CrystalCoffeeIcon = memo(function CrystalCoffeeIcon({
  className = 'h-4 w-4',
}: {
  className?: string;
}) {
  const uid = useId();
  const cupId = `coffeeCup-${uid}`;
  return (
    <svg viewBox="0 0 24 24" fill="none" className={`inline-block shrink-0 ${className}`} aria-hidden="true">
      <defs>
        <linearGradient id={cupId} x1="4" y1="8" x2="18" y2="20" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FDE68A" />
          <stop offset="55%" stopColor="#F59E0B" />
          <stop offset="100%" stopColor="#B45309" />
        </linearGradient>
      </defs>
      <path d="M8.5 4.2C8.5 5.4 9.5 5.8 9.5 7M12 3.8C12 5.2 13 5.7 13 7.1M15.2 4.4C15.2 5.5 16 5.9 16 7" stroke="#FBBF24" strokeWidth="1.5" strokeLinecap="round" />
      <path
        d="M5 9.2H16.6V14.8C16.6 17.9 14.1 20.2 10.8 20.2C7.5 20.2 5 17.9 5 14.8V9.2Z"
        fill={`url(#${cupId})`}
        stroke="#FEF3C7"
        strokeWidth="1.25"
        strokeLinejoin="round"
      />
      <path d="M16.6 10.6H18.4C19.6 10.6 20.5 11.5 20.5 12.7C20.5 13.9 19.6 14.8 18.4 14.8H16.6" stroke="#FBBF24" strokeWidth="1.7" strokeLinecap="round" />
      <path d="M6.2 10.4H15.4V12.2C12 11.4 9.5 11.4 6.2 12.2V10.4Z" fill="#FFFFFF" fillOpacity="0.48" />
    </svg>
  );
});

export const CrystalGhostIcon = memo(function CrystalGhostIcon({
  className = 'h-4 w-4',
}: {
  className?: string;
}) {
  const uid = useId();
  const ghostId = `ghostBody-${uid}`;
  return (
    <svg viewBox="0 0 24 24" fill="none" className={`inline-block shrink-0 ${className}`} aria-hidden="true">
      <defs>
        <linearGradient id={ghostId} x1="5" y1="3" x2="19" y2="21" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#E0F7FE" stopOpacity="0.95" />
          <stop offset="100%" stopColor="#38BDF8" stopOpacity="0.65" />
        </linearGradient>
      </defs>
      <path
        d="M12 3.5C7.9 3.5 5 6.6 5 10.8V19.6L7.9 17.5L10.3 19.8L12 17.8L13.7 19.8L16.1 17.5L19 19.6V10.8C19 6.6 16.1 3.5 12 3.5Z"
        fill={`url(#${ghostId})`}
        stroke="#7DD3FC"
        strokeWidth="1.35"
        strokeLinejoin="round"
      />
      <circle cx="9.6" cy="10.8" r="1.3" fill="#0369A1" />
      <circle cx="14.4" cy="10.8" r="1.3" fill="#0369A1" />
    </svg>
  );
});

export const CrystalMedalIcon = memo(function CrystalMedalIcon({
  className = 'h-4 w-4',
}: {
  className?: string;
}) {
  const uid = useId();
  const discId = `medalDisc-${uid}`;
  return (
    <svg viewBox="0 0 24 24" fill="none" className={`inline-block shrink-0 ${className}`} aria-hidden="true">
      <defs>
        <linearGradient id={discId} x1="7" y1="8" x2="17" y2="20" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="55%" stopColor="#F59E0B" />
          <stop offset="100%" stopColor="#D97706" />
        </linearGradient>
      </defs>
      <path d="M7.5 3.2L10.4 9.2H7.2L4.8 3.2H7.5Z" fill="#0EA5E9" />
      <path d="M16.5 3.2L13.6 9.2H16.8L19.2 3.2H16.5Z" fill="#10B981" />
      <circle cx="12" cy="14.6" r="6" fill={`url(#${discId})`} stroke="#FEF9C3" strokeWidth="1.3" />
      <path d="M12 11L13.1 13.3L15.6 13.6L13.8 15.3L14.2 17.8L12 16.6L9.8 17.8L10.2 15.3L8.4 13.6L10.9 13.3L12 11Z" fill="#FFFFFF" fillOpacity="0.9" />
    </svg>
  );
});

export const CrystalTrophyIcon = memo(function CrystalTrophyIcon({
  className = 'h-4 w-4',
}: {
  className?: string;
}) {
  const uid = useId();
  const cupId = `trophyCup-${uid}`;
  return (
    <svg viewBox="0 0 24 24" fill="none" className={`inline-block shrink-0 ${className}`} aria-hidden="true">
      <defs>
        <linearGradient id={cupId} x1="6" y1="3" x2="18" y2="16" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="55%" stopColor="#F59E0B" />
          <stop offset="100%" stopColor="#EA580C" />
        </linearGradient>
      </defs>
      <path d="M7 5.2H4.2C4.2 8.4 5.5 10.2 7.5 10.6M17 5.2H19.8C19.8 8.4 18.5 10.2 16.5 10.6" stroke="#FBBF24" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M7.2 3.8H16.8V9.6C16.8 12.6 14.7 14.8 12 14.8C9.3 14.8 7.2 12.6 7.2 9.6V3.8Z" fill={`url(#${cupId})`} stroke="#FEF3C7" strokeWidth="1.2" />
      <path d="M12 14.8V18.2M8.4 19.6H15.6" stroke="#F59E0B" strokeWidth="2" strokeLinecap="round" />
      <path d="M8.5 5H15.5V7.2C12.8 6.4 11.2 6.4 8.5 7.2V5Z" fill="#FFFFFF" fillOpacity="0.48" />
    </svg>
  );
});

export const CrystalTargetIcon = memo(function CrystalTargetIcon({
  className = 'h-4 w-4',
}: {
  className?: string;
}) {
  const uid = useId();
  const ringId = `targetRing-${uid}`;
  return (
    <svg viewBox="0 0 24 24" fill="none" className={`inline-block shrink-0 ${className}`} aria-hidden="true">
      <defs>
        <linearGradient id={ringId} x1="3" y1="3" x2="21" y2="21" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38BDF8" />
          <stop offset="50%" stopColor="#10B981" />
          <stop offset="100%" stopColor="#0284C7" />
        </linearGradient>
      </defs>
      <circle cx="12" cy="12" r="8.8" fill={`url(#${ringId})`} fillOpacity="0.24" stroke="#22D3EE" strokeWidth="1.65" />
      <circle cx="12" cy="12" r="5.2" fill="#FFFFFF" fillOpacity="0.32" stroke="#38BDF8" strokeWidth="1.5" />
      <circle cx="12" cy="12" r="2.2" fill="#F59E0B" stroke="#FEF3C7" strokeWidth="0.9" />
    </svg>
  );
});

export const CrystalBoltIcon = memo(function CrystalBoltIcon({
  className = 'h-4 w-4',
}: {
  className?: string;
}) {
  const uid = useId();
  const boltId = `boltFill-${uid}`;
  return (
    <svg viewBox="0 0 24 24" fill="none" className={`inline-block shrink-0 ${className}`} aria-hidden="true">
      <defs>
        <linearGradient id={boltId} x1="6" y1="2" x2="18" y2="22" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="55%" stopColor="#F59E0B" />
          <stop offset="100%" stopColor="#EA580C" />
        </linearGradient>
      </defs>
      <path
        d="M13.5 2.5L5.4 13.1H11.5L10.3 21.5L18.6 10.6H12.4L13.5 2.5Z"
        fill={`url(#${boltId})`}
        stroke="#FEF9C3"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
    </svg>
  );
});

export const CrystalSparkleIcon = memo(function CrystalSparkleIcon({
  className = 'h-4 w-4',
}: {
  className?: string;
}) {
  const uid = useId();
  const sparkId = `sparkFill-${uid}`;
  return (
    <svg viewBox="0 0 24 24" fill="none" className={`inline-block shrink-0 ${className}`} aria-hidden="true">
      <defs>
        <linearGradient id={sparkId} x1="4" y1="3" x2="20" y2="21" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="55%" stopColor="#22D3EE" />
          <stop offset="100%" stopColor="#10B981" />
        </linearGradient>
      </defs>
      <path
        d="M12 2.6L14.2 8.8L20.4 11L14.2 13.2L12 19.4L9.8 13.2L3.6 11L9.8 8.8L12 2.6Z"
        fill={`url(#${sparkId})`}
        stroke="#FFFFFF"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <circle cx="18.2" cy="5.4" r="1.35" fill="#FDE047" />
      <circle cx="5.8" cy="17.8" r="1.1" fill="#67E8F9" />
    </svg>
  );
});

export const CrystalOwlIcon = memo(function CrystalOwlIcon({
  className = 'h-4 w-4',
}: {
  className?: string;
}) {
  const uid = useId();
  const owlId = `owlFill-${uid}`;
  return (
    <svg viewBox="0 0 24 24" fill="none" className={`inline-block shrink-0 ${className}`} aria-hidden="true">
      <defs>
        <linearGradient id={owlId} x1="5" y1="3" x2="19" y2="21" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#A78BFA" />
          <stop offset="55%" stopColor="#6366F1" />
          <stop offset="100%" stopColor="#1E3A8A" />
        </linearGradient>
      </defs>
      <path
        d="M5.5 5.2L8.4 7C9.5 6.4 10.7 6.1 12 6.1C13.3 6.1 14.5 6.4 15.6 7L18.5 5.2V12.8C18.5 16.9 15.6 20 12 20C8.4 20 5.5 16.9 5.5 12.8V5.2Z"
        fill={`url(#${owlId})`}
        stroke="#DDD6FE"
        strokeWidth="1.25"
        strokeLinejoin="round"
      />
      <circle cx="9.4" cy="11.2" r="2.2" fill="#E0F2FE" />
      <circle cx="14.6" cy="11.2" r="2.2" fill="#E0F2FE" />
      <circle cx="9.4" cy="11.2" r="0.9" fill="#0F172A" />
      <circle cx="14.6" cy="11.2" r="0.9" fill="#0F172A" />
      <path d="M10.8 13.8L12 15.4L13.2 13.8H10.8Z" fill="#FBBF24" />
    </svg>
  );
});

export const CrystalRainIcon = memo(function CrystalRainIcon({
  className = 'h-4 w-4',
}: {
  className?: string;
}) {
  const uid = useId();
  const cloudId = `rainCloud-${uid}`;
  return (
    <svg viewBox="0 0 24 24" fill="none" className={`inline-block shrink-0 ${className}`} aria-hidden="true">
      <defs>
        <linearGradient id={cloudId} x1="4" y1="4" x2="20" y2="15" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#E0F2FE" />
          <stop offset="100%" stopColor="#38BDF8" />
        </linearGradient>
      </defs>
      <path
        d="M7.4 14.6H16.8C18.8 14.6 20.4 13.1 20.4 11.2C20.4 9.5 19.1 8.1 17.4 7.9C16.7 5.5 14.5 3.8 11.9 3.8C8.8 3.8 6.3 6.2 6.2 9.2C4.7 9.6 3.6 10.9 3.6 12.4C3.6 13.6 4.7 14.6 7.4 14.6Z"
        fill={`url(#${cloudId})`}
        stroke="#BAE6FD"
        strokeWidth="1.2"
      />
      <path d="M8.5 17L7.5 19.8M12.2 17L11.2 19.8M15.9 17L14.9 19.8" stroke="#22D3EE" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
});

export const CrystalWaveIcon = memo(function CrystalWaveIcon({
  className = 'h-4 w-4',
}: {
  className?: string;
}) {
  const uid = useId();
  const waveId = `waveFill-${uid}`;
  return (
    <svg viewBox="0 0 24 24" fill="none" className={`inline-block shrink-0 ${className}`} aria-hidden="true">
      <defs>
        <linearGradient id={waveId} x1="3" y1="6" x2="21" y2="19" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#67E8F9" />
          <stop offset="55%" stopColor="#0EA5E9" />
          <stop offset="100%" stopColor="#1D4ED8" />
        </linearGradient>
      </defs>
      <path
        d="M3.2 14.2C5.2 11.5 7.4 10.8 9.6 12.6C11.8 14.4 14.2 13.8 16.4 10.8C17.8 9 19.4 8.6 20.8 9.6V17.4C20.8 18.6 19.8 19.6 18.6 19.6H5.4C4.2 19.6 3.2 18.6 3.2 17.4V14.2Z"
        fill={`url(#${waveId})`}
        stroke="#BAE6FD"
        strokeWidth="1.2"
      />
      <path d="M4.2 8.8C6.6 6.8 9 6.8 11.4 8.8C13.8 10.8 16.4 10.6 19.8 7.4" stroke="#67E8F9" strokeWidth="1.75" strokeLinecap="round" />
    </svg>
  );
});

export const CrystalSchoolIcon = memo(function CrystalSchoolIcon({
  className = 'h-4 w-4',
}: {
  className?: string;
}) {
  const uid = useId();
  const capId = `schoolCap-${uid}`;
  return (
    <svg viewBox="0 0 24 24" fill="none" className={`inline-block shrink-0 ${className}`} aria-hidden="true">
      <defs>
        <linearGradient id={capId} x1="3" y1="4" x2="21" y2="14" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#60A5FA" />
          <stop offset="100%" stopColor="#2563EB" />
        </linearGradient>
      </defs>
      <path
        d="M12 3.5L21 7.9L12 12.3L3 7.9L12 3.5Z"
        fill={`url(#${capId})`}
        stroke="#FBBF24"
        strokeWidth="1.45"
        strokeLinejoin="round"
      />
      <path
        d="M6.4 10.2V15.4C6.4 17.1 8.9 18.8 12 18.8C15.1 18.8 17.6 17.1 17.6 15.4V10.2"
        fill="#F59E0B"
        fillOpacity="0.28"
        stroke="#3B82F6"
        strokeWidth="1.55"
        strokeLinecap="round"
      />
      <path d="M19.4 9.2V15.4" stroke="#FBBF24" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
});

export const CrystalCheckIcon = memo(function CrystalCheckIcon({
  className = 'h-3.5 w-3.5',
}: {
  className?: string;
}) {
  const uid = useId();
  const bgId = `chkBg-${uid}`;
  return (
    <svg viewBox="0 0 24 24" fill="none" className={`inline-block shrink-0 ${className}`} aria-hidden="true">
      <defs>
        <linearGradient id={bgId} x1="4" y1="4" x2="20" y2="20" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#34D399" />
          <stop offset="100%" stopColor="#059669" />
        </linearGradient>
      </defs>
      <circle cx="12" cy="12" r="9.2" fill={`url(#${bgId})`} stroke="#A7F3D0" strokeWidth="1.3" />
      <path d="M7.8 12.3L10.7 15.2L16.4 9.2" stroke="#FFFFFF" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
});

export const CrystalStarIcon = memo(function CrystalStarIcon({
  filled = true,
  className = 'h-3.5 w-3.5',
}: {
  filled?: boolean;
  className?: string;
}) {
  const uid = useId();
  const starId = `starFill-${uid}`;
  return (
    <svg viewBox="0 0 24 24" fill="none" className={`inline-block shrink-0 ${className}`} aria-hidden="true">
      <defs>
        <linearGradient id={starId} x1="4" y1="3" x2="20" y2="21" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="55%" stopColor="#F59E0B" />
          <stop offset="100%" stopColor="#D97706" />
        </linearGradient>
      </defs>
      <path
        d="M12 3L14.7 8.6L20.9 9.5L16.4 13.9L17.5 20L12 17.1L6.5 20L7.6 13.9L3.1 9.5L9.3 8.6L12 3Z"
        fill={filled ? `url(#${starId})` : 'none'}
        stroke={filled ? '#FEF3C7' : 'currentColor'}
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  );
});

export const CrystalWarningIcon = memo(function CrystalWarningIcon({
  className = 'h-4 w-4',
}: {
  className?: string;
}) {
  const uid = useId();
  const warnId = `warnTri-${uid}`;
  return (
    <svg viewBox="0 0 24 24" fill="none" className={`inline-block shrink-0 ${className}`} aria-hidden="true">
      <defs>
        <linearGradient id={warnId} x1="4" y1="4" x2="20" y2="20" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="55%" stopColor="#F59E0B" />
          <stop offset="100%" stopColor="#DC2626" />
        </linearGradient>
      </defs>
      <path
        d="M12 3.4L21 19.2C21.3 19.8 20.9 20.5 20.2 20.5H3.8C3.1 20.5 2.7 19.8 3 19.2L12 3.4Z"
        fill={`url(#${warnId})`}
        stroke="#FEF3C7"
        strokeWidth="1.25"
        strokeLinejoin="round"
      />
      <path d="M12 9.4V14.2" stroke="#FFFFFF" strokeWidth="2.1" strokeLinecap="round" />
      <circle cx="12" cy="17.1" r="1.15" fill="#FFFFFF" />
    </svg>
  );
});

export const CrystalBrainIcon = memo(function CrystalBrainIcon({
  className = 'h-4 w-4',
}: {
  className?: string;
}) {
  const uid = useId();
  const brainId = `brainFill-${uid}`;
  return (
    <svg viewBox="0 0 24 24" fill="none" className={`inline-block shrink-0 ${className}`} aria-hidden="true">
      <defs>
        <linearGradient id={brainId} x1="4" y1="4" x2="20" y2="20" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#C4B5FD" />
          <stop offset="55%" stopColor="#8B5CF6" />
          <stop offset="100%" stopColor="#0EA5E9" />
        </linearGradient>
      </defs>
      <path
        d="M9.5 4.2C7.4 4.2 5.8 5.8 5.8 7.9C4.5 8.5 3.6 9.8 3.6 11.4C3.6 13.1 4.6 14.5 6 15.1C6.2 17.4 8.1 19.2 10.4 19.2H11.6V4.2H9.5ZM14.5 4.2H12.4V19.2H13.6C15.9 19.2 17.8 17.4 18 15.1C19.4 14.5 20.4 13.1 20.4 11.4C20.4 9.8 19.5 8.5 18.2 7.9C18.2 5.8 16.6 4.2 14.5 4.2Z"
        fill={`url(#${brainId})`}
        stroke="#DDD6FE"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <path d="M12 4.8V18.8M7.6 9.6C8.6 9.6 9.4 10.4 9.4 11.4M16.4 9.6C15.4 9.6 14.6 10.4 14.6 11.4" stroke="#FFFFFF" strokeOpacity="0.7" strokeWidth="1.25" strokeLinecap="round" />
    </svg>
  );
});

export const CrystalBookIcon = memo(function CrystalBookIcon({
  className = 'h-4 w-4',
}: {
  className?: string;
}) {
  const uid = useId();
  const bookId = `bookFill-${uid}`;
  return (
    <svg viewBox="0 0 24 24" fill="none" className={`inline-block shrink-0 ${className}`} aria-hidden="true">
      <defs>
        <linearGradient id={bookId} x1="3" y1="5" x2="21" y2="19" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#67E8F9" />
          <stop offset="55%" stopColor="#0EA5E9" />
          <stop offset="100%" stopColor="#1D4ED8" />
        </linearGradient>
      </defs>
      <path
        d="M3.6 6.2C6.4 4.8 9.4 5 12 6.8C14.6 5 17.6 4.8 20.4 6.2V18.2C17.6 16.8 14.6 17 12 18.8C9.4 17 6.4 16.8 3.6 18.2V6.2Z"
        fill={`url(#${bookId})`}
        stroke="#BAE6FD"
        strokeWidth="1.3"
        strokeLinejoin="round"
      />
      <path d="M12 6.8V18.8" stroke="#FFFFFF" strokeOpacity="0.85" strokeWidth="1.4" />
      <path d="M6.4 9.8L9.6 10.2M6.4 13L9.6 13.4M14.4 10.2L17.6 9.8M14.4 13.4L17.6 13" stroke="#E0F7FE" strokeOpacity="0.78" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  );
});

export const CrystalMicroscopeIcon = memo(function CrystalMicroscopeIcon({
  className = 'h-4 w-4',
}: {
  className?: string;
}) {
  const uid = useId();
  const lensId = `scopeLens-${uid}`;
  return (
    <svg viewBox="0 0 24 24" fill="none" className={`inline-block shrink-0 ${className}`} aria-hidden="true">
      <defs>
        <linearGradient id={lensId} x1="6" y1="3" x2="18" y2="18" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#A5F3FC" />
          <stop offset="55%" stopColor="#10B981" />
          <stop offset="100%" stopColor="#0284C7" />
        </linearGradient>
      </defs>
      <path d="M10.2 3.6L13.8 5.2L10.6 12.6L7 11L10.2 3.6Z" fill={`url(#${lensId})`} stroke="#BAE6FD" strokeWidth="1.25" strokeLinejoin="round" />
      <path d="M12.6 8.6C16.2 9.4 18.2 12.6 17.4 16.2C16.9 18.1 15.4 19.6 13.5 20.2H6.5" stroke="#22D3EE" strokeWidth="1.9" strokeLinecap="round" />
      <path d="M5.5 20.2H18.5M7.2 15.2H12.4" stroke="#10B981" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
});

export const CrystalFlaskIcon = memo(function CrystalFlaskIcon({
  className = 'h-4 w-4',
}: {
  className?: string;
}) {
  const uid = useId();
  const liqId = `flaskLiq-${uid}`;
  return (
    <svg viewBox="0 0 24 24" fill="none" className={`inline-block shrink-0 ${className}`} aria-hidden="true">
      <defs>
        <linearGradient id={liqId} x1="6" y1="12" x2="18" y2="20" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#67E8F9" />
          <stop offset="100%" stopColor="#0284C7" />
        </linearGradient>
      </defs>
      <path
        d="M9.2 3.5H14.8M10.2 3.5V8.6L5.2 17.1C4.5 18.3 5.3 19.8 6.7 19.8H17.3C18.7 19.8 19.5 18.3 18.8 17.1L13.8 8.6V3.5"
        fill="#0EA5E9"
        fillOpacity="0.22"
        stroke="#38BDF8"
        strokeWidth="1.65"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M7.2 14.2H16.8L18.1 16.8C18.5 17.6 17.9 18.5 17 18.5H7C6.1 18.5 5.5 17.6 5.9 16.8L7.2 14.2Z" fill={`url(#${liqId})`} />
      <circle cx="11" cy="12" r="1" fill="#67E8F9" />
      <circle cx="13.8" cy="16" r="0.95" fill="#FFFFFF" />
    </svg>
  );
});

export const CrystalDnaIcon = memo(function CrystalDnaIcon({
  className = 'h-4 w-4',
}: {
  className?: string;
}) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={`inline-block shrink-0 ${className}`} aria-hidden="true">
      <path d="M7.2 3.5C7.2 8.2 16.8 9.2 16.8 14C16.8 17.5 11.4 19.6 7.2 20.5" stroke="#10B981" strokeWidth="2" strokeLinecap="round" />
      <path d="M16.8 3.5C16.8 8.2 7.2 9.2 7.2 14C7.2 17.5 12.6 19.6 16.8 20.5" stroke="#34D399" strokeWidth="2" strokeLinecap="round" />
      <path d="M8.5 7H15.5M9.2 12H14.8M8.5 17H15.5" stroke="#A7F3D0" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="12" cy="12" r="2.2" fill="#10B981" fillOpacity="0.55" />
    </svg>
  );
});

export const SessionKindCrystalIcon = memo(function SessionKindCrystalIcon({
  kind,
  className = 'h-4 w-4',
}: {
  kind: SessionKind | 'school';
  className?: string;
}) {
  const uid = useId();
  const prismId = `kindPrism-${uid}`;

  if (kind === 'school') {
    return <CrystalSchoolIcon className={className} />;
  }

  if (kind === 'recording') {
    return (
      <svg viewBox="0 0 24 24" fill="none" className={`inline-block shrink-0 ${className}`} aria-hidden="true">
        <defs>
          <linearGradient id={prismId} x1="3" y1="4" x2="21" y2="20" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#67E8F9" />
            <stop offset="55%" stopColor="#0EA5E9" />
            <stop offset="100%" stopColor="#1D4ED8" />
          </linearGradient>
        </defs>
        <rect x="3.2" y="4.8" width="17.6" height="14.4" rx="4" fill={`url(#${prismId})`} stroke="#BAE6FD" strokeWidth="1.25" />
        <path d="M4.6 6H19.4V8.2C14.8 7.2 9.2 7.2 4.6 8.2V6Z" fill="#FFFFFF" fillOpacity="0.38" />
        <path d="M10.2 9.1L15.6 12L10.2 14.9V9.1Z" fill="#FFFFFF" stroke="#E0F2FE" strokeWidth="0.9" strokeLinejoin="round" />
      </svg>
    );
  }

  if (kind === 'discussion') {
    return (
      <svg viewBox="0 0 24 24" fill="none" className={`inline-block shrink-0 ${className}`} aria-hidden="true">
        <defs>
          <linearGradient id={prismId} x1="3" y1="4" x2="21" y2="20" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#5EEAD4" />
            <stop offset="100%" stopColor="#0284C7" />
          </linearGradient>
        </defs>
        <path
          d="M4.2 6.6C4.2 5.4 5.2 4.4 6.4 4.4H14.8C16 4.4 17 5.4 17 6.6V11.8C17 13 16 14 14.8 14H9.4L5.6 16.8V14H6.4C5.2 14 4.2 13 4.2 11.8V6.6Z"
          fill={`url(#${prismId})`}
          stroke="#A5F3FC"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
        <path
          d="M11 15.8H16.8L19.6 18.2V15.4C20.3 15 20.8 14.2 20.8 13.3V9.6C20.8 8.7 20.2 8 19.4 7.8"
          stroke="#F59E0B"
          strokeWidth="1.65"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="8.6" cy="9.2" r="0.95" fill="#FFFFFF" />
        <circle cx="11.8" cy="9.2" r="0.95" fill="#FFFFFF" />
      </svg>
    );
  }

  if (kind === 'study') {
    return <CrystalBookIcon className={className} />;
  }

  if (kind === 'revision') {
    return (
      <svg viewBox="0 0 24 24" fill="none" className={`inline-block shrink-0 ${className}`} aria-hidden="true">
        <defs>
          <linearGradient id={prismId} x1="4" y1="4" x2="20" y2="20" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#34D399" />
            <stop offset="100%" stopColor="#0EA5E9" />
          </linearGradient>
        </defs>
        <circle cx="12" cy="12" r="8.2" fill={`url(#${prismId})`} fillOpacity="0.22" />
        <path d="M18.4 9.5C17.3 6.5 14.4 4.6 11.1 4.9C8 5.2 5.4 7.5 4.9 10.6" stroke="#10B981" strokeWidth="2.1" strokeLinecap="round" />
        <path d="M18.8 5.8L18.6 9.8L14.7 9.4" stroke="#10B981" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M5.6 14.5C6.7 17.5 9.6 19.4 12.9 19.1C16 18.8 18.6 16.5 19.1 13.4" stroke="#22D3EE" strokeWidth="2.1" strokeLinecap="round" />
        <path d="M5.2 18.2L5.4 14.2L9.3 14.6" stroke="#22D3EE" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }

  if (kind === 'questions') {
    return (
      <svg viewBox="0 0 24 24" fill="none" className={`inline-block shrink-0 ${className}`} aria-hidden="true">
        <defs>
          <linearGradient id={prismId} x1="4" y1="4" x2="20" y2="20" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FDE68A" />
            <stop offset="55%" stopColor="#F59E0B" />
            <stop offset="100%" stopColor="#8B5CF6" />
          </linearGradient>
        </defs>
        <path
          d="M15.8 4.2L19.8 8.2L9.4 18.6L4.4 19.6L5.4 14.6L15.8 4.2Z"
          fill={`url(#${prismId})`}
          stroke="#FEF3C7"
          strokeWidth="1.25"
          strokeLinejoin="round"
        />
        <path d="M13.6 6.4L17.6 10.4" stroke="#FFFFFF" strokeWidth="1.4" />
      </svg>
    );
  }

  // 'live' — 3D live broadcast diamond prism
  return (
    <svg viewBox="0 0 24 24" fill="none" className={`inline-block shrink-0 ${className}`} aria-hidden="true">
      <defs>
        <linearGradient id={prismId} x1="4" y1="4" x2="20" y2="20" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#34D399" />
          <stop offset="100%" stopColor="#0EA5E9" />
        </linearGradient>
      </defs>
      <circle cx="12" cy="12" r="3.4" fill={`url(#${prismId})`} stroke="#A7F3D0" strokeWidth="1.3" />
      <path d="M7.2 7.2C4.8 9.8 4.8 14.2 7.2 16.8M16.8 7.2C19.2 9.8 19.2 14.2 16.8 16.8" stroke="#22D3EE" strokeWidth="1.75" strokeLinecap="round" />
      <path d="M4.4 4.8C1 8.8 1 15.2 4.4 19.2M19.6 4.8C23 8.8 23 15.2 19.6 19.2" stroke="#10B981" strokeOpacity="0.65" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
});

export const CUSTOM_SERIES_GLYPH_OPTIONS: { id: string; label: string }[] = [
  { id: 'glyph:target', label: 'Target' },
  { id: 'glyph:flask', label: 'Chemistry' },
  { id: 'glyph:dna', label: 'Biology' },
  { id: 'glyph:bolt', label: 'Physics' },
  { id: 'glyph:book', label: 'Syllabus' },
  { id: 'glyph:flame', label: 'Streak' },
  { id: 'glyph:brain', label: 'Deep Focus' },
  { id: 'glyph:trophy', label: 'Mastery' },
  { id: 'glyph:microscope', label: 'Lab' },
  { id: 'glyph:gem', label: 'Crystal' },
];

export const CUSTOM_SESSION_GLYPH_OPTIONS: string[] = [
  '',
  'kind:study',
  'kind:recording',
  'kind:discussion',
  'kind:revision',
  'kind:questions',
  'glyph:flask',
  'glyph:bolt',
  'glyph:target',
  'glyph:brain',
];

export const CUSTOM_KIND_PRESETS: { id: string; label: string }[] = [
  { id: 'kind:live', label: 'Live' },
  { id: 'kind:recording', label: 'Video' },
  { id: 'kind:discussion', label: 'Discuss' },
  { id: 'kind:study', label: 'Study' },
  { id: 'kind:revision', label: 'Revision' },
  { id: 'kind:questions', label: 'Paper' },
  { id: 'glyph:flask', label: 'Flask' },
  { id: 'glyph:dna', label: 'Helix' },
  { id: 'glyph:bolt', label: 'Bolt' },
  { id: 'glyph:brain', label: 'Brain' },
  { id: 'glyph:target', label: 'Target' },
  { id: 'glyph:microscope', label: 'Scope' },
];

/**
 * Backward-compatible 3D Crystal Icon Resolver.
 * Maps BOTH v6.0.0 semantic glyph IDs ('kind:recording', 'glyph:flask', etc.)
 * AND legacy v5.x Unicode emojis stored in user backups.
 */
export const CustomGlyphIcon = memo(function CustomGlyphIcon({
  glyph,
  fallbackKind = 'study',
  className = 'h-4 w-4',
}: {
  glyph?: string | null;
  fallbackKind?: SessionKind | 'school';
  className?: string;
}) {
  const key = (glyph ?? '').trim();

  switch (key) {
    case 'school':
    case '🏫':
    case 'kind:school':
      return <CrystalSchoolIcon className={className} />;
    case 'kind:live':
    case '📡':
      return <SessionKindCrystalIcon kind="live" className={className} />;
    case 'kind:recording':
    case '🎥':
    case '🎬':
      return <SessionKindCrystalIcon kind="recording" className={className} />;
    case 'kind:discussion':
    case '🗣️':
    case '🗣':
    case '💬':
      return <SessionKindCrystalIcon kind="discussion" className={className} />;
    case 'kind:study':
    case '📖':
      return <SessionKindCrystalIcon kind="study" className={className} />;
    case 'kind:revision':
    case '🔁':
    case '🔄':
      return <SessionKindCrystalIcon kind="revision" className={className} />;
    case 'kind:questions':
    case '✏️':
    case '✏':
    case '📝':
      return <SessionKindCrystalIcon kind="questions" className={className} />;
    case 'glyph:target':
    case '🎯':
      return <CrystalTargetIcon className={className} />;
    case 'glyph:flask':
    case '🧪':
      return <CrystalFlaskIcon className={className} />;
    case 'glyph:dna':
    case '🧬':
      return <CrystalDnaIcon className={className} />;
    case 'glyph:bolt':
    case '⚡':
      return <CrystalBoltIcon className={className} />;
    case 'glyph:book':
    case '📘':
    case '📚':
      return <CrystalBookIcon className={className} />;
    case 'glyph:flame':
    case '🔥':
      return <CrystalFlameIcon className={className} />;
    case 'glyph:brain':
    case '🧠':
      return <CrystalBrainIcon className={className} />;
    case 'glyph:trophy':
    case '🏆':
      return <CrystalTrophyIcon className={className} />;
    case 'glyph:medal':
    case '🏅':
      return <CrystalMedalIcon className={className} />;
    case 'glyph:microscope':
    case '🔬':
      return <CrystalMicroscopeIcon className={className} />;
    case 'glyph:swords':
    case '⚔️':
    case '⚔':
      return <CrystalSwordIcon className={className} />;
    case 'glyph:star':
    case '⭐':
    case '✨':
      return <CrystalSparkleIcon className={className} />;
    case 'glyph:gem':
    case '💎':
      return <CrystalGemIcon className={className} />;
    case 'glyph:lock':
    case '🔒':
      return <CrystalLockIcon className={className} />;
    case 'glyph:owl':
    case '🦉':
      return <CrystalOwlIcon className={className} />;
    case 'glyph:rain':
    case '🌧️':
    case '🌧':
      return <CrystalRainIcon className={className} />;
    case 'glyph:wave':
    case '🌊':
      return <CrystalWaveIcon className={className} />;
    case 'glyph:coffee':
    case '☕':
      return <CrystalCoffeeIcon className={className} />;
    case 'glyph:commute':
    case '🚗':
      return <CrystalCommuteIcon className={className} />;
    case 'glyph:ghost':
    case '👻':
      return <CrystalGhostIcon className={className} />;
    default:
      return <SessionKindCrystalIcon kind={fallbackKind} className={className} />;
  }
});

export const SubjectCrystalIcon = memo(function SubjectCrystalIcon({
  subject,
  className = 'h-5 w-5',
  isSchool = false,
}: {
  subject: SubjectId;
  className?: string;
  isSchool?: boolean;
}) {
  if (isSchool) {
    return <CrystalSchoolIcon className={className} />;
  }

  if (subject === 'biology') {
    return <CrystalDnaIcon className={className} />;
  }

  if (subject === 'chemistry') {
    return <CrystalFlaskIcon className={className} />;
  }

  if (subject === 'other') {
    return (
      <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
        <path
          d="M12 2.8L19.6 8.6L16.7 19.6H7.3L4.4 8.6L12 2.8Z"
          fill="#8B5CF6"
          fillOpacity="0.26"
          stroke="#A78BFA"
          strokeWidth="1.75"
          strokeLinejoin="round"
        />
        <path
          d="M12 2.8V19.6M4.4 8.6H19.6"
          stroke="#DDD6FE"
          strokeWidth="1.35"
          strokeLinecap="round"
          strokeOpacity="0.88"
        />
        <circle cx="12" cy="11.2" r="2.1" fill="#8B5CF6" fillOpacity="0.72" />
      </svg>
    );
  }

  // Physics — Solar Orbital Atom & Energy Core
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <ellipse
        cx="12"
        cy="12"
        rx="9.2"
        ry="3.9"
        transform="rotate(34 12 12)"
        fill="#F59E0B"
        fillOpacity="0.16"
        stroke="#FB923C"
        strokeWidth="1.65"
      />
      <ellipse
        cx="12"
        cy="12"
        rx="9.2"
        ry="3.9"
        transform="rotate(-34 12 12)"
        fill="#FBBF24"
        fillOpacity="0.16"
        stroke="#F59E0B"
        strokeWidth="1.65"
      />
      <circle cx="12" cy="12" r="2.7" fill="#F97316" stroke="#FDE68A" strokeWidth="1.2" />
    </svg>
  );
});

export const CrystalWandIcon = memo(function CrystalWandIcon({
  className = 'h-4 w-4',
}: {
  className?: string;
}) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path d="M4.5 19.5L14.8 9.2" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
      <path
        d="M15.5 3.2L16.7 6.3L19.8 7.5L16.7 8.7L15.5 11.8L14.3 8.7L11.2 7.5L14.3 6.3L15.5 3.2Z"
        fill="#FBBF24"
        fillOpacity="0.88"
        stroke="currentColor"
        strokeWidth="1.35"
        strokeLinejoin="round"
      />
      <circle cx="19.5" cy="14.5" r="1.4" fill="#22D3EE" />
      <circle cx="8.5" cy="6.2" r="1.1" fill="#10B981" />
    </svg>
  );
});

export const CrystalShieldIcon = memo(function CrystalShieldIcon({
  active = false,
  className = 'h-4 w-4',
}: DockIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        d="M12 2.8L19.2 5.9V11.6C19.2 16.2 16.1 19.9 12 21.3C7.9 19.9 4.8 16.2 4.8 11.6V5.9L12 2.8Z"
        fill={active ? '#10B981' : '#0284C7'}
        fillOpacity={active ? '0.45' : '0.26'}
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
      {active ? (
        <path
          d="M8.8 12.1L11 14.3L15.4 9.7"
          stroke="#FFFFFF"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : (
        <circle cx="12" cy="11.6" r="2" fill="currentColor" fillOpacity="0.72" />
      )}
    </svg>
  );
});

export const CrystalPaletteIcon = memo(function CrystalPaletteIcon({
  className = 'h-4 w-4',
}: {
  className?: string;
}) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        d="M12 3.2L19.5 11.8C20.2 12.6 20.2 13.8 19.5 14.6L14.6 19.9C13.2 21.4 10.8 21.4 9.4 19.9L4.5 14.6C3.8 13.8 3.8 12.6 4.5 11.8L12 3.2Z"
        fill="#22D3EE"
        fillOpacity="0.28"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
      <circle cx="9.6" cy="13.2" r="1.45" fill="#10B981" />
      <circle cx="12" cy="10.2" r="1.45" fill="#0EA5E9" />
      <circle cx="14.4" cy="13.2" r="1.45" fill="#F59E0B" />
    </svg>
  );
});

export const CrystalHourglassIcon = memo(function CrystalHourglassIcon({
  className = 'h-3.5 w-3.5',
}: {
  className?: string;
}) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <circle
        cx="12"
        cy="12"
        r="9.8"
        stroke="#22D3EE"
        strokeOpacity="0.45"
        strokeWidth="1.2"
        strokeDasharray="3 3"
        className="animate-spin-cw"
      />
      <path
        d="M7.8 5.2H16.2M7.8 18.8H16.2M8.8 5.2C8.8 8.8 12 10.5 12 12C12 13.5 8.8 15.2 8.8 18.8M15.2 5.2C15.2 8.8 12 10.5 12 12C12 13.5 15.2 15.2 15.2 18.8"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinecap="round"
      />
      <path d="M9.8 17.5H14.2L12 14.4L9.8 17.5Z" fill="#F59E0B" />
    </svg>
  );
});

