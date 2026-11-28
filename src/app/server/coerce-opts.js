const coerceComponent = require('../../util/coerce-component')
const isPositiveNumeric = require('../../util/is-positive-numeric')
const secureWebPreferences = require('../../util/secure-web-preferences')
const cst = require('./constants')

/** Coerce server options
 *
 * @param {object} _opts : (user) server options container
 * @return {object} coerce options including:
 *  - _browserWindowOpts {object}
 *  - _componentLookup {object}
 */
function coerceOpts (_opts = {}) {
  const opts = {}

  if (isPositiveNumeric(_opts.port)) {
    opts.port = Number(_opts.port)
  } else {
    throw new Error('invalid port number')
  }

  opts.maxNumberOfWindows = isPositiveNumeric(_opts.maxNumberOfWindows)
    ? Number(_opts.maxNumberOfWindows)
    : cst.dflt.maxNumberOfWindows

  opts.debug = !!_opts.debug
  opts.cors = !!_opts.cors
  opts._browserWindowOpts = {
    show: !!opts.debug,
    // no Node in the page; the preload bridge talks to the main process
    webPreferences: secureWebPreferences({ preload: true, debug: opts.debug })
  }

  const _components = Array.isArray(_opts.component) ? _opts.component : [_opts.component]
  const componentLookup = {}
  opts.component = []

  _components.forEach((_comp) => {
    const comp = coerceComponent(_comp, opts.debug)

    if (comp) {
      if (componentLookup[comp.route]) {
        throw new Error('trying to register multiple components on same route')
      }

      componentLookup[comp.route] = comp
      opts.component.push(comp)
    }
  })

  if (opts.component.length === 0) {
    throw new Error('no valid component registered')
  }

  opts._componentLookup = componentLookup

  opts.requestTimeout = isPositiveNumeric(_opts.requestTimeout)
    ? Number(_opts.requestTimeout) * 1000
    : cst.dflt.requestTimeout * 1000

  // the renderer must answer within this time, or the request fails with 524
  opts.renderTimeout = isPositiveNumeric(_opts.renderTimeout)
    ? Number(_opts.renderTimeout) * 1000
    : Math.min(cst.dflt.renderTimeout * 1000, opts.requestTimeout)

  opts.maxBodySize = isPositiveNumeric(_opts.maxBodySize)
    ? Number(_opts.maxBodySize)
    : cst.dflt.maxBodySize

  return opts
}

module.exports = coerceOpts
