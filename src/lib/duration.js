// "1 giờ 5 phút" · "42 phút" · "2 giờ" · "dưới 1 phút"
export function formatMinutes(totalMinutes) {
  const hours = Math.floor(totalMinutes / 60)
  const minutes = totalMinutes % 60
  if (hours === 0) return totalMinutes > 0 ? `${minutes} phút` : 'dưới 1 phút'
  return minutes > 0 ? `${hours} giờ ${minutes} phút` : `${hours} giờ`
}

export function formatDuration(ms) {
  return formatMinutes(Math.floor(ms / 60000))
}
