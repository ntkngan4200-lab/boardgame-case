// Chữ nằm giữa ==…== được tô nổi như bút dạ quang (vd. "chứng minh ==trực tiếp==") để người chơi dễ thấy.
export function Highlighted({ text }) {
  return text.split('==').map((part, index) =>
    index % 2 ? (
      <mark key={index} className="text-highlight">
        {part}
      </mark>
    ) : (
      part
    ),
  )
}
