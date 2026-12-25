import { z } from "zod"

export const MAX_LENGTH = 20_000
export const MAX_QUOTE_LENGTH = 900
export const requestSchema = z.strictObject({
  transcript: z.string().trim().min(1).max(MAX_LENGTH),
})

const field = z.string().trim().min(1)
const taskSchema = z.strictObject({
  title: field.max(300),
  assignee: field.max(120).nullable(),
  dueDate: field.max(120).nullable(),
  sourceQuote: field.max(MAX_QUOTE_LENGTH).nullable(),
})

export const meetingSchema = z.strictObject({
  summary: field.max(1500),
  tasks: z.array(taskSchema).max(50),
})

export type Meeting = z.infer<typeof meetingSchema>
export type Task = Meeting["tasks"][number]

export const example = [
  "Ира: Договорились выпустить первую версию в пятницу.",
  "Аня: Я подготовлю макет.",
  "Борис: Я проверю форму регистрации.",
  "Ира: А я отправлю команде ссылку на демо до четверга.",
].join("\n\n")
