'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { MessageCircleQuestion, Send, X } from 'lucide-react';
import { storeApi } from '@/lib/api/store';
import { ApiError } from '@/lib/api/client';
import { customerOrderStatus } from '@/lib/customer-order-status';
import { storeFacts, storeFaq, type FaqItem } from '@/lib/store-facts';
import { cn } from '@/lib/utils';

type Msg = { from: 'bot' | 'me'; text: string; link?: { href: string; label: string } };
type Mode = 'idle' | 'track-number' | 'track-email' | 'pincode';

const inr = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;

function bestFaq(text: string, faq: FaqItem[]): FaqItem | null {
  const t = ` ${text.toLowerCase()} `;
  let best: FaqItem | null = null;
  let score = 0;
  for (const f of faq) {
    const s = f.keywords.reduce((n, k) => n + (t.includes(k) ? k.length : 0), 0);
    if (s > score) {
      score = s;
      best = f;
    }
  }
  return best;
}

/**
 * Help chat for shoppers: answers from the store's own settings, tracks an order, quotes
 * delivery for a pincode, and hands over to WhatsApp for anything else. No AI, no guessing.
 */
export function BloomHelpBot() {
  const pathname = usePathname();
  const { data: store } = useQuery({ queryKey: ['store-config'], queryFn: storeApi.config });
  const facts = useMemo(() => storeFacts(store), [store]);
  const faq = useMemo(() => storeFaq(facts), [facts]);
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<Mode>('idle');
  const [busy, setBusy] = useState(false);
  const [input, setInput] = useState('');
  const [orderNo, setOrderNo] = useState('');
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open && msgs.length === 0) {
      setMsgs([
        {
          from: 'bot',
          text: `Hi! I'm the ${facts.brand} helper. Ask about delivery, your order, care or returns, or pick one below.`,
        },
      ]);
    }
  }, [open, msgs.length, facts.brand]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [msgs, busy]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  if (pathname.startsWith('/checkout')) return null;

  const say = (m: Msg | Msg[]) => setMsgs((prev) => [...prev, ...(Array.isArray(m) ? m : [m])]);
  const waLink = (text: string) =>
    facts.whatsapp ? `https://wa.me/${facts.whatsapp}?text=${encodeURIComponent(text)}` : null;

  function handOver(question?: string) {
    const href = waLink(question ? `Hi ${facts.brand}, ${question}` : `Hi ${facts.brand}, I need help.`);
    say(
      href
        ? { from: 'bot', text: 'A person from our team can help with that on WhatsApp.', link: { href, label: 'Chat on WhatsApp' } }
        : { from: 'bot', text: facts.email ? `Please email us at ${facts.email}.` : 'Please use the Contact page.' },
    );
    setMode('idle');
  }

  function startTrack() {
    say([{ from: 'me', text: 'Track my order' }, { from: 'bot', text: 'Sure. What is your order number?' }]);
    setMode('track-number');
    inputRef.current?.focus();
  }

  function startPincode() {
    say([{ from: 'me', text: 'Delivery to my pincode' }, { from: 'bot', text: 'Type your 6-digit pincode and I will check.' }]);
    setMode('pincode');
    inputRef.current?.focus();
  }

  function answer(f: FaqItem, asked?: string) {
    say([{ from: 'me', text: asked ?? f.q }, { from: 'bot', text: f.a }]);
    if (f.id === 'returns') say({ from: 'bot', text: 'Full policy:', link: { href: '/returns', label: 'Returns & refunds' } });
  }

  async function checkPincode(pin: string) {
    setBusy(true);
    try {
      const q = await storeApi.shipping(999, undefined, { pincode: pin });
      const sd = q.deliveryOptions?.sameDay;
      const lines: Msg[] = [];
      if (q.serviceability && !q.serviceability.serviceable && !q.serviceability.checkFailed) {
        lines.push({ from: 'bot', text: `Sorry, our courier does not reach ${pin} yet.` });
        setBusy(false);
        say(lines);
        handOver(`can you deliver to pincode ${pin}?`);
        return;
      }
      const place = [q.serviceability?.district, q.serviceability?.stateName].filter(Boolean).join(', ');
      lines.push({
        from: 'bot',
        text: `Yes, we deliver to ${pin}${place ? ` (${place})` : ''} in ${facts.india.days} days. For a ₹999 bouquet, delivery is ${q.shippingFee > 0 ? inr(q.shippingFee) : 'free'}${facts.india.freeAbove > 0 ? `; orders above ${inr(facts.india.freeAbove)} ship free` : ''}.${facts.india.cod && (q.serviceability?.cod ?? true) ? ' Cash on delivery works here.' : ''}`,
      });
      if (sd?.enabled && sd.available) {
        lines.push({
          from: 'bot',
          text: `Good news: same-day delivery is available too. ${sd.etaLabel}${sd.fee != null ? `, ${inr(sd.fee)}` : ''}. Order before ${facts.sameDay?.cutoff ?? 'the cut-off'}.`,
        });
      }
      say(lines);
    } catch {
      say({ from: 'bot', text: 'I could not check that pincode just now. Checkout shows the exact delivery charge.' });
    } finally {
      setBusy(false);
      setMode('idle');
    }
  }

  async function trackOrder(email: string) {
    setBusy(true);
    try {
      const { order } = await storeApi.trackOrder(orderNo, email);
      const st = customerOrderStatus(order);
      say({
        from: 'bot',
        text: `Order ${order.orderNumber}: ${st.label}. ${st.hint}`,
        link: { href: `/track?orderNumber=${encodeURIComponent(order.orderNumber)}`, label: 'See full details' },
      });
    } catch (e) {
      say({
        from: 'bot',
        text:
          e instanceof ApiError && e.status === 404
            ? 'I could not find an order with that number and email. Please check both and try again.'
            : 'I could not look that up just now.',
      });
      handOver(`please check my order ${orderNo}`);
    } finally {
      setBusy(false);
      setMode('idle');
    }
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const text = input.trim();
    if (!text || busy) return;
    setInput('');
    if (mode === 'track-number') {
      say({ from: 'me', text });
      setOrderNo(text.toUpperCase());
      say({ from: 'bot', text: 'And the email you used for the order?' });
      setMode('track-email');
      return;
    }
    if (mode === 'track-email') {
      say({ from: 'me', text });
      void trackOrder(text);
      return;
    }
    const pin = text.match(/\b\d{6}\b/)?.[0];
    if (mode === 'pincode' || pin) {
      say({ from: 'me', text });
      if (!pin) {
        say({ from: 'bot', text: 'That does not look like a 6-digit pincode. Try again?' });
        return;
      }
      void checkPincode(pin);
      return;
    }
    if (/track|where.*order|order status|my order/i.test(text)) {
      say({ from: 'me', text });
      say({ from: 'bot', text: 'Sure. What is your order number?' });
      setMode('track-number');
      return;
    }
    const hit = bestFaq(text, faq);
    if (hit) answer(hit, text);
    else {
      say({ from: 'me', text });
      handOver(text);
    }
  }

  const quick: Array<[string, () => void]> = [
    ['Track my order', startTrack],
    ['Delivery to my pincode', startPincode],
    ...faq
      .filter((f) => ['same-day', 'cod', 'last', 'custom', 'returns'].includes(f.id))
      .map((f): [string, () => void] => [
        f.id === 'same-day' ? 'Same-day delivery?' : f.id === 'cod' ? 'Cash on delivery?' : f.id === 'last' ? 'How long they last' : f.id === 'custom' ? 'Custom colours' : 'Damaged or returns',
        () => answer(f),
      ]),
    ['Talk to a person', () => { say({ from: 'me', text: 'Talk to a person' }); handOver(); }],
  ];

  return (
    <div className="bloom-skin">
      {!open ? (
        <button type="button" onClick={() => setOpen(true)} className="bloom-help-fab" aria-label="Help and questions">
          <MessageCircleQuestion size={22} />
          <span className="max-md:sr-only">Need help?</span>
        </button>
      ) : null}
      {open ? (
        <div className="bloom-help-panel" role="dialog" aria-modal="false" aria-label={`${facts.brand} help`}>
          <div className="bloom-help-head">
            <div>
              <p className="font-semibold">{facts.brand} help</p>
              <p className="text-xs opacity-80">Instant answers · a person on WhatsApp</p>
            </div>
            <button type="button" onClick={() => setOpen(false)} className="bloom-icon-btn !text-white" aria-label="Close help">
              <X size={20} />
            </button>
          </div>
          <div className="bloom-help-body" aria-live="polite">
            {msgs.map((m, i) => (
              <div key={i} className={cn('bloom-help-msg', m.from === 'me' && 'is-me')}>
                <p>{m.text}</p>
                {m.link ? (
                  m.link.href.startsWith('http') ? (
                    <a href={m.link.href} target="_blank" rel="noopener noreferrer" className="bloom-help-cta">
                      {m.link.label}
                    </a>
                  ) : (
                    <Link href={m.link.href} onClick={() => setOpen(false)} className="bloom-help-cta">
                      {m.link.label}
                    </Link>
                  )
                ) : null}
              </div>
            ))}
            {busy ? <div className="bloom-help-msg"><p className="bloom-help-typing">Checking…</p></div> : null}
            <div ref={endRef} />
          </div>
          {mode === 'idle' ? (
            <div className="bloom-help-quick">
              {quick.map(([label, fn]) => (
                <button key={label} type="button" onClick={fn} className="bloom-chip">
                  {label}
                </button>
              ))}
            </div>
          ) : null}
          <form onSubmit={submit} className="bloom-help-form">
            <input
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              className="bloom-input !min-h-11"
              placeholder={
                mode === 'track-number' ? 'Order number' : mode === 'track-email' ? 'Email used for the order' : mode === 'pincode' ? 'Pincode, e.g. 500089' : 'Type your question'
              }
              inputMode={mode === 'pincode' ? 'numeric' : mode === 'track-email' ? 'email' : 'text'}
              aria-label="Your message"
            />
            <button type="submit" className="bloom-btn !h-11 !w-11 !p-0" aria-label="Send" disabled={busy}>
              <Send size={18} />
            </button>
          </form>
        </div>
      ) : null}
    </div>
  );
}
