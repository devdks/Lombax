// All times are in audio-clock seconds. Dragging plays the same instrument as a tap.
export function playNote(output, fish, index, start, level) {
  const audio = output.context
  const frequency = 440 * 2 ** ((fish.scale[index] - 69) / 12)

  function tone(ratio, volume, attack, decay, type = 'sine', bend = 1) {
    const oscillator = audio.createOscillator()
    const envelope = audio.createGain()
    const pitch = frequency * ratio
    const peak = start + attack
    const end = peak + decay
    oscillator.type = type
    oscillator.frequency.setValueAtTime(pitch * bend, start)
    if (bend !== 1) oscillator.frequency.exponentialRampToValueAtTime(pitch, peak + 0.047)
    envelope.gain.setValueAtTime(0, start)
    envelope.gain.linearRampToValueAtTime(volume * level, peak)
    envelope.gain.exponentialRampToValueAtTime(0.00001, end)
    oscillator.connect(envelope).connect(output)
    oscillator.start(start)
    oscillator.stop(end)
    return oscillator
  }

  switch (fish.voice) {
    case 'glass':
      tone(1, 0.104, 0.04, 4.8)
      tone(2.003, 0.031, 0.022, 3.4)
      tone(4.17, 0.013, 0.008, 1.5)
      break
    case 'wood':
      // A hard mallet strike dies away before the resonating bar.
      tone(1, 0.19, 0.004, 1.44, 'triangle', 1.04)
      tone(4.01, 0.068, 0.002, 0.32)
      tone(9.18, 0.023, 0.001, 0.085)
      break
    case 'flute': {
      const pipe = tone(1, 0.088, 0.105, 2.4, 'sine', 0.969)
      tone(3, 0.011, 0.075, 1.7)
      const vibrato = audio.createOscillator()
      const depth = audio.createGain()
      vibrato.frequency.value = 5.3
      depth.gain.setValueAtTime(0, start)
      depth.gain.linearRampToValueAtTime(21, start + 0.38)
      vibrato.connect(depth).connect(pipe.detune)
      vibrato.start(start)
      vibrato.stop(start + 2.51)
      break
    }
    case 'bubbles':
      tone(1, 0.147, 0.012, 0.85, 'sine', 0.52)
      tone(2, 0.029, 0.008, 0.35, 'sine', 0.56)
      break
    case 'bow':
      // Two detuned strings swell together above the bass.
      tone(1, 0.125, 0.22, 4.6, 'triangle')
      tone(1.007, 0.057, 0.32, 4.1, 'triangle')
      tone(2, 0.063, 0.19, 3.9)
      tone(3, 0.022, 0.15, 3.6)
      break
  }
}

export function playPhrase(output, fish, root, start) {
  fish.phrase.forEach(([step, offset], i) => {
    playNote(output, fish, root + step, start + offset, 1 / (1 + i * 0.29))
  })
}
