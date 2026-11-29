import '@fontsource/instrument-serif/latin-400.css'
import '@fontsource/barlow-condensed/latin-500.css'
import {
  basin,
  changeBook,
  example,
  getBook,
  home,
  isPresent,
  key,
  linkParent,
  linkPartners,
  now,
  relatives,
  span,
  year,
} from './book.js'
import { chronology, limits } from './chronology.js'
const $ = (id) => document.getElementById(id)
const safe = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[
        c
      ],
  )
const action = (label, what, id = '', className = '') =>
  '<button type="button" data-do="' +
  what +
  '" data-id="' +
  safe(id) +
  '" class="' +
  className +
  '">' +
  safe(label) +
  '</button>'
const reduced = matchMedia('(prefers-reduced-motion: reduce)'),
  dialog = $('dialog'),
  content = $('content'),
  plot = chronology($('chart'))
let book,
  loadProblem = '',
  opener,
  timer
try {
  book = getBook()
} catch {
  book = example()
  loadProblem =
    'This saved book could not be read. Your original data is still in this browser.'
}
let focusId = 'mara',
  mateId = 'robin',
  world = 'relief',
  when = 1987,
  page = 0,
  childPage = 0,
  engine,
  lastGrow,
  version = 0,
  showNames = true
try {
  const saved = JSON.parse(sessionStorage.getItem('kinmere.place'))
  if (saved && book.people.some((p) => p.id === saved.focusId)) {
    focusId = saved.focusId
    mateId = saved.mateId
    when = Number.isFinite(saved.when) ? saved.when : 1987
    world = saved.world === 'chart' ? 'chart' : 'relief'
    showNames = saved.showNames !== false
    page = Number.isSafeInteger(saved.page) ? Math.max(0, saved.page) : 0
    childPage = Number.isSafeInteger(saved.childPage)
      ? Math.max(0, saved.childPage)
      : 0
  }
} catch {}
const person = (id) => book.people.find((p) => p.id === id)
if (!person(focusId)) focusId = book.people[0].id
function remember() {
  try {
    sessionStorage.setItem(
      'kinmere.place',
      JSON.stringify({
        focusId,
        mateId,
        world,
        when,
        page,
        childPage,
        showNames,
      }),
    )
  } catch {}
}
function notice(s) {
  $('status').textContent = s
  clearTimeout(timer)
  timer = setTimeout(() => {
    $('status').textContent = ''
  }, 4500)
}
function scene() {
  const focus = person(focusId),
    kin = relatives(book, focusId)
  const childIds = new Set(kin.children.map((p) => p.id))
  const links = new Set(kin.partners.map((p) => p.id))
  for (const [parent, child] of book.descent)
    if (parent !== focusId && childIds.has(child)) links.add(parent)
  const mates = book.people.filter((p) => links.has(p.id))
  const solo = kin.children.filter(
    (p) => !book.descent.some(([a, b]) => b === p.id && a !== focusId),
  )
  const mate =
    mateId === 'solo' && solo.length
      ? undefined
      : mates.find((p) => p.id === mateId) || mates[0]
  const children = mate
    ? kin.children.filter((p) =>
        book.descent.some(([a, b]) => a === mate.id && b === p.id),
      )
    : solo
  return {
    focus,
    mate,
    mates,
    children,
    solo,
    paired: kin.partners.includes(mate),
    all: basin(book, focus),
  }
}
function show(html) {
  if (!dialog.open) {
    opener = document.activeElement
    dialog.showModal()
  }
  content.innerHTML = html
  dialog.scrollTop = 0
  const title = content.querySelector('h2')
  title.id = 'panel-title'
  title.tabIndex = -1
  dialog.setAttribute('aria-labelledby', title.id)
  title.focus({ preventScroll: true })
}
$('close').onclick = () => dialog.close()
dialog.addEventListener('close', () => {
  ;(opener?.isConnected ? opener : $('anchor')).focus({ preventScroll: true })
})
function navigate(id, via = null) {
  focusId = id
  mateId = via
  lastGrow = null
  const index = orderedLives(scene()).findIndex((p) => p.id === id)
  page = Math.floor(Math.max(0, index) / chartCapacity())
  childPage = 0
  if (dialog.open) dialog.close()
  render()
}
const chartCapacity = () => (innerWidth < 600 ? 6 : 8)
const childCapacity = () => (innerWidth < 620 ? 2 : 4)
function orderedLives(k) {
  return k.all
    .filter((p) => year(p.born) !== null)
    .sort((a, b) => year(a.born) - year(b.born))
}
function labels(nodes) {
  const holder = $('labels'),
    w = holder.clientWidth,
    h = holder.clientHeight,
    isChart = world === 'chart'
  const signature = JSON.stringify([
    world,
    ...nodes.map((n) => [n.person.id, n.person.name, n.role]),
  ])
  if (holder.dataset.key !== signature) {
    holder.dataset.key = signature
    holder.replaceChildren()
    for (const n of nodes) {
      const b = document.createElement('button')
      b.type = 'button'
      b.className = 'name'
      b.dataset.person = n.person.id
      const role = document.createElement('small'),
        name = document.createElement('span')
      b.append(role, name)
      b.onclick = () => {
        if (n.person.id === focusId) record(focusId)
        else
          navigate(
            n.person.id,
            scene().mates.some((p) => p.id === n.person.id) ? focusId : null,
          )
      }
      holder.append(b)
    }
  }
  holder.hidden = !isChart && !showNames
  const positions = []
  nodes.forEach((n, i) => {
    const b = holder.children[i],
      active = n.person.id === focusId
    b.dataset.selected = active
    b.lastChild.textContent = n.person.name
    b.firstChild.textContent = isChart
      ? n.role || ''
      : n.role === 'Partner' && !scene().paired
        ? 'Co-parent'
        : n.role
    b.title = n.person.name + ' · ' + span(n.person)
    b.setAttribute('aria-label', (active ? 'Read ' : 'Follow ') + n.person.name)
    if (isChart) {
      b.style.setProperty('--swatch', n.color)
      b.style.left = '0'
      b.style.top = n.y + '%'
    } else {
      const bw = b.offsetWidth || 85,
        bh = b.offsetHeight || 39,
        tx = (n.x * w) / 100,
        ty = (n.y * h) / 100
      const x = Math.max(bw / 2 + 2, Math.min(w - bw / 2 - 2, tx))
      const bank =
        n.role === 'Selected life' || (n.role === 'Child' && n.y > 50) ? 1 : -1
      let y = ty + bank * (bh / 2 + 15)
      for (const prev of positions)
        if (
          Math.abs(x - prev.x) < (bw + prev.w) / 2 + 5 &&
          Math.abs(y - prev.y) < (bh + prev.h) / 2 + 6
        )
          y = prev.y + ((bh + prev.h) / 2 + 6) * (ty >= prev.ty ? 1 : -1)
      y = Math.max(bh / 2, Math.min(h - bh / 2, y))
      positions.push({ x, y, ty, w: bw, h: bh })
      b.style.left = x + 'px'
      b.style.top = y + 'px'
      b.dataset.bank = y > ty ? 'below' : 'above'
      b.style.setProperty(
        '--leader',
        Math.max(3, Math.abs(y - ty) - bh / 2) + 'px',
      )
    }
  })
}
function updateYear() {
  when = Number($('years').value)
  $('date').textContent = when
  const lives = scene().all.filter((p) => isPresent(p, when))
  $('alive').textContent =
    lives.length +
    (lives.length === 1 ? ' life' : ' lives') +
    ' in ' +
    when +
    ' ↗'
  $('yearNeedle').style.left = plot.draw(when) + '%'
  remember()
}
function drawChart(k) {
  const ordered = orderedLives(k),
    size = chartCapacity(),
    pages = Math.max(1, Math.ceil(ordered.length / size))
  page = Math.min(page, pages - 1)
  const [min, max] = limits(k.all)
  when = Math.max(min, Math.min(max, when))
  Object.assign($('years'), { min, max, value: when })
  $('minYear').textContent = min
  $('maxYear').textContent = max
  const displayed = ordered.slice(page * size, (page + 1) * size)
  $('field').style.setProperty('--chart-rows', displayed.length)
  const kin = relatives(book, k.focus.id)
  labels(
    plot.prepare(book, displayed, k.focus, k.all).map((n) => ({
      ...n,
      role: kin.partners.includes(n.person)
        ? 'Partner'
        : n.person === k.focus
          ? 'Selected life'
          : '',
    })),
  )
  $('more').hidden = pages === 1
  $('more').textContent = 'Lives ' + (page + 1) + ' / ' + pages + ' →'
  $('yearNeedle').hidden = !ordered.length
  updateYear()
}
async function render(event = null) {
  const turn = ++version,
    k = scene(),
    chart = world === 'chart'
  document.body.dataset.world = world
  $('familyName').textContent = home(book, k.focus.family)
  $('lifeName').textContent = k.focus.name
  const missing = k.all.length - orderedLives(k).length
  const subtitle = chart
    ? k.all.length +
      ' lives in this watershed' +
      (missing ? ' · ' + missing + ' undated in the book' : '')
    : k.mate
      ? (k.paired ? 'With ' : 'Co-parent with ') +
        k.mate.name +
        (k.children.length
          ? ' · ' +
            k.children.length +
            (k.children.length === 1 ? ' child' : ' children')
          : '')
      : k.children.length
        ? 'One recorded parent · ' +
          k.children.length +
          (k.children.length === 1 ? ' child' : ' children')
        : 'An individual river'
  $('worldTitle').textContent = subtitle
  $('familyPick').setAttribute(
    'aria-label',
    home(book, k.focus.family) + ' watershed · choose family',
  )
  $('anchor').textContent = 'Life record ↗'
  $('anchor').setAttribute('aria-label', 'Read the record of ' + k.focus.name)
  $('chartMode').setAttribute('aria-pressed', chart)
  $('reliefMode').setAttribute('aria-pressed', !chart)
  $('chartFoot').hidden = !chart
  $('riverFoot').hidden = chart
  $('relief').hidden = chart
  $('chart').hidden = !chart
  $('yearNeedle').hidden = !chart
  $('names').textContent = showNames ? 'Names on' : 'Names off'
  $('names').setAttribute('aria-pressed', showNames)
  $('union').hidden = !(k.mates.length > 1 || (k.mates.length && k.solo.length))
  $('hint').textContent = chart
    ? 'Ringed links mark births. A gap marks a passing line.'
    : 'Follow a name to enter its watershed.'
  if (chart) {
    engine?.hide()
    drawChart(k)
  } else {
    $('waterKind').textContent = k.mate
      ? k.paired
        ? 'Marriage lake'
        : 'Shared headwaters'
      : k.children.length
        ? 'Single-parent river'
        : 'Headwater'
    $('waterDetail').textContent = k.mate
      ? k.children.length
        ? 'Two rivers feed ' +
          k.children.length +
          (k.children.length === 1 ? ' outlet.' : ' outlets.')
        : 'Two rivers meet in one lake.'
      : k.children.length
        ? 'One river feeds the next generation.'
        : 'One life runs its own course.'
    try {
      if (!engine) {
        const { riverRelief } = await import('./relief.js')
        if (turn !== version) return
        engine = riverRelief($('relief'), labels, reduced)
      }
      const size = childCapacity(),
        pages = Math.max(1, Math.ceil(k.children.length / size))
      childPage = Math.min(childPage, pages - 1)
      const children = k.children.slice(
        childPage * size,
        (childPage + 1) * size,
      )
      $('more').hidden = pages === 1
      $('more').textContent =
        'Outlet names ' + (childPage + 1) + ' / ' + pages + ' →'
      $('release').textContent = children.length
        ? 'Release an outlet ↝'
        : 'Release water ↝'
      engine.set(k.focus, k.mate, k.children, children, event)
    } catch (e) {
      console.warn(e)
      world = 'chart'
      render()
      notice('This browser could not draw the relief. Lifelines is open.')
      return
    }
  }
  remember()
}
$('chartMode').onclick = () => {
  if (world !== 'chart') {
    world = 'chart'
    render()
  }
}
$('reliefMode').onclick = () => {
  if (world !== 'relief') {
    world = 'relief'
    render(lastGrow)
  }
}
$('years').oninput = updateYear
$('alive').onclick = () => {
  const lives = scene().all.filter((p) => isPresent(p, when))
  show(
    '<h2>Lives in ' +
      when +
      '</h2><p class="desc">Recorded lives spanning this year. Open lifespans extend to the present.</p>' +
      lives
        .map(
          (p) =>
            '<button class="catalogItem" data-do="record" data-id="' +
            safe(p.id) +
            '"><span>' +
            safe(p.name) +
            '</span><small>' +
            safe(span(p)) +
            '</small></button>',
        )
        .join('') +
      (lives.length ? '' : '<p>No dated lives span this year.</p>'),
  )
}
let pointer
$('field').addEventListener('pointerdown', (e) => {
  if (e.target.tagName !== 'CANVAS') return
  pointer = {
    x: e.clientX,
    y: e.clientY,
    last: e.clientX,
    moved: false,
    id: e.pointerId,
  }
  e.target.setPointerCapture(e.pointerId)
})
$('field').addEventListener('pointermove', (e) => {
  if (pointer?.id !== e.pointerId) return
  if (Math.abs(e.clientX - pointer.x) > 4) pointer.moved = true
  if (world === 'relief') {
    engine?.rotate((pointer.last - e.clientX) * 0.006)
    pointer.last = e.clientX
  } else if (pointer.moved) {
    $('years').value = plot.yearAt(
      e.clientX - $('chart').getBoundingClientRect().left,
    )
    updateYear()
  }
})
$('field').addEventListener('pointerup', (e) => {
  if (pointer?.id !== e.pointerId) return
  if (world === 'chart' && !pointer.moved) {
    const r = $('chart').getBoundingClientRect(),
      p = plot.personAt(e.clientX - r.left, e.clientY - r.top)
    if (p)
      navigate(p.id, scene().mates.some((m) => m.id === p.id) ? focusId : null)
    else {
      $('years').value = plot.yearAt(e.clientX - r.left)
      updateYear()
    }
  }
  pointer = null
})
$('field').addEventListener('lostpointercapture', () => (pointer = null))
$('left').onclick = () => engine?.rotate(-0.14)
$('right').onclick = () => engine?.rotate(0.14)
$('names').onclick = () => {
  showNames = !showNames
  $('labels').hidden = !showNames
  $('names').setAttribute('aria-pressed', showNames)
  $('names').textContent = showNames ? 'Names on' : 'Names off'
  engine?.resize()
  remember()
}
$('release').onclick = () => {
  const k = scene(),
    kids = k.children.slice(
      childPage * childCapacity(),
      (childPage + 1) * childCapacity(),
    )
  const p = kids.find((c) => c.id === lastGrow?.id) || kids[0] || k.focus
  render({ id: p.id })
  notice(
    kids.length
      ? 'Opened the outlet for ' + p.name
      : 'Water released for ' + p.name,
  )
}
$('more').onclick = () => {
  if (world === 'chart')
    page =
      (page + 1) % Math.ceil(orderedLives(scene()).length / chartCapacity())
  else
    childPage =
      (childPage + 1) % Math.ceil(scene().children.length / childCapacity())
  lastGrow = null
  render()
}
$('union').onclick = () => {
  const k = scene()
  show(
    '<h2>Choose a river</h2>' +
      k.mates.map((p) => action(p.name, 'pair', p.id, 'catalogItem')).join('') +
      (k.solo.length
        ? action('One recorded parent', 'pair', 'solo', 'catalogItem')
        : ''),
  )
}

function record(id) {
  const p = person(id),
    kin = relatives(book, id)
  const group = (name, people) =>
    people.length
      ? '<h3>' +
        name +
        '</h3>' +
        people
          .map((q) => action(q.name, 'record', q.id, 'recordLink'))
          .join(' · ')
      : ''
  show(
    '<h2>' +
      safe(p.name) +
      '</h2><p class="desc">' +
      safe(home(book, p.family)) +
      ' · ' +
      safe(span(p)) +
      (p.place ? ' · ' + safe(p.place) : '') +
      '</p>' +
      (p.note ? '<p class="recordNote">' + safe(p.note) + '</p>' : '') +
      group('Parents', kin.parents) +
      group('Partners', kin.partners) +
      group('Children', kin.children) +
      '<div class="actions">' +
      action('Follow this life ↗', 'follow', id, 'action') +
      action('Add kin', 'add', id) +
      action('Edit record', 'edit', id) +
      '</div>',
  )
}
function directory(families = false) {
  const demo = JSON.stringify(book) === JSON.stringify(example())
  show(
    '<h2>' +
      (families ? 'Watersheds' : 'Family book') +
      '</h2><div class="catalog"><label for="find">Find a name or family</label><input id="find" type="search" autocomplete="off"><div id="results"></div></div><div class="actions">' +
      action(
        demo ? 'Start my family' : 'Start another family',
        demo ? 'start' : 'found',
        '',
        'action',
      ) +
      action('Download family book', 'download') +
      action('Restore a book', 'upload') +
      '</div><p class="desc">' +
      (demo
        ? 'The Venn family is fictional. Start your own book with one person. '
        : '') +
      'Your records are saved in this browser.</p><input id="file" type="file" accept=".json" hidden>',
  )
  function list() {
    const q = $('find').value.trim().toLocaleLowerCase()
    const people = book.people
      .filter((p) =>
        (p.name + ' ' + home(book, p.family)).toLocaleLowerCase().includes(q),
      )
      .sort(
        (a, b) =>
          home(book, a.family).localeCompare(home(book, b.family)) ||
          a.name.localeCompare(b.name),
      )
    $('results').innerHTML =
      people
        .map(
          (p) =>
            '<button class="catalogItem" data-do="' +
            (families ? 'follow' : 'record') +
            '" data-id="' +
            safe(p.id) +
            '"><span>' +
            safe(p.name) +
            '</span><small>' +
            safe(families ? home(book, p.family) : span(p)) +
            '</small></button>',
        )
        .join('') || '<p>No matching lives.</p>'
  }
  list()
  $('find').oninput = list
  $('file').onchange = restore
}
const options = (list) =>
  list
    .map(
      (p) =>
        '<option value="' +
        safe(p.id) +
        '">' +
        safe(p.name) +
        ' · ' +
        safe(span(p)) +
        '</option>',
    )
    .join('')
const field = (id, label, value = '', attr = '') =>
  '<label for="' +
  id +
  '">' +
  safe(label) +
  '</label><input id="' +
  id +
  '" value="' +
  safe(value) +
  '" ' +
  attr +
  '>'
function edit(kind, id) {
  const p = person(id),
    editing = kind === 'edit',
    found = kind === 'found' || kind === 'start',
    relation = kind === 'add'
  const kin = p ? relatives(book, id) : null
  show(
    '<h2>' +
      (editing ? 'Edit a life' : found ? 'Begin a family' : 'Join a life') +
      '</h2><form id="form">' +
      (relation
        ? '<label for="role">Relationship to ' +
          safe(p.name) +
          '</label><select id="role"><option value="child">Child</option><option value="partner">Partner</option><option value="parent">Parent</option></select><div id="otherField"><label for="other">Second parent</label><select id="other"><option value="">Unrecorded</option>' +
          options(book.people.filter((q) => q.id !== id)) +
          '</select></div><label for="existing">Person to connect</label><select id="existing"><option value="">New person</option>' +
          options(book.people.filter((q) => q.id !== id)) +
          '</select>'
        : '') +
      '<div id="newFields">' +
      field(
        'fullName',
        'Full name',
        editing ? p.name : '',
        'maxlength="150" required',
      ) +
      '<label for="home">Home family</label><select id="home">' +
      (found
        ? ''
        : book.families
            .map(
              (f) =>
                '<option value="' +
                safe(f.id) +
                '">' +
                safe(f.name) +
                '</option>',
            )
            .join('')) +
      '<option value="__new">New family</option></select><div id="famField">' +
      field('newFamily', 'Family name', '', 'maxlength="90"') +
      '</div><div class="row">' +
      '<div>' +
      field(
        'born',
        'Born',
        editing ? p.born : '',
        'placeholder="YYYY or YYYY-MM-DD"',
      ) +
      '</div><div>' +
      field('died', 'Died', editing ? p.died : '', 'placeholder="If known"') +
      '</div></div>' +
      field('place', 'Place', editing ? p.place : '', 'maxlength="180"') +
      '<label for="note">Family note</label><textarea id="note" rows="2" maxlength="5000">' +
      safe(editing ? p.note : '') +
      '</textarea></div><p class="error" role="alert"></p><div class="actions"><button class="action" type="submit">Save this life ↗</button></div></form>',
  )
  if (p) $('home').value = p.family
  if (relation)
    $('other').value =
      id === focusId ? scene().mate?.id || '' : kin.partners[0]?.id || ''
  function sync() {
    const fresh = !$('existing')?.value
    $('newFields').hidden = !fresh
    $('fullName').required = fresh
    $('famField').hidden = $('home').value !== '__new'
    $('newFamily').required = fresh && !$('famField').hidden
    if (relation) $('otherField').hidden = $('role').value !== 'child'
  }
  $('home').onchange = sync
  if (relation) {
    $('role').onchange = () => {
      $('home').value = $('role').value === 'partner' ? '__new' : p.family
      sync()
    }
    $('existing').onchange = sync
  }
  sync()
  $('form').onsubmit = async (e) => {
    e.preventDefault()
    const submit = e.submitter
    submit.disabled = true
    try {
      if (loadProblem) throw Error(loadProblem)
      const role = $('role')?.value,
        other = $('other')?.value,
        existing = $('existing')?.value
      const newId = editing ? id : existing || crypto.randomUUID()
      book = await changeBook((next) => {
        if (kind === 'start') {
          if (JSON.stringify(next) !== JSON.stringify(example()))
            throw Error('The book changed. Reopen the family book.')
          for (const k of ['people', 'families', 'pairs', 'descent'])
            next[k] = []
        }
        for (const ref of [
          id,
          existing,
          role === 'child' ? other : null,
        ].filter(Boolean))
          if (!next.people.some((q) => q.id === ref))
            throw Error('One of the people changed. Reopen this record.')
        if (!existing) {
          const fields = Object.fromEntries(
            ['born', 'died', 'place', 'note'].map((k) => [
              k,
              $(k).value.trim(),
            ]),
          )
          fields.name = $('fullName').value.trim()
          if (!fields.name) throw Error('Enter a name.')
          for (const value of [fields.born, fields.died]) {
            if (!value) continue
            if (!/^\d{4}(-\d{2}(-\d{2})?)?$/.test(value))
              throw Error('Enter dates as YYYY, YYYY-MM or YYYY-MM-DD.')
            const iso = (value + '-01-01').slice(0, 10)
            const date = new Date(iso + 'T12:00:00Z')
            if (
              !Number.isFinite(date.valueOf()) ||
              date.toISOString().slice(0, 10) !== iso
            )
              throw Error('Enter a valid calendar date.')
          }
          const precision = Math.min(fields.born.length, fields.died.length)
          if (
            precision &&
            fields.born.slice(0, precision) > fields.died.slice(0, precision)
          )
            throw Error('Death must follow birth.')
          let family = $('home').value
          if (family === '__new') {
            const name = $('newFamily').value.trim()
            if (!name) throw Error('Enter a family name.')
            family = crypto.randomUUID()
            next.families.push({ id: family, name })
          }
          if (!next.families.some((f) => f.id === family))
            throw Error('This family has changed. Reopen the record.')
          const row = { ...fields, family, id: newId }
          if (editing)
            Object.assign(
              next.people.find((q) => q.id === id),
              row,
            )
          else next.people.push(row)
        }
        if (role === 'child') {
          linkParent(next, id, newId)
          if (other) linkParent(next, other, newId)
        }
        if (role === 'parent') linkParent(next, newId, id)
        if (role === 'partner') linkPartners(next, id, newId)
      })
      dialog.close()
      page = 0
      childPage = 0
      lastGrow = null
      focusId = found ? newId : id
      if (found) {
        mateId = null
        lastGrow = { id: newId, birth: false }
      }
      if (role === 'partner') {
        mateId = newId
        lastGrow = { id: newId, birth: false }
      }
      if (role === 'parent' && world === 'relief') {
        focusId = newId
        mateId = null
        lastGrow = { id: newId, birth: false }
      }
      if (role === 'child') {
        mateId = other || 'solo'
        lastGrow = { id: newId, birth: true }
        when = year(person(newId).born) ?? when
        const index = scene().children.findIndex((q) => q.id === newId)
        childPage = Math.floor(Math.max(0, index) / childCapacity())
      }
      if (world === 'chart') {
        const ordered = scene()
          .all.filter((p) => year(p.born) !== null)
          .sort((a, b) => year(a.born) - year(b.born))
        page = Math.floor(
          Math.max(
            0,
            ordered.findIndex((q) => q.id === newId),
          ) / chartCapacity(),
        )
      }
      await render(lastGrow)
      notice(person(newId).name + ' saved')
    } catch (err) {
      content.querySelector('.error').textContent = err.message
      submit.disabled = false
    }
  }
}
function download() {
  const blob = new Blob([JSON.stringify(book, null, 2)], {
      type: 'application/json',
    }),
    url = URL.createObjectURL(blob),
    link = document.createElement('a')
  link.download = 'kinmere-family.json'
  link.href = url
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
async function restore() {
  try {
    const file = $('file').files[0]
    if (!file) return
    const data = JSON.parse(await file.text()),
      ids = new Set(),
      families = new Set()
    if (
      !['people', 'pairs', 'descent', 'families'].every((k) =>
        Array.isArray(data[k]),
      ) ||
      !data.people.length
    )
      throw Error()
    for (const f of data.families) {
      if (
        typeof f.id !== 'string' ||
        typeof f.name !== 'string' ||
        !f.name.trim() ||
        families.has(f.id)
      )
        throw Error()
      families.add(f.id)
    }
    for (const p of data.people) {
      if (
        !families.has(p.family) ||
        ids.has(p.id) ||
        !['id', 'name', 'born', 'died', 'place', 'note'].every(
          (k) => typeof p[k] === 'string',
        ) ||
        !p.name.trim()
      )
        throw Error()
      ids.add(p.id)
    }
    const checked = {
      families: data.families,
      people: data.people,
      pairs: [],
      descent: [],
    }
    for (const [edges, join] of [
      [data.pairs, linkPartners],
      [data.descent, linkParent],
    ])
      for (const [a, b] of edges) {
        if (!ids.has(a) || !ids.has(b)) throw Error()
        join(checked, a, b)
      }
    show(
      '<h2>Restore this book?</h2><p>This replaces the family records in this browser with ' +
        ids.size +
        ' lives from your file.</p><div class="actions"><button id="confirm">Replace book</button>' +
        action('Cancel', 'book') +
        '</div><p class="error" role="alert"></p>',
    )
    $('confirm').onclick = async () => {
      try {
        if (loadProblem) {
          localStorage.setItem(key, JSON.stringify(checked))
          book = checked
          loadProblem = ''
        } else book = await changeBook((next) => Object.assign(next, checked))
        navigate(book.people[0].id)
        notice('Family book restored')
      } catch (e) {
        content.querySelector('.error').textContent = e.message
      }
    }
  } catch {
    notice('This file could not be read as a family book.')
  }
}
content.onclick = (e) => {
  const b = e.target.closest('[data-do]')
  if (!b) return
  const d = b.dataset.do,
    id = b.dataset.id
  if (d === 'record') record(id)
  if (d === 'follow') navigate(id)
  if (d === 'book') directory()
  if (d === 'pair') {
    mateId = id
    childPage = 0
    lastGrow = null
    dialog.close()
    render()
  }
  if (['add', 'found', 'start', 'edit'].includes(d)) edit(d, id)
  if (d === 'download') download()
  if (d === 'upload') $('file').click()
}
$('anchor').onclick = () => record(focusId)
$('add').onclick = () => edit('add', focusId)
$('directory').onclick = () => directory()
$('familyPick').onclick = () => directory(true)

let fieldSize = ''
let lastCapacity = childCapacity()
new ResizeObserver(([entry]) => {
  const { width, height } = entry.contentRect,
    size = width + 'x' + height
  if (size === fieldSize) return
  fieldSize = size
  if (world === 'chart') drawChart(scene())
  else if (childCapacity() !== lastCapacity) render()
  else engine?.resize()
  lastCapacity = childCapacity()
}).observe($('field'))
window.addEventListener('storage', (e) => {
  if (e.key !== key) return
  try {
    book = getBook()
    if (!person(focusId)) focusId = book.people[0].id
    if (dialog.open) dialog.close()
    lastGrow = null
    render()
    notice('Book updated from another tab')
  } catch {
    notice('The updated book could not be read.')
  }
})
document.fonts.ready.then(() => {
  if (world === 'relief') engine?.resize()
})
render()
if (loadProblem) notice(loadProblem)
