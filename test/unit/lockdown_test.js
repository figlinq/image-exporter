const tap = require('tap')
const EventEmitter = require('events')
const path = require('path')
const lockdown = require('../../src/util/lockdown')

const allow = lockdown.isRequestAllowed

tap.test('isRequestAllowed:', t => {
  lockdown.allowFile('/var/www/image-exporter/build/plotly-bundle.js')
  lockdown.allowDir('/mathjax')
  lockdown.allowUrl('https://cdn.plot.ly/plotly-latest.min.js')

  t.test('allows data and blob URLs', t => {
    t.ok(allow('data:image/png;base64,AAAA'))
    t.ok(allow('data:text/html,%3Cp%3E'))
    t.ok(allow('blob:file:///2c9e4f1e-6b1d-4c56-9d1f-31b0f3f0a0a0'))
    t.ok(allow('about:blank'))
    t.end()
  })

  t.test('allows the registered files and directories', t => {
    t.ok(allow('file:///var/www/image-exporter/build/plotly-bundle.js'))
    t.ok(allow('file:///mathjax/MathJax.js?config=TeX-AMS-MML_SVG'))
    t.ok(allow('file:///mathjax/jax/output/SVG/fonts/TeX/fontdata.js'))
    t.ok(allow('https://cdn.plot.ly/plotly-latest.min.js'))
    t.end()
  })

  t.test('refuses other files', t => {
    t.notOk(allow('file:///etc/passwd'))
    t.notOk(allow('file:///var/www/image-exporter/package.json'))
    t.notOk(allow('file:///mathjax/../etc/passwd'))
    t.notOk(allow('file:///mathjax%2F..%2Fetc%2Fpasswd'))
    t.notOk(allow('file:///mathjaxx/evil.js'))
    t.notOk(allow('file://server/share/mathjax/MathJax.js'))
    t.notOk(allow('file:///proc/self/environ'))
    t.end()
  })

  t.test('refuses the network', t => {
    t.notOk(allow('http://127.0.0.1:9091/'))
    t.notOk(allow('https://example.com/image.png'))
    t.notOk(allow('https://cdn.plot.ly/plotly-1.0.0.min.js'))
    t.notOk(allow('ws://localhost:8000'))
    t.notOk(allow('ftp://example.com/x'))
    t.notOk(allow('chrome://gpu'))
    t.notOk(allow('not a url'))
    t.end()
  })

  t.test('main frames load only the index pages and the PDF helper page', t => {
    lockdown.allowPage('/tmp/orca-build/index-test.html')
    t.ok(allow('file:///tmp/orca-build/index-test.html', {}, 'mainFrame'))
    t.ok(allow('data:text/html,%3Cbody%3E', {}, 'mainFrame'))
    t.notOk(allow('file:///var/www/image-exporter/build/plotly-bundle.js', {}, 'mainFrame'), 'an allowed asset is no page')
    t.notOk(allow('file:///mathjax/MathJax.js', {}, 'mainFrame'))
    t.notOk(allow('file:///etc/passwd', {}, 'mainFrame'))
    t.notOk(allow('data:image/svg+xml,%3Csvg%3E', {}, 'mainFrame'))
    t.notOk(allow('blob:file:///2c9e4f1e-6b1d-4c56-9d1f-31b0f3f0a0a0', {}, 'mainFrame'))
    t.ok(allow('file:///tmp/orca-build/index-test.html', {}, 'script'), 'still a file for subresources')
    t.end()
  })

  t.test('refuses frames inside pages', t => {
    t.notOk(allow('file:///tmp/orca-build/index-test.html', {}, 'subFrame'))
    t.notOk(allow('data:text/html,x', {}, 'subFrame'))
    t.notOk(allow('about:blank', {}, 'subFrame'))
    t.end()
  })

  t.test('allows devtools only in debug mode', t => {
    t.notOk(allow('devtools://devtools/bundled/inspector.html'))
    t.ok(allow('devtools://devtools/bundled/inspector.html', { debug: true }))
    t.end()
  })

  t.end()
})

tap.test('install:', t => {
  let filter, permission, check
  const session = {
    webRequest: { onBeforeRequest: (fn) => { filter = fn } },
    setPermissionRequestHandler: (fn) => { permission = fn },
    setPermissionCheckHandler: (fn) => { check = fn }
  }
  const blocked = []
  lockdown.install(new EventEmitter(), session, { onBlocked: (u) => blocked.push(u) })

  filter({ url: 'file:///etc/passwd' }, (res) => t.same(res, { cancel: true }))
  filter({ url: 'data:text/html,x', resourceType: 'subFrame' }, (res) => t.same(res, { cancel: true }))
  filter({ url: 'data:image/png;base64,AA' }, (res) => t.same(res, { cancel: false }))
  t.same(blocked, ['file:///etc/passwd', 'data:text/html,x'])
  permission(null, 'media', (ok) => t.equal(ok, false))
  t.equal(check(), false)
  t.end()
})

tap.test('guardWebContents:', t => {
  const app = new EventEmitter()
  lockdown.guardWebContents(app)
  const contents = new EventEmitter()
  app.emit('web-contents-created', {}, contents)

  ;['will-navigate', 'will-redirect', 'new-window', 'will-attach-webview'].forEach((name) => {
    let prevented = false
    contents.emit(name, { preventDefault: () => { prevented = true } })
    t.ok(prevented, name + ' prevented')
  })

  ;['remote-require', 'remote-get-global', 'remote-get-builtin'].forEach((name) => {
    let prevented = false
    app.emit(name, { preventDefault: () => { prevented = true } })
    t.ok(prevented, name + ' prevented')
  })

  t.ok(path.isAbsolute(require('../../src/util/secure-web-preferences').PATH_TO_PRELOAD))
  t.end()
})

tap.test('secure web preferences:', t => {
  const prefs = require('../../src/util/secure-web-preferences')
  const p = prefs({ preload: true })
  t.equal(p.nodeIntegration, false)
  t.equal(p.contextIsolation, true)
  t.equal(p.sandbox, true)
  t.equal(p.enableRemoteModule, false)
  t.equal(p.webSecurity, true)
  t.equal(p.devTools, false)
  t.type(p.preload, 'string')
  t.equal(prefs().preload, undefined, 'helper windows get no preload')
  t.end()
})
