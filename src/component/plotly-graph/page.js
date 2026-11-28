/* global Plotly:false */

/* plotly-graph page script: runs in the component page (main world, no Node).
 *
 * Draws the figure with the page's plotly.js and returns the image data. For
 * PDF and EPS it returns the SVG data URL and the figure's paper colour: the
 * main process prints the PDF (src/util/print-to-pdf.js).
 *
 * Shared with plotly-thumbnail (same renderer). Exposes
 * window.PlotlyGraphRender(info, opts, sendToMain).
 */
(function () {
  var PLOT_GL_PIXEL_RATIO = 2.5
  var STATUS_MSG = {
    525: 'plotly.js error',
    526: 'plotly.js version 1.11.0 or up required',
    527: 'plotly.js version 1.53.0 or up required for exporting to `json`'
  }

  function versionAtLeast (version, min) {
    var a = String(version).split('-')[0].split('.').map(Number)
    var b = min.split('.').map(Number)
    for (var i = 0; i < 3; i++) {
      var x = a[i] || 0
      var y = b[i] || 0
      if (x !== y) return x > y
    }
    return true
  }

  function render (info, opts, sendToMain) {
    opts = opts || {}
    var figure = info.figure
    var format = info.format
    var encoded = info.encoded

    var config = {
      mapboxAccessToken: opts.mapboxAccessToken || null,
      plotGlPixelRatio: opts.plotGlPixelRatio || PLOT_GL_PIXEL_RATIO
    }

    var result = {}
    var errorCode = null

    var done = function () {
      if (errorCode) {
        result.msg = STATUS_MSG[errorCode]
      }
      sendToMain(errorCode, result)
    }

    var PRINT_TO_PDF = (format === 'pdf' || format === 'eps')
    var PRINT_TO_EMF = (format === 'emf')

    var imgOptsFormat
    if (PRINT_TO_PDF || PRINT_TO_EMF) {
      imgOptsFormat = 'svg'
    } else if (format === 'json') {
      imgOptsFormat = 'full-json'
    } else {
      imgOptsFormat = format
    }

    // stash `paper_bgcolor` here in order to set the pdf window bg color
    var bgColor
    var pdfBackground = function (gd, _bgColor) {
      if (!bgColor) bgColor = _bgColor
      gd._fullLayout.paper_bgcolor = 'rgba(0,0,0,0)'
    }

    var imgOpts = {
      format: imgOptsFormat,
      width: info.width,
      height: info.height,
      scale: info.scale,
      // return image data w/o the leading 'data:image' spec
      imageDataOnly: PRINT_TO_EMF || (!PRINT_TO_PDF && !encoded),
      // blend (emf|jpeg) background color as (emf|jpeg) does not support transparency
      setBackground: (format === 'jpeg' || format === 'emf') ? 'opaque'
        : PRINT_TO_PDF ? pdfBackground
          : ''
    }

    if (imgOpts.format === 'full-json' && !versionAtLeast(Plotly.version, '1.53.0')) {
      errorCode = 527
      result.error = 'plotly.js version: ' + Plotly.version
      return done()
    }

    if (!versionAtLeast(Plotly.version, '1.30.0')) {
      errorCode = 526
      result.error = 'plotly.js version: ' + Plotly.version
      return done()
    }

    var gd = document.createElement('div')

    Plotly
      .newPlot(gd, figure.data, figure.layout, config)
      .then(function () { return Plotly.toImage(gd, imgOpts) })
      .then(function (imgData) {
        Plotly.purge(gd)

        if (PRINT_TO_PDF) {
          // printed by the main process
          result.bgColor = bgColor
        }
        result.imgData = imgData
        return done()
      })
      .catch(function (err) {
        errorCode = 525
        result.error = JSON.stringify(err, ['message', 'arguments', 'type', 'name'])
        return done()
      })
  }

  window.PlotlyGraphRender = render
})()
