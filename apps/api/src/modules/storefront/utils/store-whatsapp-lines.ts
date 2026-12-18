/** Compact line for WhatsApp template {{items}} param (Meta length limits). */
export function formatOrderItemsLine(
  items: Array<{ name: string; quantity: number }>,
  maxLen = 180,
): string {
  if (!items.length) return 'Items in your cart';
  const parts: string[] = [];
  let len = 0;
  for (let i = 0; i < items.length; i++) {
    const it = items[i]!;
    const short =
      it.name.length > 32 ? `${it.name.slice(0, 29).trim()}…` : it.name;
    const seg = `${short} ×${it.quantity}`;
    if (len + seg.length + 2 > maxLen) {
      const more = items.length - i;
      parts.push(`+${more} more`);
      break;
    }
    parts.push(seg);
    len += seg.length + 2;
  }
  return parts.join(', ');
}

export function storeCheckoutPayUrl(store: {
  customDomain: string | null;
  storeSlug: string;
}, order: { orderNumber: string; customerEmail: string }): string {
  const base = store.customDomain?.trim()
    ? `https://${store.customDomain.trim().replace(/^https?:\/\//, '')}`
    : `https://${store.storeSlug}.gumasta.amoghnya.in`;
  return `${base}/track?orderNumber=${encodeURIComponent(order.orderNumber)}&email=${encodeURIComponent(order.customerEmail)}`;
}
