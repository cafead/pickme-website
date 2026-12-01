#!/bin/zsh
# Builds BOTH iPhone apps (Pick Me Cafe Staff and Pick Me Cafe) with EAS and sends them to App Store Connect /
# TestFlight. Run on the owner's Mac, in Terminal (one line):
#   zsh <(curl -fsSL https://raw.githubusercontent.com/cafead/pickme-website/main/tools/build-iphone.command) <branch> [both|staff|app]
# (not "curl ... | zsh": the questions need the keyboard)
# It downloads the code of <branch> (default main) into a new folder in ~/Desktop/CC, then builds.
# It may ask for: the Expo login, the Apple ID of the developer account (Arpana's), its password and the 6-digit code.
# Questions about certificates / profiles / push keys: press Enter (yes). Each build takes 15 to 30 minutes.
BRANCH=${1:-main}
WHICH=${2:-both}   # both | staff | app (app = the customers' app only)
DEST=~/Desktop/CC/pickme-ios-$(date +%d%b-%H%M)
mkdir -p "$DEST" && cd "$DEST" || exit 1
echo "Downloading the $BRANCH code into $DEST ..."
curl -fsSL "https://codeload.github.com/cafead/pickme-website/tar.gz/refs/heads/$BRANCH" | tar xz --strip-components=1 || { echo "Download failed"; exit 1; }
LOG="$DEST/build-log.txt"
[ "$WHICH" != app ] && echo "Pick Me Cafe Staff (iPhone) ..." && ( cd staff && npm ci --no-audit --no-fund 2>&1 | tail -1 && EAS_NO_VCS=1 script -q "$LOG.staff" npx --yes eas-cli@latest build -p ios --profile production --auto-submit )
[ "$WHICH" != staff ] && echo "Pick Me Cafe (customers, iPhone) ..." && ( cd app && npm ci --no-audit --no-fund 2>&1 | tail -1 && EAS_NO_VCS=1 script -q "$LOG.app" npx --yes eas-cli@latest build -p ios --profile production --auto-submit )
echo "FINISHED $(date). Tell Claude: the builds are done."
