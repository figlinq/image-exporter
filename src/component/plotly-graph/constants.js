module.exports = {
  contentFormat: {
    png: 'image/png',
    jpeg: 'image/jpeg',
    webp: 'image/webp',
    svg: 'image/svg+xml',
    pdf: 'application/pdf',
    eps: 'application/postscript',
    emf: 'image/emf',
    json: 'application/json'
  },

  statusMsg: {
    400: 'invalid or malformed request syntax',
    406: 'requested format is not acceptable',
    525: 'plotly.js error',
    526: 'plotly.js version 1.11.0 or up required',
    527: 'plotly.js version 1.53.0 or up required for exporting to `json`',
    530: 'image conversion error'
  },

  // upper bounds of a request (400 above them). Larger exports failed or came
  // back broken before these limits: Chromium draws a canvas of at most
  // 268435456 px (16384^2) in area, which bounds the raster formats.
  limits: {
    // layout px, and output px on a side (width * scale, height * scale)
    width: 65535,
    height: 65535,
    side: 65535,
    // Streambed allows scale up to 10 (images.serializers.ImageRequestSlz)
    scale: 10,
    // output px (width * scale * height * scale), raster formats only
    area: 16384 * 16384
  },

  // drawn on a canvas (the area limit applies)
  rasterFormats: ['png', 'jpeg', 'webp'],

  dflt: {
    format: 'png',
    scale: 1,
    width: 700,
    height: 500
  },

  // only used in render for plotly.js < v1.30.0
  imgPrefix: {
    base64: /^data:image\/\w+;base64,/,
    svg: /^data:image\/svg\+xml,/
  },

  mathJaxConfigQuery: '?config=TeX-AMS-MML_SVG',

  // config option passed in render step
  plotGlPixelRatio: 2.5,

  // time [in ms] after which printToPDF errors when image isn't loaded
  pdfPageLoadImgTimeout: 2000
}
