/** Line icons used across the HexBee skin (24px grid, 1.8 stroke). */
const PATHS = {
  home: 'M4 11.2 12 4l8 7.2V20h-5.5v-5.5h-5V20H4z',
  shop: 'M12 2.8 20 7.4v9.2l-8 4.6-8-4.6V7.4zM12 12l8-4.6M12 12v9.2M12 12 4 7.4',
  search: 'M11 4a7 7 0 1 1 0 14 7 7 0 0 1 0-14zM20.5 20.5 16 16',
  cart: 'M5.5 8h13l1.2 12H4.3zM8.5 8V6.5a3.5 3.5 0 0 1 7 0V8',
  user: 'M12 4a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM4.5 20.5c1-4 4-5.8 7.5-5.8s6.5 1.8 7.5 5.8',
  pin: 'M12 21.5s6.8-6 6.8-11.5a6.8 6.8 0 1 0-13.6 0c0 5.5 6.8 11.5 6.8 11.5zM12 7.6a2.4 2.4 0 1 1 0 4.8 2.4 2.4 0 0 1 0-4.8z',
  close: 'M6 6l12 12M18 6 6 18',
  arrow: 'M5 12h14M13 6l6 6-6 6',
  minus: 'M6 12h12',
  plus: 'M12 6v12M6 12h12',
} as const;

export function Icon({ name, size = 22 }: { name: keyof typeof PATHS; size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={PATHS[name]} />
    </svg>
  );
}
