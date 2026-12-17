const assert = require('node:assert/strict')
const test = require('node:test')
const F = require('../web/engine.js')
const imp = require('../web/import.js')
const demo = require('../data/retail.json')
const result = F.analyze(demo)
const weekly = F.seq(112, (i) => [2, 0, 7, 3, 13, 41, 24][i % 7])
const rows = F.seq(112, (i) => [new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10), 'AX', 10])
const header = ['date', 'sku', 'units']
const item = (stock, lead = 3, incoming = 0, pack = 12) => ({
  stock,
  lead,
  incoming,
  pack,
  model: { p: Array(42).fill(10) },
})
test('zero sales give zero predictions and undefined WAPE', () => {
  const r = F.analyze({ items: [{ y: Array(91).fill(0) }] })
  assert.equal(r.score.wape, null)
  assert.equal(F.sum(r.items[0].model.p), 0)
})
test('repeating calendar signal recovered at correct phase', () => {
  const r = F.fit(weekly)
  assert.deepEqual(r.p.slice(0, 14), weekly.slice(0, 14))
})
test('no holdout leakage after changing unseen sales', () => {
  const blind = F.evaluate(weekly, 28)
  const again = F.evaluate([...weekly.slice(0, -28), ...Array(28).fill(12345)], 28)
  assert.deepEqual(blind.p, again.p)
  assert.equal(blind.id, again.id)
  assert.notEqual(blind.score.wape, again.score.wape)
})
test('refit depends on sales volume', () => {
  for (const v of [1, 10, 31]) {
    const m = F.fit(Array(100).fill(v))
    assert.equal(F.sum(m.p.slice(0, 28)), 28 * v)
  }
})
test('selected forecasts finite and nonnegative on short, sparse, and long histories', () => {
  for (const n of [42, 55, 56, 83, 84, 111, 140, 401, 740]) {
    const obj = F.analyze({ items: [{ y: F.seq(n, (i) => (i % 15 === 3 ? 1 + (i % 3) : 0)) }] })
    assert.equal(obj.hold, n >= 84 ? 28 : n >= 56 ? 14 : 7)
    assert.ok(obj.items[0].model.p.every((x) => Number.isFinite(x) && x >= 0))
  }
})
test('stock, buffer, packs and early depletion', () => {
  const x = F.plan(item(24))
  assert.equal(x.runsOut, 3)
  assert.equal(x.target, 120)
  assert.equal(x.buy, 96)
  assert.equal(x.risk, 'urgent')
  assert.equal(F.plan(item(25)).buy, 96)
  assert.equal(F.plan(item(25), {}, 1, 0).buy, 24)
  assert.equal(F.plan(item(1000)).buy, 0)
})
test('inbound is available only after lead time', () => {
  assert.equal(F.plan(item(30, 3, 130)).runsOut, 17)
  assert.equal(F.plan(item(29, 3, 130)).risk, 'urgent')
  assert.equal(F.plan(item(29, 3, 130)).buy, 0)
})
test('missing stock is unknown, not zero', () => {
  assert.equal(F.plan(item(null)).buy, null)
  assert.equal(F.plan(item(null)).risk, 'missing')
  assert.equal(F.plan(item(0)).runsOut, 1)
})
test('daily aggregation, sorting and missing days', () => {
  const r = imp.parse([header, ...rows.slice(0, 10), ...rows.slice(11), rows[2]], 'input.csv')
  assert.equal(r.items[0].y[2], 20)
  assert.equal(r.items[0].y[10], 0)
  assert.equal(r.gaps, 1)
  assert.equal(r.end, '2026-04-22')
  const shuffled = imp.parse([header, ...rows.slice().reverse()], 'a.csv')
  assert.deepEqual(
    shuffled.items[0].y,
    rows.map(() => 10),
  )
})
test('stale stock is not used', () => {
  const r = imp.parse([[...header, 'stock'], [...rows[0], 45], ...rows.slice(1)], 'a.csv')
  assert.equal(r.stale, 1)
  assert.equal(r.items[0].stock, undefined)
})
test('reject short, invalid, negative and fractional histories', () => {
  assert.throws(() => imp.parse([header, ...rows.slice(0, 20)], 'bad.csv'), /short/)
  for (const v of [-1, '', 2.5, NaN, Infinity]) {
    assert.throws(() => imp.parse([header, ...rows, ['2026-05-03', 'AX', v]], 'bad.csv'), /values/)
  }
  assert.throws(() => imp.parse([header, ...rows, ['2026-02-29', 'AX', 10]], 'bad.csv'), /date/)
  assert.equal(imp.dateKey(46023), '2026-01-01')
})
test('reproduce historical fixture and scoring method', () => {
  assert.equal(result.items.length, 24)
  assert.equal(result.hold, 28)
  assert.equal(result.score.volume, 49409)
  assert.equal(F.sum(result.items.map((r) => F.sum(r.y))), 878069)
  assert.ok(Math.abs(result.score.wape - 0.7194657069404028) < 1e-8)
  assert.ok(Math.abs(result.base.wape - 1.103665324131231) < 1e-8)
})
test('six nonoverlapping rolling windows ending at the origin', () => {
  const a = F.rolling(result.items, 28)
  assert.equal(a.length, 6)
  assert.equal(a[0].daily.wape, result.score.wape)
  assert.ok(a[0].weekly.wape < a[0].weekBase.wape)
  assert.ok(a[5].weekly.wape > a[5].weekBase.wape)
  assert.equal(a[5].start, -167)
  assert.equal(a[5].end, -140)
})
test('changing future days cannot alter earlier rolling windows', () => {
  const y = F.seq(196, (i) => (i % 17) + 4)
  const a = F.rolling([{ y }], 28)
  const b = F.rolling([{ y: [...y.slice(0, -28), ...Array(28).fill(50000)] }], 28)
  assert.deepEqual(a.slice(1), b.slice(1))
})
