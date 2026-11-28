const path = require('path')
const { URL } = require('url')

/** Main-process lockdown of every page the exporter opens.
 *
 * Figures come from users. plotly.js draws them in our pages; whatever the
 * figure asks for (layout image sources, map styles, links) must not reach
 * the file system or the network. Only these requests are let through:
 *  - data: and blob: URLs (plotly.js builds its images from these);
 *  - file:// URLs of the exporter's own files: the generated index pages, the
 *    exporter's source tree (component page scripts) and the assets given on
 *    the command line (plotly.js bundle, MathJax directory, topojson file);
 *  - other URLs given on the command line (an operator's plotly.js URL).
 * A main frame may load only the generated index pages and the PDF helper's
 * data:text/html page; frames inside a page are refused. Navigation, new
 * windows, webviews and permission requests are refused.
 */

const allowedDirs = []
const allowedFiles = new Set()
const allowedUrls = new Set()
const allowedPages = new Set()

const ALWAYS_ALLOWED_PROTOCOLS = ['data:', 'blob:', 'about:']
const DEBUG_ALLOWED_PROTOCOLS = ['devtools:', 'chrome-devtools:', 'chrome-extension:']

function normalizeDir (dir) {
  const d = path.resolve(dir)
  return d.endsWith(path.sep) ? d : d + path.sep
}

function allowDir (dir) {
  const d = normalizeDir(dir)
  if (allowedDirs.indexOf(d) === -1) allowedDirs.push(d)
}

function allowFile (file) {
  allowedFiles.add(path.resolve(file))
}

// a generated index page: the only file a main frame may load
function allowPage (file) {
  allowedPages.add(path.resolve(file))
  allowFile(file)
}

function allowUrl (url) {
  allowedUrls.add(url)
}

function isFileAllowed (filePath) {
  const p = path.resolve(filePath)
  if (allowedFiles.has(p)) return true
  return allowedDirs.some((d) => p.startsWith(d))
}

function filePath (u) {
  // file://host/... is a network share on some systems
  if (u.host && u.host !== 'localhost') return null
  let p
  try {
    p = decodeURIComponent(u.pathname)
  } catch (e) {
    return null
  }
  if (p.indexOf('\0') !== -1) return null
  return path.resolve(p)
}

/** Whether a request from a page may go through.
 *
 * @param {string} url
 * @param {object} opts
 *  - debug {boolean}
 * @param {string} resourceType : from webRequest (mainFrame, subFrame, script, ...)
 * @return {boolean}
 */
function isRequestAllowed (url, opts = {}, resourceType) {
  let u
  try {
    u = new URL(url)
  } catch (e) {
    return false
  }

  if (opts.debug && DEBUG_ALLOWED_PROTOCOLS.indexOf(u.protocol) !== -1) return true

  // frames: no frames inside pages; a main frame only for our own pages
  if (resourceType === 'subFrame') return false
  if (resourceType === 'mainFrame') {
    if (u.protocol === 'data:') return /^data:text\/html,/.test(url)
    if (u.protocol !== 'file:') return false
    const p = filePath(u)
    return p !== null && allowedPages.has(p)
  }

  if (ALWAYS_ALLOWED_PROTOCOLS.indexOf(u.protocol) !== -1) return true

  if (u.protocol === 'file:') {
    const p = filePath(u)
    return p !== null && isFileAllowed(p)
  }

  // exact operator-given URLs (query string and fragment ignored)
  return allowedUrls.has(u.origin + u.pathname)
}

/** Install the request filter and the navigation and permission guards.
 *  Call once, when the app is ready.
 *
 * @param {electron app} app
 * @param {electron session} session : the default session
 * @param {object} opts
 *  - debug {boolean}
 *  - onBlocked {function} : called with the blocked URL
 */
function install (app, session, opts = {}) {
  session.webRequest.onBeforeRequest((details, callback) => {
    const ok = isRequestAllowed(details.url, opts, details.resourceType)
    if (!ok && typeof opts.onBlocked === 'function') {
      opts.onBlocked(details.url)
    }
    callback({ cancel: !ok })
  })

  session.setPermissionRequestHandler((webContents, permission, callback) => {
    callback(false)
  })

  if (typeof session.setPermissionCheckHandler === 'function') {
    session.setPermissionCheckHandler(() => false)
  }
}

/** Refuse navigation, new windows and webviews in every web contents.
 *  Call before the first window is created.
 *
 * @param {electron app} app
 */
function guardWebContents (app) {
  app.on('web-contents-created', (event, contents) => {
    contents.on('will-navigate', (e) => e.preventDefault())
    contents.on('will-redirect', (e) => e.preventDefault())
    contents.on('new-window', (e) => e.preventDefault())
    contents.on('will-attach-webview', (e) => e.preventDefault())
  })

  // the remote module is disabled in every window (enableRemoteModule: false);
  // refuse its calls here as well
  const refuse = (e) => e.preventDefault()
  app.on('remote-require', refuse)
  app.on('remote-get-builtin', refuse)
  app.on('remote-get-global', refuse)
  app.on('remote-get-current-window', refuse)
  app.on('remote-get-current-web-contents', refuse)
  app.on('remote-get-guest-web-contents', refuse)
}

module.exports = {
  allowDir: allowDir,
  allowFile: allowFile,
  allowPage: allowPage,
  allowUrl: allowUrl,
  isRequestAllowed: isRequestAllowed,
  install: install,
  guardWebContents: guardWebContents
}
