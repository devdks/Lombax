import '@fontsource/instrument-serif/latin-400.css'
import './contours.js'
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
import { riverPlan } from './currents.js'
import { clamp } from '../kinmere/waterways.js'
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
const defaultAngle = -0.115
let trail = [],
  childId = null,
  angle = defaultAngle,
  paused = false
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
    saved = JSON.parse(sessionStorage.getItem('kinmere-ii.place'))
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
    angle = saved.angle ?? defaultAngle
    selectedId = saved.selectedId ?? null
    childId = saved.childId ?? null
    trail = (saved.trail ?? []).filter((step) => person(step.focusId))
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
      'kinmere-ii.place',
      JSON.stringify({
        exampleId,
        focusId,
        selectedId,
        childId,
        trail,
        angle,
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
  resetPath()
  if (id) {
    exampleId = id
    book = example(id)
    world = 'relief'
    showNames = true
    when = 1987
    navigate('mara', 'robin', false)
  } else {
    openBook()
    lastGrow = null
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
function scene(root = focusId) {
  const focus = person(root),
    kin = relatives(book, root)
  const byParent = new Map(kin.partners.map((p) => [p.id, []]))
  const children = new Map(kin.children.map((p) => [p.id, p]))
  const single = new Set(kin.children)
  for (const [parent, child] of book.descent) {
    if (parent === root || !children.has(child)) continue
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
// A leaf still has a river. Keep its parents' terrain under the selected
// outlet, including the other children who share that parent.
function riverScene(k = scene()) {
  const parents = relatives(book, focusId).parents
  if (k.children.length || k.groups.length || !parents.length) return k
  const source =
    parents.find((p) => p.id === trail.at(-1)?.focusId) ?? parents[0]
  const origin = scene(source.id)
  return { ...origin, parents }
}
function activeTrace(k) {
  if (!k.parents || selectedId || childId) return [selectedId, childId]
  const parent = k.groups.find((g) =>
    g.children.some((p) => p.id === focusId),
  )?.mate
  return [parent?.id ?? null, focusId]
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
function resetPath() {
  trail = []
  childId = selectedId = null
  angle = defaultAngle
}
function navigate(id, via = null, keep = true) {
  if (keep && id !== focusId) {
    trail.push({
      focusId,
      mateId,
      selectedId,
      childId,
      page,
      angle,
      scroll: $('field').scrollLeft,
    })
    if (trail.length > 40) trail.shift()
  }
  const previous = focusId
  focusId = id
  const next = scene()
  childId =
    keep && previous !== id
      ? (next.children.find((p) => p.id === previous)?.id ?? null)
      : null
  selectedId = childId
    ? (next.groups.find((g) => g.children.some((p) => p.id === childId))?.mate
        .id ?? null)
    : null
  $('field').scrollLeft = 0
  mateId = via
  lastGrow = null
  const index = orderedLives(scene()).findIndex((p) => p.id === id)
  page = Math.floor(Math.max(0, index) / chartCapacity())
  if (dialog.open) dialog.close()
  render().then(() => $('anchor').focus({ preventScroll: true }))
}
const chartCapacity = () => (innerWidth < 600 ? 6 : 8)
function orderedLives(k) {
  return k.all
    .filter((p) => year(p.born) !== null)
    .sort((a, b) => year(a.born) - year(b.born))
}
function lakeButtons(junctions, river, activeMate) {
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
      river.focus.name +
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
    b.setAttribute('aria-pressed', mate.id === activeMate)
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
  const river = isChart ? {} : riverScene()
  const [activeMate, activeChild] = isChart ? [] : activeTrace(river)
  if (!isChart) {
    lakeButtons(junctions, river, activeMate)
    const panning = $('field').classList.contains('pan')
    document.querySelector('.orbit span').textContent = panning
      ? 'Slide to explore'
      : 'Drag to rotate'
  }
  const combined =
    junctions.length > 1 ||
    (junctions.length && nodes.some((n) => n.role === 'Child' && !n.junction))
  const signature = JSON.stringify([
    world,
    numbered,
    focusId,
    ...nodes.map((n) => [
      n.person.id,
      n.person.name,
      n.role,
      n.junction?.mate.id,
    ]),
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
        else if (!isChart && !river.parents && n.role === 'Child')
          traceChild(n.person.id, n.junction?.mate.id ?? null)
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
    b.firstChild.textContent = river.parents
      ? active
        ? 'Selected life'
        : river.parents.includes(n.person)
          ? 'Parent'
          : n.role === 'Child'
            ? n.junction
              ? 'With ' + firstName(n.junction.mate)
              : 'One parent'
            : (n.role === 'Partner' ? 'Partner of ' : 'Co-parent of ') +
              firstName(river.focus)
      : combined && n.role === 'Child'
        ? n.junction
          ? 'With ' + firstName(n.junction.mate)
          : 'One parent'
        : n.role || ''
    b.dataset.branch = n.junction?.mate.id ?? ''
    b.dataset.highlight =
      !isChart &&
      (activeChild
        ? [activeChild, activeMate].includes(n.person.id)
        : n.junction?.mate.id === activeMate)
    b.title = n.person.name + ' · ' + span(n.person)
    b.setAttribute(
      'aria-label',
      (active
        ? 'Read '
        : n.role === 'Child' && !river.parents
          ? 'Trace '
          : 'Follow ') + n.person.name,
    )
    if (pin !== b) {
      pin.style.left = n.x + '%'
      pin.style.top = n.y + '%'
      pin.dataset.branch = b.dataset.branch
      pin.dataset.highlight = b.dataset.highlight
      b.setAttribute(
        'aria-label',
        b.getAttribute('aria-label') +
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

let outletsInOrder = []
function describeRelief(k) {
  const river = riverScene(k)
  const { parents } = relatives(book, focusId)
  const siblings = new Set(
    parents.flatMap((p) => relatives(book, p.id).children),
  )
  siblings.delete(k.focus)
  const pairs = k.groups.filter((g) => g.paired).length
  const others = k.groups.length - pairs
  const group = river.groups.find((g) => g.mate.id === selectedId)
  const child = river.children.find((p) => p.id === childId)
  const branch = group
    ? group.paired
      ? 'Union'
      : 'Co-parents'
    : 'One recorded parent'
  const otherCount =
    others && (others === 1 ? '1 co-parent' : others + ' co-parents')
  $('worldTitle').textContent = [
    k.focus.born && (k.focus.died ? span(k.focus) : 'Born ' + k.focus.born),
    pairs && (pairs === 1 ? '1 union' : pairs + ' unions'),
    otherCount,
    k.solo.length && !k.groups.length && 'One recorded parent',
    k.children.length && childCount(k.children.length),
    river.parents
      ? parents.length + (parents.length === 1 ? ' parent' : ' parents')
      : !k.children.length && !k.groups.length && 'No children recorded',
    river.parents &&
      siblings.size &&
      (siblings.size === 1 ? '1 sibling' : siblings.size + ' siblings'),
  ]
    .filter(Boolean)
    .join('   ·   ')
  const links = (title, list) =>
    list.length
      ? '<div><small>' +
        title +
        '</small>' +
        list.map((p) => action(p.name, 'follow', p.id)).join('') +
        '</div>'
      : ''
  $('upstream').innerHTML = parents.length
    ? links(parents.length > 1 ? 'Parents' : 'Parent', parents)
    : action('Life record ↗', 'record', focusId)
  const pair =
    safe(firstName(river.focus)) +
    (group ? ' &amp; ' + safe(firstName(group.mate)) : '')
  const clear = action('×', 'clear', '', 'clear')
  let body
  if (child) {
    body =
      '<div><small>' +
      branch +
      '</small><div class="course">' +
      pair +
      ' → ' +
      safe(child.name) +
      '</div></div>' +
      action(
        child.id === focusId
          ? 'Life record ↗'
          : 'Follow ' + firstName(child) + ' →',
        child.id === focusId ? 'record' : 'follow',
        child.id,
        'action',
      ) +
      clear
    if (river.children.length > 1) {
      body =
        '<div class="steps">' +
        action('‹', 'prev') +
        action('›', 'next') +
        '</div>' +
        body
    }
  } else if (group) {
    body =
      '<div><small>' +
      branch +
      ' · ' +
      childCount(group.children.length) +
      '</small><div class="course">' +
      pair +
      (group.children.length
        ? ' → ' +
          group.children.map((p) => action(p.name, 'trace', p.id)).join('')
        : '') +
      '</div></div>' +
      clear
  } else if (k.children.length || k.groups.length) {
    body =
      '<div class="guide"><svg viewBox="0 0 52 16" aria-hidden="true"><path d="M1 6q6-6 13 0t13 0 13 0 11 0M1 11q6-6 13 0t13 0 13 0 11 0"/></svg>' +
      (k.groups.length && k.children.length
        ? pairs
          ? 'Select a lake or stream to trace a branch.'
          : 'Select a junction or stream to trace a branch.'
        : k.children.length
          ? 'Select a stream to follow a child.'
          : 'Select a junction to see the connection.') +
      '</div>'
  } else {
    body =
      links('Siblings', [...siblings]) ||
      (parents.length
        ? '<div class="course">' +
          parents.map((p) => safe(firstName(p))).join(' &amp; ') +
          ' → ' +
          safe(k.focus.name) +
          '</div>'
        : '<div class="guide">Add a parent, partner or child to connect this river.</div>')
  }
  $('reader').innerHTML = body
  $('reader')
    .querySelector('[data-do=prev]')
    ?.setAttribute('aria-label', 'Trace previous child')
  $('reader')
    .querySelector('[data-do=next]')
    ?.setAttribute('aria-label', 'Trace next child')
  $('reader').querySelector('.clear')?.setAttribute('aria-label', 'Clear trace')
}

function trace(mate, child = null) {
  selectedId = mate
  childId = child
  ;[mate, child] = activeTrace(riverScene())
  engine?.select(mate, child)
  for (const b of $('lakes').children)
    b.setAttribute('aria-pressed', b.dataset.mate === mate)
  for (const b of document.querySelectorAll('#labels > *, #outlets > *')) {
    const match = b.dataset.branch === mate
    b.dataset.highlight = child
      ? b.dataset.person === child || b.dataset.person === mate
      : match
    if (child && b.dataset.number && b.dataset.highlight === 'true') {
      revealOutlet(
        $('labels').querySelectorAll('.outlet-number')[
          Number(b.dataset.number) - 1
        ],
      )
      b.parentElement.scrollTop = b.offsetTop - 8
    }
  }
  const refocus = $('reader').contains(document.activeElement)
  describeRelief(scene())
  if (refocus)
    (
      $('reader').querySelector('.action,button[data-do=trace]') || $('anchor')
    ).focus({ preventScroll: true })
  remember()
}
function selectJunction(id) {
  trace(id)
}
function traceChild(id, mate) {
  if (id === focusId) record(id)
  else if (childId === id && selectedId === mate) navigate(id)
  else trace(mate, id)
}
$('controls').onclick = (e) => {
  const b = e.target.closest('[data-do]')
  if (!b) return
  const { do: what, id } = b.dataset
  if (what === 'clear') trace(null)
  if (what === 'record') record(id)
  if (what === 'trace') trace(selectedId, id)
  if (what === 'follow') navigate(id)
  if (what === 'prev' || what === 'next') {
    const streams = outletsInOrder
    const current = streams.findIndex(
      (r) =>
        r.person.id === childId && (r.junction?.mate.id ?? null) === selectedId,
    )
    const next =
      streams[
        (current + streams.length + (what === 'next' ? 1 : -1)) % streams.length
      ]
    trace(next.junction?.mate.id ?? null, next.person.id)
    $('reader')
      .querySelector('[data-do=' + what + ']')
      ?.focus({ preventScroll: true })
  }
}
$('back').onclick = () => {
  const prior = trail.pop()
  if (!prior) return
  ;({ focusId, mateId, selectedId, childId, page, angle } = prior)
  render().then(() => {
    $('field').scrollLeft = prior.scroll
    $('anchor').focus({ preventScroll: true })
  })
}
document.addEventListener('keydown', (e) => {
  if (
    e.key === 'Escape' &&
    !dialog.open &&
    world === 'relief' &&
    (selectedId || childId)
  )
    trace(null)
})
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
  $('back').hidden = !trail.length
  if (trail.length)
    $('back').textContent = '← ' + person(trail.at(-1).focusId).name
  $('familyPick').setAttribute(
    'aria-label',
    home(book, k.focus.family) + ' watershed · choose family',
  )

  $('add').textContent = previewing() ? 'Back to my book' : '＋ Add kin'
  $('anchor').setAttribute('aria-label', 'Read the record of ' + k.focus.name)
  $('chartMode').setAttribute('aria-pressed', chart)
  $('reliefMode').setAttribute('aria-pressed', !chart)
  $('chartFoot').hidden = !chart
  $('riverFoot').hidden = chart
  $('relief').hidden = chart
  $('chart').hidden = !chart
  $('yearNeedle').hidden = !chart

  $('names').setAttribute('aria-pressed', showNames)
  if (chart) {
    $('field').classList.remove('wide-shore', 'pan')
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
      const river = riverScene(k)
      const plan = riverPlan(river)
      outletsInOrder = plan.routes
        .slice(1)
        .filter((r) => r.person !== r.junction?.mate)
        .sort((a, b) => a.labelX - b.labelX)
      $('field').classList.toggle('wide-shore', !!plan.wide)
      $('field').style.setProperty(
        '--shore-width',
        plan.wide ? Math.ceil(plan.halfWidth * 21) + 'px' : '0px',
      )
      engine.setPlan(plan, river.children, event, ...activeTrace(river), angle)
      $('needle').style.transform = 'rotate(' + angle + 'rad)'
      if (event || childId || river.parents) {
        const marker = Array.from($('labels').children).find(
          (b) => b.dataset.person === (event?.id ?? childId ?? focusId),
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
    if (
      pointer.moved &&
      !(e.pointerType === 'touch' && $('field').classList.contains('pan'))
    )
      turnBy((pointer.last - e.clientX) * 0.006)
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
    else {
      const route = engine?.streamAt(e.clientX, e.clientY)
      if (!route || route.person.id === riverScene().focus.id) trace(null)
      else if (route.junction?.mate === route.person)
        selectJunction(route.person.id)
      else traceChild(route.person.id, route.junction?.mate.id ?? null)
    }
  }
  pointer = null
})
$('field').addEventListener('lostpointercapture', () => (pointer = null))
function turnBy(amount) {
  angle = clamp(angle + amount, -0.46, 0.46)
  engine?.rotate(angle)
  $('needle').style.transform = 'rotate(' + angle + 'rad)'
  remember()
}
$('left').onclick = () => turnBy(-0.15)
$('right').onclick = () => turnBy(0.15)
$('reset').onclick = () => turnBy(defaultAngle - angle)
$('pause').hidden = reduced.matches
reduced.addEventListener('change', () => {
  $('pause').hidden = reduced.matches
})
$('pause').onclick = () => {
  paused = !paused
  engine.pause(paused)
  $('pause').setAttribute('aria-label', paused ? 'Resume water' : 'Pause water')
  $('pause').innerHTML = paused
    ? '▶'
    : '<svg viewBox="0 0 24 24"><path d="M8 5v14M16 5v14" stroke-width="3"/></svg>'
}
$('names').onclick = () => {
  showNames = !showNames
  $('labels').hidden = !showNames
  $('names').setAttribute('aria-pressed', showNames)

  describeRelief(scene())
  engine?.resize()
  remember()
}
$('more').onclick = () => {
  page = (page + 1) % Math.ceil(orderedLives(scene()).length / chartCapacity())
  lastGrow = null
  render()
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
          'Kinmere II saves its own book in this browser, separately from Kinmere.</p>') +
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
      id === focusId
        ? childId && !selectedId
          ? ''
          : scene().mate?.id || ''
        : kin.partners[0]?.id || ''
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
      childId = selectedId = null
      if (found) resetPath()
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
        selectedId = other || null
        childId = newId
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
  link.download = 'kinmere-ii-family.json'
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
      '<h2>Restore this book?</h2><p>This replaces the Kinmere II records in this browser with ' +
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
        resetPath()
        navigate(book.people[0].id, null, false)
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
  if (['add', 'found', 'start', 'edit'].includes(d)) edit(d, id)
  if (d === 'download') download()
  if (d === 'upload') $('file').click()
}
$('anchor').onclick = () => record(focusId)
$('add').onclick = () => (previewing() ? switchBook() : edit('add', focusId))
$('directory').onclick = () => directory()
$('familyPick').onclick = () => directory(true)

function applyMode() {
  const dark = document.documentElement.dataset.mode === 'dark'
  const label = dark ? 'Switch to light mode' : 'Switch to dark mode'
  $('mode').setAttribute('aria-label', label)
  $('mode').title = label
  document.querySelector('meta[name=theme-color]').content = dark
    ? '#181923'
    : '#f7f4e9'
  if (world === 'chart' && !$('chart').hidden) drawChart(scene())
}
$('mode').onclick = () => {
  const html = document.documentElement
  html.dataset.mode = html.dataset.mode === 'dark' ? 'light' : 'dark'
  try {
    localStorage.setItem('kinmere-ii.mode', html.dataset.mode)
  } catch {}
  applyMode()
}
applyMode()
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
    resetPath()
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
