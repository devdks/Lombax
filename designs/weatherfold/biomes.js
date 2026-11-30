import { harvest, plants } from './transect.js'

export const biomes = {
  reef: {
    title: ['Aquamarine', 'Shelf'],
    region: 'Indo-Pacific reef shelf',
    label: 'Coral reef',
    start: 8.75,
    intro:
      'Watch plankton drift past the coral. Tap the shoal to send it diving for cover.',
    action: 'Set the current',
    from: 'Slack water',
    to: 'Strong flow',
    inspect: 'Open the reef shelf',
    earth: '#163f4d',
    accent: '#92e8dc',
    source: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC12579945/',
    note: 'Blue-green damselfish pick drifting zooplankton from the water near a coral shelter. The particles show the direction of the current and how much food is passing.',
    status(p) {
      return p < 0.33
        ? [
            'Slack water',
            'Plankton barely drifts. The shoal keeps close to the coral heads.',
          ]
        : [
            'In the feeding lane',
            'The shoal faces the current and darts after passing plankton.',
          ]
    },
  },
  jungle: {
    title: ['Rain', 'Ladder'],
    region: 'Bornean rainforest',
    label: 'Rainforest',
    start: 11.9,
    intro:
      'Follow an afternoon shower from the canopy to the ravine. Tap the forest to shake off trapped rain.',
    action: 'Follow the shower',
    from: 'First rain',
    to: 'Runoff',
    inspect: 'Open the ravine',
    earth: '#314537',
    accent: '#d5e69b',
    source:
      'https://www.sciencedirect.com/science/article/abs/pii/S0022169408000358',
    note: 'Some rain passes directly through the canopy. Leaves catch some of the rest and release it as drips. In this relief the ravine keeps rising after the shower eases.',
    status(p, cut) {
      return p < 0.44
        ? [
            'Canopy catching rain',
            'Rain collects on the upper leaves before the larger drops reach the forest floor.',
          ]
        : cut
          ? [
              'Runoff through the ravine',
              'The channel is still rising as rain drains from the canopy.',
            ]
          : [
              'Water below the leaves',
              'Throughfall darkens the forest floor and gathers in the ravine.',
            ]
    },
  },
  namib: {
    title: ['Dune', 'Wick'],
    region: 'Namib Sand Sea',
    label: 'Fog desert',
    intro:
      'Watch Atlantic fog feed the dune grass. Tap the sand to send a gust.',
    action: 'Draw the fog',
    from: 'Coast',
    to: 'Inland',
    inspect: 'Split the dune',
    sky: '#efcda5',
    ink: '#34241e',
    earth: '#562e27',
    accent: '#ffbb76',
    source:
      'https://www.sciencedirect.com/science/article/abs/pii/S0140196311000061',
    note: 'Upright grass blades intercept fog. Water runs down the stems and wets the shallow roots of Stipagrostis sabulicola.',
    status(p, cut) {
      const wet = plants.filter((t) => harvest(t.x, p).roots > 0.2).length
      if (cut)
        return wet
          ? [
              'Stemflow',
              `Water has reached ${['', 'one root fan', 'two root fans', 'all three root fans'][wet]}. The sand between them stays dry.`,
            ]
          : ['Dry roots', 'Follow the fine roots sideways through the sand.']
      if (wet === 3)
        return [
          'Fog passed',
          'All three tussocks caught water. Split the dune to trace it.',
        ]
      if (p > 0.12)
        return [
          'Fog crossing',
          'Droplets gather on the blades and slip down the stems.',
        ]
      return [
        'Before landfall',
        'Three grass tussocks stand in the path of the fog.',
      ]
    },
  },
  mangrove: {
    title: ['Root', 'Tide'],
    region: 'Caribbean mangrove fringe',
    label: 'Mangrove creek',
    intro:
      'Follow young fish through two tides. Tap the creek to startle the school.',
    action: 'Lift the tide',
    from: 'Low water',
    to: 'High water',
    inspect: 'Look underwater',
    sky: '#c6d3bb',
    ink: '#172f2b',
    earth: '#203a36',
    accent: '#a4e1ba',
    source:
      'https://www.sciencedirect.com/science/article/abs/pii/S0022098100003312',
    note: 'Flood tides give small fish access to mangrove forests. The tangle of prop roots offers shelter from larger predators.',
    status(p, cut) {
      if (cut)
        return p < 0.35
          ? [
              'Creek refuge',
              'The school holds in the channel below the exposed roots.',
            ]
          : p < 0.8
            ? [
                'Crossing the bank',
                'Follow the silver school into the newly flooded shallows.',
              ]
            : [
                'Among the roots',
                'Young fish can now shelter inside the prop-root arches.',
              ]
      return p < 0.35
        ? [
            'Low tide',
            'The creek holds water. Prop roots stand clear of the mud.',
          ]
        : p < 0.8
          ? ['Flood tide', 'Turquoise shallows spread across the low bank.']
          : [
              'High tide',
              'The creek and root fringe now share one water surface.',
            ]
    },
  },
  tundra: {
    title: ['Thaw', 'Pocket'],
    region: 'Arctic coastal tundra',
    label: 'Arctic tundra',
    intro: 'Watch frost lift from the hollow. Tap the surface to disturb it.',
    action: 'Advance the thaw',
    from: 'Spring',
    to: 'Summer',
    inspect: 'Cut the peat',
    sky: '#d8d9cf',
    ink: '#293037',
    earth: '#383544',
    accent: '#b5dedf',
    source: 'https://www.nps.gov/gaar/learn/nature/permafrost.htm',
    note: 'Summer thaws the active layer of soil. The frozen ground below limits drainage, helping shallow wetlands persist in tundra hollows.',
    status(p, cut) {
      if (cut)
        return p < 0.3
          ? [
              'Frozen ground',
              'A thin skin of thawed peat rests on ice-rich ground.',
            ]
          : [
              'Active layer',
              'The dark thawed layer deepens. Frozen ground holds water near the surface.',
            ]
      return p < 0.3
        ? ['Spring snow', 'Snow lies across the sedge hummocks and the hollow.']
        : p < 0.78
          ? [
              'Snow retreat',
              'Low dark pools emerge between the exposed hummocks.',
            ]
          : [
              'Summer hollow',
              'Meltwater remains in the hollow after the last snow retreats.',
            ]
    },
  },
}

const { sin, cos, exp, abs } = Math
export function ground(id, x, z) {
  if (id === 'reef') {
    const shelf = 1 - exp(-((x - 1.2 * sin(z * 0.66)) ** 2) / 17)
    const ridges =
      0.35 * sin(x * 0.8 + z * 0.57) + 0.17 * cos(z * 2.5 - x * 0.48)
    return -0.91 + shelf * (0.98 + ridges) + 0.15 * sin(x * 1.07 - z * 0.63)
  }
  if (id === 'jungle') {
    const ravine = x - 1.45 * sin(z * 0.57) - 0.42 * z
    const ridge = 1 - exp((-ravine * ravine) / 8.2)
    return (
      -0.86 +
      ridge * (1.54 + 0.3 * sin(x * 0.73 + z * 0.4)) +
      0.14 * sin(z * 1.3 + x * 0.6)
    )
  }
  if (id === 'namib') {
    // Curved crests with a broad windward slope and a shorter slip face.
    const phase =
      z * 0.59 +
      x * 0.18 +
      1.25 * sin(x * 0.22) +
      0.43 * sin(z * 0.21 - x * 0.34)
    const wave = cos(phase + 0.72 * sin(phase))
    return (
      0.34 +
      (1.22 + 0.42 * sin(x * 0.21 - z * 0.16)) * wave +
      0.56 * sin(x * 0.34 - z * 0.09)
    )
  }
  if (id === 'mangrove') {
    const bank = abs(x + 4.7 - 1.65 * sin(z * 0.43) - 0.7 * sin(z * 0.82))
    const hummock =
      0.89 *
      (0.5 + 0.5 * cos(x * 0.69 - z * 0.35)) ** 2 *
      (1 - exp((-bank * bank) / 35))
    return (
      -1.67 +
      2.45 * (1 - exp((-bank * bank) / 13)) +
      0.26 * sin(z * 0.83 + x * 0.36) +
      0.23 * cos(x * 0.86 - z * 0.3) +
      hummock
    )
  }
  const hollow = exp(-((x + 0.6 - 1.1 * sin(z * 0.52)) ** 2 / 9 + (z * z) / 34))
  return (
    0.44 +
    0.29 * sin(x * 0.8 + sin(z)) +
    0.3 * cos(z * 0.9 + x * 0.37) +
    0.27 * sin(x * 0.39 - z * 0.73) -
    hollow * 1.4
  )
}

export const waterLevels = {
  mangrove: [-0.72, 1.99],
  tundra: [-0.54, 0.59],
  jungle: [-0.58, 0.87],
}
export function waterLevel(id, p) {
  const [low, rise] = waterLevels[id]
  return low + rise * p
}
export const tideLevel = (p) => waterLevel('mangrove', p)
export const schoolX = (p) =>
  -4.7 + 3.1 * Math.max(0, Math.min(1, (p - 0.3) / 0.65))
