#!/bin/zsh
# The FIRST build of the owner's iPad app "Pick Me Owner", on the owner's Mac. Later builds are made in the cloud.
# In the Mac's Terminal, one line:
#   zsh <(curl -fsSL https://raw.githubusercontent.com/cafead/pickme-website/main/tools/build-owner-ipad.command)
# (not "curl ... | zsh": the questions need the keyboard). Another branch: put its name at the end of the line.
# It makes the app's Expo project once, builds the app at Expo (nothing heavy runs on the Mac) and sends it to App Store
# Connect. It does not publish anything: nobody can install the app until that is done by hand in App Store Connect.
SRC=${1:-main}
# Never inside another folder that has git (Desktop/cc has): Expo's tool would pack that whole folder, private files too
# (it began to on 29 Dec 2026). So: a folder of its own in the home folder, and a check of what would be sent (step 4).
DEST="$HOME/Pick-Me-iPad-$(date +%d%b-%H%M)"
stop() { echo; echo "STOPPED: $1"; echo "Nothing was published. Send Claude this text and the file ${LOG:-(no log yet)}."; exit 1; }

echo "Pick Me Owner, first iPad build. It takes about 30 minutes, most of it waiting."
echo
command -v node > /dev/null || stop "This Mac has no Node. Install it from nodejs.org (the green LTS button), then run this line again."
mkdir -p "$DEST" && cd "$DEST" || stop "The folder $DEST could not be made."
LOG="$DEST/build-log.txt"
# A cache of its own: ~/.npm on this Mac holds files of "root" from an old sudo install, and npm stops at them (29 Dec 2026).
export npm_config_cache="$DEST/npm-cache"
echo "Step 1 of 4: getting the app's code (into $DEST)"
if [ -d "$SRC/ipad" ]; then cp -R "$SRC/ipad" ipad
else curl -fsSL --retry 5 --retry-all-errors "https://codeload.github.com/cafead/pickme-website/tar.gz/refs/heads/$SRC" | tar xz --strip-components=1; fi
[ -f ipad/app.config.js ] || stop "The code could not be downloaded, or the branch \"$SRC\" has no iPad app. Check the internet."
cd ipad || exit 1
echo "Node $(node -v), npm $(npm -v)" > "$LOG"
# About 600 parts come over the internet: a short break in the connection must not end everything (29 Dec 2026).
OK=
for N in 1 2 3 4; do
  [ $N -gt 1 ] && { echo "  The internet or the install stopped halfway, trying again ($N of 4)"; sleep 10; }
  npm ci --no-audit --no-fund --fetch-retries=6 --fetch-timeout=120000 --maxsockets=6 >> "$LOG" 2>&1 && { OK=1; break; }
done
[ -n "$OK" ] || { echo; echo "The reason:"; grep -E "npm (error|ERR!)" "$LOG" | tail -12; stop "The app's parts could not be installed."; }
echo "  All parts are there."

# The Expo project number is kept in app.json; app.config.js has to hand it on, or the build would not know its project.
node -e "const c=require('./app.config.js');let r=typeof c==='function'?c({config:{extra:{eas:{projectId:'x'}}}}):c;r=r.expo||r;process.exit(r.extra&&r.extra.eas&&r.extra.eas.projectId==='x'?0:1)" || stop "ipad/app.config.js does not hand on the Expo project number yet (Claude has to change that file first)."

echo
echo "Step 2 of 4: signing in to Expo"
if ! npx --yes eas-cli@latest whoami 2>> "$LOG"; then
  echo "Type the Expo user name (or email) and password of the cafe's Expo account. The password stays invisible while you type."
  npx --yes eas-cli@latest login || stop "Expo did not accept the sign-in."
fi

echo
echo "Step 3 of 4: the app's own project at Expo (only the first time)"
if grep -q '"projectId"' app.json 2> /dev/null; then echo "It is already there."
else
  # Expo can only write the project number into a plain app.json, so app.config.js steps aside for a moment.
  [ -f app.json ] || printf '{\n  "expo": {\n    "name": "Pick Me Owner",\n    "slug": "pickmecafe-owner",\n    "owner": "pick-me-cafe"\n  }\n}\n' > app.json
  mv app.config.js app.config.js.off
  npx --yes eas-cli@latest init --non-interactive --force 2>&1 | tee -a "$LOG"
  mv app.config.js.off app.config.js
  grep -q '"projectId"' app.json || stop "Expo did not make the project. Most likely this Expo sign-in does not belong to the account pick-me-cafe."
fi

echo
echo "Step 4 of 4: building the app and sending it to Apple (about 25 minutes)"
echo "Questions you may see, and the answer:"
echo "  - Log in to your Apple account?  Yes. Then the Apple ID of Arpana's developer account, its password,"
echo "    and the 6-digit code that appears on her iPhone or iPad."
echo "  - Which team?  Arpana Thapa Magar (Z2244DTV8M)."
echo "  - Certificates, provisioning profile, push notifications, App Store Connect API key?  Press Return (yes) each time."
echo "Keep this window open and the Mac awake until it says FINISHED."
echo
# "script" keeps the questions working and writes everything to the log as well; "caffeinate" keeps the Mac awake.
# Expo packs everything from the nearest git folder ABOVE this one (it packed 1.3 GB on 29 Dec 2026): only this folder may go.
export EAS_PROJECT_ROOT="$PWD"
PACK="$DEST/what-is-sent"
EAS_NO_VCS=1 npx --yes eas-cli@latest build:inspect -p ios -e production -s archive -o "$PACK" --force >> "$LOG" 2>&1 || stop "What would be sent could not be checked, so nothing was sent."
MB=$(du -sm "$PACK" | cut -f1)
[ "$MB" -le 50 ] && [ -f "$PACK/app.config.js" ] && [ ! -e "$PACK/ipad" ] || stop "The pack for Expo is $MB MB or is not only the app's folder. Nothing was sent."
echo "Checked: only the app's own folder is sent ($MB MB)."
EAS_NO_VCS=1 caffeinate -i script -q "$LOG.build" npx --yes eas-cli@latest build -p ios --profile production --auto-submit
R=$?
LOG="$LOG.build"
[ $R -eq 0 ] || stop "The build or the sending did not finish."
PID=$(node -p "require('./app.json').expo.extra.eas.projectId" 2> /dev/null)
ASC=$(tr -d '\r' < "$LOG" | sed "s/$(printf '\033')\[[0-9;]*[A-Za-z]//g" | grep -ioE '(ASC App ID|ascAppId|appstoreconnect\.apple\.com/apps/)[^0-9]{0,20}[0-9]{8,12}' | grep -oE '[0-9]{8,12}$' | tail -1)
echo
echo "FINISHED $(date). Send Claude these two numbers, so later builds can be made without this Mac:"
echo "  Expo project number:  ${PID:-not found, it is in $DEST/ipad/app.json}"
echo "  Apple's app number:   ${ASC:-not found: App Store Connect > Pick Me Owner > App Information > Apple ID}"
echo "Apple now checks the file for 10 to 30 minutes. After that the app is in TestFlight. Nothing is published."
