import { memo } from 'react';

/**
 * Global optical SVG displacement lens definitions powering v4.0.1
 * Dramatic Liquid Refraction Glass (chrome, dock, hero cards & studio overlays).
 * Note: `.a07-perf` cleanly bypasses `url(#liquid-lens-*)` in CSS for 60fps mode.
 */
export const LiquidRefractionDefs = memo(function LiquidRefractionDefs() {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      className="pointer-events-none fixed left-0 top-0 h-0 w-0 opacity-0"
    >
      <defs>
        {/* High-drama curved liquid crystal lens warp */}
        <filter
          id="liquid-lens-dramatic"
          x="-8%"
          y="-8%"
          width="116%"
          height="116%"
          colorInterpolationFilters="sRGB"
        >
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.011 0.017"
            numOctaves="1"
            seed="7"
            result="rippleNoise"
          />
          <feGaussianBlur in="rippleNoise" stdDeviation="2.6" result="smoothMap" />
          <feDisplacementMap
            in="SourceGraphic"
            in2="smoothMap"
            scale="16"
            xChannelSelector="R"
            yChannelSelector="G"
            result="bentLight"
          />
        </filter>

        {/* Crisp optical bevel prism refraction for bars & docks */}
        <filter
          id="liquid-lens-dock"
          x="-6%"
          y="-10%"
          width="112%"
          height="120%"
          colorInterpolationFilters="sRGB"
        >
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.014 0.024"
            numOctaves="1"
            seed="19"
            result="dockNoise"
          />
          <feGaussianBlur in="dockNoise" stdDeviation="2.2" result="dockSmooth" />
          <feDisplacementMap
            in="SourceGraphic"
            in2="dockSmooth"
            scale="12"
            xChannelSelector="R"
            yChannelSelector="G"
          />
        </filter>
      </defs>
    </svg>
  );
});
