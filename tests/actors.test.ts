import assert from 'node:assert/strict'
import test from 'node:test'
import { Box3, Group, Mesh, Vector3 } from 'three'
import { actor, beast, animate } from '../src/actors'

function inspect(group: Group) {
  const bounds = new Box3().setFromObject(group, true)
  assert(bounds.min.y >= -0.04, 'geometry below world floor')
  let size = 0,
    meshes = 0
  group.traverse((part) => {
    if (part instanceof Mesh) {
      meshes++
      size += part.geometry.getAttribute('position').count
    }
  })
  assert(meshes > 0 && meshes <= 16, 'draw count budget exceeded')
  assert(size < 110000, 'triangle count budget exceeded')
  return bounds.getSize(new Vector3())
}

test('all playable combinations have proportionate, finite standing bounds above ground', () => {
  const shapes = new Set()
  for (let race = 0; race < 8; race++)
    for (let job = 0; job < 10; job++) {
      const hero = actor(race, job)
      animate(hero, 0, false, false, false)
      const size = inspect(hero)
      assert(size.y > 1.3 && size.y < 2.7, `bad bounds for race ${race}, class ${job}`)
      shapes.add(size.toArray().join(','))
    }
  assert.equal(shapes.size, 80, 'race and class must each affect the silhouette')
})
test('motion and hit animation change the pose without overwriting world transform', () => {
  for (const creature of [actor(0, 0), beast(0), beast(1), beast(2), beast(3)]) {
    inspect(creature)
    creature.position.set(1, 0, 5)
    creature.rotation.y = 1
    const pose = (moving: boolean, attacking: boolean, dead: boolean) => {
      animate(creature, 0.193, moving, attacking, dead)
      const b = new Box3().setFromObject(creature, true)
      assert.deepEqual(creature.position.toArray(), [1, 0, 5])
      assert.equal(creature.rotation.y, 1)
      return b.getSize(new Vector3())
    }
    const standing = pose(false, false, false)
    assert.notDeepEqual(standing, pose(true, false, false))
    assert.notDeepEqual(standing, pose(false, true, false))
    assert(pose(false, false, true).y < standing.y, 'corpse should be on the ground')
    assert.deepEqual(standing, pose(false, false, false), 'respawn restores full pose')
  }
})

test('lightly equipped spellcasters wear flowing robes with wide hems over their shins', () => {
  const widths = [0, 2, 3, 8].map((job) => {
    const model = actor(0, job)
    model.updateMatrixWorld()
    const mesh = model.getObjectByName('hips')!.children.find((c) => c instanceof Mesh) as Mesh
    const positions = mesh.geometry.getAttribute('position')
    let span = 0
    for (let i = 0; i < positions.count; i++) {
      const v = new Vector3().fromBufferAttribute(positions, i).applyMatrix4(mesh.matrixWorld)
      if (v.y < 0.32) span = Math.max(span, Math.abs(v.x))
    }
    return span
  })
  assert(widths[0] < 0.18 && widths.slice(1).every((span) => span > 0.3))
})
import { villager } from '../src/actors'
test('all nine village roles have civilian bodies with empty weapon grips', () => {
  for (let i = 0; i < 9; i++)
    for (const night of [false, true]) {
      const model = villager(i, night)
      const size = inspect(model)
      assert.ok(size.y > 1.55 && size.y < 2.5)
      model.traverse((child) => {
        if (child.name === 'grip') assert.equal(child.children.length, 0)
      })
      animate(model, 1, true, false, false, { weight: 0.75, phase: 0.8 })
    }
})
