#!/bin/zsh -l
set -eu
cd "${0:A:h}"
if ! command -v npm >/dev/null; then
  echo 'Install Node.js 22 or newer and npm first.'
  exit 1
fi
if [[ ! -x node_modules/.bin/expo ]]; then
  npm ci --ignore-scripts
fi
echo 'Use Expo Go on the same trusted Wi-Fi. Press w for a browser preview or Ctrl+C to stop.'
exec npm run dev:mobile
