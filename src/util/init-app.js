const lockdown = require('./lockdown')

/** Small (common) wrapper for electron app that:
 *  - adds command line flag to make WebGL work in headless envs
 *  - registers renderer-error ipc listener
 *  - handle gpu process crashed events
 *  - locks pages down (src/util/lockdown.js): no navigation, new windows,
 *    remote module or permissions; requests only to the exporter's own files
 *
 * @param {electron app} app
 * @param {ipcMain} ipcMain
 * @param {object} opts
 *  - debug {boolean}
 */
function initApp (app, ipcMain, opts = {}) {
  app.commandLine.appendSwitch('ignore-gpu-blacklist')

  lockdown.guardWebContents(app)

  app.once('ready', () => {
    const { session } = require('electron')
    lockdown.install(app, session.defaultSession, {
      debug: !!opts.debug,
      onBlocked: (url) => {
        app.emit('renderer-error', {
          code: 403,
          msg: 'blocked request',
          error: String(url).slice(0, 200)
        })
      }
    })
  })

  ipcMain.on('renderer-error', (event, info) => {
    app.emit('renderer-error', {
      code: 501,
      msg: 'renderer error',
      error: String(info).slice(0, 1000)
    })
  })

  app.on('gpu-process-crashed', (event, info) => {
    app.emit('renderer-error', {
      code: 501,
      msg: 'gpu process crashed',
      error: info
    })
  })
}

module.exports = initApp
