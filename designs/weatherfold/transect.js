export const plants = [
  { x: -6.2, size: 0.87, name: 'Coastal tussock' },
  { x: 0.3, size: 1.16, name: 'Crest tussock' },
  { x: 6.1, size: 0.77, name: 'Inland tussock' },
]

export const frontAt = (progress) => -10 + 20 * progress
export const clamp = (value) => Math.max(0, Math.min(1, value))

// Droplets accumulate on the blades first. Soil wetting lags behind the
// passing front and stays local to each tussock for the rest of the passage.
export function harvest(x, progress) {
  const distance = frontAt(progress) - x
  return {
    blades: clamp((distance + 1.3) / 2),
    roots: clamp((distance - 0.3) / 2.6),
  }
}
