import { Quote } from "lucide-react"
import { useId, useRef } from "react"

export function QuotePopover({ text }: { text: string }) {
  const id = useId()
  const anchor = "--quote-" + id.replace(/[^a-zA-Z0-9_-]/g, "")
  const popup = useRef<HTMLDivElement>(null)
  const pinned = useRef(false)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  function preview() {
    clearTimeout(timer.current)
    if (!popup.current?.matches(":popover-open")) popup.current?.showPopover()
  }

  function closePreview() {
    timer.current = setTimeout(() => {
      if (!pinned.current) popup.current?.hidePopover()
    }, 180)
  }

  return (
    <div onPointerEnter={e => { if (e.pointerType === "mouse") preview() }}
      onPointerLeave={closePreview} onBlur={closePreview}>
      <button className="action quote" style={{ anchorName: anchor }} aria-label="Показать цитату" popoverTarget={id}
        onFocus={e => { if (e.currentTarget.matches(":focus-visible")) preview() }}
        onClick={event => {
          if (!pinned.current) {
            event.preventDefault()
            pinned.current = true
            preview()
          }
        }}>
        <Quote />
      </button>
      <div id={id} style={{ positionAnchor: anchor }} ref={popup} popover="auto" className="popup citation"
        onToggle={e => { if (e.newState === "closed") pinned.current = false }}>
        <strong>Фрагмент встречи</strong>
        <blockquote>«{text}»</blockquote>
      </div>
    </div>
  )
}
