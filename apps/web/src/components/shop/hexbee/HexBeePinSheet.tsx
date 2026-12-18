'use client';

import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { lookupPincodeDirect } from '@/lib/india/pincode';
import {
  HEXBEE_STATE_PICKS,
  localeDisplayLabel,
  localeFromState,
} from './hexbee-locale';

export function HexBeePinSheet({
  open,
  initialPin,
  initialState,
  onClose,
  onSave,
}: {
  open: boolean;
  initialPin: string;
  initialState: string;
  onClose: () => void;
  onSave: (data: { pin: string; state: string; city: string }) => void;
}) {
  const [pin, setPin] = useState(initialPin);
  const [state, setState] = useState(initialState);
  const [city, setCity] = useState('');
  const [msg, setMsg] = useState('');
  const languageLabel = localeDisplayLabel(localeFromState(state));

  useEffect(() => {
    setPin(initialPin);
    setState(initialState);
    setCity('');
    setMsg('');
  }, [initialPin, initialState, open]);

  async function check(v: string) {
    if (v.length < 6) {
      setMsg('');
      setCity('');
      return;
    }
    const r = await lookupPincodeDirect(v);
    if (r) {
      setCity(r.city || r.district);
      setState(r.state);
      setMsg(`✓ ${r.city || r.district}, ${r.state}`);
    } else {
      setMsg('Delivery in 3–5 days');
      setCity('');
    }
  }

  return (
    <>
      <div className={`overlay${open ? ' on' : ''}`} onClick={onClose} />
      <aside className={`sheet${open ? ' open' : ''}`} aria-label="Delivery location">
        <div className="sheet-top">
          <div className="grab" />
          <div className="sheet-head">
            <h4>Delivery location</h4>
            <button type="button" className="x" onClick={onClose}>
              ✕
            </button>
          </div>
        </div>
        <div className="sheet-body">
          <div className="field">
            <label>Enter pincode</label>
            <input
              inputMode="numeric"
              maxLength={6}
              value={pin}
              onChange={(e) => {
                const v = e.target.value.replace(/\D/g, '');
                setPin(v);
                void check(v);
              }}
              placeholder="e.g. 500032"
              autoComplete="postal-code"
            />
          </div>
          <div className={`pin-msg${msg ? ' ok' : ''}`}>{msg}</div>
          <div className="field" style={{ marginTop: 12 }}>
            <label>Or pick your state</label>
            <div className="cat-row" style={{ flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
              {HEXBEE_STATE_PICKS.map((s) => (
                <button
                  key={s}
                  type="button"
                  className={`chip${state === s ? ' on' : ''}`}
                  onClick={() => setState(s === 'Other' ? '' : s)}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
          <p className="pin-msg ok" style={{ marginTop: 10 }}>
            Shop language: {languageLabel}
          </p>
          <button
            type="button"
            className="btn btn-primary"
            style={{ width: '100%', marginTop: 12 }}
            onClick={() => {
              if (!/^\d{6}$/.test(pin) && !state) {
                toast.error('Enter pincode or pick a state');
                return;
              }
              onSave({ pin: /^\d{6}$/.test(pin) ? pin : '', state, city });
            }}
          >
            Save location
          </button>
        </div>
      </aside>
    </>
  );
}