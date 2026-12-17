# YOUSIVAR–Ω

**The Intelligent AI Ecosystem** — an Android-first foundation for conversational AI and a curated tools store.

## Current implementation

This initial foundation includes a native Kotlin/Jetpack Compose app, branded dashboard, chat composer with an explicit disconnected state, searchable tools catalog, Arabic/English direction switching, theme preference control, and a separate Fastify AI gateway starter. The app does not claim that chat or catalog actions execute AI tasks until a backend provider is configured and the client integration is complete.

## Build

Requires JDK 17, Android SDK platform 37.1, Android build tools 36.0.0, and Gradle 9.4.1 (AGP 9.2.1). See [BUILD.md](BUILD.md) and [TERMUX_BUILD.md](TERMUX_BUILD.md). GitHub Actions builds and uploads the debug APK on pushes to `main`, tag pushes, pull requests, and manual dispatch.

## Architecture

- `app/`: Android presentation and app entry point (`com.yousivar.omega`).
- `backend/`: independently deployable Fastify gateway; provider credentials remain server-side.
- `docs/`: implementation notes and boundaries.

## Brand reference

`brand-reference.png` is the supplied 775×800 YOUSIVAR reference. It uses a framed monochrome silhouette and silver wordmark; the app adopts its black and silver palette and Ω mark.

## Screenshots

Screenshots will be added after a verified Android build and device capture.

## Roadmap

See [PROJECT_STATUS.md](PROJECT_STATUS.md) for implemented work and remaining delivery requirements.
