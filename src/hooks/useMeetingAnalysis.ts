import { useEffect, useState } from "react"
import { MAX_LENGTH, meetingSchema, type Meeting } from "../lib/meeting"

const errors: Record<string, string> = {
  INVALID_INPUT: "Введите текст встречи.",
  INPUT_TOO_LONG: "Текст слишком длинный. Разделите его на части.",
  OUTPUT_TOO_LONG: "Не все итоги поместились в ответ. Разделите расшифровку на части и обработайте их по очереди.",
  IRRELEVANT_INPUT: "Не удалось найти обсуждение. Вставьте расшифровку или рабочие заметки.",
  RATE_LIMITED: "Лимит запросов исчерпан.",
  NOT_CONFIGURED: "Сервис пока не настроен. Для локального запуска добавьте DEEPSEEK_API_KEY в .env.local и перезапустите приложение.",
  INVALID_AI_RESPONSE: "Не удалось разобрать ответ модели. Попробуйте ещё раз.",
  SERVICE_UNAVAILABLE: "Сервис анализа временно недоступен. Попробуйте позже.",
  TIMEOUT: "Не удалось дождаться ответа. Попробуйте ещё раз или сократите текст.",
}

type State =
  | { kind: "idle" | "loading" }
  | { kind: "error"; message: string; editRequired?: boolean }
  | { kind: "success"; result: Meeting; source: string }

export function useMeetingAnalysis() {
  const [text, setText] = useState("")
  const [validation, setValidation] = useState("")
  const [state, setState] = useState<State>({ kind: "idle" })
  const [retryAt, setRetryAt] = useState(0)
  const busy = state.kind === "loading"
  const ready = state.kind === "success" && state.source.trim() === text.trim()
  const editRequired = state.kind === "error" && state.editRequired
  const blocked = busy || ready || retryAt > 0 || !!editRequired

  useEffect(() => {
    if (!retryAt) return
    const timer = setTimeout(() => setRetryAt(0), Math.max(0, retryAt - Date.now()))
    return () => clearTimeout(timer)
  }, [retryAt])

  function updateText(value: string) {
    setText(value)
    setValidation("")
    if (state.kind === "error" && value.trim() !== text.trim()) {
      setState({ kind: "idle" })
    }
  }

  function clear() {
    updateText("")
    setState({ kind: "idle" })
  }

  async function submit() {
    if (blocked) return
    const transcript = text.trim()
    if (!transcript || text.length > MAX_LENGTH) {
      setValidation(!transcript ? errors.INVALID_INPUT : errors.INPUT_TOO_LONG)
      return
    }
    setState({ kind: "loading" })
    const signal = AbortSignal.timeout(35_000)
    try {
      const response = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ transcript }),
        signal,
      })
      const data = await response.json().catch(() => null)
      if (response.status === 429) {
        const seconds = Number(response.headers.get("Retry-After"))
        const wait = Number.isFinite(seconds) && seconds > 0 ? seconds : 60
        setRetryAt(Date.now() + wait * 1000)
        setState({ kind: "error", message: errors.RATE_LIMITED })
        return
      }
      const parsed = meetingSchema.safeParse(data)
      if (!response.ok || !parsed.success) {
        const code = response.ok ? "INVALID_AI_RESPONSE" : data?.code
        setState({
          kind: "error",
          message: errors[code] ?? errors.SERVICE_UNAVAILABLE,
          editRequired: ["INVALID_INPUT", "INPUT_TOO_LONG", "OUTPUT_TOO_LONG", "IRRELEVANT_INPUT"].includes(code),
        })
      } else {
        setState({ kind: "success", result: parsed.data, source: text })
      }
    } catch {
      const message = signal.aborted ? errors.TIMEOUT : "Проверьте подключение к интернету и попробуйте ещё раз."
      setState({ kind: "error", message })
    }
  }

  return { text, updateText, clear, validation, state, busy, ready, blocked, retryAt, submit }
}
