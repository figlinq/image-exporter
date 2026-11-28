const fs = require('fs')
const path = require('path')
const uuid = require('uuid/v4')
const isNonEmptyString = require('./is-non-empty-string')
const os = require('os')

const lockdown = require('./lockdown')

const PATH_TO_BUILD = path.join(os.tmpdir(), 'orca-build')
try {
  fs.mkdirSync(PATH_TO_BUILD, 0o700)
} catch (e) {}

// file:// URL of an absolute path (url.pathToFileURL needs Node 10.12; the
// unit tests run on the image's Node 8)
function fileUrl (p) {
  return 'file://' + path.resolve(p).split(path.sep).map(encodeURIComponent).join('/')
}

/** Create HTML index file
 *
 * @param {object} comp : (full) component object
 *  - name
 *  - path
 *  - options
 *  - _method.inject
 * @param {object} opts : app options
 *  - debug
 * @param {function} cb callback
 *  - err
 *  - index {object}
 *    - path {string}
 *    - destroy {function}
 */
function createIndex (comp, opts, cb) {
  const debug = (opts || {}).debug
  const uid = uuid()
  const pathToIndex = path.join(PATH_TO_BUILD, `index-${uid}.html`)

  const inject = () => {
    const parts = comp._module.inject(comp.options)

    if (isNonEmptyString(parts)) {
      return parts
    } else if (Array.isArray(parts)) {
      return parts.join('\n      ')
    } else {
      return ''
    }
  }

  // The page has no Node (src/util/secure-web-preferences.js): it loads the
  // component's page script and registers it with the preload bridge
  // (src/util/preload.js).
  const page = comp._module.page
  lockdown.allowFile(page.path)
  lockdown.allowPage(pathToIndex)

  const html = `<!DOCTYPE html>
  <html>
    <head>
      <meta charset="UTF-8">
      <title>plotly image exporter - component ${comp.name} (${uid})</title>
      ${inject()}
    </head>
    <body>
      <script src="${fileUrl(page.path)}"></script>
      <script>
        (function () {
          var bridge = window.orcaBridge
          window.onerror = function (err) { bridge.error(err) }
          var render = window[${JSON.stringify(page.render)}]
          bridge.register(${JSON.stringify(comp.name)}, function (info, opts, sendToMain) {
            render(info, opts, sendToMain)
          }, function (sendToMain) {
            sendToMain()
          })
        })()
      </script>
    </body>
  </html>`

  fs.writeFile(pathToIndex, html, (err) => {
    if (err) throw err

    if (debug) {
      console.log(`created ${path.basename(pathToIndex)} for ${comp.name} component`)
    }

    const index = {
      path: pathToIndex,
      destroy: () => fs.unlinkSync(pathToIndex)
    }

    cb(index)
  })
}

module.exports = createIndex
