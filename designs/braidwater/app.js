import { gsap } from 'gsap'
import { bounds, makeCurrents } from './currents.js'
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
} from './family.js'
const $ = (id) => document.getElementById(id)
const safe = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  )
const action = (label, doWhat, id = '', className = '') =>
  '<button type="button" data-do="' +
  doWhat +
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
  canvas = $('water'),
  currents = makeCurrents(canvas)
let book,
  traceTween,
  loadProblem = ''
try {
  book = getBook()
} catch {
  book = example()
  loadProblem = 'Your saved book could not be read. It has been kept in this browser.'
}
let focusId = 'ari',
  mateId = 'nia',
  world = 'water',
  when = 1992,
  page = 0,
  childPage = 0,
  engine,
  pending = 0,
  lastGrow,
  noticeTimer,
  opener
try {
  const prefs = JSON.parse(sessionStorage.getItem('braidwater.place') || 'null')
  if (prefs && book.people.some((p) => p.id === prefs.focusId)) {
    focusId = prefs.focusId
    mateId = prefs.mateId
    world = prefs.world === 'wood' ? 'wood' : 'water'
    when = Number.isFinite(prefs.when) ? prefs.when : now
  }
} catch {}
const person = (id) => book.people.find((p) => p.id === id)
if (!person(focusId)) focusId = book.people[0].id
function notice(s) {
  $('status').textContent = s
  clearTimeout(noticeTimer)
  noticeTimer = setTimeout(() => {
    $('status').textContent = ''
  }, 4800)
}
function remember() {
  try {
    sessionStorage.setItem('braidwater.place', JSON.stringify({ focusId, mateId, world, when }))
  } catch {}
}
function scene() {
  const focus = person(focusId),
    kin = relatives(book, focusId),
    childIds = new Set(kin.children.map((p) => p.id))
  const links = new Set(kin.partners.map((p) => p.id))
  for (const [a, b] of book.descent) if (a !== focusId && childIds.has(b)) links.add(a)
  const mates = book.people.filter((p) => links.has(p.id)),
    mate = mateId === 'solo' ? undefined : mates.find((p) => p.id === mateId) || mates[0]
  const solo = kin.children.filter(
    (p) => !book.descent.some(([a, b]) => b === p.id && a !== focusId),
  )
  const children = mate
    ? kin.children.filter((p) => book.descent.some(([a, b]) => a === mate.id && b === p.id))
    : solo
  const all = basin(book, focus)
  return { focus, mate, mates, children, solo, all }
}
function show(html) {
  if (!dialog.open) {
    opener = document.activeElement
    dialog.showModal()
  }
  content.innerHTML = html
  dialog.scrollTop = 0
  const h = content.querySelector('h2')
  h.id = 'panel-title'
  h.tabIndex = -1
  dialog.setAttribute('aria-labelledby', h.id)
  h.focus({ preventScroll: true })
}
$('close').onclick = () => dialog.close()
dialog.addEventListener('close', () => {
  if (opener?.isConnected) opener.focus({ preventScroll: true })
  else $('anchor').focus()
})
function navigate(id, via = null) {
  focusId = id
  mateId = via
  lastGrow = null
  page = 0
  childPage = 0
  if (dialog.open) dialog.close()
  render(true)
}
function placeLabels(nodes) {
  const holder = $('labels'),
    signature = world + nodes.map((n) => n.role + ':' + n.person.id).join('|')
  if (holder.dataset.key !== signature) {
    holder.replaceChildren()
    holder.dataset.key = signature
    for (const n of nodes) {
      const b = document.createElement('button')
      b.className = 'name'
      b.append(document.createElement('span'))
      b.onclick = () => {
        const k = scene()
        if (n.role === 'Cross') {
          navigate(n.person.id, k.mates.some((p) => p.id === n.person.id) ? focusId : null)
          notice('Entered the ' + home(book, n.person.family) + ' family')
        } else record(n.person.id)
      }
      holder.append(b)
    }
  }
  const h = $('field').clientHeight,
    w = $('field').clientWidth
  const placed = []
  nodes.forEach((n, i) => {
    const b = holder.children[i],
      p = n.person
    let x = n.x,
      y = n.y
    if (world === 'wood') {
      x = Math.max(13, Math.min(87, x))
      if (n.role === 'Child') y += w < 680 ? 12 : 9
      for (const q of placed)
        if (
          (Math.abs(x - q.x) * w) / 100 < (w < 680 ? 86 : 136) &&
          (Math.abs(y - q.y) * h) / 100 < 34
        )
          y = q.y + (35 / h) * 100
      y = Math.min(97, y)
      placed.push({ x, y })
    }
    b.style.left = x + '%'
    b.style.top = y + '%'
    b.classList.toggle('cross', n.role === 'Cross')
    b.dataset.current = p.id === focusId
    b.dataset.active = world === 'wood' || isPresent(p, when)
    b.firstChild.textContent = p.name
    b.setAttribute('aria-label', n.role === 'Cross' ? 'Cross to ' + p.name : 'Read ' + p.name)
    b.title = (n.role === 'Cross' ? 'Cross to ' + home(book, p.family) + ' · ' : '') + span(p)
  })
}
function updateYear(save = true) {
  const k = scene()
  when = Number($('years').value)
  $('date').textContent = when
  const count = k.all.filter((p) => isPresent(p, when)).length
  $('alive').textContent = count + (count === 1 ? ' life' : ' lives') + ' overlap ↗'
  $('yearNeedle').style.left = currents.draw(when) + '%'
  for (const b of $('labels').children) {
    const p = person(b.dataset.person)
    if (p) b.dataset.active = isPresent(p, when)
  }
  if (save) remember()
}
function chartCapacity() {
  if (innerWidth < 360) return 6
  return innerWidth < 600 ? 8 : 9
}
function waterScene(k) {
  const size = chartCapacity()
  const ordered = k.all
    .filter((p) => year(p.born) !== null)
    .sort((a, b) => year(a.born) - year(b.born))
  page = Math.min(page, Math.max(0, Math.ceil(ordered.length / size) - 1))
  const people = ordered.slice(page * size, (page + 1) * size)
  const [min, max] = bounds(k.all)
  when = Math.max(min, Math.min(max, when))
  $('years').min = min
  $('years').max = max
  $('years').value = when
  const ticks = [
    min,
    Math.round((min + (max - min) * 0.25) / 5) * 5,
    Math.round((min + (max - min) * 0.5) / 5) * 5,
    Math.round((min + (max - min) * 0.75) / 5) * 5,
    max,
  ]
  $('ticks').innerHTML = [...new Set(ticks)].filter(y=>y>=min&&y<=max)
    .map(y=>'<span style="left:'+((y-min)/(max-min)*100)+'%">'+y+'</span>').join('')
  const labels = currents.prepare(book, people, k.focus, k.all, when)
  placeLabels(
    labels.map((n) => ({ ...n, role: n.person.family !== k.focus.family ? 'Cross' : 'Home' })),
  )
  Array.from($('labels').children).forEach((b, i) => (b.dataset.person = labels[i].person.id))
  $('more').hidden = ordered.length <= size
  $('more').textContent = 'Currents ' + (page + 1) + ' / ' + Math.ceil(ordered.length / size) + ' ↝'
  const undated = k.all.length - ordered.length
  if (undated)
    $('worldTitle').textContent =
      ordered.length + ' dated lives · ' + undated + ' undated in the family book'
  $('yearNeedle').hidden = !ordered.length
  updateYear(false)
}
async function render(enter = false, event = null) {
  const turn = ++pending,
    k = scene(),
    wood = world === 'wood'
  traceTween?.kill()
  document.body.dataset.world = world
  $('familyName').textContent = home(book, k.focus.family)
  $('familyPick').setAttribute('aria-label', home(book, k.focus.family) + ' family · choose family')
  $('worldTitle').textContent = wood
    ? k.focus.name + (k.mate ? ' & ' + k.mate.name : '') + ' · tidal grove'
    : k.all.length + ' lives in the family current'
  $('anchor').textContent = k.focus.name + ' · record'
  $('waterMode').setAttribute('aria-pressed', !wood)
  $('woodMode').setAttribute('aria-pressed', wood)
  $('waterFoot').hidden = wood
  $('woodFoot').hidden = !wood
  $('wood').hidden = !wood
  canvas.hidden = wood
  $('yearNeedle').hidden = wood
  $('union').hidden = !wood || !(k.mates.length > 1 || (k.mates.length && k.solo.length))
  $('hint').textContent = wood
    ? 'Drag the water to turn the grove.'
    : 'Follow a name ↗ to cross families.'
  document.querySelector('.skip').href = wood ? '#woodFoot' : '#years'
  if (!wood) {
    engine?.hide()
    waterScene(k)
    if (enter && !reduced.matches) {
      const progress = { t: 0 }
      traceTween = gsap.to(progress, {
        t: 1,
        duration: 1.25,
        ease: 'sine.inOut',
        onUpdate: () => currents.trace(when, event?.id || focusId, progress.t),
      })
    }
  } else {
    try {
      if (!engine) {
        const { makeMangrove } = await import('./mangrove.js')
        if (turn !== pending) return
        engine = makeMangrove($('wood'), placeLabels, reduced)
      }
      const size = window.innerWidth < 600 ? 2 : 4
      childPage = Math.min(childPage, Math.max(0, Math.ceil(k.children.length / size) - 1))
      const kids = k.children.slice(childPage * size, (childPage + 1) * size)
      engine.set(k.focus, k.mate, kids)
      $('more').hidden = k.children.length <= size
      $('more').textContent =
        'Saplings ' + (childPage + 1) + ' / ' + Math.ceil(k.children.length / size) + ' ↝'
      let growth = event || (enter ? lastGrow : null)
      if (growth) engine.grow(growth.id, growth.birth)
      $('grow').textContent = kids.length ? 'Replay the fall ⤓' : 'Grow this tree ⤒'
    } catch (e) {
      console.warn(e)
      world = 'water'
      render()
      notice('3D is unavailable in this browser. Your family is open in Currents.')
    }
  }
  remember()
}
$('years').oninput = () => {
  traceTween?.kill()
  updateYear()
}
$('alive').onclick = () => {
  const k = scene(),
    lives = k.all.filter((p) => isPresent(p, when))
  show(
    '<h2>' +
      when +
      '</h2><p class="desc">Recorded lifespans crossing this year. An open end extends through the present.</p>' +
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
      (lives.length ? '' : '<p>No dated lives cross this year.</p>'),
  )
}
let drag = null
canvas.onpointerdown = (e) => {
  drag = e.pointerId
  canvas.setPointerCapture(drag)
  scrub(e)
}
canvas.onpointermove = (e) => {
  if (drag === e.pointerId) scrub(e)
}
canvas.onlostpointercapture = () => (drag = null)
function scrub(e) {
  $('years').value = currents.yearAt(e.clientX - canvas.getBoundingClientRect().left)
  updateYear()
}
$('waterMode').onclick = () => {
  if (world !== 'water') {
    world = 'water'
    render(true)
  }
}
$('woodMode').onclick = () => {
  if (world !== 'wood') {
    world = 'wood'
    render(true)
  }
}
$('left').onclick = () => engine?.rotate(-0.39)
$('right').onclick = () => engine?.rotate(0.39)
$('grow').onclick = () => {
  const k = scene(),
    size = window.innerWidth < 600 ? 2 : 4,
    p = k.children[childPage * size]
  const ev = lastGrow || { id: p?.id || focusId, birth: !!p }
  engine?.grow(ev.id, ev.birth)
  notice('Growth of ' + person(ev.id).name)
}
let prev = null
$('wood').onpointerdown = (e) => {
  prev = e.clientX
  e.target.setPointerCapture(e.pointerId)
}
$('wood').onpointermove = (e) => {
  if (prev != null) {
    engine?.rotate((prev - e.clientX) * 0.009, false)
    prev = e.clientX
  }
}
$('wood').onlostpointercapture = () => (prev = null)
$('more').onclick = () => {
  const k = scene()
  lastGrow = null
  if (world === 'wood')
    childPage = (childPage + 1) % Math.ceil(k.children.length / (innerWidth < 600 ? 2 : 4))
  else
    page =
      (page + 1) % Math.ceil(k.all.filter((p) => year(p.born) !== null).length / chartCapacity())
  render(true)
}
$('union').onclick = () => {
  const k = scene()
  show(
    '<h2>Choose a crossing</h2>' +
      k.mates.map((p) => action(p.name, 'pair', p.id, 'catalogItem')).join('') +
      (k.solo.length ? action('One recorded parent', 'pair', 'solo', 'catalogItem') : ''),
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
        people.map((q) => action(q.name, 'record', q.id, 'recordLink')).join(' · ')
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
      (families ? 'Family waters' : 'Family book') +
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
      (demo ? 'The Sola family is fictional. Start your own book with one person. ' : '') +
      'Your records are saved in this browser.</p><input id="file" type="file" accept=".json" hidden>',
  )
  function list() {
    const q = $('find').value.trim().toLocaleLowerCase()
    const people = book.people
      .filter((p) => (p.name + ' ' + home(book, p.family)).toLocaleLowerCase().includes(q))
      .sort(
        (a, b) =>
          home(book, a.family).localeCompare(home(book, b.family)) || a.name.localeCompare(b.name),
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
        '<option value="' + safe(p.id) + '">' + safe(p.name) + ' · ' + safe(span(p)) + '</option>',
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
      field('fullName', 'Full name', editing ? p.name : '', 'maxlength="150" required') +
      '<label for="home">Home family</label><select id="home">' +
      (found
        ? ''
        : book.families
            .map((f) => '<option value="' + safe(f.id) + '">' + safe(f.name) + '</option>')
            .join('')) +
      '<option value="__new">New family</option></select><div id="famField">' +
      field('newFamily', 'Family name', '', 'maxlength="90"') +
      '</div><div class="row">' +
      '<div>' +
      field('born', 'Born', editing ? p.born : '', 'placeholder="YYYY or YYYY-MM-DD"') +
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
    $('other').value = id === focusId ? scene().mate?.id || '' : kin.partners[0]?.id || ''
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
          for (const k of ['people', 'families', 'pairs', 'descent']) next[k] = []
        }
        for (const ref of [id, existing, role === 'child' ? other : null].filter(Boolean))
          if (!next.people.some((q) => q.id === ref))
            throw Error('One of the people changed. Reopen this record.')
        if (!existing) {
          const fields = Object.fromEntries(
            ['born', 'died', 'place', 'note'].map((k) => [k, $(k).value.trim()]),
          )
          fields.name = $('fullName').value.trim()
          if (!fields.name) throw Error('Enter a name.')
          for (const value of [fields.born, fields.died]) {
            if (!value) continue
            if (!/^\d{4}(-\d{2}(-\d{2})?)?$/.test(value))
              throw Error('Enter dates as YYYY, YYYY-MM or YYYY-MM-DD.')
            const iso = (value + '-01-01').slice(0, 10)
            const date = new Date(iso + 'T12:00:00Z')
            if (!Number.isFinite(date.valueOf()) || date.toISOString().slice(0, 10) !== iso)
              throw Error('Enter a valid calendar date.')
          }
          const precision = Math.min(fields.born.length, fields.died.length)
          if (precision && fields.born.slice(0, precision) > fields.died.slice(0, precision))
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
      if (role === 'parent' && world === 'wood') {
        focusId = newId
        mateId = null
        lastGrow = { id: newId, birth: false }
      }
      if (role === 'child') {
        mateId = other || 'solo'
        lastGrow = { id: newId, birth: true }
        when = year(person(newId).born) ?? when
        const index = scene().children.findIndex((q) => q.id === newId)
        childPage = Math.floor(Math.max(0, index) / (innerWidth < 600 ? 2 : 4))
      }
      if (world === 'water') {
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
      await render(true, lastGrow)
      notice(person(newId).name + ' saved')
    } catch (err) {
      content.querySelector('.error').textContent = err.message
      submit.disabled = false
    }
  }
}
function download() {
  const blob = new Blob([JSON.stringify(book, null, 2)], { type: 'application/json' }),
    url = URL.createObjectURL(blob),
    link = document.createElement('a')
  link.download = 'braidwater-family.json'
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
      !['people', 'pairs', 'descent', 'families'].every((k) => Array.isArray(data[k])) ||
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
        !['id', 'name', 'born', 'died', 'place', 'note'].every((k) => typeof p[k] === 'string') ||
        !p.name.trim()
      )
        throw Error()
      ids.add(p.id)
    }
    const checked = { families: data.families, people: data.people, pairs: [], descent: [] }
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
        book = await changeBook((next) => Object.assign(next, checked))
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
    render(true)
  }
  if (['add', 'found', 'start', 'edit'].includes(d)) edit(d, id)
  if (d === 'download') download()
  if (d === 'upload') $('file').click()
}
$('anchor').onclick = () => record(focusId)
$('add').onclick = () => edit('add', focusId)
$('directory').onclick = () => directory()
$('familyPick').onclick = () => directory(true)
let width = 0,
  height = 0
new ResizeObserver(([e]) => {
  const { width: w, height: h } = e.contentRect
  if (width === w && height === h) return
  width = w
  height = h
  if (world === 'water') waterScene(scene())
  else engine?.resize()
}).observe($('field'))
window.addEventListener('storage', (e) => {
  if (e.key !== key) return
  try {
    book = getBook()
    if (!person(focusId)) focusId = book.people[0].id
    if (dialog.open) dialog.close()
    lastGrow = null
    render()
    notice('Updated from another tab')
  } catch {
    notice('Could not read the updated book')
  }
})
reduced.addEventListener('change', () => {
  if (reduced.matches) {
    engine?.stop()
    traceTween?.progress(1)
  }
})
render()
if (loadProblem) notice(loadProblem)
