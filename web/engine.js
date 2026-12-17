/* SmartStock. Daily series start at the first recorded day for each SKU.
   Predictions are arrays in units, the first index is one day after cutoff.
   No state, wall clock, random seeds or network calls. */
const Forecast = (() => {
  const sum = (a) => a.reduce((s, v) => s + v, 0)
  const mean = (a) => (a.length ? sum(a) / a.length : 0)
  const seq = (n, fn) => Array.from({ length: n }, (_, i) => fn(i))
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x))
  const q = (a, p) => (a.length ? a.slice().sort((x, y) => x - y)[Math.ceil(a.length * p) - 1] : 0)
  function chunks(a, k = 7) {
    return seq(Math.ceil(a.length / k), (i) => sum(a.slice(i * k, (i + 1) * k)))
  }
  function ridge(y, h) {
    // Penalized least squares with an unpenalized intercept. Weekday effects
    // and a bounded time trend. Winsorization only uses the training prefix.
    const w = y.slice(-84),
      n = w.length,
      cap = Math.max(q(w, 0.95), mean(w) * 2)
    const m = 9,
      a = seq(m, (i) => seq(m + 1, (j) => (i === j && i ? (i === 1 ? 18 : 1.8) : 0)))
    const features = (t) => [1, Math.min((t - n) / n, 0.15), ...seq(7, (d) => +(t % 7 === d))]
    for (let i = 0; i < n; i++) {
      const x = features(i),
        weight = Math.pow(0.985, n - i - 1)
      for (let j = 0; j < m; j++) {
        for (let k = 0; k < m; k++) a[j][k] += weight * x[j] * x[k]
        a[j][m] += weight * x[j] * Math.min(w[i], cap)
      }
    }
    // The penalized normal matrix is positive definite.
    for (let j = 0; j < m; j++) {
      const pivot = a[j][j]
      for (let k = j; k <= m; k++) a[j][k] /= pivot
      for (let r = 0; r < m; r++)
        if (r !== j) {
          const scale = a[r][j]
          for (let k = j; k <= m; k++) a[r][k] -= scale * a[j][k]
        }
    }
    return seq(h, (i) => Math.max(0, sum(features(i + n).map((v, j) => v * a[j][m]))))
  }
  function predict(y, h = 42) {
    const n = y.length
    const last = y.slice(-7)
    const weights = [1, 0.86, 0.74, 0.63, 0.54, 0.46, 0.4, 0.34].slice(0, Math.floor(n / 7))
    const byday = seq(7, (d) => sum(weights.map((w, j) => w * y[n - (j + 1) * 7 + d])) / sum(weights))
    let size = 0,
      interval = 0,
      prev = -1
    for (let t = 0; t < n; t++)
      if (y[t] > 0) {
        size = prev < 0 ? y[t] : 0.18 * y[t] + 0.82 * size
        interval = prev < 0 ? t + 1 : 0.18 * (t - prev) + 0.82 * interval
        prev = t
      }
    const sba = interval ? (0.91 * size) / interval : 0
    const level = mean(y.slice(-28))
    const annual = {}
    if (n >= 392) {
      // Smooth the corresponding week from the previous retail year.
      // Scale for recent growth and fall back to current weekday levels for new lines.
      const before = mean(y.slice(n - 392, n - 364))
      const ratio = clamp((level + 1) / (before + 1), 0.5, 2)
      const reliability = before > 0 ? 0.55 : 0
      annual.year = seq(h, (i) => {
        const t = n - 364 + Math.floor(i / 7) * 7
        const old = mean(y.slice(t, t + 7))
        const seasonal = level ? (old * ratio * byday[i % 7]) / level : 0
        return byday[i % 7] * (1 - reliability) + reliability * seasonal
      })
    }
    return {
      ...annual,
      weekly: seq(h, (i) => last[i % 7]),
      weekday: seq(h, (i) => byday[i % 7]),
      ridge: ridge(y, h),
      level: seq(h, () => level),
      intermittent: seq(h, () => sba),
    }
  }
  const absdiff = (a, b) => a.map((v, i) => Math.abs(v - b[i]))
  const loss = (y, p) => 0.5 * sum(absdiff(y, p)) + 0.5 * sum(absdiff(chunks(y), chunks(p)))
  function fit(y, h = 42) {
    // Model selection only uses rolling windows ending before this origin.
    const size = y.length >= 98 ? 28 : y.length >= 56 ? 14 : 7
    const count = Math.min(5, Math.floor((y.length - 14) / size))
    const trials = seq(count, (i) => {
      const at = y.length - (count - i) * size
      return { obs: y.slice(at, at + size), pred: predict(y.slice(0, at), size) }
    })
    const future = predict(y, h)
    const scores = Object.keys(future)
      .filter((id) => trials.every((t) => id in t.pred))
      .map((id) => ({
        id,
        score: sum(trials.map((t) => loss(t.obs, t.pred[id]))),
      }))
    scores.sort((a, b) => a.score - b.score)
    const id = scores[0].id
    const errors = trials.flatMap((t) => t.obs.map((v, i) => v - t.pred[id][i]))
    return {
      id,
      p: future[id],
      errors,
      radius: q(errors.map(Math.abs), 0.8),
      weekRadius: q(chunks(errors).map(Math.abs), 0.8),
    }
  }
  function metrics(y, p) {
    const ae = absdiff(y, p),
      total = sum(y)
    return {
      wape: total ? sum(ae) / total : null,
      mae: mean(ae),
      bias: mean(p) - mean(y),
      volume: total,
    }
  }
  function evaluate(y, hold) {
    const train = y.slice(0, -hold),
      obs = y.slice(-hold)
    const blind = fit(train, hold)
    const baseline = seq(hold, (i) => train[train.length - 7 + (i % 7)])
    return {
      obs,
      p: blind.p,
      baseline,
      id: blind.id,
      score: metrics(obs, blind.p),
      base: metrics(obs, baseline),
    }
  }
  function analyze(data, progress = () => {}) {
    const shortest = Math.min(...data.items.map((x) => x.y.length))
    const hold = shortest >= 84 ? 28 : shortest >= 56 ? 14 : 7
    const items = data.items.map((item, i) => {
      const test = evaluate(item.y, hold)
      const model = fit(item.y)
      progress(i + 1, data.items.length)
      return { ...item, model, test }
    })
    const obs = items.flatMap((x) => x.test.obs)
    return {
      items,
      hold,
      score: metrics(
        obs,
        items.flatMap((x) => x.test.p),
      ),
      base: metrics(
        obs,
        items.flatMap((x) => x.test.baseline),
      ),
    }
  }
  // Backtest at disjoint forecast origins, always training on an earlier prefix.
  // Aggregation takes place within products before computing absolute errors.
  function rolling(items, hold, limit = 6) {
    const length = Math.min(...items.map((r) => r.y.length))
    const count = Math.min(limit, Math.floor((length - 35) / hold))
    return seq(count, (i) => {
      const end = -i * hold
      const runs = items.map((r) =>
        !i && r.test ? r.test : evaluate(r.y.slice(0, r.y.length + end), hold),
      )
      const score = (name, k) =>
        metrics(...['obs', name].map((field) => runs.flatMap((r) => chunks(r[field], k))))
      return {
        start: end - hold + 1,
        end,
        daily: score('p', 1),
        base: score('baseline', 1),
        weekly: score('p', 7),
        weekBase: score('baseline', 7),
      }
    })
  }
  function plan(item, settings = {}, review = 7, buffer = 2) {
    const { model } = item
    const { stock = null, lead = 5, incoming = 0, pack = 1 } = { ...item, ...settings }
    const protection = lead + review
    const demand = sum(model.p.slice(0, protection))
    const safety = sum(model.p.slice(protection, protection + buffer))
    const target = Math.ceil(demand + safety - 1e-8)
    const known = stock != null
    const buy = known ? Math.ceil(Math.max(0, target - stock - incoming) / pack) * pack : null
    let balance = stock,
      runsOut = null
    if (known)
      for (let i = 0; i < model.p.length; i++) {
        if (i === lead) balance += incoming
        balance -= model.p[i]
        if (balance < -1e-7) {
          runsOut = i + 1
          break
        }
      }
    const risk = !known
      ? 'missing'
      : runsOut !== null && runsOut <= lead
        ? 'urgent'
        : buy > 0
          ? 'low'
          : 'good'
    return { stock, lead, incoming, pack, demand, safety, target, buy, runsOut, risk }
  }
  return { analyze, evaluate, rolling, plan, fit, predict, metrics, chunks, mean, sum, seq, q, clamp }
})()
if (typeof module !== 'undefined') module.exports = Forecast
