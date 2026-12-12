import assert from 'node:assert/strict'
import test from 'node:test'
import { riverPlan } from './currents.js'
import { scoreLake, extent } from '../kinmere/waterways.js'

const focus = { id: 'mara' }
const union = (id, count, paired = true) => ({
  mate: { id },
  paired,
  children: Array.from({ length: count }, (_, i) => ({ id: id + i })),
})
function beds(plan, x, z) {
  const wet = []
  plan.sample(x, z, (r, d) => {
    if (d < 0) wet.push(r)
  })
  return wet
}

for (const count of [3, 4, 6, 8, 12, 24]) {
  for (const mixed of [false, true]) {
    test(`${count} children, ${mixed ? 'union, co-parent and single-parent branches' : 'one union'}`, () => {
      const groups = [union('robin', count)]
      const solo = mixed ? [{ id: 'one' }] : []
      if (mixed) groups.push(union('camille', 2), union('lee', 2, false))
      const plan = riverPlan({ focus, groups, solo })
      assert.equal(plan.junctions.length, groups.length)
      for (const r of plan.routes) {
        assert.ok(
          beds(plan, r.labelX, r.labelZ).includes(r),
          'label drifted off its stream',
        )
        if (r.junction?.paired && r.person !== r.junction.mate) {
          assert.ok(scoreLake(r.from, r.center(r.from), r.junction) < 0)
        }
      }
      const kids = plan.routes
        .slice(1)
        .filter((r) => r.person !== r.junction?.mate)
      assert.equal(kids.length, mixed ? count + 5 : count)
      // Crossing a line parallel to the near bank must encounter each
      // sibling once, in the same order as the numbered outlet legend.
      for (let z = 2.3; z <= extent.z; z += 0.3) {
        const ids = []
        let dry = Infinity
        for (let x = -plan.halfWidth; x < plan.halfWidth; x += 0.05) {
          const water = beds(plan, x, z)
          if (!water.length) {
            dry += 0.05
            continue
          }
          if (dry) {
            assert.ok(dry >= 0.35, `only ${dry} sand at ${x},${z}`)
            ids.push(water[0].person.id)
            dry = 0
          }
        }
        assert.deepEqual(
          ids,
          kids.map((r) => r.person.id),
        )
      }
    })
  }
}
test('inlet and child currents follow curved paths and label points lie in water', () => {
  const plan = riverPlan({
    focus,
    groups: [union('robin', 2), union('camille', 1)],
    solo: [],
  })
  for (const r of plan.routes) {
    assert.ok(beds(plan, r.labelX, r.labelZ).includes(r))
    let maxLength = 0
    for (let x = r.from; x <= r.to; x += 0.12)
      for (let z = -extent.z; z <= extent.z; z += 0.12)
        plan.sample(x, z, (other, d, length) => {
          if (other === r && d < 0) maxLength = Math.max(maxLength, length)
        })
    assert.ok(maxLength > r.to - r.from)
  }
})
