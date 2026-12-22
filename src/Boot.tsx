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
    m.level < 10 ? '레벨 10부터 적용할 수 있습니다.' : m.zone !== 0 ? '중앙홀에서 저장할 수 있습니다.' : ''
  const current = slot === loaded.slot && mask === loaded.presets[slot]
  function toggle(i: number) {
    set((all) => all.map((bits, n) => (n === slot ? bits ^ (1 << i) : bits)))
  }
  return (
    <div className="bootKit">
      <div className="qTabs">
        {loaded.presets.map((_, i) => (
          <button key={i} aria-pressed={i === slot} onClick={() => pick(i)}>
            <Disc3 />
            조합 {i + 1}
            {i === loaded.slot && <small>사용 중</small>}
          </button>
        ))}
      </div>
      <div className="bootDisplay">
        <div>
          <strong>디스켓 용량</strong>
          <strong>{available} KB 남음</strong>
        </div>
        <div className="bootMemory">
          {tools.map((tool, i) =>
            mask & (1 << i) ? (
              <i key={tool.name} title={tool.name} style={{ width: (100 * tool.size) / capacity + '%' }} />
            ) : null,
          )}
        </div>
      </div>
      <p>원하는 능력을 눌러 담으세요. 다시 누르면 빠집니다. 용량 안에서 여러 개를 담을 수 있습니다.</p>
      <div className="bootTools">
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
              <span>{tool.label}</span>
              <small>
                {tool.name} · {tool.size} KB
              </small>
            </button>
          )
        })}
      </div>
      <div className="bootSave">
        <p role="status">
          {denied || (current ? '지금 쓰고 있는 조합입니다.' : '저장하면 바로 적용됩니다.')}
        </p>
        <button
          className="gold"
          disabled={!!denied || current}
          onClick={() => send({ type: 'boot', slot, mask })}
        >
          <Save />
          조합 {slot + 1} 사용하기
        </button>
      </div>
    </div>
  )
}
