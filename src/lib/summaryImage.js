import logoSrc from '../assets/brand/logo-kinh-lup.webp'

// Ảnh chia sẻ 1080 × 1920 (9:16) vẽ lại thẻ kết quả trang Tóm tắt (SummaryCard). U = 1% bề rộng, giống đơn vị cqi của thẻ.
const W = 1080
const H = 1920
const U = W / 100
const MAROON = 'rgb(109 8 8)'
const MAROON_SOFT = 'rgb(109 8 8 / 0.65)'
const BLUSH = 'rgb(238 234 215)'
const INK = 'rgb(176 32 32)'
const ANTON = 'Anton, Impact, sans-serif'
const BODY = '"Be Vietnam Pro", system-ui, sans-serif'
const MONO = '"JetBrains Mono", ui-monospace, monospace'
const SAMPLE = 'Bạn đã dành để phá Vụ án Phạm Thùy Chi ĐÃ PHÁ ÁN KÍNH LÚP ★ 0123456789% giờ phút'

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = reject
    image.src = src
  })
}

// Font trang web phải tải xong trước khi vẽ lên canvas, nếu không canvas dùng font dự phòng
async function loadFonts() {
  const fonts = [`400 100px ${ANTON}`, `600 50px ${BODY}`, `700 50px ${BODY}`, `700 30px ${MONO}`]
  await Promise.all(fonts.map((font) => document.fonts.load(font, SAMPLE).catch(() => null)))
}

function text(ctx, value, x, y, { font, color = MAROON, align = 'center', spacing = 0 }) {
  ctx.font = font
  ctx.fillStyle = color
  ctx.textAlign = align
  ctx.textBaseline = 'alphabetic'
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${spacing}px`
  ctx.fillText(value, x, y)
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px'
}

// Dòng có phần đậm: "để phá " (600) + "Vụ án …" (700), căn giữa cả dòng
function mixedLine(ctx, parts, y, size) {
  const widths = parts.map(([value, weight]) => {
    ctx.font = `${weight} ${size}px ${BODY}`
    return ctx.measureText(value).width
  })
  let x = (W - widths.reduce((sum, w) => sum + w, 0)) / 2
  parts.forEach(([value, weight], i) => {
    text(ctx, value, x, y, { font: `${weight} ${size}px ${BODY}`, align: 'left' })
    x += widths[i]
  })
}

// Mộc tròn: vẽ trên canvas riêng rồi đục lỗ nhỏ cho giống mực đóng dấu, sau đó dán xoay lên ảnh
function drawStamp(ctx, title, date, cx, cy, R) {
  const size = Math.ceil(R * 2.2)
  const stamp = document.createElement('canvas')
  stamp.width = size
  stamp.height = size
  const s = stamp.getContext('2d')
  const k = R / 100
  s.translate(size / 2, size / 2)
  s.strokeStyle = INK
  s.fillStyle = INK
  ;[
    [94, 5],
    [84, 2],
    [52, 2],
  ].forEach(([r, width]) => {
    s.lineWidth = width * k
    s.beginPath()
    s.arc(0, 0, r * k, 0, Math.PI * 2)
    s.stroke()
  })

  // Vòng chữ quanh mộc, bắt đầu bên trái và chạy qua đỉnh như bản SVG
  const ring = `KÍNH LÚP ★ VỤ ÁN ${title.toUpperCase()} ★`
  s.font = `700 ${15 * k}px ${BODY}`
  const chars = Array.from(ring)
  const widths = chars.map((c) => s.measureText(c).width)
  const radius = 61 * k
  const gap = (Math.PI * 2 * radius * 0.98 - widths.reduce((a, b) => a + b, 0)) / chars.length
  let angle = Math.PI
  s.textAlign = 'center'
  s.textBaseline = 'alphabetic'
  chars.forEach((c, i) => {
    const half = (widths[i] + gap) / 2 / radius
    angle += half
    s.save()
    s.rotate(angle)
    s.translate(radius, 0)
    s.rotate(Math.PI / 2)
    s.fillText(c, 0, 0)
    s.restore()
    angle += half
  })

  s.textBaseline = 'middle'
  s.font = `700 ${15 * k}px ${BODY}`
  if ('letterSpacing' in s) s.letterSpacing = `${3 * k}px`
  s.fillText('ĐÃ', 1.5 * k, -22 * k)
  if ('letterSpacing' in s) s.letterSpacing = `${1.2 * k}px`
  s.font = `400 ${30 * k}px ${ANTON}`
  s.fillText('PHÁ ÁN', 0, 7 * k)
  if ('letterSpacing' in s) s.letterSpacing = '0px'
  s.font = `700 ${9 * k}px ${MONO}`
  s.fillText(date, 0, 27 * k)

  // Mực loang: đục các chấm nhỏ ngẫu nhiên (cố định theo seed để ảnh giống nhau mỗi lần)
  s.setTransform(1, 0, 0, 1, 0, 0)
  s.globalCompositeOperation = 'destination-out'
  let seed = 7
  const random = () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  for (let i = 0; i < 900; i++) {
    s.globalAlpha = 0.35 + random() * 0.65
    s.beginPath()
    s.arc(random() * size, random() * size, (0.3 + random() * 1.4) * k, 0, Math.PI * 2)
    s.fill()
  }

  ctx.save()
  ctx.globalAlpha = 0.92
  ctx.globalCompositeOperation = 'multiply'
  ctx.translate(cx, cy)
  ctx.rotate((-14 * Math.PI) / 180)
  ctx.drawImage(stamp, -size / 2, -size / 2)
  ctx.restore()
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
  ctx.fill()
}

/**
 * Vẽ ảnh kết quả, trả về Blob PNG.
 * name: tên người chơi điền trên thẻ (trống thì là "Bạn")
 * ranking: { fasterThan, slowest, fastest } (chuỗi thời gian đã định dạng) hoặc null khi chưa so sánh được
 */
export async function renderSummaryImage({ name, title, timeText, date, ranking }) {
  await loadFonts()
  const logo = await loadImage(logoSrc)
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')

  ctx.fillStyle = BLUSH
  ctx.fillRect(0, 0, W, H)

  // Khung viền đôi
  ctx.strokeStyle = MAROON
  ctx.lineWidth = 0.6 * U
  ctx.strokeRect(3.8 * U, 3.8 * U, W - 7.6 * U, H - 7.6 * U)
  ctx.strokeStyle = 'rgb(109 8 8 / 0.7)'
  ctx.lineWidth = 0.25 * U
  ctx.strokeRect(4.95 * U, 4.95 * U, W - 9.9 * U, H - 9.9 * U)

  const logoHeight = 13 * U
  ctx.drawImage(logo, 8.5 * U, 9 * U, (logo.width / logo.height) * logoHeight, logoHeight)

  // Khối thời gian: căn giữa theo chiều dọc khi không có khối xếp hạng
  // Khối xếp hạng kết thúc trên mép mộc ở góc phải dưới (mộc không đè vào thời gian nhanh nhất)
  const top = ranking ? 38 * U : 70 * U
  mixedLine(
    ctx,
    [
      [name || 'Bạn', name ? 700 : 600],
      [' đã dành', 600],
    ],
    top,
    5.2 * U,
  )
  text(ctx, timeText, W / 2, top + 17 * U, { font: `400 ${13 * U}px ${ANTON}` })
  mixedLine(
    ctx,
    [
      ['để phá ', 600],
      [`Vụ án ${title}`, 700],
    ],
    top + 26.5 * U,
    5.2 * U,
  )

  if (ranking) {
    // Đường kẻ đứt
    ctx.strokeStyle = 'rgb(109 8 8 / 0.45)'
    ctx.lineWidth = 0.45 * U
    ctx.setLineDash([1.4 * U, 1 * U])
    ctx.beginPath()
    ctx.moveTo(20 * U, top + 36 * U)
    ctx.lineTo(80 * U, top + 36 * U)
    ctx.stroke()
    ctx.setLineDash([])

    const rankTop = top + 49 * U
    text(ctx, 'Nhanh hơn', W / 2, rankTop, { font: `600 ${5.2 * U}px ${BODY}` })
    text(ctx, `${ranking.fasterThan}%`, W / 2, rankTop + 22 * U, { font: `400 ${20 * U}px ${ANTON}` })
    text(ctx, 'số nhóm đã phá vụ án này', W / 2, rankTop + 29.5 * U, { font: `600 ${4.6 * U}px ${BODY}` })

    // Thanh vị trí
    const barX = 10.5 * U
    const barW = W - 21 * U
    const barY = rankTop + 37 * U
    const barH = 2.2 * U
    ctx.fillStyle = 'rgb(109 8 8 / 0.15)'
    roundRect(ctx, barX, barY, barW, barH, barH / 2)
    ctx.fillStyle = MAROON
    const fillW = Math.max(barW * (ranking.fasterThan / 100), barH)
    roundRect(ctx, barX, barY, fillW, barH, barH / 2)
    const markX = barX + barW * (ranking.fasterThan / 100)
    ctx.fillStyle = BLUSH
    ctx.beginPath()
    ctx.arc(markX, barY + barH / 2, 2.8 * U, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = MAROON
    ctx.beginPath()
    ctx.arc(markX, barY + barH / 2, 1.8 * U, 0, Math.PI * 2)
    ctx.fill()

    const endsY = barY + barH + 6 * U
    const label = { font: `700 ${2.7 * U}px ${MONO}`, color: MAROON_SOFT, spacing: 0.38 * U }
    text(ctx, 'CHẬM NHẤT', barX - 0.5 * U, endsY, { ...label, align: 'left' })
    text(ctx, 'NHANH NHẤT', barX + barW + 0.5 * U, endsY, { ...label, align: 'right' })
    const value = { font: `700 ${3.6 * U}px ${BODY}` }
    if (ranking.slowest) text(ctx, ranking.slowest, barX - 0.5 * U, endsY + 5 * U, { ...value, align: 'left' })
    if (ranking.fastest) text(ctx, ranking.fastest, barX + barW + 0.5 * U, endsY + 5 * U, { ...value, align: 'right' })
  }

  text(ctx, 'KÍNH LÚP · BOARD GAME PHÁ ÁN', W / 2, H - 8.5 * U, {
    font: `700 ${2.7 * U}px ${MONO}`,
    color: 'rgb(109 8 8 / 0.7)',
    spacing: 0.54 * U,
  })

  // Mộc đóng cuối cùng, góc phải dưới, đè lên chữ và viền (giống .case-stamp)
  drawStamp(ctx, title, date, W - 19.5 * U, H - 21 * U, 18 * U)

  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Không tạo được ảnh'))), 'image/png'),
  )
}
