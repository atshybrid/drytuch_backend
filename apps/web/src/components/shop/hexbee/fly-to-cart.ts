/** Fly-to-cart from reference hexbee-store.html */
export function hexbeeFlyToCart(src: HTMLElement | null, targetId: string) {
  if (!src || typeof window === 'undefined') return;
  const tgt = document.getElementById(targetId);
  if (!tgt) return;
  const a = src.getBoundingClientRect();
  const b = tgt.getBoundingClientRect();
  const dot = document.createElement('div');
  dot.style.cssText =
    'position:fixed;z-index:9999;width:14px;height:14px;border-radius:50%;background:#F4A916;pointer-events:none';
  dot.style.left = `${a.left + a.width / 2 - 7}px`;
  dot.style.top = `${a.top + a.height / 2 - 7}px`;
  document.body.appendChild(dot);
  const dx = b.left + b.width / 2 - (a.left + a.width / 2);
  const dy = b.top + b.height / 2 - (a.top + a.height / 2);
  dot.animate(
    [
      { transform: 'translate(0,0) scale(1)', opacity: 1 },
      { transform: `translate(${dx}px,${dy}px) scale(.35)`, opacity: 0.2 },
    ],
    { duration: 520, easing: 'cubic-bezier(.22,1,.36,1)' },
  ).onfinish = () => {
    dot.remove();
    tgt.classList.add('bump');
    setTimeout(() => tgt.classList.remove('bump'), 500);
  };
}

export const HEXBEE_CART_BTN_ID = 'hexbee-cart-btn';
export const HEXBEE_TAB_CART_ID = 'hexbee-tab-cart';
