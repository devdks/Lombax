import assert from 'node:assert/strict'
import test from 'node:test'
import { extent, familyWaterways, scoreLake, scoreRoute } from './waterways.js'

const focus = { id: 'mara' }
const union = (id, count) => ({
  mate: { id },
  paired: true,
  children: Array.from({ length: count }, (_, i) => ({ id: id + i })),
})

for (const count of [3, 4, 6, 8, 12, 24]) {
  for (const multiple of [false, true]) {
    test(`${count} siblings, ${multiple ? 'two lakes' : 'one lake'}`, () => {
      const groups = [union('robin', count)]
      if (multiple) groups.push(union('camille', 1))
      const plan = familyWaterways({ focus, groups, solo: [] })
      assert.equal(plan.junctions.length, groups.length)
      const kids = groups.flatMap((group, i) =>
        group.children.map((child) => {
          const route = plan.routes.find((r) => r.person === child)
          assert.equal(route.junction, plan.junctions[i])
          assert.ok(
            scoreLake(route.from, route.center(route.from), route.junction) < 0,
          )
          assert.ok(
            route.to < plan.halfWidth && route.center(route.to) > extent.z,
          )
          assert.ok(route.center(route.labelX) < extent.z)
          return route
        }),
      )
      // Sample across the same signed distances used by the WebGL mesh.
      // A label alone cannot prove that the channels have separate banks.
      for (let z = 2.1; z < extent.z; z += 0.35) {
        let channels = 0,
          dry = Infinity
        for (let x = -plan.halfWidth; x <= plan.halfWidth; x += 0.08) {
          if (plan.routes.some((r) => scoreRoute(r, x, z) < 0)) {
            if (dry > 0) {
              assert.ok(dry >= 0.6, `bank too narrow at ${x}, ${z}`)
              channels++
            }
            dry = 0
          } else dry += 0.08
        }
        assert.equal(channels, kids.length)
      }
    })
  }
}

test('a wide shore keeps co-parents and single-parent outlets out of recorded unions', () => {
  const solo = [{ id: 'solo' }]
  const groups = [union('robin', 4), { ...union('camille', 2), paired: false }]
  const { junctions, routes } = familyWaterways({ focus, groups, solo })
  assert.deepEqual(
    junctions.map((j) => j.paired),
    [true, false],
  )
  assert.equal(routes.find((r) => r.person === solo[0]).junction, undefined)
  for (const child of groups[1].children)
    assert.equal(routes.find((r) => r.person === child).junction, junctions[1])
})
