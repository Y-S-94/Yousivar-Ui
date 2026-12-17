# Android build

## Requirements

- JDK 17
- Android SDK platform 37.1 (`compileSdk = 37`, `compileSdkMinor = 1`) and build tools 36.0.0
- Gradle 9.4.1 (Android Gradle Plugin 9.2.1, Kotlin 2.2.21)

In Android Studio, open this directory and allow Gradle sync. For command-line builds, configure `ANDROID_HOME` and create `local.properties` with `sdk.dir=/absolute/path/to/Android/Sdk` (this file is ignored by Git).

```sh
./gradlew --no-daemon test
./gradlew --no-daemon assembleDebug
```

Expected output: `app/build/outputs/apk/debug/app-debug.apk`. This workspace did not include Java, Gradle, or the Android SDK at initial inspection; therefore no local APK is claimed. CI is the supported verified build route until a build runner completes successfully.

## Release

Configure a private signing key and passwords through protected CI secrets, then add a release signing job. Do not put signing material in this repository.
