# Termux and Android-device build notes

Termux runs ARM64 Android/Bionic, while the Android Gradle Plugin downloads Linux x86_64 host tools. The Gradle AAPT2 binary cannot run directly on Bionic. A Termux-native AAPT2 can be selected with `android.aapt2FromMavenOverride`. The first APK attempt spent several minutes in D8, then a retry completed successfully in 6m 18s on 2026-12-22. The Ubuntu workflow remains the supported reproducible build route.

## Supported build route

Push the repository to GitHub, open **Actions → Android build**, and run the workflow (or let a push trigger it). Download the `yousivar-omega-debug` artifact. The job installs Temurin JDK 17, Gradle 9.5.0, Android platform 37.1 and build-tools 36.0.0, then checks the APK exists.

## Local build if a compatible SDK is available

If the native `aapt2` package is installed, use it for both the Gradle test task and APK build:

```sh
sh gradlew --no-daemon -Pandroid.aapt2FromMavenOverride="$(command -v aapt2)" test
sh gradlew --no-daemon -Pandroid.aapt2FromMavenOverride="$(command -v aapt2)" assembleDebug
test -s app/build/outputs/apk/debug/app-debug.apk
```

This override is experimental. In the verified build, the APK was 20 MiB, `unzip -t` reported no compressed-data errors, and AAPT2 reported package `com.yousivar.omega`, version `0.1.0`, min SDK 26 and target SDK 35. D8 can take several minutes on Termux. For a full local build on a supported Linux host, set `JAVA_HOME`, `ANDROID_HOME`, and `ANDROID_SDK_ROOT` to a verified JDK 17 and Android SDK installation. Create `local.properties` containing `sdk.dir=/absolute/path/to/sdk`, then run:

```sh
./gradlew --no-daemon clean
./gradlew --no-daemon test
./gradlew --no-daemon assembleDebug
```

The repository includes the Gradle 9.5.0 wrapper. If Android shared storage prevents executing the script directly, use `sh gradlew --no-daemon ...` for the same task. Verify `app/build/outputs/apk/debug/app-debug.apk` exists before installing it. On Android, install via the system package installer; ADB installation requires a connected device and authorized host.
