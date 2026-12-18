'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  KeyRound,
  LogOut,
  MapPin,
  Package,
  RefreshCw,
  ShoppingBag,
  Sparkles,
  Truck,
  User,
} from 'lucide-react';
import { toast } from 'sonner';
import { GoogleSignInButton } from '@/components/shop/google-sign-in';
import { SafeImage } from '@/components/ui/safe-image';
import { ZoomableProductThumb } from '@/components/ui/image-lightbox';
import { useCustomer, useCustomerReady, type ShopCustomer } from '@/store/customer';
import { storeApi } from '@/lib/api/store';
import { ApiError } from '@/lib/api/client';
import { formatInr, cn } from '@/lib/utils';
import { themeIdForStore } from '@/lib/store-theme';
import { HexBeeAppLayout } from '@/components/shop/hexbee/HexBeeAppLayout';
import { useReorderOrder } from '@/lib/reorder-cart';
import type { StoreOrder } from '@/lib/api/types';
import { CustomerOrderProgress } from '@/components/shop/customer-order-progress';
import { customerOrderStatus, type CustomerOrderTone } from '@/lib/customer-order-status';

const fieldClass =
  'mt-1.5 w-full rounded-2xl border-0 bg-[#F7F3EE] px-4 py-3 text-[15px] text-forest outline-hidden ring-1 ring-forest/10 transition placeholder:text-muted/70 focus:bg-white focus:ring-2 focus:ring-forest/20';

const STATUS_PILL: Record<CustomerOrderTone, string> = {
  wait: 'bg-amber-100 text-amber-950',
  progress: 'bg-meadow text-forest',
  done: 'bg-leaf/15 text-forest',
  off: 'bg-red-50 text-red-700',
};

function OrderCard({ order, defaultOpen }: { order: StoreOrder; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen ?? false);
  const [reordering, setReordering] = useState(false);
  const reorder = useReorderOrder();
  const router = useRouter();
  const trackHref = `/track?orderNumber=${encodeURIComponent(order.orderNumber)}&email=${encodeURIComponent(order.customerEmail)}`;
  const thumb = order.items.find((i) => i.image)?.image;
  const itemLabel =
    order.items.length === 1
      ? order.items[0]?.name
      : `${order.items.length} pieces`;
  const status = customerOrderStatus(order);
  const canReorder =
    order.status !== 'CANCELLED' &&
    status.step >= 0 &&
    order.items.some((i) => i.productId || i.slug);
  const unpaid = status.label === 'Waiting for payment';

  async function handleReorder(goCheckout = false) {
    setReordering(true);
    try {
      const result = await reorder(order, { openCart: !goCheckout });
      if (result.addedQty === 0) {
        toast.error('These pieces are unavailable right now — browse the shop');
        return;
      }
      if (result.priceChanged.length) {
        toast.message('Prices updated since your last order', {
          description: result.priceChanged.slice(0, 2).join(', '),
        });
      }
      if (result.skipped.length) {
        toast.message(`${result.skipped.length} item(s) skipped`, {
          description: result.skipped.slice(0, 2).join(', '),
        });
      }
      toast.success(
        goCheckout
          ? `${result.addedQty} piece(s) ready — opening checkout`
          : `${result.addedQty} piece(s) added to your bag`,
      );
      if (goCheckout) router.push('/checkout');
    } catch {
      toast.error('Could not reorder — try again');
    } finally {
      setReordering(false);
    }
  }

  return (
    <li className="overflow-hidden">
      <div className="px-4 py-3.5">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="flex w-full items-center gap-3.5 text-left"
        >
          <span className="relative h-14 w-14 shrink-0 overflow-hidden rounded-2xl bg-[#F2EEE8] ring-1 ring-forest/8">
            {thumb ? (
              <SafeImage src={thumb} alt="" fill fit="contain" />
            ) : (
              <span className="flex h-full w-full items-center justify-center">
                <Package size={18} className="text-leaf" />
              </span>
            )}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[14px] font-semibold text-forest">
              {order.orderNumber}
            </p>
            <p className="mt-0.5 truncate text-[12px] text-muted">
              {itemLabel} ·{' '}
              {new Date(order.createdAt).toLocaleDateString('en-IN', {
                day: 'numeric',
                month: 'short',
              })}
            </p>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-1.5">
            <p className="text-[13px] font-semibold tabular-nums text-forest">
              {formatInr(order.total)}
            </p>
            <span
              className={cn(
                'rounded-full px-2 py-0.5 text-[11px] font-semibold',
                STATUS_PILL[status.tone],
              )}
            >
              {status.label}
            </span>
          </div>
          <ChevronDown
            size={16}
            className={cn('shrink-0 text-muted transition', open && 'rotate-180')}
          />
        </button>

        {open ? (
          <div className="mt-4 space-y-3 border-t border-forest/6 pt-4">
            <CustomerOrderProgress order={order} />
            <ul className="space-y-2">
              {order.items.map((item, idx) => (
                <li
                  key={item.id ?? idx}
                  className="flex items-center gap-3 rounded-xl bg-[#F7F3EE]/80 p-2.5"
                >
                  {item.image ? (
                    <ZoomableProductThumb
                      src={item.image}
                      alt={item.name}
                      caption={`${item.quantity}× ${item.name}`}
                      size="sm"
                      className="size-12 rounded-xl"
                    />
                  ) : (
                    <span className="flex size-12 items-center justify-center rounded-xl bg-meadow">
                      <Package size={16} className="text-leaf" />
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-medium text-forest">{item.name}</p>
                    <p className="text-[11px] text-muted">
                      {item.quantity} × {formatInr(item.price)}
                    </p>
                  </div>
                  <p className="text-[12px] font-semibold text-forest">
                    {formatInr(item.lineTotal ?? item.price * item.quantity)}
                  </p>
                </li>
              ))}
            </ul>

            <div className="flex flex-wrap gap-2">
              {unpaid ? (
                <Link
                  href={trackHref}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-forest px-4 py-2.5 text-[13px] font-semibold text-sand"
                >
                  Complete payment
                </Link>
              ) : (
                <>
                  {canReorder ? (
                    <>
                      <button
                        type="button"
                        disabled={reordering}
                        onClick={() => void handleReorder(false)}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-forest px-4 py-2.5 text-[13px] font-semibold text-sand disabled:opacity-50"
                      >
                        <RefreshCw size={14} className={reordering ? 'animate-spin' : ''} />
                        Buy again
                      </button>
                      <button
                        type="button"
                        disabled={reordering}
                        onClick={() => void handleReorder(true)}
                        className="inline-flex items-center justify-center gap-1.5 rounded-full border border-forest/15 bg-white px-4 py-2.5 text-[13px] font-semibold text-forest disabled:opacity-50"
                      >
                        <ShoppingBag size={14} />
                        Reorder & checkout
                      </button>
                    </>
                  ) : null}
                  <Link
                    href={trackHref}
                    className="inline-flex items-center justify-center gap-1.5 rounded-full border border-forest/15 bg-white px-4 py-2.5 text-[13px] font-semibold text-forest"
                  >
                    <Truck size={14} />
                    Track
                  </Link>
                </>
              )}
            </div>
          </div>
        ) : (
          <div className="mt-2 flex gap-2">
            {unpaid ? (
              <Link
                href={trackHref}
                className="rounded-full bg-amber-100 px-3 py-1 text-[11px] font-semibold text-amber-950"
              >
                Pay now →
              </Link>
            ) : canReorder ? (
              <button
                type="button"
                disabled={reordering}
                onClick={(e) => {
                  e.stopPropagation();
                  void handleReorder(false);
                }}
                className="rounded-full bg-[#F7F3EE] px-3 py-1 text-[11px] font-semibold text-forest disabled:opacity-50"
              >
                Buy again
              </button>
            ) : null}
            <Link
              href={trackHref}
              className="rounded-full px-3 py-1 text-[11px] font-semibold text-muted ring-1 ring-forest/10"
            >
              Track
            </Link>
          </div>
        )}
      </div>
    </li>
  );
}

function AuthForms({ onSignedIn }: { onSignedIn: (c: ShopCustomer, token: string) => void }) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [loginWith, setLoginWith] = useState<'email' | 'phone'>('email');

  const submit = useMutation({
    mutationFn: async () => {
      if (mode === 'register') {
        return storeApi.register({
          email: email.trim(),
          password,
          name: name.trim() || undefined,
          phone: phone.trim() || undefined,
        });
      }
      return storeApi.login({
        password,
        ...(loginWith === 'email' ? { email: email.trim() } : { phone: phone.trim() }),
      });
    },
    onSuccess: (res) => {
      toast.success(mode === 'register' ? 'Account created' : 'Welcome back');
      onSignedIn(res.customer as ShopCustomer, res.token);
    },
    onError: (e) =>
      toast.error(e instanceof ApiError ? e.message : 'Could not sign in'),
  });

  return (
    <div className="overflow-hidden rounded-[1.75rem] bg-white shadow-[0_18px_50px_-32px_rgba(44,36,32,0.45)] ring-1 ring-forest/8">
      <div className="bg-linear-to-b from-[#F7F3EE] to-white px-5 pb-5 pt-6 sm:px-7">
        <div className="mx-auto mb-4 flex h-11 w-11 items-center justify-center rounded-2xl bg-white shadow-sm ring-1 ring-forest/10">
          <Sparkles size={18} className="text-leaf" />
        </div>
        <p className="text-center font-display text-2xl text-forest">Continue with Google</p>
        <p className="mx-auto mt-1.5 max-w-[16rem] text-center text-[13px] leading-relaxed text-muted">
          One tap. Orders, profile, and checkout stay on this Gmail.
        </p>
        <div className="mt-5">
          <GoogleSignInButton />
        </div>
      </div>

      <div className="flex items-center gap-3 px-5">
        <span className="h-px flex-1 bg-forest/8" />
        <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted">
          or email / mobile
        </span>
        <span className="h-px flex-1 bg-forest/8" />
      </div>

      <div className="mx-5 mt-4 grid grid-cols-2 rounded-2xl bg-[#F7F3EE] p-1">
        {(['login', 'register'] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setMode(m)}
            className={cn(
              'rounded-xl py-2.5 text-[13px] font-semibold transition',
              mode === m
                ? 'bg-white text-forest shadow-sm ring-1 ring-forest/8'
                : 'text-muted',
            )}
          >
            {m === 'login' ? 'Sign in' : 'Create account'}
          </button>
        ))}
      </div>

      <form
        className="space-y-3.5 px-5 pb-6 pt-4 sm:px-7"
        onSubmit={(e) => {
          e.preventDefault();
          submit.mutate();
        }}
      >
        {mode === 'register' ? (
          <label className="block text-[12px] font-medium text-muted">
            Full name
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              className={fieldClass}
              placeholder="Your name"
            />
          </label>
        ) : (
          <div className="flex gap-1.5">
            {(['email', 'phone'] as const).map((w) => (
              <button
                key={w}
                type="button"
                onClick={() => setLoginWith(w)}
                className={cn(
                  'rounded-full px-3.5 py-1.5 text-[12px] font-semibold transition',
                  loginWith === w ? 'bg-forest text-sand' : 'bg-[#F7F3EE] text-muted',
                )}
              >
                {w === 'email' ? 'Email' : 'Mobile'}
              </button>
            ))}
          </div>
        )}

        {(mode === 'register' || loginWith === 'email') && (
          <label className="block text-[12px] font-medium text-muted">
            Email
            <input
              type="email"
              required={mode === 'register' || loginWith === 'email'}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={fieldClass}
              placeholder="you@email.com"
            />
          </label>
        )}

        {(mode === 'register' || loginWith === 'phone') && (
          <label className="block text-[12px] font-medium text-muted">
            Mobile number
            <input
              type="tel"
              required={mode === 'register' ? false : loginWith === 'phone'}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className={fieldClass}
              placeholder="10-digit mobile"
            />
          </label>
        )}

        <label className="block text-[12px] font-medium text-muted">
          Password
          <input
            type="password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={fieldClass}
            placeholder={mode === 'register' ? 'Min 8 characters' : 'Your password'}
            autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
          />
        </label>

        <button
          type="submit"
          disabled={submit.isPending}
          className="mt-1 w-full rounded-full bg-forest py-3.5 text-sm font-semibold text-sand shadow-lg shadow-forest/20 transition active:scale-[0.98] disabled:opacity-50"
        >
          {submit.isPending
            ? 'Please wait…'
            : mode === 'register'
              ? 'Create account'
              : 'Sign in'}
        </button>
      </form>
    </div>
  );
}

function ProfilePanel({
  customer,
  token,
  orderCount,
}: {
  customer: ShopCustomer;
  token: string;
  orderCount: number;
}) {
  const qc = useQueryClient();
  const setSession = useCustomer((s) => s.setSession);
  const logout = useCustomer((s) => s.logout);
  const [name, setName] = useState(customer.name ?? '');
  const [phone, setPhone] = useState(customer.phone ?? '');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [openProfile, setOpenProfile] = useState(false);
  const [openPassword, setOpenPassword] = useState(!customer.hasPassword);

  const saveProfile = useMutation({
    mutationFn: () =>
      storeApi.updateProfile(token, {
        name: name.trim(),
        phone: phone.trim(),
      }),
    onSuccess: (res) => {
      const c = res.customer as ShopCustomer;
      setSession(token, { ...customer, ...c });
      toast.success('Profile updated');
      qc.invalidateQueries({ queryKey: ['customer-profile'] });
      setOpenProfile(false);
    },
    onError: (e) =>
      toast.error(e instanceof ApiError ? e.message : 'Update failed'),
  });

  const savePassword = useMutation({
    mutationFn: () => {
      if (password !== confirm) throw new Error('Passwords do not match');
      return storeApi.setPassword(token, password);
    },
    onSuccess: (res) => {
      const c = res.customer as ShopCustomer;
      setSession(token, { ...customer, ...c, hasPassword: true });
      setPassword('');
      setConfirm('');
      toast.success('Password saved');
      setOpenPassword(false);
    },
    onError: (e) =>
      toast.error(e instanceof Error ? e.message : 'Password update failed'),
  });

  const first = (customer.name || 'there').split(' ')[0];

  return (
    <div className="space-y-4">
      <div className="relative overflow-hidden rounded-[1.75rem] bg-[#2C2420] px-5 py-6 text-sand shadow-[0_18px_50px_-28px_rgba(44,36,32,0.55)]">
        <div className="pointer-events-none absolute -right-8 -top-10 h-36 w-36 rounded-full bg-[#C4A484]/20" />
        <div className="relative flex items-start gap-4">
          {customer.avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={customer.avatarUrl}
              alt=""
              className="h-16 w-16 rounded-2xl object-cover ring-2 ring-white/20"
              referrerPolicy="no-referrer"
            />
          ) : (
            <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white/10 font-display text-2xl text-sand ring-1 ring-white/15">
              {(customer.name || customer.email)[0]?.toUpperCase()}
            </span>
          )}
          <div className="min-w-0 flex-1 pt-0.5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-sand/55">
              Welcome back
            </p>
            <p className="mt-0.5 truncate font-display text-[1.65rem] leading-tight text-sand">
              {first}
            </p>
            <p className="mt-1 truncate text-[13px] text-sand/65">{customer.email}</p>
          </div>
          <button
            type="button"
            onClick={() => {
              logout();
              toast.message('Signed out');
            }}
            className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-[11px] font-semibold text-sand/90 ring-1 ring-white/10"
          >
            <LogOut size={12} /> Sign out
          </button>
        </div>
        <div className="relative mt-5 flex gap-3">
          <div className="flex-1 rounded-2xl bg-white/8 px-4 py-3 ring-1 ring-white/10">
            <p className="text-[11px] text-sand/50">Orders</p>
            <p className="mt-0.5 font-display text-xl text-sand">{orderCount}</p>
          </div>
          <div className="flex-1 rounded-2xl bg-white/8 px-4 py-3 ring-1 ring-white/10">
            <p className="text-[11px] text-sand/50">Checkout</p>
            <p className="mt-0.5 text-[13px] font-semibold text-sand/90">Autofill on</p>
          </div>
        </div>
      </div>

      <div className="overflow-hidden rounded-[1.5rem] bg-white ring-1 ring-forest/8">
        <button
          type="button"
          onClick={() => setOpenProfile((v) => !v)}
          className="flex w-full items-center gap-3 px-4 py-3.5 text-left"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F7F3EE] text-forest">
            <User size={16} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[14px] font-semibold text-forest">Profile</span>
            <span className="block text-[12px] text-muted">Name and mobile for checkout</span>
          </span>
          <ChevronRight
            size={16}
            className={cn('text-muted transition', openProfile && 'rotate-90')}
          />
        </button>
        {openProfile ? (
          <div className="space-y-3 border-t border-forest/8 px-4 pb-4 pt-3">
            <label className="block text-[12px] font-medium text-muted">
              Name
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                className={fieldClass}
              />
            </label>
            <label className="block text-[12px] font-medium text-muted">
              Mobile
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className={fieldClass}
                placeholder="10-digit number"
              />
            </label>
            <button
              type="button"
              disabled={saveProfile.isPending}
              onClick={() => saveProfile.mutate()}
              className="rounded-full bg-forest px-5 py-2.5 text-sm font-semibold text-sand disabled:opacity-50"
            >
              Save profile
            </button>
          </div>
        ) : null}
      </div>

      <div className="overflow-hidden rounded-[1.5rem] bg-white ring-1 ring-forest/8">
        <button
          type="button"
          onClick={() => setOpenPassword((v) => !v)}
          className="flex w-full items-center gap-3 px-4 py-3.5 text-left"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F7F3EE] text-forest">
            <KeyRound size={16} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[14px] font-semibold text-forest">Password</span>
            <span className="block text-[12px] text-muted">
              {customer.hasPassword
                ? 'Change email / mobile sign-in'
                : 'Optional — sign in without Google'}
            </span>
          </span>
          <ChevronRight
            size={16}
            className={cn('text-muted transition', openPassword && 'rotate-90')}
          />
        </button>
        {openPassword ? (
          <div className="space-y-3 border-t border-forest/8 px-4 pb-4 pt-3">
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="New password (min 8 chars)"
              className={fieldClass}
              autoComplete="new-password"
            />
            <input
              type="password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              placeholder="Confirm password"
              className={fieldClass}
              autoComplete="new-password"
            />
            <button
              type="button"
              disabled={savePassword.isPending || password.length < 8}
              onClick={() => savePassword.mutate()}
              className="rounded-full bg-forest px-5 py-2.5 text-sm font-semibold text-sand disabled:opacity-50"
            >
              {customer.hasPassword ? 'Update password' : 'Set password'}
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}

export default function AccountPage() {
  const ready = useCustomerReady();
  const customer = useCustomer((s) => s.customer);
  const token = useCustomer((s) => s.token);
  const setSession = useCustomer((s) => s.setSession);

  const { data: store } = useQuery({
    queryKey: ['store-config'],
    queryFn: storeApi.config,
  });

  const { data: profile } = useQuery({
    queryKey: ['customer-profile', customer?.id],
    queryFn: () => storeApi.profile(token!),
    enabled: Boolean(token && customer),
  });

  const { data, isLoading } = useQuery({
    queryKey: ['my-orders', customer?.id],
    queryFn: () => storeApi.myOrders(token!),
    enabled: Boolean(token && customer),
  });

  const activeCustomer = profile?.customer ?? customer;

  const themeEarly = themeIdForStore(store);

  if (!ready) {
    const loading = (
      <div
        className={
          themeEarly === 'hexbee'
            ? 'wrap py-20 text-center text-sm pin-msg'
            : 'mx-auto max-w-lg px-4 py-20 text-center text-sm text-muted'
        }
      >
        Loading your account…
      </div>
    );
    if (themeEarly === 'hexbee') {
      return <HexBeeAppLayout subpage>{loading}</HexBeeAppLayout>;
    }
    return loading;
  }

  const orders = data?.orders ?? [];
  const signedIn = Boolean(activeCustomer && token);
  const theme = themeIdForStore(store);
  const isHexBee = theme === 'hexbee';

  const content = (
    <div
      className={
        isHexBee
          ? 'hb-account wrap space-y-6'
          : 'mx-auto max-w-lg space-y-6 px-4 py-7 sm:py-12'
      }
      style={isHexBee ? { paddingTop: 8, paddingBottom: 120 } : undefined}
    >
      <div className={isHexBee ? 'sec-head' : 'text-center sm:text-left'}>
        {isHexBee ? (
          <>
            <small>Account</small>
            <h2>{signedIn ? 'Your orders' : 'Sign in'}</h2>
            <p className="pin-msg" style={{ marginTop: 6 }}>
              {signedIn
                ? 'Track honey & ghee orders · buy again in one tap.'
                : 'Sign in to see orders and faster checkout.'}
            </p>
          </>
        ) : (
          <>
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-muted">
              {store?.name ?? 'Your shop'}
            </p>
            <h1 className="mt-1 font-display text-4xl text-forest sm:text-[2.6rem]">
              {signedIn ? 'Your studio' : 'Sign in'}
            </h1>
            <p className="mt-2 text-[14px] leading-relaxed text-muted">
              {signedIn
                ? 'Track orders, buy again in one tap, and checkout faster.'
                : 'Gmail is the fastest way. Email or mobile works too.'}
            </p>
          </>
        )}
      </div>

      {!signedIn ? (
        <AuthForms
          onSignedIn={(c, t) => {
            setSession(t, c);
          }}
        />
      ) : (
        <ProfilePanel
          customer={activeCustomer as ShopCustomer}
          token={token!}
          orderCount={orders.length}
        />
      )}

      {signedIn ? (
        <div className="overflow-hidden rounded-[1.5rem] bg-white ring-1 ring-forest/8">
          <div className="flex items-end justify-between px-4 pb-1 pt-4">
            <div>
              <p className="font-display text-xl text-forest">Your orders</p>
              <p className="text-[12px] text-muted">Expand for details · buy again anytime</p>
            </div>
            <Link href="/products" className="text-[12px] font-semibold text-forest/70">
              Shop →
            </Link>
          </div>
          {isLoading ? (
            <p className="px-4 py-8 text-center text-sm text-muted">Loading orders…</p>
          ) : orders.length ? (
            <ul className="mt-2 divide-y divide-forest/6">
              {orders.map((order, idx) => (
                <OrderCard key={order.id} order={order} defaultOpen={idx === 0} />
              ))}
            </ul>
          ) : (
            <div className="px-4 py-8 text-center">
              <p className="text-sm text-muted">No orders on this Gmail yet.</p>
              <Link
                href="/products"
                className="mt-3 inline-flex rounded-full bg-forest px-5 py-2.5 text-[13px] font-semibold text-sand"
              >
                Browse pieces
              </Link>
            </div>
          )}
        </div>
      ) : null}

      <div className="grid grid-cols-3 gap-2.5">
        {(isHexBee
          ? [
              { href: '/cart', label: 'Bag', icon: ShoppingBag },
              { href: '/track', label: 'Track', icon: MapPin },
              { href: '/products', label: 'Shop', icon: Package },
            ]
          : [
              { href: '/checkout', label: 'Bag', icon: ShoppingBag },
              { href: '/track', label: 'Track', icon: MapPin },
              { href: '/products', label: 'Shop', icon: Package },
            ]
        ).map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="flex flex-col items-center gap-2 rounded-[1.25rem] bg-white px-2 py-4 ring-1 ring-forest/8 transition hover:ring-forest/16 active:bg-[#F7F3EE]"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#F7F3EE] text-forest">
              <item.icon size={18} />
            </span>
            <span className="text-[12px] font-semibold text-forest">{item.label}</span>
          </Link>
        ))}
      </div>
    </div>
  );

  if (isHexBee) {
    return <HexBeeAppLayout subpage>{content}</HexBeeAppLayout>;
  }
  return content;
}
