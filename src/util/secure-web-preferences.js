const path = require('path')

const PATH_TO_PRELOAD = path.join(__dirname, 'preload.js')

/** webPreferences of every window the exporter opens.
 *
 * Pages never get Node: the component page talks to the main process only
 * through the preload bridge (src/util/preload.js), which runs in its own
 * isolated JavaScript world. The helper window that prints PDFs gets no
 * preload at all.
 *
 * @param {object} opts
 *  - preload {boolean} : attach the component bridge
 * @return {object} webPreferences
 */
function secureWebPreferences (opts = {}) {
  const prefs = {
    nodeIntegration: false,
    nodeIntegrationInWorker: false,
    nodeIntegrationInSubFrames: false,
    contextIsolation: true,
    sandbox: true,
    enableRemoteModule: false,
    webSecurity: true,
    allowRunningInsecureContent: false,
    webviewTag: false,
    navigateOnDragDrop: false,
    // devtools only under --debug
    devTools: !!opts.debug
  }

  if (opts.preload) {
    prefs.preload = PATH_TO_PRELOAD
  }

  return prefs
}

module.exports = secureWebPreferences
module.exports.PATH_TO_PRELOAD = PATH_TO_PRELOAD
