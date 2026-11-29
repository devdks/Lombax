export {
  basin,
  home,
  isPresent,
  year,
  span,
  now,
  relatives,
  linkParent,
  linkPartners,
} from '../braidwater/family.js'
export const key = 'lombax.kinmere.1'
export function example() {
  const rows = [
    [
      'orla',
      'Orla Venn',
      'Venn',
      '1926',
      '2012',
      'Ran the ferry at the east landing.',
    ],
    [
      'mara',
      'Mara Venn',
      'Venn',
      '1953',
      '',
      'Kept a field diary of the low-water crossings.',
    ],
    [
      'robin',
      'Robin Hale',
      'Hale',
      '1955',
      '',
      'Surveyed the reed beds above the ferry.',
    ],
    [
      'iris',
      'Iris Venn',
      'Venn',
      '1959',
      '2018',
      'Kept the local rainfall register.',
    ],
    [
      'nell',
      'Nell Venn',
      'Venn',
      '1982',
      '',
      'Drew the islands as they appeared each summer.',
    ],
    ['kit', 'Kit Venn', 'Venn', '1987', '', 'Restored the ferry bell.'],
    [
      'ada',
      'Ada Hale',
      'Hale',
      '1930',
      '2001',
      'Passed her brass compass on to Robin.',
    ],
  ]
  return {
    families: ['Venn', 'Hale'].map((name) => ({ id: name, name })),
    people: rows.map(([id, name, family, born, died, note]) => ({
      id,
      name,
      family,
      born,
      died,
      note,
      place: 'East landing',
    })),
    pairs: [['mara', 'robin']],
    descent: [
      ['orla', 'mara'],
      ['ada', 'robin'],
      ['mara', 'nell'],
      ['robin', 'nell'],
      ['mara', 'kit'],
      ['robin', 'kit'],
    ],
  }
}
export function getBook() {
  const raw = localStorage.getItem(key)
  return raw ? JSON.parse(raw) : example()
}
export function changeBook(update) {
  function save() {
    const book = getBook()
    update(book)
    localStorage.setItem(key, JSON.stringify(book))
    return book
  }
  return navigator.locks ? navigator.locks.request(key, save) : save()
}
