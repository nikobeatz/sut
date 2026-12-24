import { useState } from "react"
import { MAX_LENGTH, meetingSchema, type Meeting } from "../lib/meeting"

const errors: Record<string, string> = {
  INVALID_INPUT: "Введите текст встречи.",
  INPUT_TOO_LONG: "Текст слишком длинный. Разделите его на части.",
  IRRELEVANT_INPUT: "Не удалось найти обсуждение. Вставьте расшифровку или рабочие заметки.",
  RATE_LIMITED: "Лимит запросов исчерпан. Повторите попытку позже.",
  NOT_CONFIGURED: "Сервис пока не настроен. Для локального запуска добавьте DEEPSEEK_API_KEY в .env.local и перезапустите приложение.",
  INVALID_AI_RESPONSE: "Не удалось разобрать ответ модели. Попробуйте ещё раз.",
  SERVICE_UNAVAILABLE: "Сервис анализа временно недоступен. Попробуйте позже.",
  TIMEOUT: "Не удалось дождаться ответа. Попробуйте ещё раз или сократите текст.",
}

type State =
  | { kind: "idle" | "loading" }
  | { kind: "error"; message: string }
  | { kind: "success"; result: Meeting; source: string }

export function useMeetingAnalysis() {
  const [text, setText] = useState("")
  const [validation, setValidation] = useState("")
  const [state, setState] = useState<State>({ kind: "idle" })
  const busy = state.kind === "loading"

  function updateText(value: string) {
    setText(value)
    setValidation("")
    if (!value || state.kind === "error") setState({ kind: "idle" })
  }

  async function submit() {
    if (busy) return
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
      const parsed = meetingSchema.safeParse(data)
      if (!response.ok || !parsed.success) {
        const code = response.ok ? "INVALID_AI_RESPONSE" : data?.code
        setState({ kind: "error", message: errors[code] ?? errors.SERVICE_UNAVAILABLE })
      } else {
        setState({ kind: "success", result: parsed.data, source: transcript })
      }
    } catch {
      const message = signal.aborted ? errors.TIMEOUT : "Проверьте подключение к интернету и попробуйте ещё раз."
      setState({ kind: "error", message })
    }
  }

  return { text, updateText, validation, state, busy, submit }
}
