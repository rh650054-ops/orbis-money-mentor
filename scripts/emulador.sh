#!/usr/bin/env bash
# Starts an Android emulator in CI. usage: scripts/emulador.sh <api level>
set -euo pipefail
echo 'KERNEL=="kvm", GROUP="kvm", MODE="0666", OPTIONS+="static_node=kvm"' | sudo tee /etc/udev/rules.d/99-kvm4all.rules >/dev/null
sudo udevadm control --reload-rules && sudo udevadm trigger --name-match=kvm
export ANDROID_AVD_HOME="$HOME/avds"; mkdir -p "$ANDROID_AVD_HOME"
SDK="$ANDROID_HOME/cmdline-tools/latest/bin"; ADB="$ANDROID_HOME/platform-tools/adb"; IMG="system-images;android-$1;google_apis;x86_64"
timeout 300 "$SDK/sdkmanager" --install emulator platform-tools "$IMG" < /dev/null > sdk.log 2>&1 || { tail -20 sdk.log; exit 1; }
echo "image ready $(date +%T)"
echo no | "$SDK/avdmanager" create avd -n t -k "$IMG" -d pixel_5 --force > avd.log 2>&1 || { cat avd.log; exit 1; }
nohup "$ANDROID_HOME/emulator/emulator" -avd t -no-window -no-audio -no-boot-anim -no-snapshot -gpu swiftshader_indirect -memory 4096 > emu.log 2>&1 < /dev/null &
for i in $(seq 1 80); do
  [ "$(timeout 10 "$ADB" shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = 1 ] && break
  [ "$i" = 80 ] && { echo "did not start"; tail -40 emu.log; exit 1; }
  sleep 3
done
echo "Android $("$ADB" shell getprop ro.build.version.release) on $(date +%T)"
"$ADB" shell input keyevent 82; "$ADB" shell settings put global window_animation_scale 0
