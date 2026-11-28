const tap = require('tap')
const sinon = require('sinon')
const Pdftops = require('../../src/util/pdftops')

const fs = require('fs')
const vm = require('vm')

const _module = require('../../src/component/plotly-graph')
const pdfPrinter = require('../../src/util/print-to-pdf')
const { paths, mocks } = require('../common')

tap.test('inject:', t => {
  const fn = _module.inject

  t.test('should fill in defaults', t => {
    const out = fn()

    t.same(out, ['<script src="https://cdn.plot.ly/plotly-latest.min.js"></script>'])
    t.end()
  })

  t.test('should add mathjax script if given with config options', t => {
    const out = fn({ mathjax: 'http://dummy.url' })

    t.same(out, [
      '<script src="http://dummy.url?config=TeX-AMS-MML_SVG"></script>',
      '<script src="https://cdn.plot.ly/plotly-latest.min.js"></script>'
    ])
    t.end()
  })

  t.test('should add topojson script if given', t => {
    const out = fn({ topojson: 'http://dummy.url' })

    t.same(out, [
      '<script src="http://dummy.url"></script>',
      '<script src="https://cdn.plot.ly/plotly-latest.min.js"></script>'
    ])
    t.end()
  })

  t.test('should accept plotly.js version to be specify via semver', t => {
    const _fn = (arg, src) => {
      t.same(fn({ plotlyJS: arg }), [`<script src="https://cdn.plot.ly/plotly-${src}.min.js"></script>`])
    }

    _fn('v1.20.0', '1.20.0')
    _fn('1.25.0', '1.25.0')
    _fn('latest', 'latest')
    t.end()
  })

  t.test('should accept plotly.js version to be specify via url', t => {
    const out = fn({ plotlyJS: 'http://dummy.url' })

    t.same(out, ['<script src="http://dummy.url"></script>'])
    t.end()
  })

  t.test('should accept path to plotly.js bundle', t => {
    const out = fn({ plotlyJS: paths.readme })

    t.match(out[0], /README.md/)
    t.end()
  })

  t.test('should throw when given plotly.js argument is invalid', t => {
    t.throws(() => fn({ plotlyJS: 'not gonna work' }))
    t.end()
  })

  t.test('should throw when given mathjax argument is invalid', t => {
    t.throws(() => fn({ mathjax: 'not gonna work' }))
    t.end()
  })

  t.test('should throw when given topojson argument is invalid', t => {
    t.throws(() => fn({ topojson: 'not gonna work' }))
    t.end()
  })

  t.end()
})

tap.test('parse:', t => {
  const fn = _module.parse

  t.test('should fill in defaults', t => {
    const body = {
      figure: {
        data: [{ y: [1, 2, 1] }]
      }
    }

    fn(body, {}, {}, (errorCode, result) => {
      t.equal(errorCode, null, 'code')
      t.same(result, {
        figure: {
          data: [{ y: [1, 2, 1] }],
          layout: {}
        },
        format: 'png',
        scale: 1,
        width: 700,
        height: 500,
        encoded: false,
        fid: null
      }, 'result')

      t.end()
    })
  })

  t.test('parsing *format*', t => {
    const shouldPass = ['png', 'webp', 'svg', 'jpeg', 'json']
    const shouldFail = ['not gonna work', 'too one too', 'jpg', 'JPEG']
    const shouldDflt = ['', null, undefined, [], {}]

    const _fn = (d, cb) => {
      const body = {
        format: d,
        figure: { data: [{ y: [1, 2, 1] }] }
      }
      fn(body, {}, {}, cb)
    }

    shouldPass.forEach(d => {
      t.test(`should accept ${d}`, t => {
        _fn(d, (errorCode, result) => {
          t.equal(errorCode, null, 'code')
          t.equal(result.format, d, 'format')
          t.end()
        })
      })
    })

    shouldFail.forEach(d => {
      t.test(`should error for ${d}`, t => {
        _fn(d, (errorCode, result) => {
          t.equal(errorCode, 400, 'code')
          t.equal(result.msg, 'invalid or malformed request syntax (wrong format)', 'msg')
          t.end()
        })
      })
    })

    shouldDflt.forEach(d => {
      t.test(`should fallback to default for ${d}`, t => {
        _fn(d, (errorCode, result) => {
          t.equal(errorCode, null, 'code')
          t.equal(result.format, 'png', 'format')
          t.end()
        })
      })
    })

    t.end()
  })

  t.test('parsing *figure*', t => {
    const shouldFail = [
      {}, [], 123, '', { nodata: [], nolayout: {} }
    ]

    shouldFail.forEach(d => {
      t.test(`should error for ${JSON.stringify(d)}`, t => {
        fn({ figure: d }, {}, {}, (errorCode, result) => {
          t.equal(errorCode, 400)
          t.end()
        })
      })
    })

    t.end()
  })

  t.test('parsing *data*', t => {
    t.test('should default to empty array if not set', t => {
      const body = {
        figure: { layout: {} }
      }
      fn(body, {}, {}, (errorCode, result) => {
        t.equal(errorCode, null, 'code')
        t.same(result.figure.data, [], 'result')
        t.end()
      })
    })

    const shouldFail = [{}, null, 2130, false, 0]

    shouldFail.forEach(d => {
      t.test(`should error for ${JSON.stringify(d)}`, t => {
        const body = {
          figure: { data: d, layout: {} }
        }
        fn(body, {}, {}, (errorCode, result) => {
          t.equal(errorCode, 400, 'code')
          t.equal(result.msg, 'invalid or malformed request syntax (non-array figure data)', 'msg')
          t.end()
        })
      })
    })

    t.end()
  })

  t.test('parsing *layout*', t => {
    t.test('should default to empty object if not set', t => {
      const body = {
        figure: { data: [] }
      }
      fn(body, {}, {}, (errorCode, result) => {
        t.equal(errorCode, null, 'code')
        t.same(result.figure.layout, {}, 'result')
        t.end()
      })
    })

    const shouldFail = [[], null, 2130, false, 0]

    shouldFail.forEach(d => {
      t.test(`should error for ${JSON.stringify(d)}`, t => {
        const body = {
          figure: { data: [], layout: d }
        }
        fn(body, {}, {}, (errorCode, result) => {
          t.equal(errorCode, 400, 'code')
          t.equal(result.msg, 'invalid or malformed request syntax (non-object figure layout)', 'msg')
          t.end()
        })
      })
    })

    t.end()
  })

  t.test('parsing *width* and *height*', t => {
    const keys = ['width', 'height']
    const shouldPass = [200, 130, '40']
    const shouldFail = [undefined, '', -12, null, false]

    keys.forEach(k => {
      const dflt = { width: 700, height: 500 }[k]

      shouldPass.forEach(d => {
        t.test(`should accept ${d}`, t => {
          const body = { figure: { data: [] } }
          body[k] = d

          fn(body, {}, {}, (errorCode, result) => {
            t.equal(errorCode, null, 'code')
            t.equal(result[k], Number(d), 'result')
            t.end()
          })
        })
      })

      shouldPass.forEach(d => {
        t.test(`should fallback to dflt for ${d} with autosize turned on`, t => {
          const body = { figure: { data: [], layout: { autosize: true } } }
          body.figure.layout[k] = d

          fn(body, {}, {}, (errorCode, result) => {
            t.equal(errorCode, null, 'code')
            t.equal(result[k], dflt, 'result')
            t.end()
          })
        })
      })

      shouldFail.forEach(d => {
        t.test(`should fallback to layout ${k} for ${d}`, t => {
          const body = { figure: { data: [], layout: {} } }
          body[k] = d
          body.figure.layout[k] = 1000

          fn(body, {}, {}, (errorCode, result) => {
            t.equal(errorCode, null, 'code')
            t.equal(result[k], 1000, 'result')
            t.end()
          })
        })

        t.test(`should fallback to dflt for ${d} with invalid layout ${k}`, t => {
          const body = { figure: { data: [], layout: {} } }
          body[k] = d
          body.figure.layout[k] = d

          fn(body, {}, {}, (errorCode, result) => {
            t.equal(errorCode, null, 'code')
            t.equal(result[k], dflt, 'result')
            t.end()
          })
        })
      })
    })

    t.end()
  })

  t.test('should work with component options too', t => {
    const body = {
      data: [{ y: [1, 2, 1] }],
      layout: { height: 200 }
    }

    const opts = {
      format: 'svg',
      scale: 2,
      fid: 'my-graph',
      width: 1000
    }

    fn(body, {}, opts, (errorCode, result) => {
      t.equal(errorCode, null, 'code')
      t.same(result, {
        figure: {
          data: [{ y: [1, 2, 1] }],
          layout: { height: 200 }
        },
        format: 'svg',
        scale: 2,
        width: 1000,
        height: 200,
        encoded: false,
        fid: 'my-graph'
      }, 'result')
      t.end()
    })
  })

  t.test('should refuse too large images (400)', t => {
    const cases = [
      { width: 65536, height: 100 },
      { width: 100, height: 65536 },
      { width: 700, height: 500, scale: 11 },
      { width: 7000, height: 100, scale: 10 },
      { width: 9000, height: 9000, scale: 2 },
      { width: 9000, height: 9000, scale: 2, format: 'jpeg' },
      { width: 9000, height: 9000, scale: 2, format: 'webp' },
      { width: 7000, height: 100, scale: 10, format: 'svg' }
    ]
    cases.forEach((c) => {
      t.test(JSON.stringify(c), t => {
        fn(Object.assign({ figure: { data: [{ y: [1] }] } }, c), {}, {}, (errorCode, result) => {
          t.equal(errorCode, 400)
          t.match(result.msg, /at most|too large/)
          t.end()
        })
      })
    })
    t.end()
  })

  t.test('should accept images up to the limits', t => {
    const cases = [
      { width: 40000, height: 100 },
      { width: 700, height: 500, scale: 10 },
      { width: 8000, height: 8000, scale: 2 },
      { width: 2000, height: 1500, scale: 10, format: 'pdf' },
      { width: 2000, height: 1500, scale: 10, format: 'svg' },
      { width: 9000, height: 9000, scale: 2, format: 'eps' }
    ]
    cases.forEach((c) => {
      t.test(JSON.stringify(c), t => {
        fn(Object.assign({ figure: { data: [{ y: [1] }] } }, c), {}, {}, (errorCode) => {
          t.equal(errorCode, null)
          t.end()
        })
      })
    })
    t.end()
  })

  t.test('should not access figures that a likely to make renderer hang under *safeMode*', t => {
    t.test('failing svg scatter case', t => {
      var x = new Array(1e6)

      fn({
        data: [{
          type: 'scatter',
          x: x
        }]
      }, {}, { safeMode: true }, (errorCode, result) => {
        t.equal(errorCode, 400, 'code')
        t.type(result.msg, 'string', 'msg type')
        t.end()
      })
    })

    t.test('passing scattergl case', t => {
      var x = new Array(1e6)

      fn({
        data: [{
          type: 'scattergl',
          x: x
        }]
      }, {}, { safeMode: true }, (errorCode, result) => {
        t.equal(errorCode, null, 'code')
        t.type(result.figure, 'object', 'figure type')
        t.end()
      })
    })

    t.test('failing parcoords case', t => {
      var x = new Array(3e5)

      fn({
        data: [{
          type: 'parcoords',
          dimensions: [{
            values: x
          }, {
            values: x
          }]
        }]
      }, {}, { safeMode: true }, (errorCode, result) => {
        t.equal(errorCode, 400, 'code')
        t.type(result.msg, 'string', 'msg type')
        t.end()
      })
    })

    t.test('failing heatmap case', t => {
      var z = [
        new Array(5e5),
        new Array(5e5),
        new Array(5e5)
      ]

      fn({
        data: [{
          type: 'heatmap',
          z: z
        }]
      }, {}, { safeMode: true }, (errorCode, result) => {
        t.equal(errorCode, 400, 'code')
        t.type(result.msg, 'string', 'msg type')
        t.end()
      })
    })

    t.test('failing table case', t => {
      fn({
        data: [{
          type: 'table',
          cells: {
            values: [
              new Array(5e6),
              new Array(5e6),
              new Array(5e6)
            ]
          }
        }]
      }, {}, { safeMode: true }, (errorCode, result) => {
        t.equal(errorCode, 400, 'code')
        t.type(result.msg, 'string', 'msg type')
        t.end()
      })
    })

    t.test('failing case from too many traces', t => {
      var data = new Array(3e3)

      fn({
        data: data
      }, {}, { safeMode: true }, (errorCode, result) => {
        t.equal(errorCode, 400, 'code')
        t.type(result.msg, 'string', 'msg type')
        t.end()
      })
    })

    t.test('failing edge case (box with boxpoints all)', t => {
      fn({
        data: [{
          type: 'box',
          x: new Array(1e5),
          boxpoints: 'all'
        }]
      }, {}, { safeMode: true }, (errorCode, result) => {
        t.equal(errorCode, 400, 'code')
        t.type(result.msg, 'string', 'msg type')
        t.end()
      })
    })

    t.test('failing edge case (violin with points all)', t => {
      fn({
        data: [{
          type: 'violin',
          x: new Array(1e5),
          points: 'all'
        }]
      }, {}, { safeMode: true }, (errorCode, result) => {
        t.equal(errorCode, 400, 'code')
        t.type(result.msg, 'string', 'msg type')
        t.end()
      })
    })

    t.test('failing edge case (mesh3d and alphahull)', t => {
      var data = new Array(2e3)

      fn({
        data: [{
          type: 'mesh3d',
          x: data,
          alphahull: 1
        }]
      }, {}, { safeMode: true }, (errorCode, result) => {
        t.equal(errorCode, 400, 'code')
        t.type(result.msg, 'string', 'msg type')
        t.end()
      })
    })

    t.test('failing case from too many traces', t => {
      var data = new Array(3e3)

      fn({
        data: data
      }, {}, { safeMode: true }, (errorCode, result) => {
        t.equal(errorCode, 400, 'code')
        t.type(result.msg, 'string', 'msg type')
        t.end()
      })
    })

    t.test('failing edge case (to test budget)', t => {
      fn({
        data: [{
          type: 'scatter',
          x: new Array(4e4) // below 5e4 threshold
        }, {
          type: 'heatmap',
          z: [
            new Array(5e5), // below 5e4 threshold
            new Array(4e5)
          ]
        }]
      }, {}, { safeMode: true }, (errorCode, result) => {
        t.equal(errorCode, 400, 'code')
        t.type(result.msg, 'string', 'msg type')
        t.end()
      })
    })

    t.test('failing edge case (to test budget of edge cases)', t => {
      fn({
        data: [{
          type: 'violin',
          points: 'all',
          x: new Array(4e4) // below 5e4 threshold
        }, {
          type: 'box',
          boxpoints: 'all',
          x: new Array(4e4) // below 5e4 threshold
        }]
      }, {}, { safeMode: true }, (errorCode, result) => {
        t.equal(errorCode, 400, 'code')
        t.type(result.msg, 'string', 'msg type')
        t.end()
      })
    })

    t.test('failing case (with no arrays in starting trace)', t => {
      fn({
        data: [{}, {}, {
          type: 'scatter',
          x: new Array(1e6)
        }]
      }, {}, { safeMode: true }, (errorCode, result) => {
        t.equal(errorCode, 400, 'code')
        t.type(result.msg, 'string', 'msg type')
        t.end()
      })
    })

    t.end()
  })

  t.end()
})

tap.test('convert:', t => {
  const fn = _module.convert

  const stubPrinter = (t, pdf) => {
    sinon.stub(pdfPrinter, 'printToPDF').resolves(pdf)
    t.tearDown(() => pdfPrinter.printToPDF.restore())
  }

  t.test('should convert image data to buffer', t => {
    const formats = ['png', 'webp', 'jpeg']

    formats.forEach(f => {
      t.test(`for format ${f}`, t => {
        fn({ imgData: 'asdfDFDASFsafadsf', format: f }, {}, (errorCode, result) => {
          t.equal(errorCode, null)
          t.match(result.head['Content-Type'], f)
          t.type(result.body, Buffer)
          t.type(result.bodyLength, 'number')
          t.end()
        })
      })
    })

    t.end()
  })

  t.test('should pass image data when encoded option is turned on', t => {
    const formats = ['png', 'webp', 'jpeg']

    formats.forEach(f => {
      t.test(`for format ${f}`, t => {
        fn({ imgData: 'asdfDFDASFsafadsf', format: f, encoded: true }, {}, (errorCode, result) => {
          t.equal(errorCode, null)
          t.match(result.head['Content-Type'], f)
          t.type(result.body, 'asdfDFDASFsafadsf')
          t.type(result.bodyLength, 'number')
          t.end()
        })
      })
    })

    t.test('for format pdf', t => {
      stubPrinter(t, Buffer.from('pdf data'))
      fn({ imgData: 'data:image/svg+xml,x', format: 'pdf', encoded: true }, {}, (errorCode, result) => {
        t.equal(errorCode, null)
        t.match(result.head['Content-Type'], 'pdf')
        t.equal(result.body, 'data:application/pdf;base64,' + Buffer.from('pdf data').toString('base64'))
        t.type(result.bodyLength, 'number')
        t.end()
      })
    })

    t.end()
  })

  t.test('should print pdf in the main process', t => {
    stubPrinter(t, Buffer.from('pdf data'))
    const info = { imgData: 'data:image/svg+xml,x', format: 'pdf', width: 700, height: 500, scale: 2, bgColor: '#fff' }
    fn(info, {}, (errorCode, result) => {
      t.equal(errorCode, null)
      t.equal(result.head['Content-Type'], 'application/pdf')
      t.same(result.body, Buffer.from('pdf data'))
      const args = pdfPrinter.printToPDF.args[0]
      t.equal(args[0], 'data:image/svg+xml,x')
      t.equal(args[1].width, 700)
      t.equal(args[1].height, 500)
      t.equal(args[1].scale, 2)
      t.equal(args[1].bgColor, '#fff')
      t.end()
    })
  })

  t.test('should pass printing errors (525)', t => {
    sinon.stub(pdfPrinter, 'printToPDF').rejects(new Error('oops'))
    t.tearDown(() => pdfPrinter.printToPDF.restore())
    fn({ imgData: 'data:image/svg+xml,x', format: 'pdf' }, {}, (errorCode, result) => {
      t.equal(errorCode, 525)
      t.match(result.error, /oops/)
      t.end()
    })
  })

  t.test('should pass svg image data', t => {
    fn({ imgData: '<svg></svg>', format: 'svg' }, {}, (errorCode, result) => {
      t.equal(errorCode, null)
      t.equal(result.head['Content-Type'], 'image/svg+xml')
      t.equal(result.body, '<svg></svg>')
      t.equal(result.bodyLength, 11)
      t.end()
    })
  })

  t.test('should convert pdf data to eps', t => {
    stubPrinter(t, mocks.pdf)
    const info = { imgData: 'data:image/svg+xml,x', format: 'eps' }

    t.test('(encoded false)', t => {
      fn(info, {}, (errorCode, result) => {
        t.equal(errorCode, null)
        t.equal(result.head['Content-Type'], 'application/postscript')
        t.type(result.body, Buffer)
        t.end()
      })
    })

    t.test('(encoded true)', t => {
      fn(Object.assign({}, info, { encoded: true }), {}, (errorCode, result) => {
        t.equal(errorCode, null)
        t.equal(result.head['Content-Type'], 'application/postscript')
        t.match(result.body, /^data:application\/postscript;base64,/)
        t.end()
      })
    })

    t.end()
  })

  t.test('should convert pdf data to eps (while passing instance of Pdftops)', t => {
    stubPrinter(t, mocks.pdf)
    const info = { imgData: 'data:image/svg+xml,x', format: 'eps' }
    const opts = { pdftops: new Pdftops() }

    fn(info, opts, (errorCode, result) => {
      t.equal(errorCode, null)
      t.equal(result.head['Content-Type'], 'application/postscript')
      t.type(result.body, Buffer)
      t.end()
    })
  })

  t.test('should pass pdftops errors', t => {
    stubPrinter(t, mocks.pdf)
    const info = { imgData: 'data:image/svg+xml,x', format: 'eps' }
    const opts = { pdftops: 'not gonna work' }

    fn(info, opts, (errorCode, result) => {
      t.equal(errorCode, 530)
      t.match(result.msg, 'image conversion error')
      t.match(result.error.message, 'Command failed')
      t.end()
    })
  })

  t.end()
})

tap.test('page render:', t => {
  // page.js runs in the component page (no Node): load it as a browser script
  const loadPage = (Plotly) => {
    const window = {}
    const document = { createElement: sinon.stub().returns({}) }
    const src = fs.readFileSync(_module.page.path, 'utf-8')
    vm.runInNewContext(src, { window: window, document: document, Plotly: Plotly, Promise: Promise, JSON: JSON })
    return { render: window[_module.page.render], document: document }
  }

  const mockPlotly = (version, imgData) => ({
    version: version,
    newPlot: sinon.stub().resolves({}),
    toImage: sinon.stub().resolves(imgData || 'image data'),
    purge: sinon.stub()
  })

  const fn = (Plotly, info, opts, cb) => {
    const baseInfo = {
      format: 'png',
      width: 700,
      height: 500,
      scale: 1,
      figure: { data: [{ y: [1, 2, 1] }], layout: {} }
    }
    loadPage(Plotly).render(Object.assign({}, baseInfo, info), opts, cb)
  }

  t.test('defines its render function on window', t => {
    t.type(loadPage(mockPlotly('2.29.1')).render, 'function')
    t.end()
  })

  t.test('draws the figure and returns the image data (png)', t => {
    const Plotly = mockPlotly('2.29.1')
    fn(Plotly, {}, {}, (errorCode, result) => {
      t.equal(errorCode, null)
      t.equal(result.imgData, 'image data')
      t.ok(Plotly.newPlot.calledOnce)
      t.ok(Plotly.toImage.calledOnce)
      t.ok(Plotly.purge.calledOnce)
      const imgOpts = Plotly.toImage.args[0][1]
      t.equal(imgOpts.format, 'png')
      t.equal(imgOpts.imageDataOnly, true)
      t.equal(imgOpts.width, 700)
      t.equal(imgOpts.height, 500)
      t.end()
    })
  })

  t.test('passes only data and layout to plotly.js, with the exporter config', t => {
    const Plotly = mockPlotly('2.29.1')
    fn(Plotly, { figure: { data: [], layout: { a: 1 }, config: { b: 2 } } }, { mapboxAccessToken: 'tok' }, () => {
      const args = Plotly.newPlot.args[0]
      t.same(args[2], { a: 1 })
      t.same(args[3], { mapboxAccessToken: 'tok', plotGlPixelRatio: 2.5 })
      t.end()
    })
  })

  t.test('mapboxAccessToken defaults to null', t => {
    const Plotly = mockPlotly('2.29.1')
    fn(Plotly, {}, { mapboxAccessToken: '' }, () => {
      t.equal(Plotly.newPlot.args[0][3].mapboxAccessToken, null)
      t.end()
    })
  })

  t.test('json format uses full-json', t => {
    const Plotly = mockPlotly('2.29.1')
    fn(Plotly, { format: 'json' }, {}, (errorCode) => {
      t.equal(errorCode, null)
      t.equal(Plotly.toImage.args[0][1].format, 'full-json')
      t.end()
    })
  })

  t.test('json format needs plotly.js 1.53.0', t => {
    fn(mockPlotly('1.52.0'), { format: 'json' }, {}, (errorCode) => {
      t.equal(errorCode, 527)
      t.end()
    })
  })

  t.test('plotly.js below 1.30.0 is refused', t => {
    fn(mockPlotly('1.11.0'), {}, {}, (errorCode) => {
      t.equal(errorCode, 526)
      t.end()
    })
  })

  t.test('jpeg and emf get an opaque background', t => {
    const Plotly = mockPlotly('2.29.1')
    fn(Plotly, { format: 'jpeg' }, {}, () => {
      t.equal(Plotly.toImage.args[0][1].setBackground, 'opaque')
      t.end()
    })
  })

  t.test('pdf and eps return the SVG data URL and the paper colour', t => {
    ['pdf', 'eps'].forEach(f => {
      t.test(`(format ${f})`, t => {
        const Plotly = mockPlotly('2.29.1', 'data:image/svg+xml,%3Csvg%3E')
        Plotly.toImage.callsFake((gd, imgOpts) => {
          const gdMock = { _fullLayout: { paper_bgcolor: '#abc' } }
          imgOpts.setBackground(gdMock, '#abc')
          t.equal(gdMock._fullLayout.paper_bgcolor, 'rgba(0,0,0,0)')
          return Promise.resolve('data:image/svg+xml,%3Csvg%3E')
        })
        fn(Plotly, { format: f }, {}, (errorCode, result) => {
          t.equal(errorCode, null)
          t.equal(Plotly.toImage.args[0][1].format, 'svg')
          t.equal(Plotly.toImage.args[0][1].imageDataOnly, false)
          t.equal(result.imgData, 'data:image/svg+xml,%3Csvg%3E')
          t.equal(result.bgColor, '#abc')
          t.end()
        })
      })
    })
    t.end()
  })

  t.test('plotly.js errors give 525', t => {
    const Plotly = mockPlotly('2.29.1')
    Plotly.toImage = sinon.stub().rejects(new Error('oops'))
    fn(Plotly, {}, {}, (errorCode, result) => {
      t.equal(errorCode, 525)
      t.match(result.error, /oops/)
      t.end()
    })
  })

  t.end()
})
