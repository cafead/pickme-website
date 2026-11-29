#!/bin/zsh
# Builds "Pick Me Cafe Staff" for iPhone and sends it to TestFlight (testing only, not the App Store).
# Run it from Terminal:  zsh ~/Desktop/CC/pickme-staff-ios/staff/build-iphone.command
# It may ask (answer with the Apple ID of the developer account, Arpana's):
#   - "Log in to your Apple account?"  -> yes, then the Apple ID, its password and the 6-digit code from her iPhone
#   - "Reuse this distribution certificate?" / "Generate a new provisioning profile?" / push key questions -> press Enter (yes)
#   - "Create a new app in App Store Connect?" -> yes
cd "$(dirname "$0")" || exit 1
echo "1/3 Installing packages..."
npm ci --no-audit --no-fund 2>&1 | tail -2
if ! grep -q '"projectId"' app.json; then
  echo "2/3 Making the app's Expo project (once)..."
  mv app.config.js app.config.js.off
  npx --yes eas-cli@latest init --non-interactive --force
  mv app.config.js.off app.config.js
fi
echo "3/3 Building for iPhone (15 to 30 minutes) and sending to TestFlight..."
# "script" keeps the questions working and also writes everything to build-iphone-staff.log.
EAS_NO_VCS=1 script -q ../build-iphone-staff.log npx --yes eas-cli@latest build -p ios --profile production --auto-submit
echo "FINISHED: $(date)" >> ../build-iphone-staff.log
