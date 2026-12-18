import { useEffect } from 'react'

export const SITE_URL = 'https://kinhlup.org'
const DEFAULT_DESCRIPTION = document.querySelector('meta[name="description"]')?.content ?? ''

// Đổi mô tả (hiện dưới tiêu đề khi tìm trên Google) và link chuẩn (canonical) theo trang đang xem.
// Sửa thẳng thẻ có sẵn trong index.html thay vì thêm thẻ mới, để mỗi trang chỉ có một mô tả.
export function usePageMeta({ description, path }) {
  useEffect(() => {
    const tags = [
      document.querySelector('meta[name="description"]'),
      document.querySelector('meta[property="og:description"]'),
      document.querySelector('meta[name="twitter:description"]'),
    ]
    const canonical = document.querySelector('link[rel="canonical"]')
    const ogUrl = document.querySelector('meta[property="og:url"]')
    const url = `${SITE_URL}${path}`
    tags.forEach((tag) => tag?.setAttribute('content', description))
    canonical?.setAttribute('href', url)
    ogUrl?.setAttribute('content', url)
    return () => {
      tags.forEach((tag) => tag?.setAttribute('content', DEFAULT_DESCRIPTION))
      canonical?.setAttribute('href', `${SITE_URL}/`)
      ogUrl?.setAttribute('content', `${SITE_URL}/`)
    }
  }, [description, path])
}
