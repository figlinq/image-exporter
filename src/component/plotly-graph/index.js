const path = require('path')

module.exports = {
  name: 'plotly-graph',
  inject: require('./inject'),
  parse: require('./parse'),
  // runs in the page (no Node): see src/util/create-index.js
  page: {
    path: path.join(__dirname, 'page.js'),
    render: 'PlotlyGraphRender'
  },
  convert: require('./convert')
}
