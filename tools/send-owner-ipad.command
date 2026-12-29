#!/bin/zsh
# Sends a finished file of the owner's iPad app to App Store Connect (TestFlight), from the owner's Mac. For the first one,
# when the file was built on GitHub's Mac (.github/workflows/owner-ios-local.yml). It publishes nothing.
#   zsh <(curl -fsSL https://raw.githubusercontent.com/cafead/pickme-website/<commit>/tools/send-owner-ipad.command) <address of the file>
stop() { echo; echo "STOPPED: $1"; echo "Nothing was published. Send Claude a picture of this window."; exit 1; }
URL=$1
case "$URL" in https://expo.dev/*) ;; *) stop "The address of the file is missing in the line.";; esac
# The app's code and parts come from the first run's folder; the work is done in a copy outside Desktop, so that Expo's tool
# can never see the cafe's other files (29 Dec 2026). This run packs nothing and sends no file from the Mac.
OLD=
for D in "$HOME"/Pick-Me-iPad-*(N/om) "$HOME"/Desktop/Work/Pick-Me-iPad-*(N/om); do [ "$D" = "$HOME/Pick-Me-iPad-send" ] && continue; [ -f "$D/ipad/app.config.js" ] && [ -d "$D/ipad/node_modules" ] && { OLD=$D; break; }; done
[ -n "$OLD" ] || stop "The folder Pick-Me-iPad-... of the first run was not found."
DIR="$HOME/Pick-Me-iPad-send"
mkdir -p "$DIR" && rm -rf "$DIR/ipad"
cp -Rc "$OLD/ipad" "$DIR/ipad" 2> /dev/null || cp -R "$OLD/ipad" "$DIR/ipad" || stop "The app's folder could not be copied."
cd "$DIR/ipad" || exit 1
echo '{"expo":{"extra":{"eas":{"projectId":"e2baba98-9910-4915-b60c-e66eebaf803a"}}}}' > app.json
git rev-parse --show-toplevel > /dev/null 2>&1 && stop "This folder belongs to a bigger git folder. Nothing was sent."
export npm_config_cache="$OLD/npm-cache"
LOG="$DIR/send-log.txt"
echo "Sending Pick Me Owner to Apple. Press Return (yes) at the questions about the App Store Connect API key."
echo "If it asks for the Apple sign-in again: Arpana's Apple ID, its password and the 6-digit code."
echo
export EAS_PROJECT_ROOT="$PWD"
EAS_NO_VCS=1 caffeinate -i script -q "$LOG" npx --yes eas-cli@latest submit -p ios --profile production --url "$URL" --wait
[ $? -eq 0 ] || stop "The sending did not finish."
ASC=$(tr -d '\r' < "$LOG" | sed "s/$(printf '\033')\[[0-9;]*[A-Za-z]//g" | grep -ioE '(ASC App ID|ascAppId|appstoreconnect\.apple\.com/apps/)[^0-9]{0,20}[0-9]{8,12}' | grep -oE '[0-9]{8,12}$' | tail -1)
echo
echo "FINISHED $(date). Send Claude a picture of this window."
echo "  Expo project number:  $(node -p "require('./app.json').expo.extra.eas.projectId" 2> /dev/null)"
echo "  Apple's app number:   ${ASC:-not found}"
echo "Apple now checks the file for 10 to 30 minutes. After that the app is in TestFlight. Nothing is published."
