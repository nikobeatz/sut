"use client"

import { FileText, ListChecks, RotateCcw, Sparkles, Trash2 } from "lucide-react"
import { useEffect, useRef } from "react"
import { useMeetingAnalysis } from "../hooks/useMeetingAnalysis"
import { example, MAX_LENGTH } from "../lib/meeting"
import { ExportActions } from "./ExportActions"
import { Results } from "./Results"

export function MeetingWorkspace() {
  const { text, updateText, validation, state, busy, submit } = useMeetingAnalysis()
  const results = useRef<HTMLElement>(null)
  const dirty = state.kind === "success" && state.source !== text.trim()
  const counter = (n: number) => n.toLocaleString("ru-RU")

  useEffect(() => {
    if (busy && window.matchMedia("(max-width: 860px)").matches) {
      results.current?.scrollIntoView({ block: "start" })
    }
  }, [busy])

  return (
    <main className="wrap workspace">
      <h1 className="sr-only">Итоги встречи</h1>
      <form className="panel input-panel" onSubmit={event => {
        event.preventDefault()
        void submit()
      }}>
        <div className="panel-title">
          <h2><label htmlFor="transcript">Расшифровка</label></h2>
          {text ?
            <button type="button" className="quiet" disabled={busy} onClick={() => updateText("")}>
              <Trash2 />Очистить
            </button> :
            <button type="button" className="quiet accent" onClick={() => updateText(example)}>
              <FileText />Вставить пример
            </button>}
        </div>
        <div className="editor" data-invalid={!!validation}>
          <textarea id="transcript" value={text} readOnly={busy}
            onChange={event => updateText(event.target.value)}
            aria-invalid={!!validation} aria-describedby="validation"
            placeholder="Вставьте текст встречи или заметки…" />
          <div className="editor-info">
            <span id="validation" role="alert">{validation}</span>
            <span className={text.length > MAX_LENGTH ? "error" : ""}>{counter(text.length)} / {counter(MAX_LENGTH)}</span>
          </div>
        </div>
        <button className="primary" disabled={busy}>
          <Sparkles />{busy ? "Анализируем…" : dirty ? "Обновить итоги" : "Подвести итоги"}
        </button>
      </form>
      <section ref={results} className="panel result-panel" aria-labelledby="results-title">
        <div className="panel-title">
          <h2 id="results-title">Итоги</h2>
          {state.kind === "success" && !dirty && <ExportActions meeting={state.result} />}
        </div>
        <div className="sr-only" role="status">
          {busy ? "Анализируем встречу" : state.kind === "success" ? "Итоги готовы" : ""}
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
            {dirty && <p className="notice">Текст изменился. Обновите итоги перед экспортом.</p>}
            <Results meeting={state.result} />
          </>
        )}
        {state.kind === "error" && (
          <div className="centered">
            <strong>Не удалось подвести итоги</strong>
            <p role="alert">{state.message}</p>
            <button className="action mt-5" onClick={submit}><RotateCcw />Повторить</button>
          </div>
        )}
      </section>
    </main>
  )
}
