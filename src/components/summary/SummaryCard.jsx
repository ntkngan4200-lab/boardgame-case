import { useId } from 'react'
import logo from '../../assets/brand/logo-kinh-lup.webp'
import { formatDuration, formatMinutes } from '../../lib/duration'
import { easeInOutSine, easeOutCubic, usePrefersReducedMotion, useTimeline } from '../../lib/useTimeline'

// Thời lượng các hiệu ứng (ms): số phút nhảy tới thời gian chơi → mộc đóng xuống → thanh vị trí quét qua lại rồi dừng
const TIME_MS = 1800
const RANK_MS = 3000

// "03/12/2026"
export function formatDate(ms) {
  const date = new Date(ms)
  const pad = (n) => String(n).padStart(2, '0')
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`
}

// Thanh vị trí "đo" qua lại, biên độ hẹp dần rồi dừng ở vị trí của nhóm (0–100)
function sweepAt(progress, target) {
  const stops = [0, 100, 6, 90, 22, 78, target]
  const segments = stops.length - 1
  const x = progress * segments
  const index = Math.min(Math.floor(x), segments - 1)
  const t = easeInOutSine(x - index)
  return stops[index] + (stops[index + 1] - stops[index]) * t
}

// Thẻ kết quả tỷ lệ 9:16 (cũng là bố cục của ảnh chia sẻ, xem lib/summaryImage.js).
// Mọi kích thước tính theo bề rộng thẻ (cqi) nên thẻ co giãn đều trên mọi màn hình.
export function SummaryCard({ title, elapsed, stoppedAt, result, name, onNameChange }) {
  const totalMinutes = Math.floor(elapsed / 60000)
  const timeProgress = useTimeline(TIME_MS, true)
  const timeDone = timeProgress === 1
  const ranked = result.status === 'done' && result.fasterThan != null
  const rankProgress = useTimeline(RANK_MS, timeDone && ranked)

  const shownMinutes = Math.round(easeOutCubic(timeProgress) * totalMinutes)
  const timeText = totalMinutes > 0 && shownMinutes === 0 ? '0 phút' : formatMinutes(shownMinutes)

  return (
    <article className="wrap-card" aria-label={`Kết quả phá Vụ án ${title}`}>
      <div className="wrap-card__inner">
        <span className="wrap-card__frame" aria-hidden="true" />
        <img src={logo} alt="Kính Lúp" width="289" height="200" className="wrap-card__logo" />
        <CaseStamp title={title} date={formatDate(stoppedAt)} landed={timeDone} />

        <div className="wrap-card__body">
          <p className="wrap-card__lead">
            <NameSlot value={name} onChange={onNameChange} /> <span className="whitespace-nowrap">đã dành</span>
          </p>
          <p className="wrap-card__time">
            <span className="relative inline-block" aria-hidden="true">
              {timeText}
              <Burst fire={timeDone && totalMinutes > 0} />
            </span>
            <span className="sr-only">{formatDuration(elapsed)}</span>
          </p>
          <p className="wrap-card__lead">
            để phá <strong className="font-bold">Vụ án {title}</strong>
          </p>

          <span className="wrap-card__rule" aria-hidden="true" />
          <Ranking result={result} progress={rankProgress} />
        </div>

        <p className="wrap-card__foot">Kính Lúp · Board game phá án</p>
      </div>
    </article>
  )
}

export const NAME_MAX = 20

// Ô điền tên ngay tại chỗ chữ "Bạn": để trống thì hiện [ _ ], rê chuột hoặc chạm vào sẽ hiện hướng dẫn.
// Ô tự giãn theo chữ nhờ một bản sao ẩn nằm chồng cùng ô lưới.
function NameSlot({ value, onChange }) {
  const tipId = useId()
  return (
    <span className="name-slot">
      <span className="name-slot__box">
        <span className="name-slot__mirror" aria-hidden="true">
          {value || '\u00a0'}
        </span>
        <input
          className="name-slot__input"
          size={1}
          value={value}
          maxLength={NAME_MAX}
          autoComplete="off"
          spellCheck={false}
          aria-label="Tên của bạn hoặc nhóm"
          aria-describedby={tipId}
          onChange={(event) => onChange(event.target.value.replace(/\s+/g, ' ').replace(/^ /, ''))}
          onBlur={(event) => onChange(event.target.value.trim())}
        />
      </span>
      <span id={tipId} role="tooltip" className="name-slot__tip">
        Điền tên tối đa {NAME_MAX} ký tự.
        <br />
        Mặc định sẽ là “Bạn”
      </span>
    </span>
  )
}

function Ranking({ result, progress }) {
  if (result.status !== 'done' || result.fasterThan == null) {
    const message = {
      loading: 'Đang so sánh với các nhóm khác…',
      error: 'Chưa kết nối được máy chủ để so sánh với các nhóm khác. Bạn thử tải lại trang sau ít phút nhé.',
    }[result.status]
    return (
      <p className="wrap-card__note" aria-live="polite">
        {message ??
          'Chưa đủ số nhóm phá xong vụ án này để so sánh. Quay lại trang này sau để xem nhóm bạn đứng ở đâu nhé.'}
      </p>
    )
  }

  const target = result.fasterThan
  const shown = Math.round(easeOutCubic(progress) * target)
  const position = sweepAt(progress, target)
  const done = progress === 1

  return (
    <div aria-live="polite">
      <p className="wrap-card__lead">Nhanh hơn</p>
      <p className="wrap-card__pct">
        <span className="relative inline-block" aria-hidden="true">
          {shown}%
          <Burst fire={done} />
        </span>
        <span className="sr-only">{target}%</span>
      </p>
      <p className="wrap-card__sub">số nhóm đã phá vụ án này</p>

      {/* Thanh vị trí của nhóm: trái là chậm nhất, phải là nhanh nhất */}
      <div className="wrap-rank" aria-hidden="true">
        <span className="wrap-rank__fill" style={{ width: `${position}%` }} />
        <span className="wrap-rank__mark" style={{ left: `${position}%` }}>
          <Burst fire={done} small />
        </span>
      </div>
      <div className="wrap-rank__ends">
        <RankEnd label="Chậm nhất" seconds={result.slowest} />
        <RankEnd label="Nhanh nhất" seconds={result.fastest} align="right" />
      </div>
    </div>
  )
}

function RankEnd({ label, seconds, align = 'left' }) {
  return (
    <p className={align === 'right' ? 'text-right' : 'text-left'}>
      <span className="wrap-rank__label">{label}</span>
      {seconds ? <span className="wrap-rank__time">{formatDuration(seconds * 1000)}</span> : null}
    </p>
  )
}

// Mộc tròn "Đã phá án" đóng xuống góc phải thẻ khi số phút dừng. Mực loang lổ nhờ bộ lọc nhiễu.
function CaseStamp({ title, date, landed }) {
  const id = useId().replace(/:/g, '')
  const ring = `${id}-ring`
  const ink = `${id}-ink`
  return (
    <svg viewBox="-100 -100 200 200" className={`case-stamp${landed ? ' is-in' : ''}`} role="img" aria-label="Mộc: Đã phá án">
      <defs>
        {/* Vòng chữ: bắt đầu bên trái, chạy qua đỉnh theo chiều kim đồng hồ */}
        <path id={ring} d="M -61 0 A 61 61 0 1 1 61 0 A 61 61 0 1 1 -61 0" />
        <filter id={ink} x="-10%" y="-10%" width="120%" height="120%">
          <feTurbulence type="fractalNoise" baseFrequency="0.75" numOctaves="2" seed="7" result="noise" />
          <feColorMatrix in="noise" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  -4 0 0 0 3.15" result="holes" />
          <feComposite in="SourceGraphic" in2="holes" operator="in" result="worn" />
          <feDisplacementMap in="worn" in2="noise" scale="2.5" />
        </filter>
      </defs>
      <g filter={`url(#${ink})`} className="case-stamp__ink">
        <circle r="94" fill="none" strokeWidth="5" />
        <circle r="84" fill="none" strokeWidth="2" />
        <circle r="52" fill="none" strokeWidth="2" />
        <text className="case-stamp__ring" textLength="376" lengthAdjust="spacing">
          <textPath href={`#${ring}`}>KÍNH LÚP ★ VỤ ÁN {title.toUpperCase()} ★</textPath>
        </text>
        <text y="-22" className="case-stamp__small">
          ĐÃ
        </text>
        <text y="7" className="case-stamp__big">
          PHÁ ÁN
        </text>
        <text y="27" className="case-stamp__date">
          {date}
        </text>
      </g>
    </svg>
  )
}

// Pháo hoa nhỏ: hai đợt hạt tung ra từ tâm rồi rơi nhẹ, mờ dần
const BURST_COLORS = ['rgb(109 8 8)', 'rgb(196 40 40)', 'rgb(214 160 52)', 'rgb(224 122 46)']
const PARTICLES = Array.from({ length: 26 }, (_, i) => {
  const wave = i < 16 ? 0 : 1
  const count = wave === 0 ? 16 : 10
  const index = wave === 0 ? i : i - 16
  const angle = (index / count) * Math.PI * 2 + (wave ? 0.3 : 0) + ((i * 37) % 7) * 0.03
  const distance = wave === 0 ? 15 + ((i * 7) % 5) * 1.6 : 8 + ((i * 3) % 4) * 1.3
  return {
    dx: Math.cos(angle) * distance,
    dy: Math.sin(angle) * distance,
    rotate: (angle * 180) / Math.PI + 90,
    color: BURST_COLORS[i % BURST_COLORS.length],
    streak: i % 2 === 0,
    delay: wave * 170 + (i % 3) * 30,
  }
})

function Burst({ fire, small = false }) {
  const reduced = usePrefersReducedMotion()
  if (!fire || reduced) return null
  const scale = small ? 0.5 : 1
  return (
    <span className="burst" aria-hidden="true">
      {PARTICLES.map((p, i) => (
        <i
          key={i}
          className={p.streak ? 'burst__streak' : 'burst__dot'}
          style={{
            '--dx': `${p.dx * scale}cqi`,
            '--dy': `${p.dy * scale}cqi`,
            '--rot': `${p.rotate}deg`,
            '--c': p.color,
            animationDelay: `${p.delay}ms`,
          }}
        />
      ))}
    </span>
  )
}
