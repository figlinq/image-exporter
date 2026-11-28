#!/bin/bash -xe

# Runs as the unprivileged `node` user (Dockerfile USER). Everything written at
# run time goes to $ORCA_RUNTIME_DIR (on /tmp), so the root file system can be
# mounted read-only.
RUNTIME=${ORCA_RUNTIME_DIR:-/tmp/orca}
export HOME=$RUNTIME/home
mkdir -p "$RUNTIME" "$HOME/.config/inkscape"
chmod 700 "$RUNTIME"
cp /etc/orca/inkscape-preferences.xml "$HOME/.config/inkscape/preferences.xml"

# Font caches of mounted fonts go to $HOME/.cache/fontconfig
fc-cache -v /usr/share/fonts/user

if [[ $PLOTLY_CUSTOM_FONTS_ENABLED = true ]]; then
  fc-cache -v /usr/share/fonts/customer
fi

if [[ $PLOTLY_IMAGESERVER_IGNORE_CERT_ERRORS = true ]]; then
  ORCA_IGNORECERTERRORS_ARG="--ignore-certificate-errors"
fi

if [[ -n "${PLOTLY_JS_SRC}" ]]; then
  # Fetch plotly js bundle and save it locally:
  while true; do
    wget --tries=1 --no-check-certificate -O "$RUNTIME/plotly-bundle.js" "$PLOTLY_JS_SRC" && break
    sleep 1
  done
  PLOTLYJS_ARG="--plotlyJS $RUNTIME/plotly-bundle.js"
fi

# The server's arguments, read by xvfb_wrapper (also when monit restarts it).
# $REQUEST_LIMIT, $PLOTLYJS_ARG and $ORCA_IGNORECERTERRORS_ARG are split into
# words, as before; the Docker "command" arguments are kept as given.
args=($REQUEST_LIMIT --safe-mode --verbose $PLOTLYJS_ARG $ORCA_IGNORECERTERRORS_ARG "$@")
printf '%q ' "${args[@]}" > "$RUNTIME/serve-args"

/usr/local/bin/xvfb_wrapper

if [[ "$PLOTLY_IMAGESERVER_ENABLE_MONIT" = "true" ]]; then
  /opt/monit/bin/monit -c /etc/monitrc
else
  sleep infinity
fi
