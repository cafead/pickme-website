# Sourced by the iOS test scripts. A simulator copies the Mac's keyboards (the owner's Mac adds "EN HI", the
# English-Hindi keyboard) and has autocorrect and predictions on; typing by the test then goes wrong. Give each
# test simulator one plain US keyboard with all of that off. Run it while the simulator is shut down.
plain_keyboard() {
  local P="$HOME/Library/Developer/CoreSimulator/Devices/$1/data/Library/Preferences"
  xcrun simctl shutdown "$1" > /dev/null 2>&1; mkdir -p "$P"
  defaults write "$P/.GlobalPreferences" AppleKeyboards -array "en_US@sw=QWERTY;hw=Automatic"
  defaults write "$P/.GlobalPreferences" AppleKeyboardsExpanded -int 1
  defaults write "$P/.GlobalPreferences" AppleLanguages -array en-US
  defaults write "$P/.GlobalPreferences" AppleLocale en_US
  for k in KeyboardAutocorrection KeyboardPrediction KeyboardAutocapitalization KeyboardCheckSpelling KeyboardShowPredictionBar KeyboardInlinePrediction; do
    defaults write "$P/com.apple.Preferences" "$k" -bool false
  done
  defaults write "$P/com.apple.Preferences" DidShowContinuousPathIntroduction -bool true
  echo "plain US keyboard set"
}
