import { BuyButton } from '../components/BuyButton'
import { CaseGrid } from '../components/CaseGrid'
import { hook, products } from '../data/home'
import { usePageMeta } from '../lib/usePageMeta'

export function HomePage() {
  usePageMeta({
    path: '/',
    description:
      'Kính Lúp – board game phá án Việt Nam. Đọc lời khai, soi bằng chứng, giải mã manh mối và cùng bạn bè hoặc tự mình tìm ra sự thật trong các vụ án được cung cấp.',
  })
  return (
    <>
      <title>Kính Lúp – Board game phá án Việt Nam</title>
      <h1 className="sr-only">Kính Lúp</h1>

      {/* Hook: ảnh tràn hết bề ngang ngay đầu trang, giữ đúng tỉ lệ gốc, không bị cắt */}
      <section aria-label="Giới thiệu">
        <figure className="full-bleed-image">
          <img
            srcSet={hook.srcSet}
            sizes="100vw"
            src={hook.src}
            width={hook.width}
            height={hook.height}
            alt={hook.alt}
            fetchPriority="high"
          />
        </figure>
        <div className="mt-6 flex justify-center px-3 sm:mt-8">
          <a href="#vu-an" className="pill-button pill-button--light">
            Khám phá các Vụ án
          </a>
        </div>
      </section>

      <section id="vu-an" className="scroll-mt-6 px-4 pb-6 pt-14 sm:px-8 sm:pt-16" aria-label="Vụ án">
        <div className="mx-auto max-w-6xl">
          <CaseGrid products={products} />
          <div className="mt-12 flex justify-center">
            <BuyButton />
          </div>
        </div>
      </section>

      {/* Để trống, điền sau: link quảng cáo, mua hàng, feedback */}
      <div className="min-h-24" />
    </>
  )
}
