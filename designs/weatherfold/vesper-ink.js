// The mask and its articulated armour are painted at the same scale in
// the gallery and in the flat elevation. Coordinates are relative to the horn.
export function paintWalker(c, stride, tuck) {
  c.save()
  c.lineCap = c.lineJoin = 'round'
  function shape(path, fill, stroke, weight = 0.024) {
    const p = new Path2D(path)
    if (fill) {
      c.fillStyle = fill
      c.fill(p)
    }
    if (stroke) {
      c.lineWidth = weight
      c.strokeStyle = stroke
      c.stroke(p)
    }
  }
  function oval(x, y, rx, ry, color, angle = 0) {
    c.beginPath()
    c.ellipse(x, y, rx, ry, angle, 0, Math.PI * 2)
    c.fillStyle = color
    c.fill()
  }
  for (let i = 0; i < 7; i++) {
    const x = -0.46 - i * 0.28
    const gait = stride * 1.7 + i * 2.2
    const toe = x - 0.21 + 0.18 * Math.sin(gait)
    const h = 0.064 + 0.12 * Math.max(0, Math.cos(gait))
    shape(
      `M ${x} .63 Q ${x - 0.28} .63 ${x - 0.31} .36 L ${toe} ${h} l -.18 -.035`,
      null,
      i % 2 ? '#c29c98' : '#f7d8b7',
      0.065,
    )
  }
  shape(
    'M -2.94 .34 Q -2.62 .39 -2.39 .74 Q -1.67 1.51 -.76 1.13 Q -.37 1.07 -.3 .66 Q -1.62 .38 -2.94 .34Z',
    '#473047',
  )
  for (let i = 0; i < 8; i++) {
    const x = -2.46 + i * 0.25
    const size = 0.46 + 0.54 * Math.sin(((i + 1) / 10) * Math.PI)
    const y = 0.5 + 0.18 * Math.sin(i / 3)
    c.save()
    c.translate(x, y)
    c.scale(size, size)
    shape(
      'M -.29 -.09 Q -.33 .32 -.21 .72 L -.26 .94 L -.10 .79 Q .19 .84 .27 .53 L .18 .12 L -.03 -.02Z',
      i % 2 ? '#997b85' : '#ac9295',
      '#352c40',
      0.036,
    )
    shape(
      'M -.22 .72 Q -.03 .79 .14 .62 M -.20 .60 Q -.13 .27 -.22 .08',
      null,
      '#e1c4b8',
      0.033,
    )
    oval(-0.02, 0.4, 0.038, 0.062, '#553c55', -0.3)
    c.restore()
  }
  c.save()
  c.translate(-0.52, 0.73)
  c.rotate(-0.61 * tuck)
  shape(
    'M -.30 .06 L -.35 .66 L -.09 .47 L .05 .58 L .23 .32 L .57 .10 L .46 -.19 L .17 -.29 L -.01 -.06Z',
    '#eedeca',
    '#624b55',
    0.03,
  )
  shape(
    'M -.14 .46 Q -.32 .81 -.28 1.04 Q -.17 .75 .01 .59 L .13 .52Z',
    '#d2afa3',
  )
  shape(
    'M .11 .36 Q .30 .61 .52 .94 Q .49 .66 .32 .36 L .24 .21Z',
    '#fff2cc',
    '#735b64',
    0.02,
  )
  shape('M .30 .54 Q .12 .72 .18 .86 Q .19 .70 .36 .67Z', '#dfc8b3')
  shape('M -.13 .19 Q .05 .36 .21 .18 Q .10 .02 -.06 .04Z', '#422537')
  oval(0.071, 0.157, 0.035, 0.069, '#ff926c', -0.36)
  shape('M .27 .06 L .42 -.12 M .09 -.05 L .19 -.2', null, '#876775')
  c.restore()
  c.restore()
}

export function loopPoints(index, flower, pass) {
  const pull = pass.crowns[index].pull
  const dx = (pass.x - flower.x) * pull
  return [
    [flower.x - 0.17, flower.top],
    [flower.x - 0.14, 0.3],
    [flower.x - 0.26 + dx, flower.tip + 0.18],
    [flower.x + dx, flower.tip - 0.04],
    [flower.x + 0.24 + dx, flower.tip + 0.14],
    [flower.x + 0.13, 0.29],
    [flower.x + 0.14, flower.top],
  ]
}
