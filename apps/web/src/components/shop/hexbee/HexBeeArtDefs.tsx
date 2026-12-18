/** Shared SVG defs from reference/hexbee/parts/art-defs.svg — render once at page root (not inside display:none). */
export function HexBeeArtDefs() {
  return (
    <svg
      width={0}
      height={0}
      style={{ position: 'absolute' }}
      aria-hidden
      focusable={false}
    >
      <defs>
        <linearGradient id="gHoney" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#B85400" />
          <stop offset=".32" stopColor="#EE9E18" />
          <stop offset=".58" stopColor="#FFC24A" />
          <stop offset="1" stopColor="#BF6104" />
        </linearGradient>
        <linearGradient id="gHoneyV" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFCB55" />
          <stop offset="1" stopColor="#C25E00" />
        </linearGradient>
        <linearGradient id="gGlass" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#fff" stopOpacity=".55" />
          <stop offset=".16" stopColor="#fff" stopOpacity=".1" />
          <stop offset=".78" stopColor="#fff" stopOpacity="0" />
          <stop offset=".9" stopColor="#fff" stopOpacity=".28" />
          <stop offset="1" stopColor="#fff" stopOpacity=".05" />
        </linearGradient>
        <linearGradient id="gLid" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#2E1A0B" />
          <stop offset=".3" stopColor="#7A4A22" />
          <stop offset=".55" stopColor="#A06A38" />
          <stop offset="1" stopColor="#2E1A0B" />
        </linearGradient>
        <linearGradient id="gRedLid" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#6E1E10" />
          <stop offset=".35" stopColor="#C24A2A" />
          <stop offset=".55" stopColor="#E26C47" />
          <stop offset="1" stopColor="#6E1E10" />
        </linearGradient>
        <linearGradient id="gCap" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#1F3D12" />
          <stop offset=".4" stopColor="#4E7A2A" />
          <stop offset=".6" stopColor="#80AE50" />
          <stop offset="1" stopColor="#1F3D12" />
        </linearGradient>
        <linearGradient id="gKraft" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#F7E8C8" />
          <stop offset="1" stopColor="#E2C894" />
        </linearGradient>
        <linearGradient id="gGhee" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#D49A18" />
          <stop offset=".42" stopColor="#F6D570" />
          <stop offset=".68" stopColor="#FCE6A0" />
          <stop offset="1" stopColor="#CF9416" />
        </linearGradient>
        <linearGradient id="gOil" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#A06404" />
          <stop offset=".38" stopColor="#E3B02A" />
          <stop offset=".64" stopColor="#F7D564" />
          <stop offset="1" stopColor="#AA7006" />
        </linearGradient>
        <radialGradient id="gClay" cx=".38" cy=".32" r=".8">
          <stop offset="0" stopColor="#E08C5E" />
          <stop offset=".55" stopColor="#B5562A" />
          <stop offset="1" stopColor="#6E2A10" />
        </radialGradient>
        <linearGradient id="gIron" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#17130F" />
          <stop offset=".45" stopColor="#5E5650" />
          <stop offset=".6" stopColor="#3A332E" />
          <stop offset="1" stopColor="#17130F" />
        </linearGradient>
        <linearGradient id="gBrass" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#7E5818" />
          <stop offset=".38" stopColor="#E6C266" />
          <stop offset=".55" stopColor="#F8E09A" />
          <stop offset="1" stopColor="#7E5818" />
        </linearGradient>
        <linearGradient id="gSteel" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#7C828A" />
          <stop offset=".35" stopColor="#E6E9EC" />
          <stop offset=".55" stopColor="#B9BEC5" />
          <stop offset="1" stopColor="#6C7279" />
        </linearGradient>
        <linearGradient id="gWood" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#E4B46E" />
          <stop offset="1" stopColor="#B07434" />
        </linearGradient>
        <linearGradient id="gWoodH" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#7A4A22" />
          <stop offset=".5" stopColor="#B98248" />
          <stop offset="1" stopColor="#6B3F1D" />
        </linearGradient>
        <linearGradient id="gWoodDk" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#9A6334" />
          <stop offset="1" stopColor="#5E3518" />
        </linearGradient>
        <linearGradient id="gMetal" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#B3BAC2" />
          <stop offset="1" stopColor="#5A6068" />
        </linearGradient>
        <radialGradient id="gFlame" cx=".5" cy=".9" r=".85">
          <stop offset="0" stopColor="#FFF6B0" />
          <stop offset=".32" stopColor="#FFC12E" />
          <stop offset=".72" stopColor="#F26A1E" />
          <stop offset="1" stopColor="#C2300F" stopOpacity=".85" />
        </radialGradient>
        <radialGradient id="gFireGlow" cx=".5" cy=".5" r=".5">
          <stop offset="0" stopColor="#FFB040" stopOpacity=".8" />
          <stop offset="1" stopColor="#FFB040" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="gSfC" cx=".42" cy=".38" r=".62">
          <stop offset="0" stopColor="#9A6230" />
          <stop offset=".65" stopColor="#4A2A12" />
          <stop offset="1" stopColor="#26150A" />
        </radialGradient>
        <linearGradient id="gPetal" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFE36E" />
          <stop offset="1" stopColor="#F29A08" />
        </linearGradient>
        <linearGradient id="gLeaf" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#86C257" />
          <stop offset="1" stopColor="#3B6E22" />
        </linearGradient>
        <linearGradient id="gBush" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#7FBF4F" />
          <stop offset="1" stopColor="#3F7424" />
        </linearGradient>
        <linearGradient id="gBee" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFD866" />
          <stop offset="1" stopColor="#D47E00" />
        </linearGradient>
        <linearGradient id="gWing" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity=".95" />
          <stop offset="1" stopColor="#CFE8FF" stopOpacity=".4" />
        </linearGradient>
        <linearGradient id="gSky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#86C8F1" />
          <stop offset=".65" stopColor="#E3F2F6" />
          <stop offset="1" stopColor="#FFF0CC" />
        </linearGradient>
        <linearGradient id="gSkyDawn" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#E99260" />
          <stop offset=".55" stopColor="#FFCF98" />
          <stop offset="1" stopColor="#FFF0D6" />
        </linearGradient>
        <linearGradient id="gSkyHot" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFB955" />
          <stop offset=".6" stopColor="#FFE3A6" />
          <stop offset="1" stopColor="#FFF6E0" />
        </linearGradient>
        <radialGradient id="gGlowR" cx=".82" cy=".14" r=".6">
          <stop offset="0" stopColor="#FFF8D2" stopOpacity=".95" />
          <stop offset=".25" stopColor="#FFE38A" stopOpacity=".4" />
          <stop offset="1" stopColor="#FFE38A" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="gGlowL" cx=".16" cy=".16" r=".6">
          <stop offset="0" stopColor="#FFF8D2" stopOpacity=".95" />
          <stop offset=".25" stopColor="#FFE38A" stopOpacity=".4" />
          <stop offset="1" stopColor="#FFE38A" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="gGlowC" cx=".5" cy=".24" r=".7">
          <stop offset="0" stopColor="#FFFBE0" stopOpacity="1" />
          <stop offset=".3" stopColor="#FFD978" stopOpacity=".5" />
          <stop offset="1" stopColor="#FFD978" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="gGlowLow" cx=".8" cy=".56" r=".65">
          <stop offset="0" stopColor="#FFF4C4" stopOpacity="1" />
          <stop offset=".25" stopColor="#FFC77A" stopOpacity=".55" />
          <stop offset="1" stopColor="#FFC77A" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="gHillFar" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#A6C993" />
          <stop offset="1" stopColor="#D8E5BF" />
        </linearGradient>
        <linearGradient id="gHillMid" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#7DB356" />
          <stop offset="1" stopColor="#A5C873" />
        </linearGradient>
        <linearGradient id="gHillDawn" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#B7A65E" />
          <stop offset="1" stopColor="#D3C27C" />
        </linearGradient>
        <linearGradient id="gGrass" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#7DB24A" />
          <stop offset="1" stopColor="#477A27" />
        </linearGradient>
        <linearGradient id="gGrassDawn" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#A3B25A" />
          <stop offset="1" stopColor="#687C33" />
        </linearGradient>
        <linearGradient id="gSoil" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#BE9059" />
          <stop offset="1" stopColor="#835631" />
        </linearGradient>
        <linearGradient id="gCourt" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ECCB96" />
          <stop offset="1" stopColor="#C99D62" />
        </linearGradient>
        <linearGradient id="gWall" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#F8E4BF" />
          <stop offset="1" stopColor="#E6C28C" />
        </linearGradient>
        <linearGradient id="gWallShed" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#E9C893" />
          <stop offset="1" stopColor="#C99A60" />
        </linearGradient>
        <linearGradient id="gWallDark" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#6A4326" />
          <stop offset="1" stopColor="#3B2414" />
        </linearGradient>
        <linearGradient id="gFloor" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#C08A58" />
          <stop offset="1" stopColor="#8E5C36" />
        </linearGradient>
        <linearGradient id="gWater" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#BDE7FA" />
          <stop offset="1" stopColor="#5FB3DE" />
        </linearGradient>
        <linearGradient id="gBeam" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FFF8E1" stopOpacity=".75" />
          <stop offset="1" stopColor="#FFF8E1" stopOpacity="0" />
        </linearGradient>
        <radialGradient id="gVig" cx=".5" cy=".45" r=".75">
          <stop offset=".55" stopColor="#2A170A" stopOpacity="0" />
          <stop offset="1" stopColor="#2A170A" stopOpacity=".32" />
        </radialGradient>
        <linearGradient id="gCowBody" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#C46C38" />
          <stop offset=".65" stopColor="#A2502A" />
          <stop offset="1" stopColor="#7E3B1C" />
        </linearGradient>
        <linearGradient id="gCowHead" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#CF7A44" />
          <stop offset="1" stopColor="#94481F" />
        </linearGradient>
        <linearGradient id="gBull" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FCFAF5" />
          <stop offset="1" stopColor="#D4CCBD" />
        </linearGradient>
        <linearGradient id="gSkin" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#C98A5A" />
          <stop offset="1" stopColor="#9C6238" />
        </linearGradient>
        <filter id="fBlur1" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation=".8" />
        </filter>
        <filter id="fBlur2" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="2" />
        </filter>
        <filter id="fBlur4" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="4" />
        </filter>
        <filter id="fGrain" x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="2" stitchTiles="stitch" />
          <feColorMatrix values="0 0 0 0 .16  0 0 0 0 .09  0 0 0 0 .04  0 0 0 .7 0" />
        </filter>
        <pattern id="pGrain" width="6" height="6" patternUnits="userSpaceOnUse">
          <circle cx="1.5" cy="1.5" r=".9" fill="#C98E14" opacity=".55" />
          <circle cx="4.5" cy="4" r=".7" fill="#FFF3C0" opacity=".75" />
        </pattern>
        <pattern id="pComb" width="8" height="13.86" patternUnits="userSpaceOnUse">
          <rect width="8" height="13.86" fill="#B35A00" />
          <path d="M4 .3l3.6 2.1v4.2L4 8.7 .4 6.6V2.4z" fill="#F0A21A" />
          <path d="M4 7.2l3.6 2.1v4.2L4 15.6 .4 13.5V9.3z" fill="#E8960E" />
          <circle cx="3" cy="3.4" r="1" fill="#FFE49A" opacity=".8" />
        </pattern>
        <pattern id="pWeave" width="6" height="6" patternUnits="userSpaceOnUse">
          <rect width="6" height="6" fill="#C9A060" />
          <path d="M0 3h6M3 0v6" stroke="#A9803F" strokeWidth="1.2" />
        </pattern>
      </defs>
    </svg>
  );
}
