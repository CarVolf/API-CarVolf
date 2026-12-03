# CV Garage mobile app

Kotlin Multiplatform with Compose Multiplatform: one codebase for the Android app now and the iOS app later. It talks to the garage app's `/api/v1` (design: `docs/architecture/mobile-api-v1.md`). It isn't part of the pnpm workspace; Gradle builds it on its own.

| Module | What it holds |
|---|---|
| `shared` | API client (Ktor), models, session and sign-in logic. No UI. |
| `composeApp` | Screens and view models shared by Android and iOS (Compose Multiplatform, Koin). |
| `androidApp` | The Android app: `MainActivity`, Keystore-encrypted session storage, build types. |
| `iosApp` | Not created yet. It needs Xcode; `composeApp` already builds the `ComposeApp` framework for it. |

## Open in Android Studio

1. File → Open → `apps/mobile` (this folder, not the repo root). Let Gradle sync finish.
2. Pick the `androidApp` run configuration and an emulator, then Run.

Android Studio uses its bundled JDK 21. On the command line, set `JAVA_HOME` to it, then:

```bash
./gradlew :shared:testAndroidHostTest :androidApp:assembleDebug
```

## Which server the app uses

Release builds always use `https://garage.carvolf.com`. Debug builds read `apps/mobile/local.properties` (gitignored, never committed):

```properties
sdk.dir=/Users/<you>/Library/Android/sdk
# Default: the local garage app as the emulator sees it (run it on :6002 with MOBILE_API_ENABLED=true).
carvolf.apiBaseUrl=http://10.0.2.2:6002
# Staging instead: the garage Preview plus its Protection Bypass for Automation secret.
# carvolf.apiBaseUrl=https://cvbms-garage.vercel.app
# carvolf.vercelBypass=<secret from Vercel>
```

Only debug builds include the bypass secret, and only debug builds allow plain HTTP (to `10.0.2.2` and `localhost`).

## What works today

Sign in, see the garage, branch and role from `GET /api/v1/me`, switch garage or branch, sign out. A 401 from any call returns to sign-in. Accounts with two-step sign-in get a message to use the web. The job, attendance and customer screens follow as their endpoints land.
