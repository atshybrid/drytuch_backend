# Cafe — face attendance architecture

## Current (legacy — not true recognition)

| Layer | Implementation |
|-------|----------------|
| Mobile | `expo-image-picker` — single selfie upload |
| Server | `sharp` image hash + cosine similarity (`LocalHashFaceProvider`) |
| Liveness | None on mobile |

**ML Kit / detection-only is not used and would not replace recognition.**

## Target (production)

```
Enrollment (manager uploads reference OR on-device enroll)
        ↓
Front camera (real-time)
        ↓
Face detection + alignment
        ↓
Liveness / anti-spoof
        ↓
1:1 verification (on-device preferred)
        ↓
POST /cafe/attendance/punch (audit photo + scores)
        ↓
CHECKED_IN / CHECKED_OUT
```

Checkout: API already blocks `CHECK_OUT` when operator counter is `OPEN`.

## Recommended stacks (Gumasta)

| Priority | Mobile | Notes |
|----------|--------|--------|
| **A — Fastest complete** | `@faceaisdk/react-native-face-sdk` | Enroll + 1:1 + liveness offline; **dev client / `expo run:android`**, not Expo Go |
| **B — Flexible** | `react-native-vision-camera` + face detector plugin + custom/embed model | More engineering, full control |

`expo-camera` remains valid as **camera preview layer** until SDK UI is integrated.

## Phased rollout

1. **Done in mobile (interim)** — `CafeFaceAttendanceCamera`: `expo-camera` live preview + motion liveness before upload.
2. **Next** — Integrate FaceAISDK (or VisionCamera pipeline); store templates on device; API receives punch photo + `faceMatchPct` from SDK.
3. **Backend** — Keep `CafeStaffAttendanceService` as authority; optional `HRM_FACE_PROVIDER=cloud` later; deprecate `local-hash` for cafe prod.

## Env

- `HRM_FACE_PROVIDER=local` | `stub` (API today)
- `EXPO_PUBLIC_CAFE_FACE_SDK=expo` | `faceaisdk` (mobile, when wired)
