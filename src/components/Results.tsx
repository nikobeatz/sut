import { AlignLeft, CalendarDays, ListChecks, UserRound } from "lucide-react"
import type { Meeting } from "../lib/meeting"
import { QuotePopover } from "./QuotePopover"

export function Results({ meeting }: { meeting?: Meeting }) {
  return (
    <>
      <h3><AlignLeft />Резюме</h3>
      {meeting ? <p className="leading-relaxed whitespace-pre-line">{meeting.summary}</p> :
        <div className="space-y-2" aria-hidden="true">
          <div className="shimmer" /><div className="shimmer w-4/5" /><div className="shimmer w-1/2" />
        </div>}
      <hr />
      <h3><ListChecks />Задачи {meeting && <span className="count">{meeting.tasks.length}</span>}</h3>
      {meeting?.tasks.length === 0 && <p>Задачи на встрече не обсуждались.</p>}
      <ul>
        {meeting ? meeting.tasks.map(({ title, assignee, dueDate, sourceQuote }, index) => (
          <li key={index} className="task">
            <span className={assignee ? "avatar" : "avatar unassigned"} aria-hidden="true">
              {assignee ? Array.from(assignee)[0].toUpperCase() : <UserRound />}
            </span>
            <div className="flex-1 min-w-0">
              <strong>{title}</strong>
              <div className="meta">
                <span>{assignee ?? "Ответственный не указан"}</span>
                {dueDate && <span><CalendarDays />{dueDate}</span>}
              </div>
            </div>
            {sourceQuote && <QuotePopover text={sourceQuote} />}
          </li>
        )) : [85, 65, 75].map(width => (
          <li key={width} className="task" aria-hidden="true">
            <span className="avatar shimmer" />
            <div className="flex-1 space-y-2">
              <div className="shimmer" style={{ width: width + "%" }} />
              <div className="shimmer w-1/4" />
            </div>
          </li>
        ))}
      </ul>
    </>
  )
}
