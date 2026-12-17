// Reproduce the backtest without a browser or a dependency installation.
const F = require('../web/engine.js')
const data = require('../data/retail.json')
const report = F.analyze(data)
const runs = F.rolling(report.items, report.hold)
const date = (n) => new Date(Date.parse(data.end) + 86400000 * n).toISOString().slice(0, 10)
const columns = ['daily', 'base', 'weekly', 'weekBase']
const percent = (n) => (100 * n).toFixed(2) + '%'
console.log('Window start | End | Daily WAPE | Daily baseline | Weekly WAPE | Weekly baseline')
for (const win of runs) {
  console.log([date(win.start), date(win.end), ...columns.map((k) => percent(win[k].wape))].join(' | '))
}
console.log(
  'Pooled results',
  columns.map((k) =>
    percent(
      F.sum(runs.map((win) => win[k].wape * win[k].volume)) / F.sum(runs.map((win) => win[k].volume)),
    ),
  ),
)
console.log('Total held-out units', F.sum(runs.map((win) => win.daily.volume)))
console.log('Total item-day predictions', report.items.length * report.hold * runs.length)
