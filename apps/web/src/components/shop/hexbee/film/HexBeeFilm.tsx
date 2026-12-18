'use client';

import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
} from 'react';
import { useFilmPlayer, CH, SCENES } from './useFilmPlayer';
import { filmSceneCopy, HEXBEE_DEFAULT_LOCALE, type HexBeeLocale } from '../hexbee-locale';

export type HexBeeFilmHandle = { play: () => void };

type Props = {
  locale?: HexBeeLocale;
  onShopCategory?: (cat: 'honey' | 'ghee' | 'oil') => void;
};

export const HexBeeFilm = forwardRef<HexBeeFilmHandle, Props>(function HexBeeFilm(
  { locale = HEXBEE_DEFAULT_LOCALE, onShopCategory },
  ref,
) {
  const filmRef = useRef<HTMLDivElement>(null);
  const { index, paused, show, play, setPaused, registerSvg } = useFilmPlayer({
    filmRef,
  });

  useImperativeHandle(ref, () => ({ play }), [play]);

  const scene = index >= 0 ? SCENES[index] : null;
  const segProgress = useMemo(() => {
    return SCENES.map((_, i) => ({
      done: i < index,
      active: i === index,
    }));
  }, [index]);

  const chapterProgress = useMemo(() => {
    return CH.map((_, ch) => {
      const idx = SCENES.map((s, k) => (s.ch === ch ? k : -1)).filter((k) => k >= 0);
      if (index < idx[0]) return 0;
      if (index > idx[idx.length - 1]) return 100;
      const pos = index - idx[0];
      return ((pos + 0.5) / idx.length) * 100;
    });
  }, [index]);

  useEffect(() => {
    if (index < 0) return;
    const cap = document.getElementById('hexbee-film-cap');
    if (!cap || !scene) return;
    cap.classList.remove('anim');
    void cap.offsetWidth;
    const inCh = SCENES.filter((s) => s.ch === scene.ch);
    const n = inCh.indexOf(scene) + 1;
    const copy = filmSceneCopy(scene, locale);
    cap.innerHTML = `<div class="num">${scene.ch < 3 ? `STEP ${n} OF ${inCh.length}` : 'THANK YOU FOR WATCHING'}</div><h3>${copy.title}</h3><p>${copy.description}</p>`;
    cap.classList.add('anim');
  }, [index, scene, locale]);

  return (
    <section id="story" className="film-sec">
      <div className="wrap">
        <div className="sec-head" data-reveal>
          <small>Farm to jar · watch</small>
          <h2>Our farm story, in three chapters</h2>
          <p>
            Flower to jar, pasture to ghee, field to bottle — exactly how every HexBee product is
            made.
          </p>
        </div>
        <div
          className={`film${paused ? ' paused' : ''}`}
          id="film"
          data-reveal="zoom"
          ref={filmRef}
        >
          <div className="film-stage" id="filmStage">
            <div
              className="tap l"
              aria-label="Previous"
              onClick={() => show(index - 1)}
              role="button"
              tabIndex={0}
            />
            <div
              className="tap c"
              aria-label="Pause"
              onClick={() => setPaused(!paused)}
              role="button"
              tabIndex={0}
            />
            <div
              className="tap r"
              aria-label="Next"
              onClick={() => show(index + 1)}
              role="button"
              tabIndex={0}
            />
            <div className="film-top">
              <div className="segs" id="segs">
                {[0, 1, 2, 3].map((ch) => {
                  const n = SCENES.filter((s) => s.ch === ch).length;
                  return (
                    <div className="g" key={ch} style={{ flex: n }}>
                      {SCENES.map((s, i) =>
                        s.ch === ch ? (
                          <div
                            key={i}
                            className={`seg${segProgress[i]?.done ? ' done' : ''}${segProgress[i]?.active ? ' on' : ''}`}
                          >
                            <i />
                          </div>
                        ) : null,
                      )}
                    </div>
                  );
                })}
              </div>
              <div className="film-bar">
                <span className="chap-chip" id="chapChip">
                  {scene && scene.ch < 3
                    ? `${CH[scene.ch].ic} Chapter ${scene.ch + 1} · ${CH[scene.ch].name}`
                    : '⬢ HexBee'}
                </span>
                <div className="fb-btns">
                  <button type="button" id="fReplay" aria-label="Replay" onClick={() => show(0)}>
                    ↺
                  </button>
                  <button
                    type="button"
                    id="fPlay"
                    aria-label={paused ? 'Play' : 'Pause'}
                    onClick={() => setPaused(!paused)}
                  >
                    {paused ? '▶' : '❚❚'}
                  </button>
                </div>
              </div>
            </div>
            <div className="film-hint">
              <span>▶</span>
            </div>
            <div className={`film-end${scene?.ch === 3 ? ' on' : ''}`} id="filmEnd">
              <div className="btns">
                <button
                  type="button"
                  className="btn btn-gold"
                  onClick={() => onShopCategory?.('honey')}
                >
                  🍯 Shop Honey
                </button>
                <button
                  type="button"
                  className="btn btn-gold"
                  onClick={() => onShopCategory?.('ghee')}
                >
                  🧈 Shop Ghee
                </button>
                <button
                  type="button"
                  className="btn btn-gold"
                  onClick={() => onShopCategory?.('oil')}
                >
                  🫒 Shop Oils
                </button>
              </div>
            </div>
            {SCENES.map((_, i) => (
              <svg
                key={i}
                ref={(el) => registerSvg(i, el)}
                viewBox="0 0 800 450"
                preserveAspectRatio="xMidYMid slice"
                className={`scn${i === index ? ' on' : ''}`}
                aria-hidden
              />
            ))}
          </div>
          <div className="film-cap" id="hexbee-film-cap" />
        </div>
        <div className="chapters" id="chapters">
          {CH.map((c, i) => (
            <button
              key={c.name}
              type="button"
              className={`chap${scene?.ch === i ? ' on' : ''}`}
              onClick={() => {
                const first = SCENES.findIndex((s) => s.ch === i);
                if (first >= 0) show(first);
                setPaused(false);
              }}
            >
              <span className="ci2">{c.ic}</span>
              <span>
                <b>
                  {i + 1}. {c.name}
                </b>
                <small>{c.sub}</small>
              </span>
              <i className="pr" style={{ width: `${chapterProgress[i]}%` }} />
            </button>
          ))}
        </div>
      </div>
    </section>
  );
});
