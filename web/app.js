'use strict'
const $ = (s) => document.querySelector(s)
const { sum, seq, clamp } = Forecast
const esc = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (x) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[x],
  )
function icon(id, size = 18) {
  return `<svg aria-hidden="true" class="ico" width="${size}" height="${size}" viewBox="0 0 256 256" fill="currentColor">${icons[id]}</svg>`
}
const brand = icon('stack-fill', 34)
const key = 'smartstock.planning.v2'
let saved = {}
try {
  saved = JSON.parse(localStorage.getItem(key)) || {}
} catch {}
let prefs = {
  lang: navigator.language.startsWith('uz') ? 'uz' : 'en',
  dark: false,
  owner: 'Store owner',
  review: 7,
  buffer: 2,
  ...saved.prefs,
}
let uploaded = saved.uploaded,
  data = saved.custom && uploaded ? uploaded : DEMO
let configs = saved.configs || { demo: {}, custom: {} }
let report = Forecast.analyze(data)
saved = null
let view = 'dashboard',
  h = 28,
  granularity = 'week',
  product = -1,
  filter = 'all',
  page = 0,
  sort = 'default',
  dir = 1
let focusBefore,
  resize,
  notice,
  memoryOnly = false,
  preview,
  editing,
  busy = false
const t = (a, b) => (prefs.lang === 'uz' ? b : a)
const num = (x) =>
  x == null
    ? '—'
    : Math.round(x)
        .toLocaleString(t('en-US', 'ru-RU'))
        .replace(/\u00a0/g, ' ')
const pct = (x) => (x == null ? '—' : (x * 100).toFixed(1) + '%')
const short = (x) =>
  x >= 1e6 ? +(x / 1e6).toFixed(2) + 'm' : x >= 1000 ? +(x / 1000).toFixed(2) + 'k' : +x.toFixed(2)
const units = () => t('units', 'dona')
const days = (x) => x + ' ' + t(x === 1 ? 'day' : 'days', 'kun')
const day = (offset, base = data.end) =>
  new Date(Date.parse(base) + offset * 86400000).toISOString().slice(0, 10)
function date(key, year = false) {
  const [a, m, d] = key.split('-')
  const month = t(
    'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec',
    'yan fev mar apr may iyn iyl avg sen okt noy dek',
  ).split(' ')[+m - 1]
  return +d + ' ' + month + (year ? ' ' + a : '')
}
const btn = (action, html, cl = '', attrs = '') =>
  `<button type="button" data-do="${action}" class="${cl}" ${attrs}>${html}</button>`
const sym = (a, id, label, cl = '') =>
  btn(a, icon(id), 'iconbtn ' + cl, `aria-label="${esc(label)}" title="${esc(label)}"`)
const go = (id, html, cl = '') => btn('go', html, cl, 'data-to="' + id + '"')
const action = (a, i, html, cl = '') => btn(a, html, cl, `data-index="${i}"`)

const current = () => configs[data.demo ? 'demo' : 'custom']
const uploadBtn = () => btn('import', icon('upload', 17) + t('Import sales', 'Savdo yuklash'), 'primary')
const downloadBtn = () => btn('export', icon('download', 16) + t('Export CSV', 'CSV olish'), 'outline')
const riskText = (r) =>
  ({
    good: t('In stock', 'Yetarli'),
    low: t('Reorder', 'Buyurtma kerak'),
    urgent: t('At risk', 'Xavfda'),
    missing: t('Set stock', 'Qoldiq kiriting'),
  })[r]
const modelName = (id) =>
  ({
    ridge: t('Ridge regression', 'Ridge regressiyasi'),
    level: t('28-day mean', '28 kunlik o‘rtacha'),
    weekday: t('Weighted weekday', 'Hafta kuni bo‘yicha'),
    weekly: t('Last week', 'O‘tgan hafta'),
    intermittent: 'Croston SBA',
    year: t('Seasonal blend', 'Mavsumiy model'),
  })[id]
const chip = (r) => `<span class="chip ${r}">${riskText(r)}</span>`
const pages = () => ({
  dashboard: ['layout-dashboard', t('Overview', 'Bosh sahifa')],
  forecast: ['chart-spline', t('Forecasts', 'Prognozlar')],
  inventory: ['boxes', t('Inventory', 'Ombor')],
  orders: ['shopping-bag', t('Order plan', 'Buyurtma rejasi')],
  test: ['chart-no-axes-combined', t('Backtesting', 'Prognoz sinovi')],
  data: ['database', t('Sales data', 'Savdo tarixi')],
})
function persist() {
  try {
    localStorage.setItem(key, JSON.stringify({ configs, prefs, uploaded, custom: !data.demo }))
    memoryOnly = false
  } catch {
    memoryOnly = true
  }
}
function toast(msg) {
  clearTimeout(notice)
  const el = $('#toast')
  el.innerHTML =
    icon('circle-check') +
    '<span>' +
    esc(
      memoryOnly
        ? t('Temporary session only. Export your work.', 'Vaqtinchalik seans. Natijani eksport qiling.')
        : msg,
    ) +
    '</span>'
  el.classList.add('show')
  notice = setTimeout(() => el.classList.remove('show'), 3600)
}
function products() {
  return report.items.map((it, i) => {
    const p = Forecast.plan(it, current()[i], prefs.review, prefs.buffer)
    return {
      ...it,
      ...p,
      i,
      total: sum(it.model.p.slice(0, h)),
      sold: sum(it.y.slice(-h)),
      status: ['urgent', 'low', 'missing', 'good'].indexOf(p.risk),
    }
  })
}
const priority = (rows) =>
  rows
    .filter((r) => r.buy > 0 || r.risk === 'urgent')
    .sort((a, b) => a.status - b.status || (a.runsOut ?? 43) - (b.runsOut ?? 43) || b.buy - a.buy)
const identity = (r) =>
  `<span class="who"><strong>${esc(r.name)}</strong><small>${esc(r.sku)}</small></span>`
function sidebar(alerts) {
  const p = pages()
  function nav(id) {
    return go(
      id,
      icon(p[id][0] + (view === id ? '-fill' : ''), 20) +
        `<span>${p[id][1]}</span>` +
        (id === 'orders' && alerts.length ? '<em>' + alerts.length + '</em>' : ''),
      'nav ' + (view === id ? 'active' : ''),
    )
  }
  return `<aside>
 <div class="brand">${brand}<b>SmartStock</b>${sym('menu', 'x', t('Close', 'Yopish'), 'onlymobile')}</div>
 ${go('data', icon('storefront', 21) + '<span class="who"><strong>' + esc(data.demo ? 'Online Retail II' : data.name) + '</strong><small>' + (data.demo ? t('Demo store', 'Namuna do‘kon') : num(data.items.length) + ' SKU') + '</small></span>' + icon('caret-up-down', 16), 'store')}
 <nav><h6>${t('Workspace', 'Ish maydoni')}</h6>${['dashboard', 'forecast', 'inventory', 'orders'].map(nav).join('')}
 <div class="rule"></div><h6>${t('Analysis', 'Tahlil')}</h6>${['test', 'data'].map(nav).join('')}</nav>
 <div class="sidefoot">
 ${btn('settings', icon('settings', 19) + '<span>' + t('Settings', 'Sozlamalar') + '</span>', 'nav')}
 ${btn('help', icon('circle-help', 19) + '<span>' + t('Quick guide', 'Qo‘llanma') + '</span>', 'nav')}</div></aside><div class="shade" data-do="menu"></div>`
}
function topbar(alerts) {
  return `<header>${sym('menu', 'menu', t('Menu', 'Menyu'), 'onlymobile')}
 <button class="microbrand" data-do="go" data-to="dashboard" aria-label="SmartStock">${brand}<span>SmartStock</span></button>
 ${btn('search', icon('search', 18) + '<span>' + t('Search products or SKU', 'Mahsulot yoki kodni qidiring') + '</span><kbd>Ctrl K</kbd>', 'search')}
 <div class="tools">${btn('lang', icon('globe', 16) + prefs.lang.toUpperCase(), 'language', 'title="English / O‘zbekcha"')}
 ${sym('theme', prefs.dark ? 'sun' : 'moon', t('Switch theme', 'Tungi rejim'))}
 ${btn('alerts', icon('bell', 19) + (alerts.length ? '<i></i>' : ''), 'iconbtn bell', 'aria-label="' + t('Stock alerts', 'Ogohlantirishlar') + '"')}
 <span class="divider"></span>
 ${btn('settings', icon('user-circle', 24) + '<span>' + esc(prefs.owner === 'Store owner' ? t('Store owner', 'Do‘kon egasi') : prefs.owner) + '</span>' + icon('chevron-down', 14), 'account', 'aria-label="' + t('Settings', 'Sozlamalar') + '"')}
 </div></header>`
}
function horizon() {
  return `<div class="seg">${[7, 14, 28].map((k) => action('h', k, k + t('D', 'K'), k === h ? 'sel' : '')).join('')}</div>`
}
function title() {
  const text = {
    dashboard: data.demo
      ? num(data.items.length) +
        t(
          ' products · Historical sales with sample inventory',
          ' mahsulot · Tarixiy savdo va namunaviy qoldiq',
        )
      : esc(data.name) + ' · ' + num(data.items.length) + ' SKU',
    forecast: t(
      'Projected sales after the last recorded date',
      'Oxirgi savdodan keyingi kunlar uchun hisob',
    ),
    inventory: t(
      'Edit stock and supplier terms for each product',
      'Qoldiq va yetkazib berish shartlarini tahrirlang',
    ),
    orders: t('Plan the next replenishment by pack size', 'Qadoq hajmiga mos xarid miqdorlari'),
    test: t(
      'Predictions compared with sales kept out of training',
      'Model ko‘rmagan savdo kunlari bilan taqqoslash',
    ),
    data: t('Your files are processed in this browser', 'Fayllar shu brauzerda qayta ishlanadi'),
  }[view]
  return `<div class="title"><div><h1>${view === 'dashboard' ? t('Sales overview', 'Savdo tahlili') : pages()[view][1]}</h1><p>${text}</p></div><div class="row">
 ${view === 'dashboard' ? go('data', icon('calendar-days', 17) + (data.demo ? t('Demo · ', 'Namuna · ') : t('As of ', 'Sana ')) + date(data.end, true), 'outline datebtn') + uploadBtn() : view === 'data' ? uploadBtn() : view === 'orders' ? btn('settings', icon('sliders-horizontal', 16) + t('Rules', 'Qoidalar'), 'outline') + downloadBtn() : view === 'inventory' ? horizon() + uploadBtn() : downloadBtn()}
 </div></div>`
}
function legend(test = false) {
  return `<div class="legend"><i></i>${t('Actual sales', 'Haqiqiy savdo')}<i class="dashed ${test ? 'orange' : ''}"></i>${t('Forecast', 'Prognoz')}${test ? '' : '<i class="swatch"></i>' + t('Error range', 'Xato oralig‘i')}</div>`
}
let overviewStep = 'week'
function hero(rows) {
  const total = sum(rows.map((r) => r.total)),
    sold = sum(rows.map((r) => r.sold)),
    growth = sold ? total / sold - 1 : null
  const up = growth >= 0
  return `<section class="card hero">
 <div class="between"><h2>${t('Demand forecast', 'Talab prognozi')}${sym('method', 'info', t('How it works', 'Hisoblash usuli'), 'info')}</h2>${horizon()}</div>
 <div class="metric"><b>${num(total)}</b><span>${units()}</span>${growth === null || Math.abs(growth) < 0.0005 ? '' : `<em class="change ${up ? 'plus' : 'minus'}">${icon(up ? 'arrow-up-right' : 'arrow-down-right', 14)}${pct(Math.abs(growth))}</em>`}</div>
 <div class="compare">${date(day(1))} – ${date(day(h), true)} <span>·</span> ${t('vs. prior ', 'avvalgi ') + days(h) + t('', 'ga nisbatan') + ' (' + num(sold) + ')'}</div>
 <div id="plot" role="group" tabindex="0" aria-label="${t('Use arrow keys to inspect the graph', 'Grafik uchun strelka tugmalarini bosing')}"></div>
 <div class="between chartfoot">${legend()}${view === 'dashboard' ? btn('cadence', icon('calendar-dots', 16) + (overviewStep === 'week' ? t('Weekly', 'Haftalik') : t('Daily', 'Kunlik')) + icon('caret-up-down', 13), 'cadence') : ''}</div>
 </section>`
}
function shortageDate(r) {
  if (!r.runsOut) return '<span class="due">' + icon('calendar-days') + '</span>'
  const [d, m] = date(day(r.runsOut)).split(' ')
  return `<span class="due ${r.risk}"><small>${m}</small><strong>${d}</strong></span>`
}
function alertRows(alerts, limit = 5) {
  return alerts
    .slice(0, limit)
    .map((r) =>
      action(
        'edit',
        r.i,
        `${shortageDate(r)}<span class="who"><strong>${esc(r.name)}</strong><small>${num(r.stock)} ${t('on hand', 'dona')} · ${t(r.lead + 'd lead time', r.lead + ' kun yetkazish')}</small></span><span class="qty">${r.buy ? '+' + num(r.buy) : t('Earlier', 'Tezroq')}<small>${r.buy ? units() : t('delivery', 'yetkazish')}</small></span>`,
        'alertline',
      ),
    )
    .join('')
}
function alertCard(alerts, rows) {
  const unknown = rows.filter((r) => r.stock == null).length
  return `<section class="card alerts"><div class="between"><h2>${t('Stockout dates', 'Tanqislik sanalari')} <em>${alerts.length}</em></h2>${sym('alerts', 'arrow-up-right', t('See all', 'Hammasi'), 'tiny')}</div>
 <div class="alertbody">${alerts.length ? alertRows(alerts) : empty(unknown ? t('Enter stock to calculate orders', 'Buyurtma uchun qoldiqni kiriting') : t('No shortages projected', 'Zaxira yetarli'))}</div>
 ${go(unknown && !alerts.length ? 'inventory' : 'orders', (unknown && !alerts.length ? t('Enter stock', 'Qoldiq kiritish') : t('Review orders', 'Buyurtma rejasi')) + icon('arrow-right', 16), 'outline full')}</section>`
}
const empty = (text) => `<div class="empty">${icon('package-open', 30)}<p>${text}</p></div>`
function filterRows(rows) {
  let filtered =
    filter === 'all'
      ? rows
      : rows.filter((r) => (filter === 'buy' ? r.buy > 0 || r.risk === 'urgent' : filter === r.risk))
  if (sort === 'default') return filtered
  const val = (r) => r[sort] ?? Infinity
  return filtered
    .slice()
    .sort((a, b) => dir * (typeof val(a) === 'string' ? val(a).localeCompare(val(b)) : val(a) - val(b)))
}
function table(rows) {
  const order = view === 'orders',
    inv = view === 'inventory',
    demo = data.demo
  const all = filterRows(rows),
    per = 8,
    pgs = Math.ceil(all.length / per)
  page = Math.min(page, Math.max(0, pgs - 1))
  const th = (id, label) =>
    `<th>${id ? btn('sort', label + icon(sort === id ? (dir === 1 ? 'arrow-up' : 'arrow-down') : 'arrow-up-down', 13), sort === id ? 'sorted' : '', 'data-by="' + id + '"') : label}</th>`
  const names = {
    all: t('All products', 'Barchasi'),
    buy: t('Action needed', 'Chora kerak'),
    urgent: t('At risk', 'Xavfda'),
    good: t('In stock', 'Yetarli'),
    missing: t('Set stock', 'Qoldiq kerak'),
  }
  const sub = order
    ? t('Replenishment', 'Xarid ro‘yxati')
    : inv
      ? t('Stock levels', 'Ombor qoldig‘i')
      : t('Products', 'Mahsulotlar')
  return `<section class="card panel"><div class="panelhead"><h2>${sub}<em>${all.length}</em></h2><div class="row">
 <label class="select">${icon('list-filter', 16)}<select id="filter" aria-label="${t('Filter', 'Saralash')}">${Object.entries(
   names,
 )
   .map(([k, label]) => `<option value="${k}" ${filter === k ? 'selected' : ''}>${label}</option>`)
   .join('')}</select>${icon('chevron-down', 14)}</label>
 ${view === 'dashboard' ? downloadBtn() : ''}</div></div>
 <div class="tablebox"><table><thead><tr>${th('name', t('Product', 'Mahsulot'))}
 ${order ? th('stock', t('On hand', 'Qoldiq')) + th('incoming', t('Inbound', 'Yo‘lda')) + th('target', t('Target', 'Maqsad')) + th('pack', t('Pack', 'Qadoq')) + th('buy', t('Order qty', 'Buyurtma')) : inv ? th('stock', t('On hand', 'Qoldiq')) + th('incoming', t('Inbound', 'Yo‘lda')) + th('lead', t('Lead time', 'Yetkazish')) + th('pack', t('Pack', 'Qadoq')) + th('total', t('Forecast', 'Prognoz') + ' · ' + days(h)) : th('sold', t('Sold', 'Sotildi') + ' · ' + days(h)) + th('total', t('Forecast', 'Prognoz') + ' · ' + days(h)) + th('stock', t('On hand', 'Qoldiq')) + th('', t('Weekly sales', 'Haftalik savdo'))}
 ${th('status', t('Status', 'Holat'))}<th></th></tr></thead><tbody>
 ${all
   .slice(page * per, page * per + per)
   .map(
     (
       r,
     ) => `<tr data-do="edit" data-index="${r.i}"><td>${action('edit', r.i, identity(r), 'product')}</td>
 ${order ? `<td>${num(r.stock)}</td><td>${num(r.incoming)}</td><td>${num(r.target)}</td><td>${num(r.pack)}</td><td class="blue"><b>${num(r.buy)}</b></td>` : inv ? `<td>${num(r.stock)}</td><td>${num(r.incoming)}</td><td>${days(r.lead)}</td><td>${num(r.pack)}</td><td>${num(r.total)}</td>` : `<td>${num(r.sold)}</td><td><strong>${num(r.total)}</strong></td><td>${num(r.stock)}</td><td>${action('forecast', r.i, spark(r.y) + icon('arrow-up-right', 14) + '<span class="sr-only">' + t('Forecast for ', 'Prognoz · ') + esc(r.name) + '</span>', 'trendlink')}</td>`}
 <td>${chip(r.risk)}</td><td>${icon('chevron-right', 16)}</td></tr>`,
   )
   .join('')}
 </tbody></table></div>
 ${all.length ? '' : empty(order && filter === 'buy' ? t('No suggested orders. Check any products without stock counts.', 'Tavsiya yo‘q. Qoldiqsiz mahsulotlarni tekshiring.') : t('No matching products', 'Mahsulot topilmadi'))}
 <div class="panelfoot"><small>${demo ? t('Actual sales · Illustrative stock and delivery terms', 'Haqiqiy savdo · Namunaviy qoldiq va yetkazish shartlari') : t('Select an item to update its stock', 'Qoldiqni o‘zgartirish uchun mahsulotni bosing')}</small>
 ${pgs > 1 ? `<div class="row">${btn('prev', icon('chevron-left', 15), 'outline', page ? '' : 'disabled')}${page + 1} / ${pgs}${btn('next', icon('chevron-right', 15), 'outline', page === pgs - 1 ? 'disabled' : '')}</div>` : ''}</div></section>`
}
function stats(items) {
  return `<div class="stats">${items.map(([k, v, sub]) => `<section class="card"><span>${k}</span><b>${v}</b><small>${sub}</small></section>`).join('')}</div>`
}
function orderPage(rows, alerts) {
  const missing = rows.filter((r) => r.stock === null).length,
    urgent = rows.filter((r) => r.risk === 'urgent').length
  return (
    stats([
      [
        t('Order quantity', 'Buyurtma miqdori'),
        num(sum(alerts.map((r) => r.buy))),
        num(alerts.filter((r) => r.buy > 0).length) + ' SKU',
      ],
      [
        t('At risk before delivery', 'Yetkazishgacha xavfda'),
        urgent,
        t(
          'Check earlier delivery even when order qty is zero',
          'Buyurtma nol bo‘lsa ham tezroq yetkazishni tekshiring',
        ),
      ],
      [
        t('Review interval', 'Tekshirish oralig‘i'),
        days(prefs.review),
        days(prefs.buffer) + t(' of buffer', ' zaxira'),
      ],
    ]) +
    `<div class="note">${icon('info')}${missing ? go('inventory', missing + t(' products need stock counts. Open inventory', ' ta qoldiq kiritilmagan. Omborni ochish'), 'link') : t('Target covers lead time, review interval and buffer. Export creates a draft CSV only.', 'Maqsad yetkazish, tekshirish va zaxira kunlarini qoplaydi. CSV — buyurtma loyihasi.')}</div>` +
    table(rows)
  )
}
function productSelector(rows) {
  return `<label class="select sku">${icon('package', 16)}<select id="sku" aria-label="SKU"><option value="-1">${t('All products', 'Barcha mahsulotlar')}</option>${rows.map((r) => `<option value="${r.i}" ${r.i === product ? 'selected' : ''}>${esc(r.name)} · ${esc(r.sku)}</option>`).join('')}</select>${icon('chevron-down', 16)}</label>`
}
function forecastPage(rows) {
  const items = product === -1 ? rows : [rows[product]]
  const r = items[0]
  const { next, rad, step } = series(items)
  return `<div class="row selector">${productSelector(rows)}${'<div class="seg">' + btn('weekly', t('Weekly', 'Haftalik'), granularity === 'week' ? 'sel' : '') + btn('daily', t('Daily', 'Kunlik'), granularity === 'day' ? 'sel' : '') + '</div>'}${product >= 0 ? action('edit', product, t('Edit stock', 'Qoldiqni kiritish'), 'link') : ''}</div>
 ${hero(items)}<section class="card panel"><div class="panelhead"><h2>${t('Forecast breakdown', 'Prognoz tafsilotlari')}</h2><small>${product === -1 ? t('Product-level models', 'Har mahsulotga alohida model') : modelName(r.model.id)}</small></div>
 <div class="tablebox"><table><thead><tr><th>${t('Period', 'Davr')}</th><th>${t('Expected units', 'Kutilgan savdo')}</th><th>${t('Low estimate', 'Past baho')}</th><th>${t('High estimate', 'Yuqori baho')}</th><th>${t('Cumulative', 'Jami')}</th></tr></thead>
 <tbody>${next.map((v, i) => `<tr><td>${step === 7 ? date(day(i * step + 1)) + ' – ' : ''}${date(day(i * step + step), true)}</td><td><b>${num(v)}</b></td><td>${num(Math.max(0, v - rad))}</td><td>${num(v + rad)}</td><td>${num(sum(next.slice(0, i + 1)))}</td></tr>`).join('')}</tbody></table></div></section>`
}
let cachedRolling
function windows(scope) {
  if (!cachedRolling || cachedRolling.report !== report || cachedRolling.product !== product) {
    cachedRolling = { report, product, values: Forecast.rolling(scope, report.hold) }
  }
  const runs = cachedRolling.values
  if (runs.length < 2) return ''
  return `<section class="card panel"><div class="panelhead"><h2>${t('Earlier forecast windows', 'Davrlar bo‘yicha sinov')}<em>${runs.length}</em></h2>
 <small>${t('WAPE · lower is better', 'WAPE · kichik xato yaxshiroq')}</small></div>
 <div class="tablebox"><table><thead><tr><th>${t('Sales period', 'Savdo davri')}</th><th>${t('Daily', 'Kunlik')}</th><th>${t('Daily baseline', 'Kunlik mezon')}</th><th>${t('Weekly', 'Haftalik')}</th><th>${t('Weekly baseline', 'Haftalik mezon')}</th></tr></thead>
 <tbody>${runs.map((x) => `<tr><td>${date(day(x.start))} – ${date(day(x.end), true)}</td><td><b>${pct(x.daily.wape)}</b></td><td>${pct(x.base.wape)}</td><td><b>${pct(x.weekly.wape)}</b></td><td>${pct(x.weekBase.wape)}</td></tr>`).join('')}</tbody></table></div>
 <div class="panelfoot"><small>${t('Each row uses only sales before that window. Weekly errors compare 7-day totals per product.', 'Har qator faqat davrdan oldingi savdoda o‘qitilgan. Haftalik xato mahsulotlar bo‘yicha 7 kunlik jamini taqqoslaydi.')}</small></div></section>`
}
function testPage(rows) {
  const a = product < 0 ? report : rows[product].test,
    { score, base } = a
  const scope = product < 0 ? rows : [rows[product]]
  return `<div class="between selector">${productSelector(rows)}${btn('method', icon('info', 16) + t('Method', 'Metodika'), 'link')}</div>
 ${stats([
   ['WAPE', pct(score.wape), t('Daily absolute error ÷ sales', 'Kunlik mutlaq xato / savdo')],
   [
     t('Last-week baseline', 'Haftalik mezon'),
     pct(base.wape),
     t('Same weekdays repeated', 'Hafta kunlari takrorlandi'),
   ],
   [
     t('Mean absolute error', 'O‘rtacha mutlaq xato'),
     score.mae.toFixed(1),
     t('Units per SKU per day', 'Kuniga, har mahsulot uchun'),
   ],
 ])}
 <section class="card hero"><div class="between"><h2>${t('Held-out sales', 'Sinovdagi savdo')}</h2><small>${date(day(1 - report.hold))} – ${date(data.end, true)}</small></div>
 <div id="plot" tabindex="0"></div><div class="chartfoot">${legend(true)}</div></section>
 <div class="note">${icon('info')}${t('Lower is better. Errors are calculated per product and day before aggregation. The chart sums the selected products.', 'Kichik xato yaxshiroq. Avval har bir mahsulot va kun uchun xato hisoblanadi. Grafikda tanlangan mahsulotlar yig‘indisi ko‘rsatiladi.')}</div>
 ${windows(scope)}
 <section class="card panel"><div class="panelhead"><h2>${t('Model performance', 'Model natijalari')}</h2></div><div class="tablebox"><table><thead><tr><th>${t('Product', 'Mahsulot')}</th><th>${t('Test model', 'Sinov modeli')}</th><th>WAPE</th><th>${t('Baseline', 'Mezon')}</th><th>MAE</th><th>${t('Bias', 'Og‘ish')}</th></tr></thead><tbody>
 ${scope.map((r) => `<tr><td>${action('edit', r.i, identity(r), 'product')}</td><td>${modelName(r.test.id)}</td><td><b>${pct(r.test.score.wape)}</b></td><td>${pct(r.test.base.wape)}</td><td>${r.test.score.mae.toFixed(1)}</td><td>${r.test.score.bias.toFixed(1)}</td></tr>`).join('')}</tbody></table></div></section>`
}
function dataPage() {
  function source(s) {
    return `<div class="datasource">${icon(s.demo ? 'database' : 'file-spreadsheet', 24)}<div class="who"><strong>${esc(s.name)}</strong><small>${date(s.start, true)} – ${date(s.end, true)} · ${s.items.length} SKU</small></div>${s === data ? '<span class="chip good">' + t('Active', 'Faol') + '</span>' : btn('switch', t('Open', 'Ochish'), 'outline')}${s.demo ? '' : sym('remove', 'trash-2', t('Delete local copy', 'Nusxani o‘chirish'))}</div>`
  }
  return (
    stats([
      [t('Sales lines', 'Savdo qatorlari'), num(data.rows), esc(data.name)],
      [t('Items', 'Mahsulotlar'), data.items.length, 'SKU'],
      [
        t('Latest record', 'Oxirgi sana'),
        date(data.end, true),
        t('First day · ', 'Boshlanishi · ') + date(data.start, true),
      ],
    ]) +
    `<section class="card copy"><h2>${t('Data sources', 'Manbalar')}</h2>${uploaded ? source(uploaded) : ''}${source(DEMO)}
 <p>${t('Demo sales are from a UK gift retailer. Stock levels and supplier terms are examples. Historical forecasts start on 9 December 2011.', 'Namuna Britaniya sovg‘a do‘koni savdosidan olingan. Qoldiq va yetkazish shartlari misol uchun. Tarixiy prognoz 2011-yil 9-dekabrdan boshlanadi.')}</p>
 <p>Chen, D. (2012). <a href="https://doi.org/10.24432/C5CG6D" target="_blank" rel="noopener noreferrer">Online Retail II</a>, UCI · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a> · ${t('24 products, daily totals of positive sales', '24 mahsulot, musbat savdolarning kunlik yig‘indisi')}.</p></section>
 <section class="card copy"><h2>${t('Bring your sales history', 'Savdo tarixini kiriting')}</h2>${formatHelp()}${btn('template', icon('download', 16) + t('Download example CSV', 'CSV namunasi'), 'outline')}</section>`
  )
}
function render() {
  resize?.disconnect()
  document.documentElement.dataset.theme = prefs.dark ? 'dark' : 'light'
  document.documentElement.lang = prefs.lang

  document.body.classList.remove('menuopen')
  const rows = products(),
    alerts = priority(rows)
  const content = () =>
    ({
      dashboard: () =>
        `<div class="columns">${hero(rows)}${alertCard(alerts, rows)}</div>${table(rows)}`,
      forecast: () => forecastPage(rows),
      inventory: () => table(rows),
      orders: () => orderPage(rows, alerts),
      test: () => testPage(rows),
      data: dataPage,
    })[view]()
  $('#root').innerHTML =
    `<svg width="0" height="0" class="defs"><defs><linearGradient id="sparkfade" x2="0" y2="1"><stop stop-color="var(--blue)" stop-opacity=".16"/><stop offset="1" stop-color="var(--blue)" stop-opacity="0"/></linearGradient></defs></svg>
 ${sidebar(alerts)}<div class="shell">${topbar(alerts)}<main class="v-${view}">${title()}${content()}</main></div>`
  const el = $('#plot')
  if (el) {
    const s = series(product < 0 || view === 'dashboard' ? rows : [rows[product]], view === 'test')
    draw(el, s)
    let width = el.clientWidth
    resize = new ResizeObserver(() => {
      if (width !== el.clientWidth) {
        width = el.clientWidth
        draw(el, s)
      }
    })
    resize.observe(el)
  }
  document.title = pages()[view][1] + ' · SmartStock'
}
function goto(id, i = -1) {
  closeDialog()
  view = id
  product = i
  sort = 'default'
  dir = 1
  filter = id === 'orders' ? 'buy' : 'all'
  page = 0
  render()
  window.scrollTo(0, 0)
}
function closeDialog() {
  preview = null
  $('#overlay').innerHTML = ''
  $('#root').inert = false
  document.body.classList.remove('locked')
  if (focusBefore?.isConnected) focusBefore.focus({ preventScroll: true })
  focusBefore = null
}
function dialog(title, html, drawer = false) {
  if (!focusBefore) focusBefore = document.activeElement
  document.body.classList.remove('menuopen')
  document.body.classList.add('locked')
  $('#root').inert = true
  $('#overlay').innerHTML =
    `<div class="scrim ${drawer ? 'drawer' : ''}"><section class="modal" role="dialog" aria-modal="true" aria-labelledby="dlgtitle"><div class="modhead"><h2 id="dlgtitle">${title}</h2>${sym('close', 'x', t('Close', 'Yopish'))}</div><div class="modbody">${html}</div></section></div>`
  ;($('.modal [autofocus]') || $('.modal button')).focus({ preventScroll: true })
}
function formFoot(label) {
  return `<div class="footactions">${btn('close', t('Cancel', 'Bekor qilish'), 'outline')}<button class="primary" type="submit">${label}</button></div>`
}
const field = (key, label, value, min, max, optional = false) =>
  `<label>${label}<input type="number" inputmode="numeric" name="${key}" min="${min}" max="${max}" value="${value ?? ''}" ${optional ? '' : 'required'} placeholder="${min}–${max}"></label>`
function settings() {
  dialog(
    t('Settings', 'Sozlamalar'),
    `<form id="preferences">
 <label>${t('Profile name', 'Ismingiz')}<input name="owner" value="${esc(prefs.owner)}" required maxlength="26"></label>
 <div class="fields"><label>${t('Language', 'Til')}<select name="lang"><option value="en">English</option><option value="uz" ${prefs.lang === 'uz' ? 'selected' : ''}>O‘zbekcha</option></select></label>
 <label>${t('Theme', 'Ranglar')}<select name="theme"><option value="light">${t('Light', 'Yorug‘')}</option><option value="dark" ${prefs.dark ? 'selected' : ''}>${t('Dark', 'Tungi')}</option></select></label></div>
 <h3>${t('Order rules', 'Buyurtma qoidalari')}</h3>
 <div class="fields">${field('review', t('Review every (days)', 'Tekshirish (kun)'), prefs.review, 1, 14)}${field('buffer', t('Buffer (days)', 'Zaxira (kun)'), prefs.buffer, 0, 7)}</div>
 <p>${t('Hold enough units for delivery time plus the time until the next review. Buffer days add extra forecast demand. These rules apply to all products.', 'Tovar yetib kelguncha va keyingi tekshiruvgacha kutilgan savdo qoplanadi. Zaxira kunlari qo‘shimcha talabni hisobga oladi. Qoidalar barcha mahsulotlarga tegishli.')}</p>
 ${formFoot(t('Save changes', 'Saqlash'))}</form>`,
  )
}
function edit(i) {
  editing = i
  const r = products()[i]
  dialog(
    t('Product details', 'Mahsulot tafsilotlari'),
    `<div class="datasource">${identity(r)}${action('forecast', i, t('Forecast', 'Prognoz') + icon('arrow-up-right', 15), 'link')}</div>
 <div class="summary"><div><small>${days(h)} · ${t('forecast', 'prognoz')}</small><b>${num(r.total)} ${units()}</b></div><div><small>${t('Model', 'Model')}</small><b>${modelName(r.model.id)}</b></div></div>
 ${action('test', i, t('Held-out WAPE', 'Sinovdagi WAPE') + ' · ' + pct(r.test.score.wape) + icon('arrow-up-right', 15), 'link')}
 <form id="stockform"><h3>${t('Supply settings', 'Ta’minot shartlari')}</h3>
 <p>${t('Inventory at the end of ', 'Kun oxiridagi qoldiq · ') + date(data.end, true)}. ${data.demo ? t('Demo quantities are illustrative.', 'Namunadagi qoldiq shartli.') : ''}</p>
 <div class="fields">${field('stock', t('On hand', 'Omborda'), r.stock, 0, 1e9, true)}${field('incoming', t('Inbound units', 'Yo‘ldagi tovar'), r.incoming, 0, 1e9)}${field('lead', t('Lead time (days)', 'Yetkazish (kun)'), r.lead, 1, 21)}${field('pack', t('Units per pack', 'Qadoqdagi dona'), r.pack, 1, 1e6)}</div>
 <p>${t('Inbound stock is counted after the lead time. Leave on hand blank if unknown.', 'Yo‘ldagi tovar yetkazish muddati o‘tgach hisoblanadi. Qoldiq noma’lum bo‘lsa, bo‘sh qoldiring.')}</p>
 <div id="live"></div>${formFoot(t('Save stock', 'Saqlash'))}</form>`,
    true,
  )
  updatePlan()
}
function stockValues() {
  const obj = Object.fromEntries(new FormData($('#stockform')))
  return Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, v === '' ? null : Number(v)]))
}
function trajectory(p, model) {
  if (p.stock == null) return ''
  const n = p.lead + prefs.review + prefs.buffer
  let remaining = p.stock
  const levels = [remaining]
  for (let i = 0; i < n; i++) {
    if (i === p.lead) remaining += p.incoming
    remaining -= model.p[i]
    levels.push(remaining)
  }
  const lo = Math.min(...levels, 0),
    hi = Math.max(...levels, 1)
  const X = (i) => 5 + (i * 330) / n,
    Y = (q) => 6 + (56 * (hi - q)) / (hi - lo)
  const route = levels.map((q, i) => (i ? 'L' : 'M') + X(i) + ' ' + Y(q)).join(' ')
  return `<div class="burn"><div class="between"><small>${t('Balance without a new order', 'Yangi xaridsiz qoldiq')}</small><b>${num(levels.at(-1))}</b></div>
 <svg viewBox="0 0 340 68" role="img" aria-label="${t('Stock trajectory', 'Qoldiq grafigi')}">
 <rect x="5" y="${Y(0)}" width="330" height="${62 - Y(0)}" rx="3" fill="var(--red)" opacity=".065"/>
 <path d="M5 ${Y(0)}H335" stroke="var(--muted)" stroke-dasharray="4 4" opacity=".65"/>
 <path d="M${X(p.lead)} 5V63" stroke="var(--blue)" stroke-dasharray="3 3" opacity=".6"/>
 <path d="${route}" fill="none" stroke="var(--blue)" stroke-width="2.4" stroke-linejoin="round"/>
 <circle cx="335" cy="${Y(levels.at(-1))}" r="3.5" fill="var(--blue)"/></svg>
 <div class="between"><small>${date(data.end)}</small><small>${t('Lead time ends', 'Muddat oxiri')} · ${date(day(p.lead))}</small><small>${date(day(n))}</small></div></div>`
}
function updatePlan() {
  const f = $('#stockform')
  if (!f.checkValidity()) {
    $('#live').textContent = t('Check the values above.', 'Qiymatlarni tekshiring.')
    return
  }
  const p = Forecast.plan(report.items[editing], stockValues(), prefs.review, prefs.buffer)
  $('#live').innerHTML =
    `<div class="estimate"><div class="between"><b>${t('Suggested order', 'Tavsiya')}</b>${chip(p.risk)}</div>
 <h2>${num(p.buy)} ${units()}</h2>
 <p>${t('Target', 'Maqsad')} ${num(p.target)} · ${days(p.lead + prefs.review + prefs.buffer)}. ${p.stock === null ? t('Enter a stock count.', 'Qoldiqni kiriting.') : t('First projected shortage', 'Birinchi yetishmovchilik') + ' · ' + (p.runsOut ? date(day(p.runsOut), true) : t('None in 42 days', '42 kun yetadi'))}</p>
 ${p.risk === 'urgent' ? '<p class="urgent">' + t('Stock may run short before delivery. Check an earlier shipment.', 'Tovar yetkazilishidan oldin tugashi mumkin. Tezroq yetkazishni tekshiring.') + '</p>' : ''}${trajectory(p, report.items[editing].model)}</div>`
}
function search() {
  dialog(
    t('Find a product', 'Mahsulot qidirish'),
    `<input id="query" autofocus placeholder="${t('Search by name or SKU', 'Mahsulot yoki kod')}" autocomplete="off"><div id="results"></div>`,
  )
  searchResults('')
}
function searchResults(query) {
  const found = products()
    .filter((r) => (r.name + ' ' + r.sku).toLowerCase().includes(query.trim().toLowerCase()))
    .slice(0, 20)
  $('#results').innerHTML =
    found.map((r) => action('edit', r.i, identity(r) + chip(r.risk), 'datasource')).join('') ||
    empty(t('No matches', 'Natija yo‘q'))
}
function explain(guide = false) {
  dialog(
    guide ? t('Quick guide', 'Qo‘llanma') : t('How estimates work', 'Hisoblash usuli'),
    guide
      ? `
 <h3>${t('1. Import daily sales', '1. Kunlik savdoni yuklang')}</h3><p>${t('Try the historical store or import CSV or Excel from Sales data. Forecasts start the day after the latest sale date in the file.', 'Tarixiy namuna bilan tanishing yoki Savdo tarixi orqali CSV yoki Excel kiriting. Prognoz fayldagi oxirgi sanadan keyingi kundan boshlanadi.')}</p>
 <h3>${t('2. Check the forecast', '2. Prognozni tekshiring')}</h3><p>${t('Pick a product in Forecasts. Switch between daily and weekly totals. Check error against the weekly baseline in Backtesting.', 'Prognozlar bo‘limida mahsulotni tanlang. Kunlik va haftalik hisobni ko‘ring. Sinovda xatoni haftalik mezon bilan solishtiring.')}</p>
 <h3>${t('3. Plan your order', '3. Buyurtmani rejalang')}</h3><p>${t('Select a product in Inventory to enter stock. Adjust lead time and pack size. Export the order plan for review. No purchase is sent.', 'Omborda mahsulotni tanlang, qoldiq, yetkazish va qadoqni kiriting. Rejani CSV ga oling. Xarid avtomatik yuborilmaydi.')}</p>
 ${uploadBtn()}`
      : `
 <h3>${t('Model selection', 'Model tanlash')}</h3><p>${t('Each SKU is evaluated separately on up to five earlier time windows. Candidates include last week, weighted weekdays, ridge regression, a four-week average, intermittent sales (Croston SBA) and an annual blend when enough history exists. Daily and weekly absolute errors have equal weight.', 'Har mahsulotda beshtagacha oldingi davr tekshiriladi. O‘tgan hafta, vaznli hafta kunlari, Ridge regressiyasi, 4 haftalik o‘rtacha, Croston SBA va tarix yetarli bo‘lsa yillik model solishtiriladi. Kunlik va haftalik mutlaq xato teng vaznda.')}</p>
 <h3>${t('Test period', 'Sinov davri')} · ${days(report.hold)}</h3><p>${t('The final period was hidden during test model selection. WAPE divides the sum of absolute errors by total actual sales. A dash means zero sales. The live forecast refits on all recorded days.', 'Sinovda oxirgi davr yashiriladi. WAPE mutlaq xatolar yig‘indisini haqiqiy savdoga bo‘ladi. Savdo nol bo‘lsa chiziqcha chiqadi. Yangi prognoz butun tarixda qayta o‘qitiladi.')}</p>
 <h3>${t('Error range', 'Xato oralig‘i')}</h3><p>${t('The band uses the 80th percentile of absolute validation errors for the displayed interval. It is descriptive. Holidays, unusual bulk orders and stockouts can move actual sales outside it.', 'Oraliq tanlangan davr uchun tekshiruvdagi mutlaq xatolarning 80-persentiliga asoslanadi. U kafolat bermaydi. Bayramlar, katta buyurtmalar va tanqislik savdoga ta’sir qiladi.')}</p>
 ${go('test', t('Check test results', 'Sinovni ko‘rish') + icon('arrow-right', 15), 'outline')}`,
  )
}
function formatHelp() {
  return `<p>${t('CSV (UTF-8) or Excel (.xlsx, first sheet). One row per sale or daily total. Use at least 42 days per product, with 7 recorded dates spanning at least 28 days.', 'CSV (UTF-8) yoki Excel (.xlsx, birinchi varaq). Har qator bitta savdo yoki kunlik jami. Har mahsulotda 42 kunlik tarix va kamida 28 kunni qamragan 7 ta sana bo‘lsin.')}</p>
 <code>date,sku,name,units,stock,lead,pack,incoming</code>
 <p>${t('Required: date (YYYY-MM-DD), sku and units sold (whole numbers ≥ 0). Use 0 for no sales. Missing days after the first record count as zero. Same-day rows are added.', 'Majburiy ustunlar — date (YYYY-MM-DD), sku (kod), units (sotilgan dona, ≥ 0). Savdosiz kunlarga 0 kiriting. Birinchi yozuvdan keyin yo‘q kunlar 0 deb olinadi. Bitta kundagi savdolar qo‘shiladi.')}</p>
 <p>${t('Optional: name, closing stock and incoming on the final date, lead (1–21 days, default 5), pack (default 1). Limit 12 MB, 100,000 rows and 500 products.', 'Ixtiyoriy — name (nom), oxirgi sanadagi stock (qoldiq) va incoming (yo‘ldagi dona), lead (1–21 kun, odatda 5), pack (qadoq, odatda 1). Chegara 12 MB, 100 000 qator va 500 mahsulot.')}</p>`
}
function importBox(error = '') {
  dialog(
    t('Import sales', 'Savdo yuklash'),
    `
 ${error ? '<p class="error" role="alert">' + esc(error) + '</p>' : ''}
 ${btn('choose', icon('cloud-upload', 28) + '<b>' + t('Choose a file or drop it here', 'Fayl tanlang yoki shu yerga tashlang') + '</b><small>CSV, XLSX · 12 MB</small>', 'drop')}
 ${btn('template', icon('download', 15) + t('Get example CSV', 'CSV namunasini olish'), 'link')}
 ${formatHelp()}<p class="privacy">${icon('shield-check', 16)}${t('Processed locally. A summary is saved in this browser until deleted or replaced.', 'Hisob shu yerda bajariladi. Yig‘ma ma’lumot o‘chirilguncha yoki almashtirilguncha brauzerda saqlanadi.')}</p>`,
  )
}
async function readFile(file) {
  if (!file || busy) return
  busy = true
  dialog(t('Checking sales', 'Savdo tekshirilmoqda'), '<div class="spinner"></div>')
  try {
    await new Promise((r) => setTimeout(r, 50))
    preview = await Importer.read(file)
    const p = preview
    dialog(
      t('Review import', 'Faylni tekshiring'),
      `<h3>${esc(p.name)}</h3><p>${date(p.start, true)} – ${date(p.end, true)}</p><div class="summary"><div><small>${t('Rows', 'Qatorlar')}</small><b>${num(p.rows)}</b></div><div><small>SKU</small><b>${p.items.length}</b></div></div>
  <p>${t('First forecast date', 'Birinchi prognoz sanasi')} · ${date(day(1, p.end), true)}</p>
  <p>${num(p.gaps)} ${t('missing product days counted as zero.', 'ta yetishmagan kun 0 deb olinadi.')} ${num(p.items.filter((i) => i.stock == null).length)} ${t('products need a final stock count.', 'ta mahsulotga oxirgi qoldiq kerak.')}</p>
  ${uploaded ? '<p class="error">' + t('This replaces the previous import and its stock edits in this browser.', 'Bu brauzerda oldingi fayl va unga tegishli tahrirlar almashtiriladi.') + '</p>' : ''}
  <div class="footactions">${btn('close', t('Cancel', 'Bekor qilish'), 'outline')}${btn('confirm', t('Run forecast', 'Hisoblash') + icon('arrow-right', 16), 'primary')}</div>`,
    )
  } catch (error) {
    const [k, row] = error.message.split('|')
    const errors = {
      rows: t('Use 1–100,000 rows.', '1–100 000 qator kiriting.'),
      columns: t('Check headers: date, sku, units.', 'date, sku, units ustunlarini tekshiring.'),
      date: t('Invalid date. Use YYYY-MM-DD.', 'Sana xato. YYYY-MM-DD kiriting.'),
      values: t(
        'Check SKU and nonnegative whole units.',
        'Kod va manfiy bo‘lmagan butun miqdorni tekshiring.',
      ),
      skus: t('Limit 500 products.', 'Ko‘pi bilan 500 ta mahsulot.'),
      stock: t('Check stock, lead, incoming or pack size.', 'Qoldiq, muddat yoki qadoqni tekshiring.'),
      long: t('Limit 10 years or 600,000 product days.', '10 yil yoki 600 000 mahsulot-kun chegarasi.'),
      short: t(
        'Insufficient history. Check date requirements below.',
        'Tarix yetarli emas. Quyidagi sana talablarini tekshiring.',
      ),
      size: t('File exceeds 12 MB.', 'Fayl 12 MB dan katta.'),
      excel: t(
        'Cannot read workbook. Save the first sheet as UTF-8 CSV.',
        'Excel o‘qilmadi. Birinchi varaqni UTF-8 CSV qiling.',
      ),
      type: t('Select CSV or XLSX.', 'CSV yoki XLSX tanlang.'),
      csv: t('Check CSV separators and quotes.', 'CSV ajratkichlarini tekshiring.'),
    }
    importBox(
      (errors[k] || errors.type) +
        (row ? ' · ' + (k === 'short' ? 'SKU ' : t('Row ', 'Qator ')) + row : ''),
    )
  } finally {
    busy = false
  }
}
function activate(next, fresh = false) {
  const nextReport = Forecast.analyze(next)
  if (fresh) {
    uploaded = next
    configs.custom = {}
  }
  data = next
  report = nextReport
  cachedRolling = null
  preview = null
  h = 28
  granularity = 'week'
  persist()
  goto('dashboard')
  toast(t('Forecast ready', 'Prognoz tayyor'))
}
function saveCSV(name, rows) {
  const cell = (v) => {
    let s = String(v ?? '')
    if (typeof v === 'string' && /^[\s]*[=+@-]/.test(s)) s = "'" + s
    return '"' + s.replace(/"/g, '""') + '"'
  }
  const blob = new Blob(['\ufeff', rows.map((r) => r.map(cell).join(',')).join('\r\n')], {
    type: 'text/csv;charset=utf-8',
  })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = 'SmartStock-' + name + '.csv'
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}
function template() {
  const rows = [['date', 'sku', 'name', 'units', 'stock', 'lead', 'pack', 'incoming']]
  for (const it of DEMO.items.slice(0, 3))
    it.y
      .slice(-112)
      .forEach((v, i) =>
        rows.push([
          day(i - 111, DEMO.end),
          it.sku,
          it.name,
          v,
          i === 111 ? it.stock : '',
          it.lead,
          it.pack,
          i === 111 ? 0 : '',
        ]),
      )
  saveCSV('sample', rows)
}
function exportFile() {
  const rows = products(),
    which = product === -1 ? rows : [rows[product]]
  let fields, lines
  if (view === 'forecast') {
    fields = ['date', 'sku', 'name', 'expected_units', 'low', 'high', 'model']
    lines = which.flatMap((r) =>
      r.model.p
        .slice(0, h)
        .map((p, i) => [
          day(i + 1),
          r.sku,
          r.name,
          +p.toFixed(3),
          +Math.max(0, p - r.model.radius).toFixed(3),
          +(p + r.model.radius).toFixed(3),
          r.model.id,
        ]),
    )
  } else if (view === 'test') {
    fields = ['date', 'sku', 'name', 'actual', 'prediction', 'weekly_baseline', 'model']
    lines = which.flatMap((r) =>
      r.test.obs.map((y, i) => [
        day(1 - report.hold + i),
        r.sku,
        r.name,
        y,
        +r.test.p[i].toFixed(4),
        r.test.baseline[i],
        r.test.id,
      ]),
    )
  } else {
    fields = [
      'as_of',
      'sku',
      'name',
      'stock',
      'incoming',
      'lead',
      'pack',
      'review_days',
      'buffer_days',
      'target',
      'order_units',
      'order_packs',
      'first_shortage',
      'status',
      'forecast_' + h + 'd',
      'model',
      'demo',
    ]
    lines = filterRows(rows)
      .filter((r) => view !== 'orders' || r.buy > 0)
      .map((r) => [
        data.end,
        r.sku,
        r.name,
        r.stock,
        r.incoming,
        r.lead,
        r.pack,
        prefs.review,
        prefs.buffer,
        r.target,
        r.buy,
        r.buy == null ? '' : r.buy / r.pack,
        r.runsOut ? day(r.runsOut) : '',
        r.risk,
        +r.total.toFixed(2),
        r.model.id,
        !!data.demo,
      ])
  }
  if (!lines.length) {
    toast(t('No matching rows to export', 'Eksport uchun qator yo‘q'))
    return
  }
  saveCSV(view + '-' + data.end, [fields, ...lines])
}
document.addEventListener('submit', (e) => {
  e.preventDefault()
  if (e.target.id === 'stockform') current()[editing] = stockValues()
  if (e.target.id === 'preferences') {
    const v = Object.fromEntries(new FormData(e.target))
    prefs = {
      owner: v.owner.trim() || prefs.owner,
      lang: v.lang,
      dark: v.theme === 'dark',
      review: +v.review,
      buffer: +v.buffer,
    }
  }
  persist()
  closeDialog()
  render()
  toast(t('Changes saved', 'Saqlandi'))
})
document.addEventListener('click', (e) => {
  if (e.target.classList.contains('scrim')) {
    closeDialog()
    return
  }
  const node = e.target.closest('[data-do]')
  if (!node || node.disabled) return
  const { do: a, index, to, by } = node.dataset,
    i = +index
  const handlers = {
    go: () => goto(to),
    cadence: () => {
      overviewStep = overviewStep === 'week' ? 'day' : 'week'
      render()
    },
    menu: () => document.body.classList.toggle('menuopen'),
    close: closeDialog,
    theme: () => {
      prefs.dark = !prefs.dark
      persist()
      render()
    },
    lang: () => {
      prefs.lang = t('uz', 'en')
      persist()
      render()
    },
    edit: () => edit(i),
    forecast: () => goto('forecast', i),
    test: () => goto('test', i),
    h: () => {
      h = i
      render()
    },
    weekly: () => {
      granularity = 'week'
      render()
    },
    daily: () => {
      granularity = 'day'
      render()
    },
    settings,
    import: () => importBox(),
    search,
    method: () => explain(),
    help: () => explain(true),
    alerts: () => {
      const alerts = priority(products())
      dialog(
        t('Stockout dates', 'Tanqislik sanalari'),
        (alertRows(alerts, alerts.length) || empty(t('No new alerts', 'Yangi xabar yo‘q'))) +
          go('orders', t('Review orders', 'Buyurtma rejasi'), 'primary full'),
        true,
      )
    },
    choose: () => $('#file').click(),
    template,
    export: exportFile,
    confirm: () => activate(preview, true),
    switch: () => activate(data.demo ? uploaded : DEMO),
    remove: () =>
      dialog(
        t('Remove saved sales?', 'Savdo tarixi o‘chirilsinmi?'),
        '<p>' +
          t(
            'This clears your local import and its stock edits. Your original spreadsheet stays on your device.',
            'Import va uning qoldiq tahrirlari o‘chiriladi. Asl fayl qurilmangizda qoladi.',
          ) +
          '</p><div class="footactions">' +
          btn('close', t('Cancel', 'Bekor qilish'), 'outline') +
          btn('erase', t('Remove', 'O‘chirish'), 'danger') +
          '</div>',
      ),
    erase: () => {
      uploaded = null
      preview = null
      configs.custom = {}
      activate(DEMO)
    },
    sort: () => {
      dir = sort === by ? -dir : by === 'name' || by === 'status' ? 1 : -1
      sort = by
      page = 0
      render()
    },
    prev: () => {
      page--
      render()
    },
    next: () => {
      page++
      render()
    },
  }
  handlers[a]?.()
})
document.addEventListener('change', (e) => {
  const { id, value, files } = e.target
  if (id === 'file') {
    readFile(files[0])
    e.target.value = ''
  }
  if (id === 'sku') {
    product = +value
    render()
  }
  if (id === 'filter') {
    filter = value
    page = 0
    render()
  }
})
document.addEventListener('input', (e) => {
  if (e.target.id === 'query') searchResults(e.target.value)
  if (e.target.closest('#stockform')) updatePlan()
})
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    closeDialog()
    document.body.classList.remove('menuopen')
  }
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault()
    if (!$('.modal')) search()
  }
  if (e.key === 'Enter' && e.target.id === 'query') {
    e.preventDefault()
    $('#results button')?.click()
  }
  if (e.key === 'Tab' && $('.modal')) {
    const nodes = [
      ...document.querySelectorAll('.modal button:not(:disabled),.modal input,.modal select,.modal a'),
    ]
    if (e.shiftKey && nodes[0] === e.target) {
      e.preventDefault()
      nodes.at(-1).focus()
    } else if (!e.shiftKey && nodes.at(-1) === e.target) {
      e.preventDefault()
      nodes[0].focus()
    }
  }
})
document.addEventListener('dragover', (e) => {
  if (e.dataTransfer.types.includes('Files')) e.preventDefault()
})
document.addEventListener('drop', (e) => {
  if (e.dataTransfer.files.length) {
    e.preventDefault()
    readFile(e.dataTransfer.files[0])
  }
})
render()
