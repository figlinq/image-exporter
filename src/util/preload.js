/* Preload of the component pages.
 *
 * Runs in an isolated world of a sandboxed renderer (contextIsolation,
 * sandbox): the page itself (plotly.js and the figure it draws) has no Node
 * and no Electron API. This bridge gives the page exactly three calls:
 *  - register(name, render, ping): once per page; afterwards the main
 *    process' requests on channels `name` and `name-ping` reach `render`
 *    and `ping`, and their callbacks answer on the request's own channel;
 *  - error(msg): reports a page error to the main process.
 */
const { contextBridge, ipcRenderer } = require('electron')

let registered = false

function isChannelId (id) {
  return typeof id === 'string' && /^[0-9a-f-]{36}$/.test(id)
}

function register (name, render, ping) {
  if (registered) throw new Error('component already registered')
  if (typeof name !== 'string' || !/^[a-z-]+$/.test(name)) throw new Error('invalid component name')
  if (typeof render !== 'function' || typeof ping !== 'function') throw new Error('invalid component')
  registered = true

  ipcRenderer.on(name, (event, id, info, opts) => {
    if (!isChannelId(id)) return
    let answered = false
    render(info, opts, (errorCode, result) => {
      if (answered) return
      answered = true
      ipcRenderer.send(id, errorCode, result)
    })
  })

  ipcRenderer.on(name + '-ping', (event, id) => {
    if (!isChannelId(id)) return
    ping(() => ipcRenderer.send(id))
  })
}

function error (msg) {
  ipcRenderer.send('renderer-error', String(msg))
}

contextBridge.exposeInMainWorld('orcaBridge', {
  register: register,
  error: error
})
