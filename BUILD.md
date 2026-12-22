# Android build

## Requirements

- JDK 17
- Android SDK platform 37.1 (`compileSdk = 37`, `compileSdkMinor = 1`) and build tools 36.0.0
- Gradle 9.5.0 (Android Gradle Plugin 9.3.1, Kotlin 2.2.21)

In Android Studio, open this directory and allow Gradle sync. For command-line builds, configure `ANDROID_HOME` and create `local.properties` with `sdk.dir=/absolute/path/to/Android/Sdk` (this file is ignored by Git).

```sh
./gradlew --no-daemon test
./gradlew --no-daemon assembleDebug
```

Expected output: `app/build/outputs/apk/debug/app-debug.apk`. On Termux, use the native AAPT2 override documented in [TERMUX_BUILD.md](TERMUX_BUILD.md). A local debug APK was built and verified on 2026-12-22; the CI workflow remains the supported reproducible Ubuntu build route.

## Release

Configure a private signing key and passwords through protected CI secrets, then add a release signing job. Do not put signing material in this repository.
