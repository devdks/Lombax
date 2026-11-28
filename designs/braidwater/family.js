import { relatives, linkParent, linkPartners } from '../the-graft-atlas/records.js'
export { relatives, linkParent, linkPartners }
export const key = 'lombax.braidwater.1'
export const now = new Date().getFullYear()
const examples = [
  [
    'inez',
    'Inez Sola',
    'Sola',
    1927,
    2008,
    'Palawan',
    'Kept a log of the high tides at the old landing.',
  ],
  [
    'dario',
    'Dario Sola',
    'Sola',
    1952,
    2019,
    'Palawan',
    'Built narrow boats with his mother, Inez.',
  ],
  ['mei', 'Mei Lin', 'Lin', 1956, '', 'Manila', 'Moved to the inlet in 1978.'],
  ['ari', 'Ari Sola', 'Sola', 1979, '', 'Palawan', 'Learned to read the shoals from Dario.'],
  ['lio', 'Lio Sola', 'Sola', 1986, '', 'Cebu', 'Carried the family tide books to Cebu.'],
  ['nia', 'Nia Faro', 'Faro', 1982, '', 'Bohol', 'Met Ari while surveying the eastern inlet.'],
  [
    'noa',
    'Noa Sola',
    'Sola',
    2009,
    '',
    'Palawan',
    'Planted the first mangrove beside the new landing.',
  ],
  ['sol', 'Sol Sola', 'Sola', 2015, '', 'Palawan', 'Knows the names of every creek near home.'],
  ['tala', 'Tala Faro', 'Faro', 1951, '', 'Bohol', 'Taught Nia to navigate the shallows.'],
]
export function example() {
  return {
    families: ['Sola', 'Lin', 'Faro'].map((id) => ({ id, name: id })),
    people: examples.map(([id, name, family, born, died, place, note]) => ({
      id,
      name,
      family,
      born: String(born),
      died: String(died),
      place,
      note,
    })),
    pairs: [
      ['dario', 'mei'],
      ['ari', 'nia'],
    ],
    descent: [
      ['inez', 'dario'],
      ['dario', 'ari'],
      ['mei', 'ari'],
      ['dario', 'lio'],
      ['mei', 'lio'],
      ['ari', 'noa'],
      ['nia', 'noa'],
      ['ari', 'sol'],
      ['nia', 'sol'],
      ['tala', 'nia'],
    ],
  }
}
export function home(book, id) {
  return book.families.find((f) => f.id === id)?.name || ''
}
export function year(value) {
  const match = /^\d{4}(?:$|-)/.exec(value)
  return match ? Number(match[0].slice(0, 4)) : null
}
export function span(p) {
  return (p.born || '?') + ' – ' + (p.died || '')
}
export function basin(book, focus) {
  const local = new Set(book.people.filter((p) => p.family === focus.family).map((p) => p.id))
  const shown = new Set(local)
  for (const [a, b] of [...book.pairs, ...book.descent]) {
    if (local.has(a)) shown.add(b)
    if (local.has(b)) shown.add(a)
  }
  return book.people.filter((p) => shown.has(p.id))
}
export function isPresent(p, when) {
  const start = year(p.born)
  return start !== null && start <= when && (!p.died || year(p.died) >= when)
}
export function getBook() {
  const raw = localStorage.getItem(key)
  return raw ? JSON.parse(raw) : example()
}
export async function changeBook(fn) {
  const save = () => {
    const book = getBook()
    fn(book)
    localStorage.setItem(key, JSON.stringify(book))
    return book
  }
  return navigator.locks ? navigator.locks.request(key, save) : save()
}
