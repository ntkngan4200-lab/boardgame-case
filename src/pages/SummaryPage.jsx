import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { CaseBand } from '../components/CaseBand'
import { ShareSheet } from '../components/summary/ShareSheet'
import { formatDate, SummaryCard } from '../components/summary/SummaryCard'
import { getAccessPage } from '../data/access'
import { formatDuration } from '../lib/duration'
import { fetchPlayResult, getProgressPath } from '../lib/progress'
import { usePlayTiming } from '../lib/usePlayTiming'
import { ComingSoonPage } from './ComingSoonPage'

// So sánh thời gian của lượt chơi với các nhóm khác (máy chủ tính); status: 'loading' | 'done' | 'error'
function usePlayResult(productId, runId) {
  const [result, setResult] = useState({ runId: null, status: 'loading' })

  useEffect(() => {
    if (!runId) return undefined
    let active = true
    fetchPlayResult(productId).then(
      (data) => active && setResult({ runId, status: 'done', ...data }),
      () => active && setResult({ runId, status: 'error' }),
    )
    return () => {
      active = false
    }
  }, [productId, runId])

  return result.runId === runId ? result : { status: 'loading' }
}

// Tên người chơi điền trên thẻ, nhớ theo từng lượt chơi (startedAt) trong phiên trình duyệt
function usePlayerName(productId, runId) {
  const key = `kinh-lup:ten:${productId}:${runId}`
  const [state, setState] = useState({ key: null, name: '' })
  const stored = () => {
    try {
      return sessionStorage.getItem(key) ?? ''
    } catch {
      return ''
    }
  }
  const name = state.key === key ? state.name : stored()
  const setName = (value) => {
    setState({ key, name: value })
    try {
      sessionStorage.setItem(key, value)
    } catch {
      // không lưu được thì chỉ giữ trong trang
    }
  }
  return [name, setName]
}

// Trang Tóm tắt sau lời giải Giai đoạn 2: thời gian chơi + nhanh hơn bao nhiêu % số nhóm đã phá vụ án
export function SummaryPage() {
  const { productId } = useParams()
  const access = getAccessPage(productId)
  const timing = usePlayTiming(productId)
  const result = usePlayResult(productId, timing?.stoppedAt ? timing.startedAt : null)
  const [name, setName] = usePlayerName(productId, timing?.startedAt)

  if (!access) return <ComingSoonPage />

  return (
    <>
      <title>{`Tóm tắt · ${access.title} · Kính Lúp`}</title>
      <CaseBand stage="Tóm tắt" heading={`Vụ án ${access.title}`} />

      <section className="px-4 py-12 sm:px-8 sm:py-16">
        {timing?.stoppedAt ? (
          <>
            <SummaryCard
              title={access.title}
              elapsed={timing.elapsed}
              stoppedAt={timing.stoppedAt}
              result={result}
              name={name}
              onNameChange={setName}
            />

            <div className="mx-auto mt-8 flex max-w-2xl flex-wrap justify-center gap-4">
              <ShareSheet
                name={name.trim()}
                title={access.title}
                timeText={formatDuration(timing.elapsed)}
                date={formatDate(timing.stoppedAt)}
                fasterThan={result.status === 'done' ? (result.fasterThan ?? null) : null}
                slowest={result.slowest ? formatDuration(result.slowest * 1000) : null}
                fastest={result.fastest ? formatDuration(result.fastest * 1000) : null}
              />
              <Link to={access.finalPath} className="pill-button">
                Xem lại lời giải
              </Link>
              <Link to="/" className="pill-button">
                Về trang chủ
              </Link>
            </div>

            <div className="answer-sheet mx-auto mt-10 max-w-md px-6 py-6 text-left sm:px-8">
              <p className="font-display text-2xl tracking-wide text-maroon">Chia sẻ ngay!</p>
              <p className="mt-1 text-base leading-relaxed">
                15 thám tử đầu tiên khoe chiến tích với bạn bè và tag Kính Lúp trên bất kỳ nền tảng nào sẽ nhận được
                voucher 10% cho sản phẩm tiếp theo của Kính Lúp đấy.
              </p>
              <p className="mt-4 border-t border-maroon/20 pt-4 text-sm leading-relaxed text-maroon/80">
                Thời gian tính từ lúc nhập mã tới khi giải xong Giai đoạn 2, không tính các khoảng bấm Tạm dừng.
              </p>
            </div>
          </>
        ) : (
          <div className="answer-sheet mx-auto max-w-2xl px-5 py-10 text-center sm:px-12 sm:py-12">
            <p className="text-balance text-xl font-bold leading-snug sm:text-2xl">
              Bạn chưa phá xong vụ án. Hoàn thành Giai đoạn 2 để xem thời gian chơi của nhóm.
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-4">
              <Link to={getProgressPath(productId) ?? access.next} className="pill-button">
                Tiếp tục chơi
              </Link>
              <Link to="/" className="pill-button">
                Về trang chủ
              </Link>
            </div>
          </div>
        )}
      </section>
    </>
  )
}
