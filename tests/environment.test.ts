import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { environment, diskMarker, environmentTint } from '../src/environment'

const firstSurface = (scene: THREE.Group, x: number, z: number) =>
  new THREE.Raycaster(new THREE.Vector3(x, 14, z), new THREE.Vector3(0, -1, 0)).intersectObject(
    scene,
    true,
  )[0]?.point.y ?? -100

for (const [zone, spawnZ] of Array.from({ length: 19 }, (_, i) => (i === 0 ? 4 : 10)).entries()) {
  test('Zone ' + zone + ' has a continuous ground, clear spawn and batched geometry', () => {
    const scene = environment(zone)
    scene.userData.update(3.2)
    scene.updateMatrixWorld(true)
    if (zone > 3) {
      for (const z of [-15, 0, 15])
        assert.ok(Math.abs(firstSurface(scene, 0, z)) < 0.11, 'keep central route clear')
      if (zone === 17)
        for (const x of [-10, 0, 10])
          for (let i = 0; i < 8; i++) {
            const angle = (i * Math.PI) / 4
            assert.ok(
              Math.abs(firstSurface(scene, x + Math.cos(angle) * 4, Math.sin(angle) * 4)) < 0.11,
              'siege capture points',
            )
          }
    }
    const ground = scene.getObjectByName('ground')!
    assert.ok(ground)
    const bounds = new THREE.Box3().setFromObject(ground)
    for (const x of [-21, 21])
      for (const z of [-21, 21]) assert.ok(bounds.containsPoint(new THREE.Vector3(x, 0, z)))
    assert.ok(Math.abs(firstSurface(scene, 0, spawnZ)) < 0.11)
    // Looking down from the southern corner must show a continuous spillover backdrop.
    for (const x of [-27, 0, 27]) assert.ok(firstSurface(scene, x, 28) > -9, 'open edge under the camera')
    if (zone === 0) {
      const crt = scene.getObjectByName('olddos-crt')!
      const height = firstSurface(scene, 0, -9)
      assert.ok(height > 3 && height < 4.5, 'display sits above players and below the museum gable')
      assert.ok(crt.position.y > 2 && crt.position.y < height)
    }
    if (zone === 3) for (const z of [-15, 15]) assert.ok(Math.abs(firstSurface(scene, 0, z)) < 0.11)
    let draws = 0,
      triangles = 0
    scene.traverse((mesh) => {
      if (!(mesh instanceof THREE.Mesh)) return
      draws += Array.isArray(mesh.material) ? mesh.material.length : 1
      const geometry = mesh.geometry
      geometry.computeBoundingBox()
      assert.ok(Number.isFinite(geometry.boundingBox?.max.lengthSq()))
      triangles +=
        ((geometry.index?.count ?? geometry.attributes.position.count) / 3) *
        (mesh instanceof THREE.InstancedMesh ? mesh.count : 1)
    })
    assert.ok(draws <= 20, 'draw calls ' + draws)
    assert.ok(triangles < 220000, 'triangles ' + triangles)
  })
}

test('transport pickup floats above its halo, delivery terminal is grounded at the inspection platform', () => {
  const pickup = diskMarker(false),
    delivery = diskMarker(true)
  const box = (g: THREE.Group) => new THREE.Box3().setFromObject(g, true)
  for (const object of [pickup, delivery]) {
    const bounds = box(object)
    assert.ok(bounds.max.y > 1.1 && bounds.max.y < 2.2)
    assert.ok(bounds.min.y >= 0)
    assert.ok(bounds.max.x - bounds.min.x <= 3)
  }
  const disk = pickup.getObjectByName('blue-disk')!
  assert.ok(disk && new THREE.Box3().setFromObject(disk).min.y > 0.47)
  assert.ok(delivery.getObjectByName('disk-reader'))
})

test('every area defines a distinguishable fog palette even in the dungeons', () => {
  const colors = Array.from({ length: 19 }, (_, i) => environmentTint(i))
  for (const color of colors) assert.ok(Number.isInteger(color) && color >= 0 && color <= 0xffffff)
  for (let i = 1; i <= 8; i++) assert.notEqual(colors[i], colors[8 + i])
})

test('meters, read heads, steam and water move without rebuilding the scene', () => {
  for (const zone of [4, 9, 10, 11, 12]) {
    const scene = environment(zone)
    const sample = (t: number) => {
      scene.userData.update(t)
      scene.updateMatrixWorld(true)
      const pose: number[] = []
      scene.traverse((obj) => {
        if (obj instanceof THREE.InstancedMesh) pose.push(...obj.instanceMatrix.array)
        else if (obj instanceof THREE.Mesh) pose.push(...obj.matrixWorld.elements)
      })
      return pose
    }
    const first = sample(0)
    const later = sample(0.37)
    assert.equal(first.length, later.length)
    assert.notDeepEqual(first, later)
    assert.deepEqual(sample(0), first)
  }
})

test('the hall boots headlessly and only changes the CRT indicators when exhibit progress changes', () => {
  const hall = environment(0)
  const update = hall.userData.updateExhibits
  assert.equal(typeof update, 'function')
  const screen = hall.getObjectByName('olddos-crt') as THREE.Mesh<
    THREE.PlaneGeometry,
    THREE.MeshBasicMaterial
  >
  assert.ok(screen)
  assert.equal(screen.material.map, null)
  const lights = hall.getObjectByName('exhibit-lights') as THREE.InstancedMesh
  assert.ok(lights instanceof THREE.InstancedMesh)
  assert.equal(lights.count, 0)
  update(1)
  assert.equal(lights.count, 1)
  const matrix = lights.instanceMatrix
  const version = matrix.version
  update(1)
  assert.equal(lights.instanceMatrix, matrix)
  assert.equal(matrix.version, version)
  update(8)
  assert.equal(lights.count, 8)
  update(9)
  assert.equal(lights.count, 8)
  update(-1)
  assert.equal(lights.count, 0)
  update(4)
  assert.equal(lights.count, 4)
  assert.equal(environment(1).userData.updateExhibits, undefined)
})
