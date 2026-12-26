/** A drop of honey runs from the button to the cart icon. */
export function flyToCart(from: HTMLElement | null) {
  if (!from || typeof window === 'undefined' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const target = [...document.querySelectorAll<HTMLElement>('[data-hb-cart]')].find((el) => el.offsetParent !== null || el.getClientRects().length > 0);
  if (!target) return;
  const a = from.getBoundingClientRect();
  const b = target.getBoundingClientRect();
  const drop = document.createElement('i');
  drop.className = 'hb-drop';
  drop.style.left = `${a.left + a.width / 2 - 9}px`;
  drop.style.top = `${a.top + a.height / 2 - 11}px`;
  document.body.appendChild(drop);
  const dx = b.left + b.width / 2 - (a.left + a.width / 2);
  const dy = b.top + b.height / 2 - (a.top + a.height / 2);
  const run = drop.animate(
    [
      { transform: 'translate(0,0) scale(1)' },
      { transform: `translate(${dx * 0.45}px,${dy * 0.5 - 70}px) scale(1.15)`, offset: 0.45 },
      { transform: `translate(${dx}px,${dy}px) scale(.4)` },
    ],
    { duration: 620, easing: 'cubic-bezier(.4,0,.3,1)' },
  );
  const end = () => {
    drop.remove();
    target.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.14)' }, { transform: 'scale(1)' }], { duration: 260 });
  };
  run.onfinish = end;
  run.oncancel = () => drop.remove();
}
