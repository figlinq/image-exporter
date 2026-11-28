# Figlinq image exporter

Image tag: `figlinq/image-exporter:v6` (2026-11-28): v5 plus the security hardening below.
Previous: `v5` (Streambed 9.1.0, 2026-11-17), `v4` (2025-11-21).

## What v5 contains

- `custom/plotlyjs-bundle.js`: the Streambed plotly.js bundle (plotly.js 2.29.1 with the
  Figlinq transforms: `summary`, `fit`, `moving-average`/`average`, `populate-slider`,
  breakpoints). Built from Streambed (see below), copied to
  `/var/www/image-exporter/build/plotly-bundle.js`. Without it, exports of a plot with a
  `summary` transform draw the raw rows (streambed#811).
- Open Sans 3.000 (SIL Open Font License 1.1, `custom/fonts/OpenSans/OFL.txt`), the same TTF
  files Streambed serves to the plot editor (`shelly/webapp/static/webapp/fonts/OpenSans`),
  installed in `/usr/share/fonts/truetype/open-sans` and checked against
  `custom/fonts/OpenSans/SHA256SUMS` at build time. Plot text is laid out in Open Sans, as in
  the editor (streambed#923). Liberation and DejaVu stay installed as fallbacks; Streambed's
  `PLOTLY_IMAGESERVER_FONT_FAMILIES` must list the families installed here.

## Security hardening (published as `v6`, 2026-11-28)

Security review D (2026-11-28, findings D2 and D7; issue #3). Plot rendering is unchanged.

- **Routes.** Only `/` (Streambed's `PLOTLY_IMAGESERVER_PLOT_ENDPOINT`), `/thumbnail` and
  `/ping`. `/dashboard`, `/dashboard-preview`, `/dash-preview` and `/dashboard-thumbnail` are
  removed: they loaded a caller-given URL or wrote caller-given text into a page with Node.
- **No Node in pages.** Every window: `nodeIntegration: false`, `contextIsolation: true`,
  `sandbox: true`, `enableRemoteModule: false`, `webSecurity: true`
  (`src/util/secure-web-preferences.js`). The component page loads a plain browser script
  (`src/component/plotly-graph/page.js`) and talks to the main process only through
  `src/util/preload.js` (`register`, `error`). PDF printing moved to the main process
  (`src/util/print-to-pdf.js`), in a helper window without preload.
- **Lockdown** (`src/util/lockdown.js`): pages may load only `data:` and `blob:` URLs, the
  generated index pages, the page scripts and the assets given on the command line (plotly.js
  bundle, MathJax directory, topojson file). Everything else (other files, any network address)
  is refused and logged as `blocked request`. A main frame may load only the generated index
  pages (and the PDF helper its `data:text/html` page); frames inside a page are refused, so a
  script-started navigation cannot open another file. New windows, webviews, the remote module
  and permission requests are refused. A layout image with an `http(s)://` or `file://` source
  is left out of the export (v5 did draw local image files, e.g. `file:///…/x.png`, into
  exports); `data:` image sources still work.
- **Limits** (400 above them): width and height at most 65535, scale at most 10, output at most
  65535 px on a side; PNG, JPEG and WebP at most 16384^2 px in area (Chromium's canvas limit;
  larger exports failed or came back broken before). SVG, PDF, EPS and EMF have no area limit.
  Request body at most 256 MiB (413; `--max-body-size`, `ORCA_MAX_BODY_SIZE`; was 1 GB). The
  renderer must answer within 45 s (524; `--render-timeout`, `ORCA_RENDER_TIMEOUT`).
- **Crashes.** When a page's renderer process dies, the server exits; the entrypoint then ends
  the container, so its restart policy starts a fresh one at once (with monit, monit restarts it).
- **Mounted fonts.** A font folder the `node` user cannot read is skipped with a warning
  (`fc-cache failed for …`); the server still starts.
- **Unprivileged user.** The image runs as `node` (uid 1000). Everything written at run time
  goes to `$ORCA_RUNTIME_DIR` (`/tmp/orca`): index pages, conversion files, X server, Electron
  profile, font cache, Inkscape preferences, monit state. The root file system can be read-only;
  `/tmp` may be a `noexec` tmpfs.
- **Chromium sandbox stays off** (`--no-sandbox`): it needs user namespaces (refused by Docker's
  default seccomp profile) or a setuid-root helper (refused under `no-new-privileges` and
  `cap_drop: ALL`).
- **Geo maps.** `plotly-geo-assets.js` is pinned to plotly.js v2.29.1 (the bundle's version) by
  hash. v5 downloaded it from `master` (v4.3.0), which defines `moduleName` instead of
  `PlotlyGeoAssets`; plotly.js then fetched the maps from cdn.plot.ly, so geo exports failed
  without internet access (525).

### Recommended Compose settings (Streambed `deploy/compose/compose.yml`, service `imageserver`)

```yaml
    read_only: true
    tmpfs:
      - /tmp:size=512m
    cap_drop:
      - ALL
    security_opt:
      - no-new-privileges:true
    pids_limit: 512
    mem_limit: 2g
```

Keep `init: true` and the health check: it writes to `/tmp` and `/dev/shm` and stops PID 1 as
the same user. Tested with these settings (and `/tmp` mounted `noexec`): renders identical to
the default settings, the health check passes and restarts the server when `/ping` hangs. Font
directories mounted into `/usr/share/fonts/user` must be readable by uid 1000 (on rootless
Podman: world-readable).

## Updating the plotly.js bundle

All js must run in the orca Electron (6.1, Chromium 76): the bundle is transpiled to ES5 by
plotly.js's webpack config. From a Streambed checkout of the release branch or tag (Node 20,
`yarn install --frozen-lockfile` done; the entry path must be absolute, or webpack takes it for
a module name):

```
node shelly/plotlyjs/bin/bundle.js "$PWD/shelly/plotlyjs/static/plotlyjs/src/plotly.js" \
    /tmp/plotlyjs-bundle-unmin.js /tmp/plotlyjs-bundle.js
cp /tmp/plotlyjs-bundle.js <image-exporter>/custom/plotlyjs-bundle.js
```

Record in `custom/plotlyjs-bundle.SOURCE`: the Streambed release branch (or tag) and commit,
the sha256 of Streambed's `yarn.lock` (the webpack output is reproducible only with the same
`node_modules`), the Node, plotly.js and webpack versions, and the bundle's sha256. Cite the
release branch or tag, not a feature branch. v5: integration-9.1.1 at `6dcf29b5c`.

## Build and check

```
docker build -f deployment/Dockerfile -t figlinq/image-exporter:v5 .
docker run --rm --network none --entrypoint sh figlinq/image-exporter:v5 -c "fc-list : family | sort -u"
```

Publishing the image and moving the tag in Streambed (`deploy/compose/compose.yml`,
`docker-compose/dev/docker-compose.yml`, `deploy/testing/manager.py`) are release steps that
need the owner's go.

## Pinning by digest

`v5` is a tag, and a tag can be pushed again. The published image is built from the merged
`main` commit of this repository (never from a pull request branch), from a clean checkout of
that commit. After the push, record the digest the registry returned and pin installations to
it:

```
docker push figlinq/image-exporter:v5
docker inspect --format '{{index .RepoDigests 0}}' figlinq/image-exporter:v5
# -> figlinq/image-exporter@sha256:<digest>
```

- Write the digest under "Published digests" below, next to the `main` commit it was built
  from and the date: `v5`: `sha256:<digest>`, built from `main` at `<commit>`, `<date>`.
- In Streambed, reference the image as `figlinq/image-exporter:v5@sha256:<digest>` (Compose and
  Podman pull the digest and ignore the tag, which stays for readers). An instance can check
  what it runs with `docker image inspect --format '{{.RepoDigests}}' figlinq/image-exporter:v5`.
- Never push a different build under an existing tag: make a new tag (`v5.1`, `v6`).

### Published digests

- `v5`: `sha256:1f29b448846bd8f92d21666dca62fcf141c38076062699d8a247f48a48e2441f` (index),
  built from `main` at `2d3c49dd5`, published 2026-11-17 by the owner. linux/amd64 manifest:
  `sha256:41285866486cd32c408140ae529c117f22d37f2aa3b519dd4ea55c63ed2e215d`. Streambed pins the
  index digest: `figlinq/image-exporter:v5@sha256:1f29b448846bd8f92d21666dca62fcf141c38076062699d8a247f48a48e2441f`.
- `v6`: `sha256:71c26856843865d017af2e4fc69158c0a2eab9b59907b4091fb334d5098ebbbd` (index),
  built from `main` at `0bf6a4c`, published 2026-11-28 by the dev lead on the owner's go.
  linux/amd64 manifest:
  `sha256:c7a7a3e0d4eca8ed418e388cd536ca4c15f35dafc202c6c1fc96e18869484703`. Streambed pins the
  index digest: `figlinq/image-exporter:v6@sha256:71c26856843865d017af2e4fc69158c0a2eab9b59907b4091fb334d5098ebbbd`.

## Development notes

Note: three runtimes. `bin/orca.js` (the launcher) and `npm install` run on the image's Node
8.17 (`NODE_VERSION` in `deployment/Dockerfile`), so that code must stay Node 8 compatible. The
Electron app it starts (`src/app`, `src/util`, the components' `parse` and `convert`) runs in
Electron 6.1 (Node 12); the unit tests run these modules on Node 8 as well. Code in the rendered
page (the plotly.js bundle, `src/component/*/page.js`) runs in Chromium 76 without Node and is
shipped as ES5 (see "Updating the plotly.js bundle"). Unit tests, offline, in the image:
`ORCA_TEST_PLOTLYJS=/var/www/image-exporter/build/plotly-bundle.js xvfb-run -a node test/pretest.js`,
then `xvfb-run -a npx tap test/unit/*_test.js` (the three `getBody` URL tests need internet).

TODO:

1. Copy all files for creating annotations from streambed.
2. figure passed to addSignificanceAnnotation must have actual data (for rendering) AND \_src (for referencing columns).
   to start server on port 9096 with debug output:

```
xvfb-run --auto-servernum --server-args="-screen 0 1024x768x24" node bin/orca.js serve --port 9096 --debug
```

Then navigate to `http://localhost:9096/plotly-graph` to access the component.

curl -X POST http://localhost:9096/annotate -H "Content-Type: application/json" -d '{
"figure": {
"data": [{
"type": "bar",
"x": ["A", "B"],
"y": [10, 15]
}],
"layout": {}
},
"analysisResults": {
"result": {
"p_value": 0.03,
"significance": {
"significant": true,
"stars": "\*\*"
}
}
}
}'
