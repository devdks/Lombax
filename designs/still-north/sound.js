// Two bands of filtered noise ebb independently like water and distant wind.
let context
function shore(frequency, depth, rate, volume) {
  const buffer = context.createBuffer(1, context.sampleRate * 6, context.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  const waves = context.createBufferSource()
  waves.buffer = buffer
  waves.loop = true
  const filter = context.createBiquadFilter()
  filter.type = 'lowpass'
  filter.frequency.value = frequency
  const breeze = context.createOscillator()
  breeze.frequency.value = rate
  const strength = context.createGain()
  strength.gain.value = depth
  breeze.connect(strength).connect(filter.frequency)
  const level = context.createGain()
  level.gain.value = volume
  waves.connect(filter).connect(level).connect(context.destination)
  breeze.start()
  waves.start()
}

export async function lakeSound(enabled) {
  if (!context) {
    context = new AudioContext()
    shore(240, 110, .102, .33)
    shore(950, 680, .19, .053)
    shore(1700, 1000, .28, .024)
  }
  if (enabled) await context.resume()
  else await context.suspend()
}
