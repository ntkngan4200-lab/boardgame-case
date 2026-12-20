import { buyUrl } from '../data/home'

// Nút "Mua ngay" dùng chung (Trang chủ, Access Page); chưa có link thì để nút trơn
export function BuyButton() {
  return buyUrl ? (
    // Mở cửa hàng TikTok ở tab mới để người chơi không rời trang đang xem
    <a href={buyUrl} target="_blank" rel="noopener noreferrer" className="buy-button">
      Mua ngay
    </a>
  ) : (
    <button type="button" className="buy-button">
      Mua ngay
    </button>
  )
}
