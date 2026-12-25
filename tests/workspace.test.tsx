// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { MeetingWorkspace } from "../src/components/MeetingWorkspace"
import { MAX_LENGTH } from "../src/lib/meeting"

const transcript = "Проверили отчёт, новых задач нет."
const result = { summary: "Отчёт проверен.", tasks: [] }
const request = vi.fn<typeof fetch>()
const input = () => screen.getByRole<HTMLTextAreaElement>("textbox", { name: "Расшифровка" })
const change = (value: string) => fireEvent.change(input(), { target: { value } })
const button = (name: string) => screen.getByRole<HTMLButtonElement>("button", { name })
const submit = () => fireEvent.click(button("Подвести итоги"))

beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({ matches: false }))
  vi.stubGlobal("fetch", request)
  render(<MeetingWorkspace />)
})

afterEach(() => {
  cleanup()
  request.mockReset()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

it.each(["", "  \n\t "])("rejects blank input without a request", value => {
  change(value)
  submit()
  expect(screen.getByText("Введите текст встречи.")).toBeTruthy()
  expect(request).not.toHaveBeenCalled()
})

it("rejects oversized input before contacting the server", () => {
  change("я".repeat(MAX_LENGTH + 1))
  submit()
  expect(screen.getByText(/Текст слишком длинный/)).toBeTruthy()
  expect(request).not.toHaveBeenCalled()
})

it("prevents duplicate submissions while loading and after success", async () => {
  const pending = Promise.withResolvers<Response>()
  request.mockReturnValueOnce(pending.promise)
  change(transcript)
  submit()
  expect(input().readOnly).toBe(true)
  expect(button("Анализируем…").disabled).toBe(true)
  fireEvent.submit(input().form!)
  pending.resolve(Response.json(result))
  await screen.findByText(result.summary)
  expect(screen.getByText("Задачи на встрече не обсуждались.")).toBeTruthy()
  change(" " + transcript + " ")
  expect(button("Итоги готовы").disabled).toBe(true)
  expect(request).toHaveBeenCalledTimes(1)
})

it("keeps the input after a network error and retries the same text", async () => {
  request.mockRejectedValueOnce(new TypeError("offline")).mockResolvedValueOnce(Response.json(result))
  change(transcript)
  submit()
  await screen.findByText(/Проверьте подключение/)
  expect(input().value).toBe(transcript)
  const results = within(screen.getByRole("region", { name: "Итоги" }))
  fireEvent.click(results.getByRole("button", { name: "Повторить" }))
  await screen.findByText(result.summary)
  expect(request).toHaveBeenCalledTimes(2)
  expect(request.mock.calls[1][1]?.body).toBe(JSON.stringify({ transcript }))
})

it("keeps export available while editing and restores the original without another request", async () => {
  request.mockResolvedValueOnce(Response.json(result))
  change(transcript)
  submit()
  await screen.findByText(result.summary)
  change("Новый текст")
  expect(button("Экспорт").disabled).toBe(false)
  expect(button("Копировать").disabled).toBe(false)
  fireEvent.click(button("Восстановить текст"))
  expect(input().value).toBe(transcript)
  expect(button("Итоги готовы").disabled).toBe(true)
  expect(request).toHaveBeenCalledTimes(1)
})

it("asks to shorten the transcript after output truncation", async () => {
  request.mockResolvedValueOnce(Response.json({ code: "OUTPUT_TOO_LONG" }, { status: 422 }))
  change(transcript)
  submit()
  await screen.findByText(/Разделите расшифровку/)
  expect(input().value).toBe(transcript)
  expect(button("Подвести итоги").disabled).toBe(true)
  fireEvent.click(button("Исправить текст"))
  expect(document.activeElement).toBe(input())
  change("Проверили отчёт.")
  expect(button("Подвести итоги").disabled).toBe(false)
})

it.each([["2", 2000], [null, 60000]] as const)("respects HTTP 429 with Retry-After %s", async (header, ms) => {
  vi.useFakeTimers()
  const headers = new Headers()
  if (header) headers.set("Retry-After", header)
  request.mockResolvedValueOnce(new Response("Too Many Requests", { status: 429, headers }))
  change(transcript)
  await act(async () => { submit() })
  expect(screen.getByText("Лимит запросов исчерпан.")).toBeTruthy()
  change("Другая встреча")
  act(() => { vi.advanceTimersByTime(ms - 1) })
  fireEvent.submit(input().form!)
  expect(request).toHaveBeenCalledTimes(1)
  act(() => { vi.advanceTimersByTime(1) })
  expect(button("Подвести итоги").disabled).toBe(false)
})
