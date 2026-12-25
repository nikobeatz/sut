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

  it("does not turn a separate release announcement into a task deadline", () => {
    const text = "Выпуск в пятницу. Аня подготовит макет."
    const data = { ...meeting, tasks: [{ ...task, dueDate: "в пятницу", sourceQuote: text }] }
    expect(parseAnalysis(JSON.stringify(data), text)).toMatchObject({
      summary: meeting.summary,
      tasks: [{ assignee: "Аня", dueDate: null }],
    })
  })

  it("keeps a deadline confirmed in the next speaker's reply", () => {
    const text = "Анна: А я подготовлю презентацию.\nОлег: Хорошо. Презентация нужна к среде."
    const data = {
      summary: "Обсудили подготовку презентации.",
      tasks: [{
        title: "Подготовить презентацию", assignee: "Анна", dueDate: "к среде",
        sourceQuote: text.replace("\n", " "),
      }],
    }
    expect(parseAnalysis(JSON.stringify(data), text)).toEqual(data)
  })

  it("rejects partial matches in names and dates", () => {
    const text = "Иванова подготовит макет до 15 мая."
    const data = {
      summary: "Обсудили макет.",
      tasks: [{ ...task, assignee: "Иван", dueDate: "до 1", sourceQuote: text }],
    }
    expect(parseAnalysis(JSON.stringify(data), text)).toMatchObject({
      tasks: [{ assignee: null, dueDate: null, sourceQuote: text }],
    })
  })

  it("treats punctuation in quotes as literal text", () => {
    const text = "Аня: Подготовлю макет (v2.0) [web] + PDF."
    const data = { summary: "Обсудили макет.", tasks: [{ ...task, sourceQuote: text }] }
    expect(parseAnalysis(JSON.stringify(data), text)).toEqual(data)
  })

  it("restores a unique correction from the same speaker without borrowing an earlier date", () => {
    const correction = "Иванова: Решим позже. По макету поправка — сдам к 12 апреля."
    const text = "Иванова: Макет сделаю к 10 апреля.\nПавел: А буклеты?\n" + correction
    const data = {
      summary: "Срок подготовки макета изменили.",
      tasks: [{
        ...task, assignee: "Иванова", dueDate: "к 12 апреля",
        sourceQuote: "Иванова: По макету поправка — сдам к 12 апреля.",
      }],
    }
    expect(parseAnalysis(JSON.stringify(data), text)).toMatchObject({
      tasks: [{ assignee: "Иванова", dueDate: "к 12 апреля", sourceQuote: correction }],
    })
  })

  it.each([
    "Борис: Хорошо. Я подготовлю макет.",
    "Аня: Я не уверена, что Я подготовлю макет.",
    "Аня: Хорошо. Я подготовлю макет.\nАня: Решено. Я подготовлю макет.",
  ])("rejects a wrong speaker, mid-sentence omission or ambiguous quote: %s", text => {
    const data = { summary: "Обсудили макет.", tasks: [{ ...task, sourceQuote: "Аня: Я подготовлю макет." }] }
    expect(parseAnalysis(JSON.stringify(data), text)).toMatchObject({
      tasks: [{ assignee: null, sourceQuote: null }],
    })
  })

  it.each(["Борис подготовит макет.", "Макет нужен до среды."])(
    "rejects a summary repeating an invented field: %s", async summary => {
      mockModel(JSON.stringify({
        summary,
        tasks: [{ ...task, assignee: "Борис", dueDate: "до среды", sourceQuote: "Нужен макет." }],
      }))
      const response = await post("Нужен макет.")
      expect(response.status).toBe(502)
      expect(await response.json()).toEqual({ code: "INVALID_AI_RESPONSE" })
    },
  )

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
    const provider = mockModel('{"summary":"Незаконченный ответ', "length")
    const response = await post(transcript)
    expect(response.status).toBe(422)
    expect(await response.json()).toEqual({ code: "OUTPUT_TOO_LONG" })
    expect(provider).toHaveBeenCalledTimes(1)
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
