import test from 'node:test'
import assert from 'node:assert/strict'
import { World } from '../server/world'
import { SnapshotStream, readFrame } from '../shared/stream'

function group() {
  const w = new World()
  w.tick(100000)
  w.join('a', '별하나', 0, 1)
  w.join('b', '별둘', 0, 1)
  w.join('c', '별셋', 0, 1)
  w.act('c', { type: 'travel', zone: 1 })
  return w
}

test('world chat keeps global history but only emits a live bubble to the speaker and nearby listeners', () => {
  const w = group()
  const text = '<img alt="무지개"> › 다음 !'
  w.act('a', { type: 'chat', text: ' ' + text + ' ' })
  const bubble = w.view('a').speech?.[0]
  assert(bubble)
  assert.equal(bubble.id, 'a')
  assert.equal(bubble.text, text)
  assert.equal(w.view('a').speech?.length, 1)
  assert.deepEqual(w.view('b').speech, [bubble])
  assert.deepEqual(w.view('c').speech, [])
  assert.equal(w.view('c').messages.at(-1), '별하나 › ' + text)
  assert(!JSON.stringify(w.save()).includes('무지개'))
  w.tick(bubble.until - 1)
  assert.deepEqual(w.view('a').speech, [bubble])
  w.tick(bubble.until)
  assert.deepEqual(w.view('a').speech, [])
})

test('identical consecutive messages replace and refresh their bubble in the ordered v2 stream', () => {
  const w = group()
  const stream = new SnapshotStream()
  const next = () => stream.encode(w.view('b'))
  let v = readFrame(undefined, next())
  const say = () => w.act('a', { type: 'chat', text: '같은 말' })
  say()
  v = readFrame(v, next())
  const first = v.speech?.[0]
  assert(first)
  w.tick(100500)
  say()
  v = readFrame(v, next())
  assert.deepEqual(v.speech, [first], 'rate-limited input should not refresh speech')
  w.tick(100750)
  say()
  v = readFrame(v, next())
  const repeat = v.speech?.[0]
  assert(repeat && repeat.seq > first.seq && repeat.until > first.until)
  assert.equal(repeat.text, first.text)
  w.act('b', { type: 'chat', text: '동시에' })
  v = readFrame(v, next())
  assert.equal(v.speech?.length, 2)
  w.tick(first.until)
  v = readFrame(v, next())
  assert.equal(v.speech?.length, 2)
  w.tick(repeat.until)
  v = readFrame(v, next())
  assert.deepEqual(v.speech, [])
})

test('joining, returning from travel or replacing a socket never replays earlier speech, even within one tick', () => {
  const w = group()
  w.act('a', { type: 'chat', text: '이전 대화' })
  w.join('d', '별넷', 0, 1)
  w.act('c', { type: 'travel', zone: 0 })
  w.resetSpeech('b')
  for (const id of ['b', 'c', 'd']) assert.deepEqual(w.view(id).speech, [])
  w.act('d', { type: 'chat', text: '새 대화' })
  for (const id of ['b', 'c', 'd'])
    assert.deepEqual(
      w.view(id).speech?.map((s) => s.text),
      ['새 대화'],
    )
  w.leave('d')
  assert.deepEqual(w.view('b').speech, [])
  w.act('a', { type: 'travel', zone: 1 })
  w.act('b', { type: 'travel', zone: 1 })
  assert.deepEqual(w.view('b').speech, [])
  w.tick(101000)
  w.act('a', { type: 'chat', text: '정원에서' })
  w.leave('b')
  w.join('b', '별둘', 0, 1)
  assert.deepEqual(w.view('b').speech, [])
  const renewed = new World(w.save())
  renewed.join('a', '별하나', 0, 1)
  assert.deepEqual(renewed.view('a').speech, [])
})
