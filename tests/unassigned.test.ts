import { expect, it } from "vitest"
import { analyze, parseAnalysis } from "../src/lib/server/analyze"

const transcript = `Игорь: Коллеги, по итогам встречи нам нужно подготовить документацию для нового клиента до пятницы.

Анна: Кто будет этим заниматься?

Игорь: Пока не определились. Ответственного назначим позже.

Марина: Еще необходимо обновить информацию на сайте.

Игорь: Да, это тоже нужно сделать. Срок и ответственного определим отдельно.

Алексей: Я тогда подготовлю презентацию к четвергу.

Игорь: Отлично. И давайте не забудем проверить актуальность контактных данных всех поставщиков до конца месяца. Пока эту задачу тоже оставим без ответственного.`

it("preserves confirmed tasks with no owner, with and without a deadline", () => {
  const tasks = [
    {
      title: "Подготовить документацию",
      assignee: null,
      dueDate: "до пятницы",
      sourceQuote: "нам нужно подготовить документацию для нового клиента до пятницы.",
    },
    {
      title: "Обновить информацию на сайте",
      assignee: null,
      dueDate: null,
      sourceQuote: "Марина: Еще необходимо обновить информацию на сайте.",
    },
  ]
  const output = { summary: "Договорились подготовить документацию и обновить сайт.", tasks }
  expect(parseAnalysis(JSON.stringify(output), transcript)).toEqual(output)
})

// Opt in explicitly. This makes one billable request using the local project key.
it.runIf(process.env.RUN_DEEPSEEK_TEST === "1")("extracts all four commitments with DeepSeek", async () => {
  if (!process.env.DEEPSEEK_API_KEY) process.loadEnvFile(".env.local")
  const key = process.env.DEEPSEEK_API_KEY
  if (!key) throw new Error("Missing DEEPSEEK_API_KEY")
  const result = await analyze(transcript, key, AbortSignal.timeout(30_000))
  if (!result || "status" in result) throw new Error("Expected meeting results")
  console.log(result.summary)
  console.table(result.tasks.map(({ title, assignee, dueDate }) => ({ title, assignee, dueDate })))
  expect(result.tasks).toHaveLength(4)
  expect(result.tasks).toEqual(expect.arrayContaining([
    expect.objectContaining({ title: /документац/i, assignee: null, dueDate: "до пятницы" }),
    expect.objectContaining({ title: /сайт/i, assignee: null, dueDate: null }),
    expect.objectContaining({ title: /презентац/i, assignee: "Алексей", dueDate: "к четвергу" }),
    expect.objectContaining({ title: /контакт|поставщик/i, assignee: null, dueDate: "до конца месяца" }),
  ]))
}, 35_000)
