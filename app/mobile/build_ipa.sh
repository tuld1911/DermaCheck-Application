#!/usr/bin/env bash
# Build DermaCheck thành .ipa CHƯA KÝ để cài bằng SideStore (SideStore tự ký bằng Apple ID trên iPhone).
# Cần: Xcode đầy đủ (không phải Command Line Tools) + CocoaPods (brew install cocoapods).
# Chạy: bash app/mobile/build_ipa.sh   → app/mobile/build/DermaCheck.ipa
# Bản Release nhúng sẵn JS bundle → không cần Metro; địa chỉ máy chủ mặc định lấy từ app.json
# (extra.apiUrl) và đổi được trong màn Cài đặt của app.
set -euo pipefail
cd "$(dirname "$0")"
export LANG=en_US.UTF-8
export PATH="$HOME/.nvm/versions/node/v22.20.0/bin:/opt/homebrew/bin:$PATH"

if ! xcodebuild -version >/dev/null 2>&1; then
  echo "Chưa có Xcode. Cài Xcode từ App Store rồi chạy:"
  echo "  sudo xcode-select -s /Applications/Xcode.app/Contents/Developer"
  echo "  sudo xcodebuild -license accept"
  exit 1
fi

npx expo prebuild -p ios --no-install          # đồng bộ app.json → ios/ (thư mục ios/ không commit)
(cd ios && pod install)

rm -rf build && mkdir -p build
xcodebuild archive \
  -workspace ios/DermaCheck.xcworkspace -scheme DermaCheck \
  -configuration Release -sdk iphoneos -destination 'generic/platform=iOS' \
  -archivePath build/DermaCheck.xcarchive \
  CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO CODE_SIGN_IDENTITY="" \
  | tee build/xcodebuild.log | grep -E "error:|\*\* ARCHIVE" || true

APP=build/DermaCheck.xcarchive/Products/Applications/DermaCheck.app
[ -d "$APP" ] || { echo "Build lỗi — xem app/mobile/build/xcodebuild.log"; exit 1; }
mkdir -p build/Payload && cp -R "$APP" build/Payload/
(cd build && zip -qry DermaCheck.ipa Payload && rm -rf Payload)
echo "OK → $(pwd)/build/DermaCheck.ipa ($(du -h build/DermaCheck.ipa | cut -f1))"
