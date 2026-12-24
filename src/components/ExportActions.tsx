import { Check, ChevronDown, Copy, Download } from "lucide-react"
import { useEffect, useState } from "react"
import { download, formatMeeting, formats, type Format } from "../lib/export"
import type { Meeting } from "../lib/meeting"

export function ExportActions({ meeting }: { meeting: Meeting }) {
  const [feedback, setFeedback] = useState("")
  useEffect(() => {
    if (!feedback) return
    const id = setTimeout(() => setFeedback(""), 2500)
    return () => clearTimeout(id)
  }, [feedback])

  async function copy(format: Format) {
    try {
      await navigator.clipboard.writeText(formatMeeting(meeting, format))
      setFeedback("Скопировано")
    } catch {
      setFeedback("Нет доступа к буферу обмена. Скачайте файл через «Экспорт».")
    }
  }

  function options(action: "copy" | "save") {
    return (
      <div id={action} popover="auto" className="popup options">
        {(Object.keys(formats) as Format[]).map(format => (
          <button key={format} onClick={event => {
            event.currentTarget.parentElement?.hidePopover()
            if (action === "copy") void copy(format)
            else download(formatMeeting(meeting, format), format)
          }}>
            {formats[format]} <small>.{format}</small>
          </button>
        ))}
      </div>
    )
  }

  const copied = feedback === "Скопировано"
  return (
    <div className="flex items-center gap-2 relative">
      <div className="action" data-copied={copied}>
        <button onClick={() => copy("txt")}>
          {copied ? <Check /> : <Copy />} {copied ? feedback : "Копировать"}
        </button>
        <button popoverTarget="copy" aria-label="Формат копирования"><ChevronDown /></button>
      </div>
      {options("copy")}
      <button className="action" popoverTarget="save"><Download /> Экспорт <ChevronDown /></button>
      {options("save")}
      <span role="status" className={copied || !feedback ? "sr-only" : "copy-error"}>{feedback}</span>
    </div>
  )
}
