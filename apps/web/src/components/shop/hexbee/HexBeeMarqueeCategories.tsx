'use client';

import { useEffect } from 'react';
import { hexbeeProductArt } from './hexbee-art';
import { HEXBEE_FREE_DELIVERY_MIN } from './hexbee-constants';

const ITEMS = [
  'Raw & unprocessed',
  'Bilona hand-churned',
  'Wooden ghani pressed',
  'Lab tested',
  `Free delivery above ₹${HEXBEE_FREE_DELIVERY_MIN}`,
  'No preservatives',
];

export function HexBeeMarquee() {
  useEffect(() => {
    const track = document.getElementById('hexbee-marquee-track');
    if (track) track.innerHTML += track.innerHTML;
  }, []);

  return (
    <div className="marquee">
      <div className="marquee-track" id="hexbee-marquee-track">
        {ITEMS.map((t) => (
          <span key={t}>{t}</span>
        ))}
      </div>
    </div>
  );
}

type CatProps = {
  onSelect: (cat: 'honey' | 'ghee' | 'oil') => void;
};

export function HexBeeCategories({ onSelect }: CatProps) {
  useEffect(() => {
    document.querySelectorAll('[data-art]').forEach((el) => {
      const kind = (el as HTMLElement).dataset.art as 'honey' | 'ghee' | 'oil';
      if (kind) (el as HTMLElement).innerHTML = hexbeeProductArt(kind);
    });
  }, []);

  return (
    <section id="cats">
      <div className="wrap">
        <div className="sec-head" data-reveal>
          <small>Shop by category</small>
          <h2>Three treasures from our farm</h2>
          <p>Every jar, tin and bottle traced back to the hive, the cow and the seed.</p>
        </div>
        <div className="cats">
          <a
            className="cat cat-honey"
            href="#products"
            data-reveal
            onClick={(e) => {
              e.preventDefault();
              onSelect('honey');
            }}
          >
            <h3>Honey</h3>
            <p>Forest &amp; multiflora</p>
            <div className="cat-art" data-art="honey" />
            <span className="go">→</span>
          </a>
          <a
            className="cat cat-ghee"
            href="#products"
            data-reveal
            onClick={(e) => {
              e.preventDefault();
              onSelect('ghee');
            }}
          >
            <h3>Ghee</h3>
            <p>A2 bilona &amp; buffalo</p>
            <div className="cat-art" data-art="ghee" />
            <span className="go">→</span>
          </a>
          <a
            className="cat cat-oil"
            href="#products"
            data-reveal
            onClick={(e) => {
              e.preventDefault();
              onSelect('oil');
            }}
          >
            <h3>Cold-Pressed Oils</h3>
            <p>Groundnut, sesame, coconut</p>
            <div className="cat-art" data-art="oil" />
            <span className="go">→</span>
          </a>
        </div>
      </div>
    </section>
  );
}
