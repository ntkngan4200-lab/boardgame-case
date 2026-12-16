import { useEffect, useRef, useState } from 'react'
import { socialLinks } from '../../data/site'
import { renderSummaryImage } from '../../lib/summaryImage'

// Nền tảng chia sẻ: tài khoản Kính Lúp để tag lấy từ link mạng xã hội trong site.js.
// web: trang mở trên máy tính (không chia sẻ thẳng ảnh được) — Threads nhận sẵn chú thích qua link intent.
const PLATFORMS = [
  { id: 'tiktok', web: () => 'https://www.tiktok.com/upload' },
  { id: 'threads', web: (caption) => `https://www.threads.net/intent/post?text=${encodeURIComponent(caption)}` },
  { id: 'instagram', web: () => 'https://www.instagram.com/' },
].map((platform) => {
  const link = socialLinks.find((item) => item.id === platform.id)
  const handle = `@${link.href.replace(/\/$/, '').split('/').pop().replace(/^@/, '')}`
  return { ...platform, label: link.label, icon: link.icon, handle }
})

const FILE_NAME = 'kinh-lup-pha-an.png'

// Điện thoại có bảng chia sẻ của hệ thống (chọn được TikTok/Threads/Instagram đã cài) và nhận được tệp ảnh
function canShareFile(file) {
  return window.matchMedia('(pointer: coarse)').matches && Boolean(navigator.canShare?.({ files: [file] }))
}

function download(url) {
  const link = document.createElement('a')
  link.href = url
  link.download = FILE_NAME
  document.body.append(link)
  link.click()
  link.remove()
}

// Nút "Chia sẻ" + hộp thoại chọn nền tảng. Ảnh 9:16 được vẽ sẵn khi mở hộp thoại để lúc bấm nền tảng
// có thể gọi bảng chia sẻ ngay (Safari chỉ cho mở bảng chia sẻ ngay trong lúc bấm).
// fasterThan: % nhanh hơn (null khi chưa so sánh được); slowest/fastest: thời gian đã định dạng
export function ShareSheet({ name, title, timeText, date, fasterThan, slowest, fastest }) {
  const [open, setOpen] = useState(false)

  return (
    <>
      <button type="button" className="pill-button" onClick={() => setOpen(true)}>
        Chia sẻ
      </button>
      {open ? (
        <ShareDialog
          name={name}
          title={title}
          timeText={timeText}
          date={date}
          fasterThan={fasterThan}
          slowest={slowest}
          fastest={fastest}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  )
}

function ShareDialog({ name, title, timeText, date, fasterThan, slowest, fastest, onClose }) {
  const ranking = fasterThan == null ? null : { fasterThan, slowest, fastest }
  const dialogRef = useRef(null)
  const [image, setImage] = useState(null)
  const [failed, setFailed] = useState(false)
  const [status, setStatus] = useState('')

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog.open) dialog.showModal()
    return () => dialog.close()
  }, [])

  useEffect(() => {
    let active = true
    let url
    const ranked = fasterThan == null ? null : { fasterThan, slowest, fastest }
    renderSummaryImage({ name, title, timeText, date, ranking: ranked }).then(
      (blob) => {
        if (!active) return
        url = URL.createObjectURL(blob)
        setImage({ url, file: new File([blob], FILE_NAME, { type: 'image/png' }) })
      },
      (error) => {
        console.error('[Kính Lúp] Không tạo được ảnh chia sẻ', error)
        if (active) setFailed(true)
      },
    )
    return () => {
      active = false
      if (url) URL.revokeObjectURL(url)
    }
  }, [name, title, timeText, date, fasterThan, slowest, fastest])

  function share(platform) {
    if (!image) return
    const result = ranking ? `, nhanh hơn ${ranking.fasterThan}% số nhóm đã phá vụ án này` : ''
    const caption = `${name || 'Nhóm mình'} đã dành ${timeText} để phá Vụ án ${title}${result}! 🔍 ${platform.handle} #KinhLup #BoardgamePhaAn`
    navigator.clipboard?.writeText(caption).catch(() => {})

    if (canShareFile(image.file)) {
      navigator.share({ files: [image.file], title: `Vụ án ${title}`, text: caption }).catch((error) => {
        if (error.name !== 'AbortError') setStatus('Không mở được bảng chia sẻ. Bấm "Tải ảnh về máy" rồi đăng ảnh nhé.')
      })
      setStatus(
        `Chọn ${platform.label} trong bảng chia sẻ. Chú thích đã được sao chép: dán vào bài đăng và tag ${platform.handle} nhé.`,
      )
      return
    }

    download(image.url)
    window.open(platform.web(caption), '_blank', 'noopener')
    setStatus(
      `Đã tải ảnh về máy và sao chép chú thích. Đăng ảnh lên ${platform.label} và tag ${platform.handle} nhé.`,
    )
  }

  return (
    <dialog
      ref={dialogRef}
      className="share-dialog answer-sheet"
      aria-labelledby="chia-se-tieu-de"
      onCancel={onClose}
      onClick={(event) => event.target === dialogRef.current && onClose()}
    >
      <h2 id="chia-se-tieu-de" className="mb-1 font-display text-3xl tracking-wide text-maroon sm:text-4xl">
        Khoe chiến tích
      </h2>

      <div className="mt-5">
        {image ? (
          <img src={image.url} alt="Ảnh kết quả sẽ được chia sẻ" className="share-dialog__preview" />
        ) : (
          <div className="share-dialog__preview grid place-items-center px-3 text-xs font-semibold">
            {failed ? 'Không tạo được ảnh' : 'Đang tạo ảnh…'}
          </div>
        )}
      </div>

      <div className="mt-6 grid grid-cols-3 gap-3">
        {PLATFORMS.map((platform) => (
          <button
            key={platform.id}
            type="button"
            className="share-option"
            disabled={!image}
            onClick={() => share(platform)}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d={platform.icon.path} />
            </svg>
            {platform.label}
          </button>
        ))}
      </div>

      <p className="mt-4 min-h-10 text-balance text-sm font-semibold leading-relaxed" aria-live="polite">
        {status}
      </p>

      <div className="mt-3 flex flex-wrap justify-center gap-x-6 gap-y-2 text-sm font-bold">
        {image ? (
          <a href={image.url} download={FILE_NAME} className="inline-link">
            Tải ảnh về máy
          </a>
        ) : null}
        <button type="button" className="inline-link" onClick={onClose}>
          Đóng
        </button>
      </div>
    </dialog>
  )
}
