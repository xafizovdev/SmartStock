// Only numeric day serials and text are read. Never evaluate spreadsheet formulas.
const Importer = (() => {
  const DAY = 86400000
  function dateKey(v) {
    const s = String(v).trim()
    if (/^\d{5}(\.\d+)?$/.test(s))
      return new Date((Math.floor(+s) - 25569) * DAY).toISOString().slice(0, 10)
    const m = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T ]\d{1,2}:\d{2}.*)?$/)
    if (!m) return null
    const key = [m[1], m[2].padStart(2, '0'), m[3].padStart(2, '0')].join('-')
    return isNaN(Date.parse(key)) || new Date(key).toISOString().slice(0, 10) !== key ? null : key
  }
  function parse(rows, name) {
    if (rows.length < 2 || rows.length > 100001) throw Error('rows')
    const head = Array.from(rows[0], (v) =>
      String(v ?? '')
        .trim()
        .toLowerCase()
        .replace(/[ _-]/g, ''),
    )
    const col = (names) => head.findIndex((v) => names.split(' ').includes(v))
    const cols = {
      date: col('date invoicedate sana day'),
      sku: col('sku stockcode productid itemid kod'),
      name: col('name product productname description mahsulot nomi'),
      qty: col('units quantity quantitysold sold qty sales miqdor sotuv'),
      stock: col('stock onhand stockonhand qoldiq'),
      pack: col('pack packsize'),
      lead: col('lead leaddays leadtime'),
      incoming: col('incoming onorder'),
    }
    if (cols.date < 0 || cols.qty < 0 || Math.max(cols.sku, cols.name) < 0) throw Error('columns')
    if (cols.sku < 0) cols.sku = cols.name
    const items = new Map()
    let start = '9999',
      end = '',
      count = 0
    for (let r = 1; r < rows.length; r++) {
      const row = rows[r],
        get = (k) => String(row[cols[k]] ?? '').trim()
      if (!row.some((v) => String(v ?? '').trim())) continue
      const date = dateKey(get('date')),
        sku = get('sku'),
        units = Number(get('qty'))
      if (!date || date < '1970' || date > '2100') throw Error('date|' + (r + 1))
      if (
        !sku ||
        sku.length > 100 ||
        get('name').length > 160 ||
        !get('qty') ||
        !Number.isSafeInteger(units) ||
        units < 0 ||
        units > 1e7
      )
        throw Error('values|' + (r + 1))
      start = date < start ? date : start
      end = date > end ? date : end
      if (!items.has(sku))
        items.set(sku, { sku, name: sku, first: date, last: date, meta: {}, sales: new Map() })
      if (items.size > 500) throw Error('skus')
      const obj = items.get(sku)
      if (date < obj.first) obj.first = date
      if (date > obj.last) obj.last = date
      obj.sales.set(date, (obj.sales.get(date) || 0) + units)
      count++
      for (const [field, min, max] of [
        ['stock', 0, 1e9],
        ['incoming', 0, 1e9],
        ['lead', 1, 21],
        ['pack', 1, 1e6],
        ['name'],
      ]) {
        const raw = get(field)
        if (!raw) continue
        const v = field === 'name' ? raw : Number(raw)
        if (field !== 'name' && (!Number.isSafeInteger(v) || v < min || v > max))
          throw Error('stock|' + (r + 1))
        if (date >= (obj.meta[field] || '')) {
          obj[field] = v
          obj.meta[field] = date
        }
      }
    }
    if (!count) throw Error('rows')
    const span = (Date.parse(end) - Date.parse(start)) / DAY + 1
    if (span > 3653 || span * items.size > 600000) throw Error('long')
    const data = {
      start,
      end,
      name: name.replace(/\.(csv|xlsx)$/i, ''),
      rows: count,
      items: [],
      gaps: 0,
      stale: 0,
    }
    for (const obj of items.values()) {
      const n = 1 + (Date.parse(end) - Date.parse(obj.first)) / DAY
      if (n < 42 || obj.sales.size < 7 || Date.parse(obj.last) - Date.parse(obj.first) < 28 * DAY)
        throw Error('short|' + obj.sku)
      const y = Array(n).fill(0)
      for (const [d, u] of obj.sales) y[(Date.parse(d) - Date.parse(obj.first)) / DAY] = u
      data.gaps += n - obj.sales.size
      if (obj.meta.stock && obj.meta.stock !== end) {
        delete obj.stock
        data.stale++
      }
      if (obj.meta.incoming && obj.meta.incoming !== end) delete obj.incoming
      delete obj.meta
      delete obj.sales
      data.items.push({ ...obj, y })
    }
    return data
  }
  function excel(buf) {
    const decoder = new TextDecoder()
    let total = 0
    const files = fflate.unzipSync(new Uint8Array(buf), {
      filter(f) {
        if (
          !/^xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|worksheets\/sheet\d+\.xml)$/.test(
            f.name,
          )
        )
          return false
        total += f.originalSize
        if (total > 32 * 1024 ** 2 || (!f.originalSize && f.size > 64)) throw Error('size')
        return true
      },
    })
    function xml(path) {
      if (!files[path]) throw Error('excel')
      const s = decoder.decode(files[path])
      if (/<!DOCTYPE/i.test(s)) throw Error('excel')
      return new DOMParser().parseFromString(s, 'application/xml')
    }
    const book = xml('xl/workbook.xml')
    if (['1', 'true'].includes(book.querySelector('workbookPr')?.getAttribute('date1904')))
      throw Error('excel')
    const id = book.querySelector('sheet')?.getAttribute('r:id')
    const rel = [...xml('xl/_rels/workbook.xml.rels').querySelectorAll('Relationship')].find(
      (x) => x.getAttribute('Id') === id,
    )
    const path = rel?.getAttribute('Target') || ''
    const shared = files['xl/sharedStrings.xml']
      ? [...xml('xl/sharedStrings.xml').querySelectorAll('si')].map((x) => x.textContent)
      : []
    const sheet = xml(path.startsWith('/') ? path.slice(1) : 'xl/' + path)
    return Array.from(sheet.querySelectorAll('row'), (r) => {
      const row = []
      for (const cell of r.querySelectorAll('c')) {
        const idx =
          [...(cell.getAttribute('r') || '').replace(/\d/g, '')].reduce(
            (v, c) => v * 26 + c.charCodeAt(0) - 64,
            0,
          ) - 1
        if (idx < 0 || idx > 255) continue
        const v = cell.querySelector('v')?.textContent ?? cell.querySelector('is')?.textContent ?? ''
        row[idx] = cell.getAttribute('t') === 's' ? shared[Number(v)] : v
      }
      return row
    })
  }
  async function read(file) {
    if (!file || file.size > 12 * 1024 ** 2) throw Error('size')
    if (/\.xlsx$/i.test(file.name)) {
      let rows
      try {
        rows = excel(await file.arrayBuffer())
      } catch {
        throw Error('excel')
      }
      return parse(rows, file.name)
    }
    if (!/\.csv$/i.test(file.name)) throw Error('type')
    const { data, errors } = Papa.parse(await file.text(), {
      skipEmptyLines: 'greedy',
      delimitersToGuess: [',', ';', '\t'],
    })
    if (errors.length) throw Error('csv')
    return parse(data, file.name)
  }
  return { parse, read, dateKey }
})()
if (typeof module !== 'undefined') module.exports = Importer
