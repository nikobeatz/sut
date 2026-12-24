"use client"

import { Check, FileText, Info, ListChecks, Pencil, RotateCcw, ShieldCheck, Sparkles, Trash2 } from "lucide-react"
import { useEffect, useRef } from "react"
import { useMeetingAnalysis } from "../hooks/useMeetingAnalysis"
import { example, MAX_LENGTH } from "../lib/meeting"
import { ExportActions } from "./ExportActions"
import { Results } from "./Results"

export function MeetingWorkspace() {
  const { text, updateText, clear, validation, state, busy, ready, blocked, retryAt, submit } = useMeetingAnalysis()
  const results = useRef<HTMLElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const loadingScroll = useRef<number | null>(null)
  const dirty = state.kind === "success" && !ready
  const retry = state.kind === "error" && !state.editRequired
  const retryTime = retryAt ? new Date(retryAt).toLocaleTimeString("ru-RU") : ""
  const action = busy ? "Анализируем…" : ready ? "Итоги готовы" :
    retryAt ? "Повторить после " + retryTime : retry ? "Повторить" :
    dirty ? "Обновить итоги" : "Подвести итоги"
  const counter = (n: number) => n.toLocaleString("ru-RU")

  useEffect(() => {
    if (!window.matchMedia("(max-width: 860px)").matches) return
    if (state.kind === "loading") {
      results.current?.scrollIntoView({ block: "start" })
      loadingScroll.current = window.scrollY
      return
    }
    // A long result can scroll farther than the skeleton. Respect manual scrolling.
    if (state.kind === "success" && loadingScroll.current === window.scrollY) {
      results.current?.scrollIntoView({ block: "start" })
    }
    loadingScroll.current = null
  }, [state.kind])

  return (
    <main className="wrap workspace">
      <h1 className="sr-only">Итоги встречи</h1>
      <form className="panel input-panel" onSubmit={event => {
        event.preventDefault()
        void submit()
      }}>
        <div className="panel-title">
          <h2><label htmlFor="transcript">Расшифровка</label></h2>
          {text || dirty ?
            <button type="button" className="quiet" disabled={busy} onClick={clear}>
              <Trash2 />Очистить
            </button> :
            <button type="button" className="quiet accent" onClick={() => updateText(example)}>
              <FileText />Вставить пример
            </button>}
        </div>
        <div className="editor" data-invalid={!!validation}>
          <textarea ref={input} id="transcript" value={text} readOnly={busy}
            onChange={event => updateText(event.target.value)}
            aria-invalid={!!validation} aria-describedby="validation"
            placeholder="Вставьте текст встречи или заметки…" />
          <div className="editor-info">
            <span id="validation" role="alert">{validation}</span>
            <span className={text.length > MAX_LENGTH ? "error" : ""}>{counter(text.length)} / {counter(MAX_LENGTH)}</span>
          </div>
        </div>
        <div className="grid gap-3">
          <button className="primary" disabled={blocked} data-ready={ready} aria-busy={busy}
            aria-describedby="privacy">
            {ready ? <Check /> : retry ? <RotateCcw /> : <Sparkles />}{action}
          </button>
          <p id="privacy" className="privacy">
            <ShieldCheck />Текст обрабатывается DeepSeek. Не добавляйте конфиденциальные данные.
          </p>
        </div>
      </form>
      <section ref={results} className="panel result-panel" aria-labelledby="results-title">
        <div className="panel-title">
          <h2 id="results-title">Итоги</h2>
          {state.kind === "success" && <ExportActions meeting={state.result} />}
        </div>
        <div className="sr-only" role="status">
          {busy ? "Анализируем встречу" : ready ? "Итоги готовы" : ""}
        </div>
        {state.kind === "idle" && (
          <div className="centered">
            <div className="illustration" aria-hidden="true"><ListChecks /><Sparkles /></div>
            <strong>Здесь появятся итоги</strong>
            <p>Добавьте текст встречи, чтобы получить резюме и список задач.</p>
          </div>
        )}
        {busy && <Results />}
        {state.kind === "success" && (
          <>
            {dirty && (
              <div className="notice">
                <Info aria-hidden="true" />
                <p role="status">Текст изменён. Итоги относятся к предыдущей версии расшифровки.</p>
                <button type="button" onClick={() => updateText(state.source)}>
                  Восстановить текст
                </button>
              </div>
            )}
            <div className="result-content"><Results meeting={state.result} /></div>
          </>
        )}
        {state.kind === "error" && (
          <div className="centered">
            <strong>Не удалось подвести итоги</strong>
            <p role="alert">{state.message}</p>
            {state.editRequired ? (
              <button className="action mt-5" onClick={() => input.current?.focus()}>
                <Pencil />Исправить текст
              </button>
            ) : (
              <button className="action mt-5" onClick={submit} disabled={blocked}>
                <RotateCcw />{action}
              </button>
            )}
          </div>
        )}
      </section>
    </main>
  )
}
