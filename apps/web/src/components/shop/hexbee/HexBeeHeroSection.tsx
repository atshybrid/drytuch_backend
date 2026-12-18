'use client';

import { useEffect, useRef } from 'react';
import { hexbeeProductArt } from './hexbee-art';
import type { HexBeeCatalogProduct } from './map-product';

type Props = {
  onWatchFilm: () => void;
  onOpenProduct: (id: string) => void;
  onAddProduct: (id: string, el: HTMLElement | null) => void;
  heroProduct?: HexBeeCatalogProduct | null;
};

export function HexBeeHeroSection({
  onWatchFilm,
  onOpenProduct,
  onAddProduct,
  heroProduct,
}: Props) {
  const gheeRef = useRef<HTMLDivElement>(null);
  const oilRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (gheeRef.current) {
      gheeRef.current.innerHTML = hexbeeProductArt('ghee').replace('<svg', '<svg height="80"');
    }
    if (oilRef.current) {
      oilRef.current.innerHTML = hexbeeProductArt('oil').replace('<svg', '<svg height="80"');
    }
  }, []);

  useEffect(() => {
    const els = document.querySelectorAll('[data-count]');
    els.forEach((el) => {
      const end = Number((el as HTMLElement).dataset.count);
      const suf = (el as HTMLElement).dataset.suffix ?? (end > 999 ? '+' : '');
      let st: number | null = null;
      const step = (ts: number) => {
        if (st === null) st = ts;
        const p = Math.min((ts - st) / 1600, 1);
        (el as HTMLElement).textContent =
          Math.round(end * (1 - (1 - p) ** 3)).toLocaleString('en-IN') + suf;
        if (p < 1) requestAnimationFrame(step);
      };
      setTimeout(() => requestAnimationFrame(step), 400);
    });
  }, []);

  const heroId = heroProduct?.id;

  return (
    <header className="hexbee-hero" id="top">
      <div className="hexbee-hero-mesh" />
      <div className="hexbee-hero-orb-a" />
      <div className="hexbee-hero-orb-b" />
      <svg className="hexbee-hero-drip" viewBox="0 0 1200 120" preserveAspectRatio="none">
        <path
          d="M0 0h1200v28c-40 0-60 10-90 10s-50-12-90-12-60 14-100 14S860 26 820 26s-70 12-110 12-60-14-100-14-70 16-110 16-60-14-100-14-80 12-120 12-60-12-100-12S120 40 80 40 20 28 0 28z"
          fill="#F4A916"
        />
        <path
          className="drop"
          d="M215 30c0 0-10 22-10 38a10 10 0 0020 0c0-16-10-38-10-38z"
          fill="#F4A916"
        />
        <path
          className="drop"
          d="M520 34c0 0-12 28-12 46a12 12 0 0024 0c0-18-12-46-12-46z"
          fill="#F4A916"
        />
        <path
          className="drop"
          d="M780 28c0 0-9 20-9 32a9 9 0 0018 0c0-12-9-32-9-32z"
          fill="#F4A916"
        />
        <path
          className="drop"
          d="M1050 32c0 0-11 26-11 42a11 11 0 0022 0c0-16-11-42-11-42z"
          fill="#F4A916"
        />
      </svg>

      <div className="wrap hero-grid">
        <div data-reveal="left">
          <span className="eyebrow">
            <i /> Fresh harvest · Direct from farm
          </span>
          <h1 className="hero-title">
            Nature&apos;s purest <span className="shine">gold</span>, from hive to home.
          </h1>
          <p className="hero-sub">
            Raw forest honey, hand-churned A2 bilona ghee and wood-pressed oils — no heat, no
            chemicals, no shortcuts.
          </p>
          <div className="hero-ctas">
            <a href="#products" className="btn btn-primary">
              Shop now →
            </a>
            <button type="button" className="btn btn-ghost" onClick={onWatchFilm}>
              ▶ Watch farm story
            </button>
          </div>
          <div className="hero-stats">
            <div>
              <b data-count="12000">
                0
              </b>
              <span>Happy families</span>
            </div>
            <div>
              <b data-count="100" data-suffix="%">
                0
              </b>
              <span>Lab-tested pure</span>
            </div>
            <div>
              <b data-count="48" data-suffix="h">
                0
              </b>
              <span>Farm to door</span>
            </div>
          </div>
        </div>

        <div className="hero-visual" data-reveal="zoom">
          <svg className="bee bee-1" viewBox="0 0 40 32" aria-hidden>
            <ellipse className="wing" cx="16" cy="9" rx="7" ry="9" fill="#fff" opacity=".8" />
            <ellipse className="wing" cx="24" cy="9" rx="6" ry="8" fill="#fff" opacity=".7" />
            <ellipse cx="20" cy="20" rx="13" ry="9" fill="#F4A916" />
            <path d="M14 12v16M20 11v18M26 12v16" stroke="#3A2210" strokeWidth="3" />
            <circle cx="33" cy="19" r="4" fill="#3A2210" />
          </svg>
          <svg className="bee bee-2" viewBox="0 0 40 32" aria-hidden>
            <ellipse className="wing" cx="16" cy="9" rx="7" ry="9" fill="#fff" opacity=".8" />
            <ellipse className="wing" cx="24" cy="9" rx="6" ry="8" fill="#fff" opacity=".7" />
            <ellipse cx="20" cy="20" rx="13" ry="9" fill="#F4A916" />
            <path d="M14 12v16M20 11v18M26 12v16" stroke="#3A2210" strokeWidth="3" />
            <circle cx="33" cy="19" r="4" fill="#3A2210" />
          </svg>
          <svg className="bee bee-3" viewBox="0 0 40 32" aria-hidden>
            <ellipse className="wing" cx="16" cy="9" rx="7" ry="9" fill="#fff" opacity=".8" />
            <ellipse className="wing" cx="24" cy="9" rx="6" ry="8" fill="#fff" opacity=".7" />
            <ellipse cx="20" cy="20" rx="13" ry="9" fill="#F4A916" />
            <path d="M14 12v16M20 11v18M26 12v16" stroke="#3A2210" strokeWidth="3" />
            <circle cx="33" cy="19" r="4" fill="#3A2210" />
          </svg>
          <span className="badge-float">🌿 100% Raw</span>

          <button
            type="button"
            className="hexbee-hero-product-card hpc-small hpc-ghee"
            onClick={() => heroId && onOpenProduct(heroId)}
          >
            <div className="ic" style={{ background: '#FFF4C9' }} ref={gheeRef} />
            <p>A2 Bilona Ghee</p>
            <span>from ₹549</span>
          </button>

          <div className="hexbee-hero-product-card hpc-main">
            <div className="jar-wrap">
              <svg viewBox="0 0 200 240" width="200">
                <g className="dipper">
                  <rect x="112" y="0" width="10" height="70" rx="5" fill="#8B5A2B" />
                  <g fill="#B97A3D">
                    <rect x="104" y="66" width="26" height="8" rx="4" />
                    <rect x="104" y="78" width="26" height="8" rx="4" />
                    <rect x="104" y="90" width="26" height="8" rx="4" />
                  </g>
                  <rect
                    className="honey-stream"
                    x="114"
                    y="98"
                    width="6"
                    height="52"
                    rx="3"
                    fill="#F4A916"
                  />
                </g>
                <rect x="48" y="96" width="104" height="16" rx="5" fill="#6B3F1D" />
                <path
                  d="M44 116h112c6 0 10 4 10 10v86c0 14-10 24-24 24H58c-14 0-24-10-24-24v-86c0-6 4-10 10-10z"
                  fill="#FFF7E2"
                  opacity=".55"
                />
                <clipPath id="jarClip">
                  <path d="M44 116h112c6 0 10 4 10 10v86c0 14-10 24-24 24H58c-14 0-24-10-24-24v-86c0-6 4-10 10-10z" />
                </clipPath>
                <defs>
                  <linearGradient id="hg" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor="#F7B731" />
                    <stop offset="1" stopColor="#C46A05" />
                  </linearGradient>
                </defs>
                <g clipPath="url(#jarClip)">
                  <g className="honey-level">
                    <rect x="30" y="140" width="140" height="110" fill="url(#hg)" />
                    <path
                      d="M30 142q20-8 40 0t40 0 40 0 30 0v-6H30z"
                      fill="#FFD56B"
                    />
                  </g>
                </g>
                <path d="M100 160l18 10v20l-18 10-18-10v-20z" fill="#3A2210" />
                <text
                  x="100"
                  y="186"
                  textAnchor="middle"
                  fontSize="9"
                  fontWeight="800"
                  fill="#F4A916"
                  fontFamily="Manrope"
                >
                  HEX
                </text>
                <path
                  d="M48 128c-4 20-4 60 0 86"
                  stroke="#fff"
                  strokeWidth="6"
                  strokeLinecap="round"
                  opacity=".5"
                />
              </svg>
            </div>
            <h4>{heroProduct?.name ?? 'Wild Forest Honey'}</h4>
            <div className="row">
              <span className="price">
                ₹{Math.round(heroProduct?.price ?? 549).toLocaleString('en-IN')}{' '}
                <small style={{ color: '#8A6A4B', fontWeight: 600 }}>/ 500g</small>
              </span>
              {heroId ? (
                <button
                  type="button"
                  className="mini-add"
                  aria-label="Add hero product"
                  onClick={(e) => onAddProduct(heroId, e.currentTarget)}
                >
                  +
                </button>
              ) : null}
            </div>
          </div>

          <button type="button" className="hexbee-hero-product-card hpc-small hpc-oil">
            <div className="ic" style={{ background: '#EEF4D4' }} ref={oilRef} />
            <p>Wood-pressed Oil</p>
            <span>from ₹380</span>
          </button>
        </div>
      </div>
    </header>
  );
}
