const http = require('http')
const textBody = require('body')
const uuid = require('uuid/v4')

const createTimer = require('../../util/create-timer')
const cst = require('./constants')
const Ping = require('./ping')

const STATUS_MSG = cst.statusMsg

/** Create server!
 *
 * @param {electron app} app
 * @param {ipcMain} ipcMain
 * @param {object} opts : app options
 *  - port
 *  - _componentLookup
 *    - _win
 *  - requestTimeout
 *  - renderTimeout
 *  - maxBodySize
 */
function createServer (app, BrowserWindow, ipcMain, opts) {
  let pending = 0

  const server = http.createServer((req, res) => {
    const timer = createTimer()
    const id = uuid()
    const route = req.url

    // initialize 'full' info object
    //   which accumulates parse, render, convert results
    //   and is emitted on 'export-error' and 'after-export'
    const fullInfo = {
      port: opts.port,
      method: req.method,
      id: id
    }

    const simpleReply = (code, msg) => {
      if (res.headersSent || res.finished) return
      res.writeHead(code, { 'Content-Type': 'text/plain' })
      return res.end(msg || STATUS_MSG[code])
    }

    // every exit of a request: stop waiting for the renderer
    let renderTimer = null
    let counted = false
    let onRender = null
    const release = () => {
      clearTimeout(renderTimer)
      if (onRender) ipcMain.removeListener(id, onRender)
      if (counted) {
        counted = false
        fullInfo.pending = --pending
      }
    }

    const errorReply = (code) => {
      release()
      fullInfo.msg = fullInfo.msg || STATUS_MSG[code] || ''

      app.emit('export-error', Object.assign(
        { code: code },
        fullInfo
      ))

      return simpleReply(code, fullInfo.msg)
    }

    // Set CORS headers
    if (opts.cors) {
      res.setHeader('Access-Control-Allow-Origin', '*')
      res.setHeader('Access-Control-Allow-Methods', 'OPTIONS, GET, POST')
      res.setHeader('Access-Control-Allow-Headers', '*')
      if (req.method === 'OPTIONS') {
        return simpleReply(200)
      }
    }

    req.once('error', () => { release(); simpleReply(401) })
    req.once('close', () => { release(); simpleReply(499) })

    req.socket.removeAllListeners('timeout')
    req.socket.on('timeout', () => { release(); simpleReply(522) })
    req.socket.setTimeout(opts.requestTimeout)

    if (route === '/ping') {
      Ping(ipcMain, opts.component)
        .then(() => simpleReply(200))
        .catch((err) => {
          fullInfo.msg = JSON.stringify(err, ['message', 'arguments', 'type', 'name'])
          errorReply(500)
        })

      return
    }

    const comp = Object.prototype.hasOwnProperty.call(opts._componentLookup, route)
      ? opts._componentLookup[route]
      : null

    if (!comp) {
      return errorReply(404)
    }

    if (!comp._win) {
      return errorReply(504)
    }

    if (BrowserWindow.getAllWindows().length > opts.maxNumberOfWindows) {
      return errorReply(402)
    }

    const compOpts = comp.options

    // setup parse callback
    const sendToRenderer = (errorCode, parseInfo) => {
      Object.assign(fullInfo, parseInfo)

      if (errorCode) {
        return errorReply(errorCode)
      }

      // the renderer must answer in time; a late answer is dropped
      renderTimer = setTimeout(() => {
        fullInfo.msg = STATUS_MSG[524]
        errorReply(524)
      }, opts.renderTimeout)

      comp._win.webContents.send(comp.name, id, fullInfo, compOpts)
    }

    // setup convert callback
    const reply = (errorCode, convertInfo) => {
      Object.assign(fullInfo, convertInfo)

      release()
      fullInfo.processingTime = timer.end()

      if (errorCode) {
        return errorReply(errorCode)
      }

      const cb = () => {
        app.emit('after-export', fullInfo)
      }

      res.writeHead(200, fullInfo.head)

      if (res.write(fullInfo.body)) {
        res.end(cb)
      } else {
        res.once('drain', () => res.end(cb))
      }
    }

    // setup convert on render message -> end response
    onRender = (event, errorCode, renderInfo) => {
      // only the page of this route answers this request
      if (!event.sender || event.sender.id !== comp._win.webContents.id) return
      ipcMain.removeListener(id, onRender)
      clearTimeout(renderTimer)

      Object.assign(fullInfo, renderInfo)

      if (errorCode) {
        return errorReply(errorCode)
      }

      comp._module.convert(fullInfo, compOpts, reply)
    }
    ipcMain.on(id, onRender)

    // parse -> send to renderer GO!
    textBody(req, { limit: opts.maxBodySize }, (err, _body) => {
      let body

      if (err) {
        return errorReply(err.type === 'entity.too.large' || err.statusCode === 413 ? 413 : 422)
      }

      try {
        body = JSON.parse(_body)
      } catch (e) {
        return errorReply(422)
      }

      if (body === null || typeof body !== 'object' || Array.isArray(body)) {
        return errorReply(422)
      }

      pending++
      counted = true
      try {
        comp._module.parse(body, req, compOpts, sendToRenderer)
      } catch (e) {
        fullInfo.msg = 'invalid or malformed request syntax'
        errorReply(400)
      }
    })
  })

  return server
}

module.exports = createServer
