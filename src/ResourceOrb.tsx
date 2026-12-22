import { memo, useId } from 'react'
import './resourceOrb.css'

type OrbProps = { kind: 'hp' | 'mp'; value: number; max: number }

// Four brass retaining clips and four recessed screws hold the glass in its mounting.
const Bezel = memo(function Bezel() {
  const id = useId()
  const brass = 'url(#' + id + ')'
  return (
    <svg className="wodmOrb-bezel" viewBox="0 0 120 120" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={id} x1="0" x2="0.8" y1="0" y2="1">
          <stop stopColor="#71401d" />
          <stop offset=".23" stopColor="#edcc8e" />
          <stop offset=".39" stopColor="#fff0b9" />
          <stop offset=".52" stopColor="#b58649" />
          <stop offset=".8" stopColor="#644021" />
          <stop offset="1" stopColor="#dbb26a" />
        </linearGradient>
      </defs>
      <g fill="#fff" opacity=".8">
        <path d="M19 46Q25 24 49 18Q28 26 19 46" />
        <path d="M79 99Q90 95 98 81Q90 91 79 99" opacity=".57" />
        <path d="M34 35Q39 25 50 25Q43 28 34 35" opacity=".7" />
        <circle cx="31" cy="36" r="1.35" />
        <circle cx="45" cy="23" r=".68" />
      </g>
      <g fill="none">
        <circle cx="60" cy="60" r="58" stroke="#100f0e" strokeWidth="1.6" />
        <circle cx="60" cy="60" r="56.6" stroke={brass} strokeWidth="1.2" />
        <circle
          cx="60"
          cy="60"
          r="54"
          stroke="#eccc92"
          strokeDasharray=".9 3.34"
          strokeWidth="2.4"
          opacity=".67"
        />
        <circle cx="60" cy="60" r="50.4" stroke="#100e0b" strokeWidth="4.6" />
        <circle cx="60" cy="60" r="51" stroke={brass} strokeWidth="1.9" />
        <circle cx="60" cy="60" r="49.6" stroke="#ffdd9b" strokeWidth=".55" />
      </g>
      {[0, 90, 180, 270].map((angle) => (
        <g key={angle} transform={'rotate(' + angle + ' 60 60)'}>
          <path
            fill={brass}
            stroke="#24160d"
            strokeWidth="1.2"
            d="M38 10L51 4H55L58 .8H62L65 4H69L82 10L68 8L60 14L52 8Z"
          />
          <path fill="#30241a" d="M45 8L52 5H55L60 2L65 5H68L75 8L66 6L60 12L54 6Z" />
          <path fill={brass} d="M56 6L60 2L64 6L60 11Z" />
          <path fill="currentColor" d="M58 6L60 3.5L62 6L60 8.6Z" />
          <g transform="rotate(45 60 60)">
            <path fill="#171613" stroke={brass} strokeWidth=".84" d="M52 5.9L58 2H62L68 5.9L62 9.7H58Z" />
            <circle cx="60" cy="5.9" r="2.6" fill={brass} />
            <path d="M58.2 6.6L61.8 5.2" stroke="#29180d" strokeWidth="1.25" />
          </g>
        </g>
      ))}
    </svg>
  )
})

export default memo(function ResourceOrb({ kind, value, max }: OrbProps) {
  const limit = Number.isFinite(max) ? Math.max(0, Math.round(max)) : 0
  const current = Number.isFinite(value) ? Math.min(limit, Math.max(0, Math.round(value))) : 0
  const label = kind.toUpperCase()
  return (
    <div
      className={'wodmOrb wodmOrb-' + kind}
      role="meter"
      aria-label={(kind === 'hp' ? '생명력 ' : '마나 ') + label}
      aria-valuemin={0}
      aria-valuemax={limit}
      aria-valuenow={current}
      aria-valuetext={current + ' / ' + limit}
    >
      <div className="wodmOrb-glass" aria-hidden="true">
        <div className="wodmOrb-fill" style={{ height: (limit ? (100 * current) / limit : 0) + '%' }} />
      </div>
      <Bezel />
      <div className="wodmOrb-reading" aria-hidden="true">
        <span className="wodmOrb-label">{label}</span>
        <span className="wodmOrb-value">
          {current}
          <span className="wodmOrb-limit">/{limit}</span>
        </span>
      </div>
    </div>
  )
})
