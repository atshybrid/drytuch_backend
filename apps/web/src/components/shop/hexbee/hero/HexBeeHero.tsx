'use client';

import { useEffect, useMemo, useRef } from 'react';
import type { HexBeeCatalogProduct } from '../map-product';
import { STORIES } from './heroTiles.js';
import { productArt } from './productArt.js';
import { useHeroTimeline } from './useHeroTimeline';
import type { HeroStoryKey } from './heroConstants';

type Props = {
  products: HexBeeCatalogProduct[];
  productPhotos?: Record<string, string>;
  onShopCategory: (cat: HeroStoryKey) => void;
  onOpenProduct: (id: string) => void;
  onAddProduct: (id: string, el: HTMLElement | null) => void;
};

export function HexBeeHero({
  products,
  productPhotos,
  onShopCategory,
  onOpenProduct,
  onAddProduct,
}: Props) {
  const heroRef = useRef<HTMLElement>(null);
  const tabsRef = useRef<HTMLDivElement>(null);
  const stepsRef = useRef<HTMLDivElement>(null);
  const lineRef = useRef<SVGSVGElement>(null);
  const copyRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const flowRef = useRef<HTMLDivElement>(null);
  const artRef = useRef<HTMLDivElement>(null);
  const addRef = useRef<HTMLButtonElement>(null);

  const timelineRefs = useMemo(
    () => ({
      heroRef,
      tabsRef,
      stepsRef,
      lineRef,
      copyRef,
      cardRef,
      flowRef,
    }),
    [],
  );

  const {
    storyIndex,
    copy,
    copyOut,
    productState,
    steps,
    stepsEnter,
    setStory,
    jumpToStep,
    formatPrice,
  } = useHeroTimeline(products, productPhotos, timelineRefs);

  const p = productState.product;
  const photoUrl =
    p && (productPhotos?.[p.id] ?? p.image)
      ? (productPhotos?.[p.id] ?? p.image)!
      : null;

  useEffect(() => {
    const a = artRef.current;
    if (!a || !p) return;
    if (photoUrl) {
      a.innerHTML = '';
      const im = document.createElement('img');
      im.alt = p.name;
      im.src = photoUrl;
      im.onerror = () => {
        a.innerHTML = productArt[p.cat](p.c);
      };
      a.appendChild(im);
    } else {
      a.innerHTML = productArt[p.cat](p.c);
    }
    a.style.background = p.bg;
    a.dataset.id = p.id;
  }, [p, photoUrl]);

  useEffect(() => {
    const els = heroRef.current?.querySelectorAll('[data-count]');
    els?.forEach((el) => {
      const node = el as HTMLElement;
      const end = Number(node.dataset.count);
      const suf = node.dataset.suffix ?? (end > 999 ? '+' : '');
      let st: number | null = null;
      const step = (ts: number) => {
        if (st === null) st = ts;
        const prog = Math.min((ts - st) / 1600, 1);
        node.textContent =
          Math.round(end * (1 - (1 - prog) ** 3)).toLocaleString('en-IN') + suf;
        if (prog < 1) requestAnimationFrame(step);
      };
      setTimeout(() => requestAnimationFrame(step), 400);
    });
  }, []);

  return (
    <header className="hexbee-hero hx" id="top" ref={heroRef} data-story={STORIES[storyIndex]?.key ?? 'honey'}>
      <div className="hx-bg on" data-s="honey" />
      <div className="hx-bg" data-s="ghee" />
      <div className="hx-bg" data-s="oil" />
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
      <div className="wrap hx-wrap">
        <div className="hx-tabs" id="hxTabs" role="tablist" aria-label="How our products are made" ref={tabsRef}>
          {STORIES.map((s, i) => (
            <button
              key={s.key}
              type="button"
              className={`hx-tab${i === storyIndex ? ' on' : ''}`}
              role="tab"
              aria-selected={i === storyIndex}
              onClick={() => setStory(i)}
            >
              {s.tab}
              <i className="bar" />
            </button>
          ))}
        </div>
        <div className="hx-grid">
          <div className={`hx-copy${copyOut ? ' out' : ''}`} id="hxCopy" ref={copyRef}>
            <span className="eyebrow swap">
              <i />
              <span id="hxEye">{copy.eye}</span>
            </span>
            <h1 className="hero-title swap" id="hxTitle" dangerouslySetInnerHTML={{ __html: copy.titleHtml }} />
            <p className="hero-sub swap" id="hxSub">
              {copy.subHtml}
              {STORIES[storyIndex]?.te ? <span className="te">{STORIES[storyIndex].te}</span> : null}
            </p>
            <div className="hero-ctas">
              <button
                type="button"
                className="btn btn-primary"
                id="hxShop"
                onClick={() => onShopCategory(copy.shopCat)}
              >
                {copy.cta} →
              </button>
              <a href="#products" className="btn btn-ghost">
                All products
              </a>
            </div>
            <div className="hero-stats">
              <div>
                <b data-count="12000">0</b>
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
          <div className="hx-product">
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
            <span className="hx-chip c1">{copy.chips[0]}</span>
            <span className="hx-chip c2">{copy.chips[1]}</span>
            <span className="hx-chip c3">{copy.chips[2]}</span>
            <div className="hx-card" id="hxCard" ref={cardRef}>
              <span className="hx-ready">✓ Fresh batch · Ready to ship</span>
              <div
                className="hx-card-art"
                id="hxArt"
                ref={artRef}
                role="button"
                tabIndex={0}
                onClick={() => p && onOpenProduct(p.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && p) onOpenProduct(p.id);
                }}
              />
              <div className="hx-card-info">
                <div>
                  <b id="hxPName">{p?.name ?? 'HexBee pure'}</b>
                  <span id="hxPSize">{p?.sizeLabel ?? ''}</span>
                  <strong>
                    <span id="hxPrice">{p ? formatPrice(p.price) : ''}</span>
                    {p?.compareAt ? <s id="hxMrp">{formatPrice(p.compareAt)}</s> : null}
                  </strong>
                </div>
                <button
                  type="button"
                  className="mini-add"
                  id="hxAdd"
                  ref={addRef}
                  aria-label={p ? `Add ${p.name} to cart` : 'Add to cart'}
                  disabled={!p}
                  onClick={() => p && onAddProduct(p.id, addRef.current)}
                >
                  +
                </button>
              </div>
            </div>
          </div>
        </div>
        <div className="hx-flow" id="hxFlow" ref={flowRef}>
          <svg className="hx-line" id="hxLine" aria-hidden ref={lineRef} />
          <div className={`hx-steps${stepsEnter ? ' enter' : ''}`} id="hxSteps" ref={stepsRef}>
            {steps.map((st, k) => (
              <div
                key={`${storyIndex}-${k}`}
                className="hx-step"
                data-k={k}
                role="button"
                tabIndex={0}
                onClick={() => jumpToStep(k)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') jumpToStep(k);
                }}
              >
                <div className="hx-art">
                  <svg
                    viewBox="0 0 160 110"
                    preserveAspectRatio="xMidYMid slice"
                    dangerouslySetInnerHTML={{ __html: st.svgHtml }}
                  />
                  {st.mediaHtml ? (
                    <div dangerouslySetInnerHTML={{ __html: st.mediaHtml }} />
                  ) : null}
                </div>
                <b>{st.title}</b>
                <small>{st.sub}</small>
              </div>
            ))}
          </div>
        </div>
      </div>
    </header>
  );
}
