# Biller bottom navigation: Cursor Composer handoff

## Files
- `bottomnav/BillerTabBar.tsx` the custom tab bar (final code)
- `bottomnav/HoneyFab.tsx` center animated honey button
- `bottomnav/theme.ts` color tokens (merge with the existing theme if you already copied billerhome/theme.ts)
- `bottomnav/usage.example.tsx` how to plug into React Navigation
- `.cursor/rules/hivery-bottom-nav.mdc`, `reference/*.png`

## Install
1. Copy `bottomnav/`, `reference/` and `.cursor/rules/hivery-bottom-nav.mdc` into the mobile project.
2. `npx expo install react-native-reanimated react-native-svg lucide-react-native expo-haptics react-native-safe-area-context @react-navigation/bottom-tabs`
   (reanimated, svg, lucide, haptics are already installed if billerhome/ is in. Add the babel plugin `react-native-reanimated/plugin` if missing.)
3. In the biller navigator pass `tabBar={props => <BillerTabBar {...props} />}`.

## Composer prompt (paste as is)
```
Replace the biller app's bottom navigation with bottomnav/BillerTabBar.tsx exactly as written. Reference images: reference/home-with-nav.png and reference/fab-closeup.png. Rules: .cursor/rules/hivery-bottom-nav.mdc.
1. Do not change spacing, sizes, colors, icons or animation. White dock, green active, center honey New-bill button (HoneyFab).
2. Edit the TABS array and NEW_BILL_TARGET at the top of BillerTabBar.tsx to match OUR real route names. Tabs: Home, Profile, Reports, More. Center button opens our existing New bill / POS screen.
3. Use it through createBottomTabNavigator's tabBar prop (see usage.example.tsx). Keep all current screens and params.
4. Move the New bill / POS screen to the parent stack (outside the tabs) if it is currently inside, so the bar is hidden while billing.
5. Remove the old tab bar component and any per-screen fake bottom bars (including any bottom bar I may have drawn inside billerhome/ screens). Do not add libraries beyond the install list.
Done when: 4 tabs switch screens, active tab turns green, the honey button pulses and opens New bill, the bar sits above the Android gesture bar / iPhone home indicator, and Reduce Motion stops the animation.
```

## Checklist
- [ ] Center button is not highlighted as a tab and not in the Navigator's tab list.
- [ ] Safe-area padding correct on iPhone with home indicator and Android 3-button nav.
- [ ] Screens add `paddingBottom: 110` so content is not hidden behind the lifted button.
- [ ] Tab labels not clipped on small phones (360px width).
