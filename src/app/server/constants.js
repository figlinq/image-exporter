module.exports = {
  statusMsg: {
    200: 'pong',
    401: 'error during request',
    402: 'too many windows are opened',
    404: 'invalid route',
    413: 'request body too large',
    422: 'json parse error',
    499: 'client closed request before generation complete',
    504: 'window for given route does not exist',
    524: 'render timeout',
    522: 'client socket timeout'
  },
  dflt: {
    maxNumberOfWindows: 50,
    // seconds
    requestTimeout: 50,
    // seconds; Streambed waits 40 s per attempt (images.utils.MAX_WAIT_TIME)
    renderTimeout: 45,
    // bytes (was 1e9). Streambed builds the request itself (the stored or
    // dereferenced figure); on_prem it limits neither uploads
    // (DATA_UPLOAD_MAX_MEMORY_SIZE = None) nor nginx bodies
    // (client_max_body_size 0), so this is generous
    maxBodySize: 256 * 1024 * 1024
  }
}
