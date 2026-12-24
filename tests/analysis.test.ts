import { afterEach, describe, expect, it, vi } from "vitest"
import { POST } from "../src/app/api/analyze/route"
import { MAX_LENGTH } from "../src/lib/meeting"
import { parseAnalysis } from "../src/lib/server/analyze"
import { formatMeeting } from "../src/lib/export"

const transcript = "Выпуск в пятницу. Аня подготовит макет, Борис проверит форму."
const task = {
  title: "Подготовить макет", assignee: "Аня",
  dueDate: null, sourceQuote: "Аня подготовит макет",
}
const meeting = { summary: "Выпуск в пятницу.", tasks: [task] }

function post(text: string) {
  return POST(new Request("http://localhost/api/analyze", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ transcript: text }),
  }))
}

function mockModel(content: string, reason = "stop") {
  vi.stubEnv("DEEPSEEK_API_KEY", "test-only")
  const provider = vi.fn(async () => Response.json({
    choices: [{ finish_reason: reason, message: { content } }],
  }))
  vi.stubGlobal("fetch", provider)
  return provider
}

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe("analysis endpoint", () => {
  it.each(["", "  \n\t "])("rejects blank input before contacting DeepSeek", async text => {
    const provider = mockModel("")
    expect((await post(text)).status).toBe(400)
    expect(provider).not.toHaveBeenCalled()
  })

  it("rejects oversized input", async () => {
    expect((await post("я".repeat(MAX_LENGTH + 1))).status).toBe(413)
  })

  it("does not call an unconfigured provider", async () => {
    vi.stubEnv("DEEPSEEK_API_KEY", "")
    expect((await post(transcript)).status).toBe(503)
  })

  it("removes a release date missing from each task's own excerpt", async () => {
    const provider = mockModel(JSON.stringify({ ...meeting, tasks: [
      { ...task, dueDate: "в пятницу" },
      { title: "Проверить форму", sourceQuote: "Борис проверит форму", assignee: "Борис", dueDate: "в пятницу" },
    ] }))
    const result = await post(transcript)
    expect(result.status).toBe(200)
    expect(await result.json()).toMatchObject({
      summary: meeting.summary,
      tasks: [{ assignee: "Аня", dueDate: null }, { assignee: "Борис", dueDate: null }],
    })
    expect(provider).toHaveBeenCalledTimes(1)
  })

  it("keeps explicitly supported dates and handles whitespace", () => {
    const withDate = { ...task, dueDate: "к среде", sourceQuote: task.sourceQuote + " к среде" }
    const data = { ...meeting, tasks: [withDate] }
    expect(parseAnalysis(JSON.stringify(data), "Аня подготовит макет\nк среде")).toEqual(data)
  })

  it("discards invented evidence and unsupported metadata", () => {
    expect(parseAnalysis(JSON.stringify(meeting), "Подготовить макет.")).toMatchObject({
      tasks: [{ assignee: null, dueDate: null, sourceQuote: null }],
    })
  })

  it("distinguishes no tasks from unrelated input", async () => {
    mockModel(JSON.stringify({ summary: "Обсудили отчёт.", tasks: [] }))
    expect((await post("Обсудили отчёт.")).status).toBe(200)
    mockModel('{"status":"irrelevant_input"}')
    expect((await post("Напиши стихотворение")).status).toBe(422)
  })

  it.each([" ", "not JSON", '{"tasks":[]}'])("handles malformed output", async content => {
    mockModel(content)
    expect((await post(transcript)).status).toBe(502)
  })

  it("avoids silently accepting a truncated output", async () => {
    mockModel(JSON.stringify(meeting), "length")
    expect((await post(transcript)).status).toBe(502)
  })

  it("does not expose raw error details to the browser", async () => {
    mockModel("").mockRejectedValueOnce(new Error("private provider error"))
    const response = await post(transcript)
    expect(response.status).toBe(503)
    expect(await response.text()).not.toContain("private")
  })
})

describe("exports", () => {
  it("preserves evidence in JSON", () => {
    expect(JSON.parse(formatMeeting(meeting, "json"))).toEqual(meeting)
  })
  it("keeps plain text concise", () => {
    const result = formatMeeting(meeting, "txt")
    expect(result).toContain("Аня — Подготовить макет")
    expect(result).not.toContain(task.sourceQuote)
  })
  it("formats empty task lists in Markdown", () => {
    expect(formatMeeting({ ...meeting, tasks: [] }, "md")).toContain("## Задачи\n\nЗадачи не обсуждались.")
  })
})

describe("production request limit", () => {
  it("reports when a request can be retried without calling the provider again", async () => {
    vi.stubEnv("NODE_ENV", "production")
    vi.useFakeTimers()
    try {
      const provider = mockModel(JSON.stringify(meeting))
      for (let i = 0; i < 5; i++) expect((await post(transcript)).status).toBe(200)
      vi.advanceTimersByTime(15_000)
      const blocked = await post(transcript)
      expect(blocked.status).toBe(429)
      expect(blocked.headers.get("Retry-After")).toBe("45")
      expect(provider).toHaveBeenCalledTimes(5)
      vi.advanceTimersByTime(45_000)
      expect((await post(transcript)).status).toBe(200)
    } finally {
      vi.useRealTimers()
    }
  })
})
