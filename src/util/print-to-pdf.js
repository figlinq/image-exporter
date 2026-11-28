const tinycolor = require('tinycolor2')
const secureWebPreferences = require('./secure-web-preferences')

const SVG_DATA_URL_PREFIX = 'data:image/svg+xml,'

// px by micrometer, from
// https://www.translatorscafe.com/unit-converter/en/length/13-110/micrometer-pixel/
const PX_BY_MICROMETER = 0.00377957517575025
// Even under `marginsType: 1` (no margins) printToPDF leaves small margins;
// this offset (found by trial and error) keeps the figure on one page.
const OFFSET = 6

/** A CSS colour from a figure's paper colour, or '' when it is not a colour.
 *
 * @param {string} color
 * @return {string}
 */
function cssColor (color) {
  if (typeof color !== 'string') return ''
  const c = tinycolor(color)
  return c.isValid() ? c.toRgbString() : ''
}

/** Print an SVG data URL to a one-page PDF (main process).
 *
 * The SVG is shown as an <img> (no scripts, no external resources) on a blank
 * page of a helper window without Node or preload.
 *
 * @param {string} imgData : 'data:image/svg+xml,...' from Plotly.toImage
 * @param {object} opts
 *  - width, height, scale {number}
 *  - bgColor {string} : the figure's paper colour
 *  - timeout {number} : ms to wait for the image to load
 *  - debug {boolean}
 * @return {Promise} resolves with the PDF buffer
 */
function printToPDF (imgData, opts) {
  const { BrowserWindow } = require('electron')

  if (typeof imgData !== 'string' || imgData.indexOf(SVG_DATA_URL_PREFIX) !== 0) {
    return Promise.reject(new Error('expected an SVG data URL'))
  }

  const wPx = opts.scale * opts.width
  const hPx = opts.scale * opts.height
  const bgColor = cssColor(opts.bgColor)

  // See other available options:
  // https://github.com/electron/electron/blob/master/docs/api/web-contents.md#contentsprinttopdfoptions-callback
  const printOpts = {
    // no margins
    marginsType: 1,
    // make bg (set to `paper_bgcolor` value) appear in export
    printBackground: true,
    // printToPDF expects page size setting in micrometer (1e-6 m)
    pageSize: {
      width: (wPx + OFFSET) / PX_BY_MICROMETER,
      height: (hPx + OFFSET) / PX_BY_MICROMETER
    }
  }

  return new Promise((resolve, reject) => {
    let win = new BrowserWindow({
      width: wPx,
      height: hPx,
      show: !!opts.debug,
      skipTaskbar: true,
      webPreferences: secureWebPreferences({ debug: opts.debug })
    })

    win.on('closed', () => {
      win = null
    })

    const close = () => {
      if (win) win.close()
    }

    const html = encodeURIComponent(`<!DOCTYPE html>
    <html>
      <head>
        <meta charset="UTF-8">
        <style>
          body {
            margin: 0;
            padding: 0;
            ${bgColor ? `background-color: ${bgColor}` : ''}
          }
        </style>
      </head>
      <body><img/></body>
    </html>`)

    // we can't set image src into html as chromium has a 2MB URL limit
    // https://craignicol.wordpress.com/2016/07/19/excellent-export-and-the-chrome-url-limit/
    win.loadURL(`data:text/html,${html}`)

    win.webContents.executeJavaScript(`new Promise((resolve, reject) => {
      const img = document.body.firstChild
      img.onload = resolve
      img.onerror = reject
      img.src = ${JSON.stringify(imgData)}
      setTimeout(() => reject(new Error('too long to load image')), ${Number(opts.timeout) || 2000})
    })`)
      .then(() => win.webContents.printToPDF(printOpts))
      .then(pdfData => {
        close()
        resolve(pdfData)
      }).catch((err) => {
        close()
        reject(err)
      })
  })
}

module.exports = {
  printToPDF: printToPDF,
  cssColor: cssColor
}
