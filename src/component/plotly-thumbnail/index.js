const plotlyGraph = require('../plotly-graph')

module.exports = {
  name: 'plotly-thumbnail',
  inject: plotlyGraph.inject,
  parse: require('./parse').parse,
  page: plotlyGraph.page,
  convert: plotlyGraph.convert
}
