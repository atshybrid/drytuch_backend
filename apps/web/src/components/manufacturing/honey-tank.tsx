'use client';

import { useEffect, useRef, useState } from 'react';

const HONEY_KG_PER_LITER = 1.42;

type HoneyTankProps = {
  levelPercent: number;
  tankName?: string;
  /** Raw honey type in this tank (from cans / source product) */
  rawHoneyLabel?: string | null;
  /** Capacity in kg honey (preferred display) */
  capacityKg?: number;
  /** @deprecated use capacityKg — liters converted at 1.42 kg/L if capacityKg omitted */
  capacityLiters?: number;
  currentKg?: number;
  readOnly?: boolean;
  onLevelChange?: (pct: number) => void;
  compact?: boolean;
};

export function HoneyTank({
  levelPercent,
  tankName = 'Reserve tank',
  rawHoneyLabel,
  capacityKg,
  capacityLiters,
  currentKg,
  readOnly = true,
  onLevelChange,
  compact = false,
}: HoneyTankProps) {
  const [level, setLevel] = useState(levelPercent);
  const [dripKey, setDripKey] = useState(0);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setLevel(levelPercent);
  }, [levelPercent]);

  const bump = (delta: number) => {
    if (readOnly || !onLevelChange) return;
    setLevel((l) => {
      const next = Math.min(100, Math.max(0, l + delta));
      if (delta > 0) setDripKey((k) => k + 1);
      onLevelChange(next);
      return next;
    });
  };

  const clampedLevel = Math.min(100, Math.max(0, level));
  const capKg =
    capacityKg ??
    (capacityLiters != null ? Math.round(capacityLiters * HONEY_KG_PER_LITER) : undefined);
  const tankTop = 60;
  const tankBottom = 380;
  const tankHeight = tankBottom - tankTop;
  const fillY = tankBottom - (clampedLevel / 100) * tankHeight;
  const uid = useRef(`tank-${Math.random().toString(36).slice(2, 9)}`).current;

  return (
    <div
      ref={wrapRef}
      className={`rounded-2xl overflow-hidden ${compact ? 'p-4' : 'p-6'}`}
      style={{
        fontFamily: "'Fraunces', 'Iowan Old Style', 'Palatino Linotype', serif",
        background:
          'radial-gradient(120% 120% at 50% 0%, #3A2B18 0%, #241a10 60%, #150f09 100%)',
        color: '#F2E4C9',
      }}
    >
      <style>{`
        @keyframes waveMove { from { transform: translateX(0); } to { transform: translateX(-100px); } }
        @keyframes waveMove2 { from { transform: translateX(0); } to { transform: translateX(100px); } }
        @keyframes dripFall {
          0% { transform: translateY(0); opacity: 0; }
          15% { opacity: 1; }
          85% { opacity: 1; }
          100% { transform: translateY(70px); opacity: 0; }
        }
        @keyframes glintPulse { 0%, 100% { opacity: 0.25; } 50% { opacity: 0.6; } }
        .honey-btn {
          font-family: inherit; border: none; cursor: pointer; font-size: 20px; font-weight: 600;
          width: 44px; height: 44px; border-radius: 50%;
          background: linear-gradient(160deg, #E8A93A, #B8720A); color: #2B1D0E;
          box-shadow: 0 3px 0 #7A4C08, 0 6px 10px rgba(0,0,0,0.35);
        }
        .honey-slider {
          -webkit-appearance: none; appearance: none; width: 220px; height: 6px; border-radius: 4px;
          background: linear-gradient(90deg, #6B4A1E, #E8A93A);
        }
        .honey-slider::-webkit-slider-thumb {
          -webkit-appearance: none; width: 20px; height: 20px; border-radius: 50%;
          background: #FCEBC0; border: 3px solid #B8720A; cursor: pointer;
        }
      `}</style>

      <div className="flex flex-col items-center gap-3">
        <div className="text-center">
          <div className="text-xs tracking-widest text-[#C9A46A] mb-1">{tankName}</div>
          {rawHoneyLabel ? (
            <div className="text-sm font-medium text-[#FCEBC0] mb-1 px-2 leading-snug">{rawHoneyLabel}</div>
          ) : null}
          <div className={`font-semibold text-[#FCEBC0] ${compact ? 'text-xl' : 'text-2xl'}`}>
            Honey level
          </div>
          {capKg != null ? (
            <p className="text-xs text-[#B99861] mt-1">
              {capKg.toLocaleString('en-IN')} kg capacity
              {currentKg != null
                ? ` · ${currentKg.toLocaleString('en-IN')} / ${capKg.toLocaleString('en-IN')} kg`
                : ''}
            </p>
          ) : null}
        </div>

        <svg width={compact ? 200 : 260} height={compact ? 300 : 380} viewBox="0 0 300 420">
          <defs>
            <clipPath id={`${uid}-clip`}>
              <path d="M70,60 L230,60 L230,360 Q230,380 210,380 L90,380 Q70,380 70,360 Z" />
            </clipPath>
            <linearGradient id={`${uid}-honey`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#F7C948" />
              <stop offset="55%" stopColor="#E8A317" />
              <stop offset="100%" stopColor="#B8720A" />
            </linearGradient>
            <linearGradient id={`${uid}-glass`} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="rgba(255,255,255,0.10)" />
              <stop offset="100%" stopColor="rgba(255,255,255,0.10)" />
            </linearGradient>
          </defs>
          <ellipse cx="150" cy="398" rx="90" ry="12" fill="rgba(0,0,0,0.35)" />
          <g clipPath={`url(#${uid}-clip)`}>
            <rect x="60" y={fillY} width="200" height={tankBottom - fillY + 20} fill={`url(#${uid}-honey)`} />
            <g style={{ transform: `translateY(${fillY}px)` }}>
              <path
                d="M-100,6 C -70,-4 -30,16 0,6 C 30,-4 70,16 100,6 C 130,-4 170,16 200,6 C 230,-4 270,16 300,6 L300,30 L-100,30 Z"
                fill="#F7C948"
                opacity="0.75"
                style={{ animation: 'waveMove 3.2s linear infinite' }}
              />
              <path
                d="M-100,10 C -60,0 -20,20 20,10 C 60,0 100,20 140,10 C 180,0 220,20 260,10 C 300,0 340,20 380,10 L380,30 L-100,30 Z"
                fill="#FFDD7A"
                opacity="0.55"
                style={{ animation: 'waveMove2 4.6s linear infinite' }}
              />
            </g>
          </g>
          <path
            d="M70,60 L230,60 L230,360 Q230,380 210,380 L90,380 Q70,380 70,360 Z"
            fill={`url(#${uid}-glass)`}
            stroke="#8A6A3C"
            strokeWidth="4"
          />
          <rect x="60" y="34" width="180" height="28" rx="6" fill="#5C3D1A" stroke="#3A2610" strokeWidth="2" />
          {[0, 25, 50, 75, 100].map((tick) => {
            const y = tankBottom - (tick / 100) * tankHeight;
            return (
              <g key={tick}>
                <line x1="234" y1={y} x2="244" y2={y} stroke="#8A6A3C" strokeWidth="2" />
                <text x="250" y={y + 4} fontSize="12" fill="#C9A46A">{tick}</text>
              </g>
            );
          })}
          <rect x="82" y="70" width="10" height="290" rx="5" fill="#FFF8E6" style={{ animation: 'glintPulse 4s ease-in-out infinite' }} />
        </svg>

        <div className={`font-bold text-[#FCEBC0] ${compact ? 'text-3xl' : 'text-5xl'}`}>
          {clampedLevel}%
        </div>

        {!readOnly && onLevelChange ? (
          <div className="flex items-center gap-4">
            <button type="button" className="honey-btn" onClick={() => bump(-5)}>−</button>
            <input
              type="range"
              min={0}
              max={100}
              value={clampedLevel}
              className="honey-slider"
              onChange={(e) => {
                const v = parseInt(e.target.value, 10);
                if (v > clampedLevel) setDripKey((k) => k + 1);
                setLevel(v);
                onLevelChange(v);
              }}
            />
            <button type="button" className="honey-btn" onClick={() => bump(5)}>+</button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
