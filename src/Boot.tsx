import { useState } from 'react'
import { Check, Disc3, Save, Square } from 'lucide-react'
import { capacity, memory, tools } from '../shared/boot'
import type { View, Cmd } from '../shared/protocol'
import './expedition.css'

const empty = { slot: 0, presets: [0, 0, 0] }

export default function Boot({ view, send }: { view: View; send: (c: Cmd) => void; close: () => void }) {
  const m = view.me,
    loaded = m.boot ?? empty
  const [slot, pick] = useState(loaded.slot)
  const [drafts, set] = useState(loaded.presets)
  const mask = drafts[slot]
  const available = capacity - memory(mask)
  const denied =
    m.level < 10
      ? '레벨 10부터 적용할 수 있습니다.'
      : m.zone !== 0
        ? '중앙홀에서 구성을 저장할 수 있습니다.'
        : ''
  const current = slot === loaded.slot && mask === loaded.presets[slot]
  function toggle(i: number) {
    set((all) => all.map((bits, n) => (n === slot ? bits ^ (1 << i) : bits)))
  }
  return (
    <div className="bootKit">
      <h2>부팅 디스켓</h2>
      <div className="qTabs">
        {loaded.presets.map((_, i) => (
          <button key={i} aria-pressed={i === slot} onClick={() => pick(i)}>
            <Disc3 />
            구성 {i + 1}
            {i === loaded.slot && <small>사용 중</small>}
          </button>
        ))}
      </div>
      <div className="bootDisplay">
        <div>
          <code>C:\&gt; MEM</code>
          <strong>여유 {available} KB</strong>
        </div>
        <div className="bootMemory">
          <i style={{ width: '40%' }} />
          {tools.map((tool, i) =>
            mask & (1 << i) ? (
              <i key={tool.name} title={tool.name} style={{ width: tool.size / 6.4 + '%' }} />
            ) : null,
          )}
        </div>
        <div>
          <small>기본 256 KB</small>
          <small>
            도구 {capacity - available} / {capacity} KB
          </small>
          <small>총 640 KB</small>
        </div>
      </div>
      <p>상주 도구를 선택하세요. 선택한 도구를 다시 누르면 메모리가 비워집니다.</p>
      {tools.map((tool, i) => {
        const enabled = !!(mask & (1 << i))
        return (
          <button
            key={tool.name}
            className="bootTool"
            aria-pressed={enabled}
            disabled={!enabled && available < tool.size}
            onClick={() => toggle(i)}
          >
            {enabled ? <Check /> : <Square />}
            <code>{tool.name}</code>
            <span>{tool.label}</span>
            <small>{tool.size} KB</small>
          </button>
        )
      })}
      <p role="status">
        {denied || (current ? '현재 적용 중인 구성입니다.' : '표시된 구성 하나를 저장하고 바로 적용합니다.')}
      </p>
      <button
        className="gold"
        disabled={!!denied || current}
        onClick={() => send({ type: 'boot', slot, mask })}
      >
        <Save />
        구성 {slot + 1} 저장 및 적용
      </button>
    </div>
  )
}
