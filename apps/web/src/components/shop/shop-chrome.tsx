'use client';

import { usePathname } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { AmrAgroMobileBar } from '@/components/shop/amr-agro-mobile-bar';
import { AmrAgroNav } from '@/components/shop/amr-agro-nav';
import { NishCraftsNav } from '@/components/shop/nish-crafts-nav';
import { NishCraftsMobileBar } from '@/components/shop/nish-crafts-mobile-bar';
import { DriedFoodsNav } from '@/components/shop/dried-foods-nav';
import { ShopHeader } from '@/components/shop/header';
import { ShopFooter } from '@/components/shop/footer';
import { MobileBottomNav } from '@/components/shop/bottom-nav';
import { CartDrawer } from '@/components/shop/cart-drawer';
import { storeApi } from '@/lib/api/store';
import { themeIdForStore, themeSkinForStore } from '@/lib/store-theme';
import { BloomAppBar, BloomTabBar } from '@/components/shop/bloom/bloom-chrome';
import { BloomBookingSheet } from '@/components/shop/bloom/bloom-booking';
import { BloomFooter } from '@/components/shop/bloom/bloom-footer';
import { BloomHelpBot } from '@/components/shop/bloom/bloom-help-bot';
import { HexBeeAppLayout } from '@/components/shop/hexbee/HexBeeAppLayout';
import { cn } from '@/lib/utils';

/** Pages with no HexBee version of their own; the rest wrap themselves in HexBeeAppLayout. */
const HEXBEE_INFO_PAGES = new Set(['/about', '/contact', '/faq', '/shipping', '/returns', '/privacy', '/terms']);

/** Shop chrome that respects multi-theme landing pages (AMR / Nish hide grocery shell). */
export function ShopChrome({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { data: store } = useQuery({ queryKey: ['store-config'], queryFn: storeApi.config });
  const theme = themeIdForStore(store);
  if (themeSkinForStore(store) === 'bloom-craft' && !pathname.startsWith('/admin')) {
    const atCheckout = pathname.startsWith('/checkout');
    return (
      <>
        <BloomAppBar />
        <main className="flex-1">{children}</main>
        {!atCheckout ? <BloomFooter /> : null}
        {!atCheckout ? <BloomTabBar /> : null}
        <BloomHelpBot />
        <BloomBookingSheet />
        <CartDrawer />
      </>
    );
  }
  if (theme === 'hexbee' && HEXBEE_INFO_PAGES.has(pathname)) {
    return (
      <HexBeeAppLayout>
        <div className="hb-info">{children}</div>
      </HexBeeAppLayout>
    );
  }
  const isFarmMill = theme === 'farm-mill';
  const isHexBee = theme === 'hexbee';
  const isPremiumShop = isFarmMill || isHexBee;
  const isFarmShop = isFarmMill && !pathname.startsWith('/checkout') && !pathname.startsWith('/admin');
  const isHexBeeShop = isHexBee;
  const isHexBeeLanding = isHexBee && pathname === '/';
  const isAmrLanding = isFarmMill && pathname === '/';
  const isAmrShop = isFarmShop;
  const isHomeDecor = theme === 'home-decor';
  const isDecorLanding = isHomeDecor && pathname === '/';
  const isDecorShop =
    isHomeDecor &&
    !pathname.startsWith('/admin') &&
    !isDecorLanding;
  const isDriedFoods = theme === 'dried-foods';
  const isDriedFoodsLanding = isDriedFoods && pathname === '/';
  const isThemedLanding = isAmrLanding || isDecorLanding || isDriedFoodsLanding || isHexBeeLanding;
  const isDriedFoodsShop = isDriedFoods && !isDriedFoodsLanding;
  const isAmrCheckout = isFarmMill && pathname.startsWith('/checkout');
  const hideNavPad =
    pathname.startsWith('/checkout') ||
    pathname.startsWith('/admin') ||
    isThemedLanding ||
    isDriedFoodsShop ||
    isDecorShop ||
    isHexBeeShop ||
    (isAmrShop && !isAmrLanding);

  return (
    <>
      {!isThemedLanding && !isDriedFoodsShop && !isAmrShop && !isDecorShop && !isHexBeeShop ? (
        <ShopHeader />
      ) : null}
      {(isAmrShop && !isAmrLanding) || isAmrCheckout ? <AmrAgroNav /> : null}
      {isHomeDecor && !pathname.startsWith('/admin') ? <NishCraftsNav transparentHome={false} /> : null}
      {isDriedFoodsShop ? <DriedFoodsNav showRibbon={false} /> : null}
      <main
        className={cn(
          'flex-1',
          isDriedFoods && 'dried-foods-page',
          ((isAmrShop && !isAmrLanding) || isAmrCheckout) && 'pt-[4.5rem]',
          !hideNavPad && !isDriedFoods && !isAmrShop && 'pb-mobile-nav',
        )}
      >
        {children}
      </main>
      {!isThemedLanding && !isDriedFoods && !isPremiumShop && !isHexBee ? <ShopFooter /> : null}
      {!isThemedLanding && !isDriedFoods && !isPremiumShop && !isHexBee ? <MobileBottomNav /> : null}
      {isAmrShop && !isAmrLanding ? <AmrAgroMobileBar /> : null}
      {isHomeDecor && !pathname.startsWith('/admin') && !pathname.startsWith('/checkout') ? (
        <NishCraftsMobileBar />
      ) : null}
      {!isHexBee &&
      (isThemedLanding || isDriedFoods || isHomeDecor || (isFarmMill && pathname !== '/')) ? (
        <CartDrawer />
      ) : null}
    </>
  );
}
