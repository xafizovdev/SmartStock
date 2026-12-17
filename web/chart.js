// A slope-limited cubic path through every observation. No moving average or
// manufactured points in the line. Coordinates are fitted to the live width.
function curve(pts) {
  if (!pts.length) return ''
  const v = pts.map(([x, y], i) => (i ? (y - pts[i - 1][1]) / (x - pts[i - 1][0]) : 0))
  const m = pts.map((_, i) =>
    i === 0
      ? v[1]
      : i === pts.length - 1
        ? v[i]
        : v[i] * v[i + 1] > 0
          ? (2 * v[i] * v[i + 1]) / (v[i] + v[i + 1])
          : 0,
  )
  let out = 'M' + pts[0].join(' ')
  for (let i = 1; i < pts.length; i++) {
    let [x, y] = pts[i],
      [a, b] = pts[i - 1],
      dx = (x - a) * 0.36
    out += ' C' + [a + dx, b + dx * m[i - 1], x - dx, y - dx * m[i], x, y].join(' ')
  }
  return out
}
function spark(values) {
  const v = Forecast.chunks(values.slice(-Math.min(84, 7 * Math.floor(values.length / 7)))),
    hi = Math.max(...v),
    lo = Math.min(...v)
  const points = v.map((y, i) => [2 + (i * 90) / (v.length - 1), 24 - (20 * (y - lo)) / (hi - lo || 1)])
  return `<svg class="spark" viewBox="0 0 94 28" aria-hidden="true"><path d="${curve(points)}L92 27H2Z" fill="url(#sparkfade)"/><path d="${curve(points)}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>`
}
function series(items, holdout = false) {
  const { sum, seq, chunks, q } = Forecast
  const weekly = view === 'dashboard' ? overviewStep === 'week' : granularity === 'week' && !holdout
  const step = weekly ? 7 : 1
  const horizon = holdout ? report.hold : h
  const n = holdout
    ? horizon
    : Math.min(
        Math.floor(Math.max(...items.map((i) => i.y.length)) / step),
        weekly ? 14 : Math.min(42, h * 2),
      ) * step
  const arr = seq(n, (i) => sum(items.map((it) => (holdout ? it.test.obs : it.y).at(i - n) || 0)))
  const future = seq(horizon, (i) => sum(items.map((it) => (holdout ? it.test : it.model).p[i])))
  const len = Math.min(...items.map((x) => x.model.errors.length))
  const err = seq(len, (i) => sum(items.map((x) => x.model.errors.at(i - len))))
  const rad = q(chunks(err, step).map(Math.abs), 0.8)
  return { past: chunks(arr, step), next: chunks(future, step), step, rad, holdout, horizon }
}
function draw(el, s) {
  if (!el || !el.isConnected) return
  const { past, next, step, rad, holdout } = s,
    v = holdout ? past : past.concat(next),
    split = past.length - 1
  const w = el.clientWidth,
    H = el.clientHeight
  if (w < 60) return
  const pad = w < 450 ? 35 : 47,
    right = w - 10,
    bt = H - 30,
    top = 15
  const high = Math.max(1, ...past, ...next.map((x) => x + (holdout ? 0 : rad)))
  const unit = 10 ** Math.floor(Math.log10(high / 4))
  const gap = Math.max(
    1,
    [1, 1.25, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((k) => k * unit >= high / 4) * unit,
  )
  const max = gap * 4
  const x = (i) => pad + ((right - pad) * i) / (v.length - 1)
  const y = (n) => bt - ((bt - top) * n) / max
  const label = (i) => day((i - split) * step)
  const path = (a, at = 0, delta = 0) => curve(a.map((u, i) => [x(i + at), y(Math.max(u + delta, 0))]))
  const f = holdout ? next : [past.at(-1), ...next],
    at = holdout ? 0 : split
  const area = (delta) => f.map((z, i) => [x(i + at), y(Math.max(0, z + (i ? delta : 0)))])
  const band = curve(area(rad)) + ' ' + curve(area(-rad).reverse()).replace('M', 'L') + 'Z'
  const ticks = Math.max(2, Math.floor((w - pad) / 94))
  const tickIds = [...new Set(Forecast.seq(ticks + 1, (i) => Math.round((i * (v.length - 1)) / ticks)))]
  let grid = Forecast.seq(
    5,
    (i) =>
      `<text x="${pad - 11}" y="${y(i * gap) + 4}" text-anchor="end">${short(i * gap)}</text><path d="M${pad} ${y(i * gap)}H${right}" stroke="var(--line)" stroke-dasharray="${i ? '3 4' : '0'}"/>`,
  ).join('')
  grid += tickIds
    .map(
      (i, j) =>
        `<text x="${x(i)}" y="${H - 5}" text-anchor="${j === 0 ? 'start' : j === ticks ? 'end' : 'middle'}">${date(label(i))}</text>`,
    )
    .join('')
  const c = 'var(--blue)',
    c2 = holdout ? 'var(--orange)' : c
  el.innerHTML = `<svg width="100%" height="100%" role="img" aria-label="${t('Sales and predictions', 'Savdo va prognoz')}"><defs>
 <linearGradient id="wash" x2="0" y2="1"><stop stop-color="${c}" stop-opacity=".19"/><stop offset="1" stop-color="${c}" stop-opacity=".005"/></linearGradient>
 </defs>${grid}
 <path class="wash" d="${path(past)}L${x(split)} ${bt}H${pad}Z" fill="url(#wash)"/>
 ${holdout ? '' : `<path d="${band}" fill="${c}" opacity=".1"/><path d="M${x(split)} ${top}V${bt}" stroke="${c}" opacity=".45" stroke-dasharray="3 4"/>`}
 <path d="${path(past)}" fill="none" stroke="${c}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round" class="stroke"/>
 <path d="${path(f, at)}" fill="none" stroke="${c2}" stroke-width="2.25" stroke-linecap="round" stroke-dasharray="6 6"/>
 <circle cx="${right}" cy="${y(f.at(-1))}" r="4" stroke="var(--card)" stroke-width="2" fill="${c2}"/>
 <g id="cursor"><path stroke="var(--muted)" stroke-width="1" stroke-dasharray="3 4"/><circle r="11" fill="${c}" opacity=".12"/><circle r="5.7" stroke="var(--card)" stroke-width="2.4" fill="${c}"/></g></svg><div class="hint"></div>`
  const hint = el.querySelector('.hint'),
    cross = el.querySelector('#cursor')
  let active = split
  function show(i, initial = false) {
    active = Forecast.clamp(i, 0, v.length - 1)
    const px = x(active),
      py = y(v[active])
    cross.querySelector('path').setAttribute('d', `M${px} ${top} V${bt}`)
    cross.querySelectorAll('circle').forEach((dot) => {
      dot.setAttribute('cx', px)
      dot.setAttribute('cy', py)
    })
    hint.hidden = initial && (w < 420 || holdout)
    const isNext = active > split
    hint.innerHTML = `<small>${step === 7 ? date(day((active - split) * step - 6)) + ' – ' : ''}${date(label(active))}</small><b>${num(v[active])} ${units()}</b>${isNext ? '<small>' + t('Range', 'Oraliq') + ' ' + num(Math.max(0, v[active] - rad)) + ' – ' + num(v[active] + rad) + '</small>' : ''}${holdout ? '<small>' + t('Prediction', 'Prognoz') + ' ' + num(next[active]) + '</small>' : ''}`
    const left = px + hint.offsetWidth + 18 > w || px > w * 0.58 ? px - hint.offsetWidth - 14 : px + 14
    hint.style.left = Math.max(0, Math.min(left, w - hint.offsetWidth)) + 'px'
    hint.style.top = Math.max(1, Math.min(bt - hint.offsetHeight, py - hint.offsetHeight * 0.55)) + 'px'
    cross.style.opacity = hint.hidden ? '0' : '1'
  }
  show(split, true)
  el.onpointermove = (e) =>
    show(
      Math.round(((e.clientX - el.getBoundingClientRect().left - pad) / (right - pad)) * (v.length - 1)),
    )
  el.onpointerdown = el.onpointermove
  el.onpointerleave = () => show(split, true)
  el.onkeydown = (e) => {
    if (['ArrowLeft', 'ArrowRight'].includes(e.key)) {
      e.preventDefault()
      show(active + (e.key === 'ArrowRight' ? 1 : -1))
    }
  }
}
