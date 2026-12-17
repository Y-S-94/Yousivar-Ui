# Termux and Android-device build notes

This workspace reports ARM64 (`aarch64`) but initially has no Java runtime, Gradle, or Android SDK. Native Android SDK command-line tools are not assumed to work on ARM64 Termux. The reliable build route is `.github/workflows/android-build.yml` on an Ubuntu runner.

## Supported build route

Push the repository to GitHub, open **Actions → Android build**, and run the workflow (or let a push trigger it). Download the `yousivar-omega-debug` artifact. The job installs Temurin JDK 17, Gradle 9.4.1, Android platform 37.1 and build-tools 36.0.0, then checks the APK exists.

## Local build if a compatible SDK is available

Set `JAVA_HOME`, `ANDROID_HOME`, and `ANDROID_SDK_ROOT` to a verified JDK 17 and Android SDK installation. Create `local.properties` containing `sdk.dir=/absolute/path/to/sdk`, then run:

```sh
./gradlew --no-daemon clean
./gradlew --no-daemon test
./gradlew --no-daemon assembleDebug
```

The repository includes the Gradle 9.4.1 wrapper. If Android shared storage prevents executing the script directly, use `sh gradlew --no-daemon ...` for the same task. Verify `app/build/outputs/apk/debug/app-debug.apk` exists before installing it. On Android, install via the system package installer; ADB installation requires a connected device and authorized host.
