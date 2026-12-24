import type { Meeting } from "./meeting"

export const formats = { txt: "Обычный текст", md: "Markdown", json: "JSON" }
export type Format = keyof typeof formats

export function formatMeeting(meeting: Meeting, format: Format) {
  if (format === "json") return JSON.stringify(meeting, null, 2)
  const md = format === "md"
  const heading = md ? "## " : ""
  const clean = (value: string) => md
    ? value.replace(/([\\`*_{}[\]()#+.!<>|-])/g, "\\$1")
    : value
  const lines = meeting.tasks.map(({ title, assignee, dueDate }) => {
    const owner = assignee ? clean(assignee) + " — " : ""
    const date = dueDate ? " (" + clean(dueDate) + ")" : ""
    return (md ? "- " : "• ") + owner + clean(title) + date
  })
  return [
    heading + "Резюме", clean(meeting.summary),
    heading + "Задачи", lines.join("\n") || "Задачи не обсуждались.",
  ].join("\n\n")
}

export function download(text: string, format: Format) {
  const mime = { txt: "text/plain", md: "text/markdown", json: "application/json" }
  const link = document.createElement("a")
  link.href = URL.createObjectURL(new Blob([text], { type: mime[format] + ";charset=utf-8" }))
  link.download = "meeting." + format
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}
