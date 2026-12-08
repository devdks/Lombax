import '@fontsource/instrument-serif/latin-400.css'
import '@fontsource/barlow-condensed/latin-500.css'
import {
  basin,
  changeBook,
  example,
  getSavedBook,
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
import { clamp, familyWaterways } from './waterways.js'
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
  exampleId,
  savedBook,
  loadProblem = '',
  opener,
  timer
let focusId = 'mara',
  mateId = 'robin',
  selectedId = null,
  world = 'relief',
  when = 1987,
  page = 0,
  engine,
  lastGrow,
  version = 0,
  showNames = true
const person = (id) => book.people.find((p) => p.id === id)
const previewing = () => Boolean(savedBook && exampleId)
function openBook() {
  let saved
  try {
    saved = JSON.parse(sessionStorage.getItem('kinmere.place'))
  } catch {}
  exampleId = savedBook
    ? null
    : saved?.exampleId === 'original'
      ? 'original'
      : 'expanded'
  book = savedBook ?? example(exampleId)
  focusId = person('mara') ? 'mara' : book.people[0].id
  if (
    saved &&
    (saved.exampleId ?? null) === exampleId &&
    person(saved.focusId)
  ) {
    focusId = saved.focusId
    mateId = saved.mateId
    when = Number.isFinite(saved.when) ? saved.when : 1987
    world = saved.world === 'chart' ? 'chart' : 'relief'
    showNames = saved.showNames !== false
    page = Number.isSafeInteger(saved.page) ? Math.max(0, saved.page) : 0
  }
}
try {
  savedBook = getSavedBook()
} catch {
  loadProblem =
    'This saved book could not be read. Your original data is still in this browser.'
}
openBook()
function remember() {
  if (previewing()) return
  try {
    sessionStorage.setItem(
      'kinmere.place',
      JSON.stringify({
        exampleId,
        focusId,
        mateId,
        world,
        when,
        page,
        showNames,
      }),
    )
  } catch {}
}
function switchBook(id) {
  if (id) {
    exampleId = id
    book = example(id)
    world = 'relief'
    showNames = true
    when = 1987
    navigate('mara', 'robin')
  } else {
    openBook()
    selectedId = lastGrow = null
    dialog.close()
    render()
  }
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
  const byParent = new Map(kin.partners.map((p) => [p.id, []]))
  const children = new Map(kin.children.map((p) => [p.id, p]))
  const single = new Set(kin.children)
  for (const [parent, child] of book.descent) {
    if (parent === focusId || !children.has(child)) continue
    if (!byParent.has(parent)) byParent.set(parent, [])
    byParent.get(parent).push(children.get(child))
    single.delete(children.get(child))
  }
  const groups = Array.from(byParent, ([id, shared]) => ({
    mate: person(id),
    paired: kin.partners.some((p) => p.id === id),
    children: shared,
  }))
  const mates = book.people.filter((p) => byParent.has(p.id))
  const solo = [...single]
  const preferred = world === 'relief' ? (selectedId ?? mateId) : mateId
  const mate =
    preferred === 'solo' && solo.length
      ? undefined
      : mates.find((p) => p.id === preferred) || mates[0]
  return {
    focus,
    mate,
    mates,
    groups,
    children: kin.children,
    solo,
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
  selectedId = null
  mateId = via
  lastGrow = null
  const index = orderedLives(scene()).findIndex((p) => p.id === id)
  page = Math.floor(Math.max(0, index) / chartCapacity())
  if (dialog.open) dialog.close()
  render()
}
const chartCapacity = () => (innerWidth < 600 ? 6 : 8)
function orderedLives(k) {
  return k.all
    .filter((p) => year(p.born) !== null)
    .sort((a, b) => year(a.born) - year(b.born))
}
function lakeButtons(junctions) {
  const holder = $('lakes')
  const signature = JSON.stringify(junctions.map((j) => [j.mate.id, j.paired]))
  if (holder.dataset.key !== signature) {
    holder.dataset.key = signature
    holder.replaceChildren()
    for (const { mate, paired } of junctions) {
      const button = document.createElement('button')
      button.className = paired ? 'lake' : 'lake fork'
      button.dataset.mate = mate.id
      button.onclick = () =>
        selectJunction(selectedId === mate.id ? null : mate.id)
      holder.append(button)
    }
  }
  junctions.forEach(({ mate, paired, children, x, y }, i) => {
    const b = holder.children[i]
    const title =
      (paired ? 'Union lake' : 'Co-parent junction') +
      ' · ' +
      person(focusId).name +
      ' and ' +
      mate.name
    b.title = title
    b.setAttribute('aria-label', title)
    b.setAttribute(
      'aria-description',
      children.length
        ? 'Children: ' + children.map((c) => c.name).join(', ')
        : 'No shared children recorded',
    )
    b.setAttribute('aria-pressed', mate.id === selectedId)
    b.style.left = x + '%'
    b.style.top = y + '%'
  })
}
// Prefer the original bank, then fit the pin beside or above a nearby control.
// Constrain horizontal movement so its leader still reaches the sampled river.
function pinPosition(
  tx,
  ty,
  bank,
  bw,
  bh,
  width,
  height,
  occupied,
  offset = 0,
  tight = false,
) {
  const x = clamp(tx + offset, bw / 2 + 2, width - bw / 2 - 2)
  const y = clamp(ty + bank * (bh / 2 + 15), bh / 2, height - bh / 2)
  const gap = tight ? 1 : 4
  const xs = [x],
    ys = [y]
  if (tight) xs.push(bw / 2, width - bw / 2)
  for (const box of occupied) {
    const dx = (bw + box.w) / 2 + (tight ? 1 : 5)
    const dy = (bh + box.h) / 2 + gap + (tight ? 0 : 2)
    xs.push(box.x - dx, box.x + dx)
    ys.push(box.y - dy, box.y + dy)
  }
  let best = { x, y },
    distance = Infinity
  for (const px of xs) {
    if (px < bw / 2 || px > width - bw / 2 || Math.abs(px - tx) > bw / 2 - 3)
      continue
    for (const py of ys) {
      if (py < bh / 2 || py > height - bh / 2) continue
      const cost = Math.abs(px - x) + Math.abs(py - y)
      if (
        cost >= distance ||
        occupied.some(
          (box) =>
            Math.abs(px - box.x) < (bw + box.w) / 2 + (tight ? 1 : 3) &&
            Math.abs(py - box.y) < (bh + box.h) / 2 + gap,
        )
      )
        continue
      best = { x: px, y: py }
      distance = cost
      if (cost === 0) return best
    }
  }
  // Try a tighter gap before sending a name across the river on a phone.
  if (!tight && distance > bh)
    return pinPosition(
      tx,
      ty,
      bank,
      bw,
      bh,
      width,
      height,
      occupied,
      offset,
      true,
    )
  return best
}
// On broad shores align names with their own channels. If that would run
// leaders through adjacent names, use matching stream numbers and wrap the
// same buttons below the terrain. Never hide a sibling behind a page change.
let nameButtons = []
function revealOutlet(marker) {
  const field = $('field')
  if (!field.classList.contains('pan')) return
  const x = marker.offsetLeft - field.scrollLeft
  if (x < 24 || x > field.clientWidth - 24)
    field.scrollLeft = marker.offsetLeft - field.clientWidth / 2
}
function labels(nodes, junctions = [], wide = false) {
  const holder = $('labels'),
    outlets = $('outlets'),
    w = $('relief').clientWidth,
    h = $('relief').clientHeight,
    isChart = world === 'chart'
  const kids = wide ? nodes.filter((n) => n.role === 'Child') : []
  const pitch = kids
    .slice(1)
    .reduce(
      (gap, n, i) => Math.min(gap, ((n.x - kids[i].x) * w) / 100),
      Infinity,
    )
  const numbered =
    wide &&
    (w < 620 || pitch < 92 || kids.some((n) => n.person.name.length > 12))
  const diameter = clamp(Math.floor(pitch - 4), 14, 19)
  holder.style.setProperty('--diameter', diameter + 'px')
  outlets.hidden = !numbered || !showNames
  $('field').classList.toggle('pan', wide && w > $('field').clientWidth)
  if (!isChart) lakeButtons(junctions)
  const combined =
    junctions.length > 1 ||
    (junctions.length && nodes.some((n) => n.role === 'Child' && !n.junction))
  const signature = JSON.stringify([
    world,
    numbered,
    ...nodes.map((n) => [n.person.id, n.person.name, n.role]),
  ])
  if (holder.dataset.key !== signature) {
    holder.dataset.key = signature
    holder.replaceChildren()
    outlets.replaceChildren()
    nameButtons = []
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
      nameButtons.push(b)
      if (numbered && n.role === 'Child') {
        const marker = document.createElement('span')
        marker.className = 'outlet-number'
        marker.setAttribute('aria-hidden', 'true')
        marker.textContent = b.dataset.number = String(
          outlets.children.length + 1,
        )
        marker.dataset.person = n.person.id
        b.onfocus = b.onmouseenter = () => {
          revealOutlet(marker)
          marker.classList.add('traced')
        }
        b.onblur = b.onmouseleave = () => marker.classList.remove('traced')
        holder.append(marker)
        outlets.append(b)
      } else holder.append(b)
    }
  }
  holder.hidden = !isChart && !showNames
  const positions = junctions.map((j) => ({
    x: (j.x * w) / 100,
    y: (j.y * h) / 100,
    w: 44,
    h: 44,
  }))
  // Place the clustered outlets first. Preserve the DOM order for the keyboard.
  const pins = nodes.map((node, i) => ({
    node,
    button: nameButtons[i],
    pin: holder.children[i],
  }))
  if (combined || wide)
    pins.sort(
      (a, b) =>
        Number(b.node.role === 'Child') - Number(a.node.role === 'Child'),
    )
  pins.forEach(({ node: n, button: b, pin }) => {
    const active = n.person.id === focusId
    b.dataset.selected = active
    b.lastChild.textContent = n.person.name
    b.firstChild.textContent =
      combined && n.role === 'Child'
        ? n.junction
          ? 'With ' + firstName(n.junction.mate)
          : 'One parent'
        : n.role || ''
    b.dataset.branch = n.junction?.mate.id ?? ''
    b.dataset.highlight = !isChart && n.junction?.mate.id === selectedId
    b.title = n.person.name + ' · ' + span(n.person)
    b.setAttribute('aria-label', (active ? 'Read ' : 'Follow ') + n.person.name)
    if (pin !== b) {
      pin.style.left = n.x + '%'
      pin.style.top = n.y + '%'
      pin.dataset.branch = b.dataset.branch
      pin.dataset.highlight = b.dataset.highlight
      b.setAttribute(
        'aria-label',
        'Follow ' +
          n.person.name +
          ', outlet ' +
          b.dataset.number +
          ', ' +
          b.firstChild.textContent,
      )
      positions.push({
        x: (n.x * w) / 100,
        y: (n.y * h) / 100,
        w: diameter + 1,
        h: diameter + 1,
      })
      return
    }
    if (isChart) {
      b.style.setProperty('--swatch', n.color)
      b.style.left = '0'
      b.style.top = n.y + '%'
    } else {
      const bw = b.offsetWidth || 85,
        bh = b.offsetHeight || 39,
        tx = (n.x * w) / 100,
        ty = (n.y * h) / 100
      const bank =
        n.role === 'Selected life' ||
        (n.role === 'Child' && (wide || combined || n.y > 50))
          ? 1
          : -1
      // Share the space between sibling streams before placing either name.
      // Keep each vertical leader inside its own label, even on a narrow bank.
      let offset = 0
      if (combined && !wide && n.role === 'Child') {
        const siblings = nodes.filter(
          (other) =>
            other !== n &&
            other.role === 'Child' &&
            other.junction === n.junction,
        )
        if (siblings.length === 1) {
          const dx = ((n.x - siblings[0].x) * w) / 100
          offset =
            Math.sign(dx) * clamp((bw + 12 - Math.abs(dx)) / 2, 0, bw / 2 - 5)
        }
      }
      const { x, y } = pinPosition(
        tx,
        ty,
        bank,
        bw,
        bh,
        w,
        h,
        positions,
        offset,
      )
      positions.push({ x, y, w: bw, h: bh })
      if ((combined || wide) && n.role === 'Child') {
        const edge = y - (Math.sign(y - ty) * bh) / 2
        positions.push({
          x: tx,
          y: (ty + edge) / 2,
          w: 4,
          h: Math.abs(ty - edge),
        })
      }
      b.style.setProperty('--pin-offset', tx - x + 'px')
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
const firstName = (p) => p.name.trim().split(/\s+/)[0]
const childCount = (n) => n + (n === 1 ? ' child' : ' children')

function describeRelief(k) {
  const selected = k.groups.find((g) => g.mate.id === selectedId)
  const multiple = k.groups.length > 1 || (k.groups.length && k.solo.length)
  const group = selected || (!multiple && k.groups[0])
  const childNames = (kids) =>
    kids.length > 6 ? childCount(kids.length) : kids.map(firstName).join(', ')
  $('allUnions').hidden = !k.groups.length
  $('allUnions').textContent = k.groups.some((g) => g.paired)
    ? 'All unions'
    : 'All branches'
  $('allUnions').setAttribute('aria-pressed', !selected)
  $('union').hidden =
    !multiple || (showNames && k.groups.length <= 2 && !k.solo.length)
  $('hint').textContent = k.groups.length
    ? k.groups.every((g) => g.paired)
      ? 'Select a lake to trace its branches.'
      : 'Select a junction to trace its branches.'
    : 'Follow a name to enter its watershed.'
  let title, kind, detail
  if (group) {
    const { mate, paired, children } = group
    title =
      (paired ? 'With ' : 'Co-parent with ') +
      mate.name +
      (children.length ? ' · ' + childCount(children.length) : '')
    kind = paired ? 'Marriage lake' : 'Co-parent junction'
    detail =
      selected && children.length
        ? firstName(k.focus) +
          ' & ' +
          firstName(mate) +
          ' → ' +
          childNames(children)
        : children.length
          ? 'Two rivers feed ' +
            children.length +
            (children.length === 1 ? ' outlet.' : ' outlets.')
          : 'Two rivers meet in one lake.'
  } else if (multiple) {
    const pairs = k.groups.filter((g) => g.paired).length
    const other = k.groups.length - pairs
    title = [
      pairs && (pairs === 1 ? '1 union' : pairs + ' unions'),
      other && (other === 1 ? '1 co-parent' : other + ' co-parents'),
      k.children.length && childCount(k.children.length),
    ]
      .filter(Boolean)
      .join(' · ')
    kind = 'River branches'
    const connections = k.groups.map(
      (g) =>
        firstName(g.mate) +
        (g.children.length ? ' → ' + childNames(g.children) : ''),
    )
    if (k.solo.length) connections.push('One parent → ' + childNames(k.solo))
    detail = connections.join(' · ')
  } else {
    title = k.solo.length
      ? 'One recorded parent · ' + childCount(k.solo.length)
      : 'An individual river'
    kind = k.solo.length ? 'Single-parent river' : 'Headwater'
    detail = k.solo.length
      ? 'One river feeds the next generation.'
      : 'One life runs its own course.'
  }
  $('worldTitle').textContent = title
  $('waterKind').textContent = kind
  $('waterDetail').textContent = detail
  $('release').textContent = (selected || k).children.length
    ? 'Release an outlet ↝'
    : 'Release water ↝'
}

function selectJunction(id) {
  selectedId = id
  engine?.select(id)
  for (const b of $('lakes').children)
    b.setAttribute('aria-pressed', b.dataset.mate === id)
  for (const b of document.querySelectorAll('#labels > *, #outlets > *'))
    b.dataset.highlight = b.dataset.branch === id
  describeRelief(scene())
}
$('allUnions').onclick = () => selectJunction(null)

async function render(event = null) {
  const turn = ++version,
    k = scene(),
    chart = world === 'chart'
  document.body.dataset.world = world
  $('familyName').textContent = home(book, k.focus.family)
  $('lifeName').textContent = k.focus.name
  const missing = k.all.length - orderedLives(k).length
  if (chart)
    $('worldTitle').textContent =
      k.all.length +
      ' lives in this watershed' +
      (missing ? ' · ' + missing + ' undated in the book' : '')
  $('lakes').hidden = chart
  $('allUnions').hidden = chart
  $('familyPick').setAttribute(
    'aria-label',
    home(book, k.focus.family) + ' watershed · choose family',
  )
  $('anchor').textContent = 'Life record ↗'
  $('add').textContent = previewing() ? 'Back to my book' : '＋ Add kin'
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
  if (chart) {
    $('union').hidden = !(
      k.mates.length > 1 ||
      (k.mates.length && k.solo.length)
    )
    $('hint').textContent =
      'Ringed links mark births. A gap marks a passing line.'
    engine?.hide()
    drawChart(k)
  } else {
    describeRelief(k)
    try {
      if (!engine) {
        const { riverRelief } = await import('./relief.js')
        if (turn !== version) return
        engine = riverRelief($('relief'), labels, reduced)
      }
      $('more').hidden = true
      const plan = familyWaterways(k)
      $('field').classList.toggle('wide-shore', !!plan.wide)
      $('field').style.setProperty(
        '--shore-width',
        plan.wide ? Math.ceil(plan.halfWidth * 16) + 'px' : '0px',
      )
      engine.setPlan(plan, k.children, event, selectedId)
      if (event) {
        const marker = Array.from($('labels').children).find(
          (b) => b.dataset.person === event.id,
        )
        if (marker) revealOutlet(marker)
      }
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
  if (e.pointerType === 'touch' && $('field').classList.contains('pan')) return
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
  } else if (world === 'relief' && !pointer.moved) {
    const id = engine?.lakeAt(e.clientX, e.clientY)
    if (id !== undefined) selectJunction(id === selectedId ? null : id)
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
  describeRelief(scene())
  engine?.resize()
  remember()
}
$('release').onclick = () => {
  const k = scene(),
    selected = k.groups.find((g) => g.mate.id === selectedId),
    kids = selected?.children ?? k.children
  const p =
    kids.find((c) => c.id === lastGrow?.id) ||
    kids[0] ||
    selected?.mate ||
    k.focus
  render({ id: p.id })
  notice(
    kids.length
      ? 'Opened the outlet for ' + p.name
      : 'Water released for ' + p.name,
  )
}
$('more').onclick = () => {
  page = (page + 1) % Math.ceil(orderedLives(scene()).length / chartCapacity())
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
      (previewing()
        ? action('Back to my book', 'switch')
        : action('Add kin', 'add', id) + action('Edit record', 'edit', id)) +
      '</div>',
  )
}
function directory(families = false) {
  const choice = (id, label) => {
    const active = id === exampleId
    return `<button data-do="switch" data-id="${id}" aria-pressed="${active}"
      class="${active ? 'action' : ''}">${active ? '✓ ' : ''}${label}</button>`
  }
  show(
    '<h2>' +
      (families ? 'Watersheds' : 'Family book') +
      '</h2><h3>Venn examples</h3><div class="actions">' +
      choice('original', 'Original · 1 union') +
      choice('expanded', 'Expanded · 2 unions') +
      (previewing() ? action('Back to my book', 'switch') : '') +
      '</div>' +
      (previewing()
        ? '<p class="desc">Read-only preview. Your saved book is unchanged.</p>'
        : '') +
      '<div class="catalog"><label for="find">Find a name or family</label><input id="find" type="search" autocomplete="off"><div id="results"></div></div><div class="actions">' +
      (previewing()
        ? ''
        : action(
            exampleId ? 'Start my family' : 'Start another family',
            exampleId ? 'start' : 'found',
            '',
            'action',
          )) +
      action('Download family book', 'download') +
      (previewing() ? '' : action('Restore a book', 'upload')) +
      '</div>' +
      (previewing()
        ? ''
        : '<p class="desc">' +
          (exampleId
            ? 'The Venn family is fictional. Start your own book with one person. '
            : '') +
          'Your records are saved in this browser.</p>') +
      '<input id="file" type="file" accept=".json" hidden>',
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
      }, exampleId)
      savedBook = book
      exampleId = null
      dialog.close()
      page = 0
      lastGrow = null
      focusId = found ? newId : id
      selectedId = null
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
        } else
          book = await changeBook(
            (next) => Object.assign(next, checked),
            exampleId,
          )
        savedBook = book
        exampleId = null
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
  if (d === 'switch') switchBook(id)
  if (d === 'pair') {
    mateId = id
    lastGrow = null
    dialog.close()
    if (world === 'relief') {
      selectJunction(id === 'solo' ? null : id)
      remember()
      return
    }
    render()
  }
  if (['add', 'found', 'start', 'edit'].includes(d)) edit(d, id)
  if (d === 'download') download()
  if (d === 'upload') $('file').click()
}
$('anchor').onclick = () => record(focusId)
$('add').onclick = () => (previewing() ? switchBook() : edit('add', focusId))
$('directory').onclick = () => directory()
$('familyPick').onclick = () => directory(true)

let fieldSize = ''
new ResizeObserver(([entry]) => {
  const { width, height } = entry.contentRect,
    size = width + 'x' + height
  if (size === fieldSize) return
  fieldSize = size
  if (world === 'chart') drawChart(scene())
  else engine?.resize()
}).observe($('field'))
window.addEventListener('storage', (e) => {
  if (e.key !== key) return
  try {
    const wasPreviewing = previewing()
    savedBook = getSavedBook()
    if (wasPreviewing && savedBook) return
    book = savedBook ?? example()
    exampleId = savedBook ? null : 'expanded'
    if (!person(focusId)) focusId = book.people[0].id
    if (dialog.open) dialog.close()
    lastGrow = null
    selectedId = null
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
