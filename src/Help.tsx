import { LogOut, Mouse, MousePointerClick, Move, RotateCw, Smartphone, ZoomIn } from 'lucide-react'
import { defaultKeys } from '../shared/skillKeys'
import { Volume } from './Creator'
import { Keys, More, panels } from './Window'

export default function Help({
  keys = defaultKeys,
  size,
  setSize,
  contrast,
  setContrast,
  calm,
  setCalm,
  quit,
}: {
  keys?: string
  size: number
  setSize: (n: number) => void
  contrast: boolean
  setContrast: (on: boolean) => void
  calm: boolean
  setCalm: (on: boolean) => void
  quit: () => void
}) {
  const sheet: [string, [React.ReactNode, string][]][] = [
    [
      '움직이기',
      [
        [<Keys of="W A S D" />, '달리기 · Shift를 누르는 동안 걷기'],
        [<MousePointerClick />, '바닥을 클릭해 이동'],
        [<Mouse />, '우클릭으로 멈추기'],
        [<Keys of="R" />, '중앙홀로 돌아가기'],
      ],
    ],
    [
      '싸우기',
      [
        [<Keys of="Space" />, '가까운 적 공격'],
        [<MousePointerClick />, '몬스터를 클릭해 공격'],
        [<Keys of={keys.split('').join(' ')} />, '기술 사용'],
        [<Keys of="Q" />, '물약 마시기'],
        [<Keys of="Esc" />, '공격 멈추기'],
      ],
    ],
    [
      '사람과 물건',
      [
        [<Keys of="E" />, '가까운 주민과 대화, 조사'],
        [<MousePointerClick />, '다른 사람 이름을 눌러 초대, 거래'],
        [<Keys of="Enter" />, '채팅하기'],
      ],
    ],
    [
      '화면 보기',
      [
        [<Move />, '왼쪽 드래그로 화면 이동'],
        [<RotateCw />, '오른쪽 드래그로 회전'],
        [<ZoomIn />, '휠로 확대, 축소'],
        [<Keys of="Home" />, '내 캐릭터로 돌아오기'],
        [<Smartphone />, '한 손가락 이동, 두 손가락 회전'],
      ],
    ],
  ]
  const toggle = (label: string, on: boolean, set: (on: boolean) => void) => (
    <label>
      {label}
      <input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} />
    </label>
  )
  return (
    <div className="helpSheet">
      <div className="keySheet">
        {sheet.map(([title, rows]) => (
          <section key={title}>
            <h3>{title}</h3>
            {rows.map(([mark, text]) => (
              <div key={text}>
                <span>{mark}</span>
                {text}
              </div>
            ))}
          </section>
        ))}
      </div>
      <section className="windowKeys">
        <h3>창 바로 열기</h3>
        <div>
          {Object.values(panels)
            .filter((p) => p.key)
            .map((p) => (
              <span key={p.title}>
                <kbd>{p.key}</kbd>
                {p.title}
              </span>
            ))}
        </div>
      </section>
      <section className="readingOptions">
        <label>
          글자 크기
          <select aria-label="창과 대화 글자 크기" value={size} onChange={(e) => setSize(+e.target.value)}>
            {[100, 120, 140, 160].map((n) => (
              <option value={n} key={n}>
                {n}%
              </option>
            ))}
          </select>
        </label>
        {toggle('고대비 표시', contrast, setContrast)}
        {toggle('전투 섬광 줄이기', calm, setCalm)}
        <label>
          소리
          <Volume />
        </label>
      </section>
      <More label="DOS 명령어와 운반 의뢰">
        <p>
          / 키로 명령창을 열고 DIR, MAP, TYPE, PARTY, COPY, HELP를 쓸 수 있습니다. 사슬 늪 북쪽의 디스켓을
          남쪽 검수대로 옮기면 보상을 받습니다.
        </p>
      </More>
      <footer>
        <a href="https://cafe.naver.com/olddos" target="_blank" rel="noreferrer" className="cafeLink">
          <img src="/olddos.png" alt="" />
          도스박물관 카페 방문
        </a>
        <button className="return" onClick={quit}>
          <LogOut />
          캐릭터 선택으로
        </button>
      </footer>
    </div>
  )
}
