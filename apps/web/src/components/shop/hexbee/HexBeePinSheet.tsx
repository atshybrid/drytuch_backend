'use client';

import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { lookupPincodeDirect } from '@/lib/india/pincode';
import {
  HEXBEE_STATE_PICKS,
  localeDisplayLabel,
  localeFromState,
} from './hexbee-locale';
import { Icon } from './icons';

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
      setMsg('We could not find this pincode. You can still pick your state.');
      setCity('');
    }
  }

  return (
    <>
      <div className={`hb-veil${open ? ' on' : ''}`} onClick={onClose} />
      <aside role="dialog" aria-modal="true" className={`hb-sheet${open ? ' open' : ''}`} aria-label="Delivery location">
        <div className="hb-sheet-top">
          <div className="hb-sheet-head">
            <h4>Delivery location</h4>
            <button type="button" className="hb-x" onClick={onClose} aria-label="Close">
              <Icon name="close" size={20} />
            </button>
          </div>
        </div>
        <div className="hb-sheet-body">
          <div className="field">
            <label htmlFor="hb-pin">Pincode</label>
            <input
              id="hb-pin"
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
          <div className="hb-note" aria-live="polite">{msg}</div>
          <div className="field">
            <label>Or pick your state</label>
            <div className="hb-chips">
              {HEXBEE_STATE_PICKS.map((s) => (
                <button
                  key={s}
                  type="button"
                  aria-pressed={state === s}
                  onClick={() => setState(s === 'Other' ? '' : s)}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
          <p className="hb-note">Shop language: {languageLabel}</p>
          <button
            type="button"
            className="hb-btn is-wide"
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