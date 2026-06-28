# Gumasta Mobile — Platform Module

Expo React Native app wired to `@gumasta/mobile-api`.

## Run

```bash
# Terminal 1 — API
pnpm dev

# Terminal 2 — Mobile
cd apps/mobile
pnpm start
# press i (iOS) or a (Android)
```

Physical device: set Mac IP in `.env`:

```
EXPO_PUBLIC_API_HOST=192.168.x.x
```

## API integration flow

See `docs/react-native-platform-module.md` and screen map below.

## Screen → API map

| Screen | API | Package |
|--------|-----|---------|
| Splash | `GET /health/live` | `platformApi.healthLive()` |
| Login | `POST /auth/login` | `useAuth().login()` → `platformApi.login()` |
| Session | `GET /auth/profile` | `AuthProvider` bootstrap |
| Tenant list | `GET /tenants` | `platformApi.listTenants()` |
| Logout | `POST /auth/logout` | `useAuth().logout()` |

## File structure

```
src/
  config.ts           # API_BASE_URL
  lib/
    api.ts            # ApiClient + PlatformApi + SecureStore
    auth-context.tsx  # Login / logout / session
    unwrap.ts         # Response unwrap helper
  navigation/
    AppNavigator.tsx  # Splash → Login → TenantList
  screens/
    SplashScreen.tsx
    LoginScreen.tsx
    TenantListScreen.tsx
```

## Next screens to add

1. `CreateTenantScreen` → `listIndustries()` + `createTenant()`
2. `TenantSetupScreen` → `createBusinessUnit()` + `createBranch()`
3. `PartnerListScreen` → needs `x-tenant-id` (tap tenant in list)
