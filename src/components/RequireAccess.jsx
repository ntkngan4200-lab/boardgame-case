import { useEffect } from 'react'
import { Navigate, Outlet, useLocation, useParams } from 'react-router-dom'
import { getAccessPage } from '../data/access'
import { hasAccess } from '../lib/access'
import { autoPausePlay, markPlayHidden, recordVisit } from '../lib/progress'
import { PlayClock } from './PlayClock'

// Số trang vụ án đang mở; về 0 (sau một nhịp, để bỏ qua lần gắn lại của StrictMode) thì tự tạm dừng đồng hồ
let mountedPlays = 0

// Chặn các trang câu hỏi / trả lời sai / lời giải khi chưa nhập mã truy cập của sản phẩm
export function RequireAccess() {
  const { productId } = useParams()
  const location = useLocation()
  const access = getAccessPage(productId)
  const allowed = access ? hasAccess(productId) : false

  // Lưu trang đang chơi của mã truy cập để lần nhập mã sau mở lại đúng trang này
  useEffect(() => {
    if (allowed) recordVisit(access, location.pathname)
  }, [access, allowed, location.pathname])

  // Rời khỏi các trang vụ án thì tự tạm dừng; ẩn tab thì ghi lại lúc ẩn (đóng tab rồi mở lại sẽ tạm dừng tại đó)
  useEffect(() => {
    if (!allowed) return undefined
    mountedPlays += 1
    const onVisibility = () => markPlayHidden(productId, document.visibilityState === 'hidden')
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('pagehide', onVisibility)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('pagehide', onVisibility)
      mountedPlays -= 1
      setTimeout(() => {
        if (mountedPlays === 0) autoPausePlay(productId)
      })
    }
  }, [allowed, productId])

  // Sản phẩm chưa có Access Page thì để trang con tự xử lý (Sắp ra mắt)
  if (!access) return <Outlet />
  if (allowed) {
    return (
      <>
        {/* Trang Tóm tắt đã hiện thời gian chơi, không cần đồng hồ ở góc */}
        {location.pathname === access.summaryPath ? null : <PlayClock productId={productId} />}
        <Outlet />
      </>
    )
  }

  // Bấm link trong web tới trang chơi khi chưa nhập mã: sang trang Nhập mã, nhập đúng thì quay lại trang này.
  // Mở thẳng link / quét QR thì redirectBlockedDeepLink (main.jsx) đã đổi URL trước khi React vẽ.
  return <Navigate to={`/${productId}/truy-cap`} replace state={{ from: location.pathname }} />
}
