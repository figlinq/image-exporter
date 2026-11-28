const tap = require('tap')
const Application = require('spectron').Application

const path = require('path')
const fs = require('fs')
const request = require('request')
const readChunk = require('read-chunk')
const fileType = require('file-type')
const delay = require('delay')

const { paths } = require('../common')
const PORT = 9109
const SERVER_URL = `http://localhost:${PORT}`

const app = new Application({
  path: paths.bin,
  args: ['serve', '--port', PORT]
})

tap.tearDown(() => {
  if (app && app.isRunning()) {
    app.stop()
  }
})

tap.test('should launch', t => {
  app.start()
    // Wait for HTTP API to boot up
    .then(() => { return delay(2000) })
    .then(() => {
      app.client.getWindowCount().then(cnt => {
        t.equal(cnt, 6)
        t.end()
      })
    })
})

tap.test('should reply pong to ping POST', t => {
  request.post(SERVER_URL + '/ping', (err, res, body) => {
    if (err) t.fail(err)

    t.equal(res.statusCode, 200, 'code')
    t.equal(body, 'pong', 'body')
    t.end()
  })
})

tap.test('should work for *plotly-graph* component', t => {
  request({
    method: 'POST',
    url: SERVER_URL + '/',
    body: JSON.stringify({
      figure: {
        layout: {
          data: [{ y: [1, 2, 1] }]
        }
      }
    })
  }, (err, res, body) => {
    if (err) t.fail(err)

    t.equal(res.statusCode, 200, 'code')
    t.type(body, 'string')
    t.end()
  })

  // more tests using: https://github.com/image-size/image-size
})

tap.test('should work for *plotly-thumbnail* component', t => {
  request({
    method: 'POST',
    url: SERVER_URL + '/thumbnail',
    body: JSON.stringify({
      figure: {
        layout: {
          data: [{ y: [1, 2, 1] }]
        }
      }
    })
  }, (err, res, body) => {
    if (err) t.fail(err)

    t.equal(res.statusCode, 200, 'code')
    t.type(body, 'string', 'body type')
    t.end()
  })
})

tap.test('should teardown', t => {
  app.stop()
    .catch(t.fail)
    .then(t.end)
})
