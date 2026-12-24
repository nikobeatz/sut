import { MAX_LENGTH, requestSchema } from "../../../lib/meeting"
import { analyze } from "../../../lib/server/analyze"

function error(code: string, status: number) {
  return Response.json({ code }, { status })
}

// Local to this process. A hosting-level quota is still needed for a public demo.
const calls: number[] = []
function reserveCall() {
  const now = Date.now()
  while (calls.length && calls[0] <= now - 86_400_000) calls.shift()
  const minuteStart = calls.at(-5)
  const dailyReset = calls.length >= 200 ? calls[0] + 86_400_000 : 0
  const minuteReset = minuteStart === undefined ? 0 : minuteStart + 60_000
  const reset = Math.max(dailyReset, minuteReset)
  if (reset > now) return Math.ceil((reset - now) / 1000)

  calls.push(now)
  return 0
}

export async function POST(request: Request) {
  if (!request.headers.get("content-type")?.startsWith("application/json")) {
    return error("INVALID_INPUT", 400)
  }
  if (Number(request.headers.get("content-length")) > 6 * MAX_LENGTH + 512) {
    return error("INPUT_TOO_LONG", 413)
  }
  const input = await request.json().catch(() => null)
  if (typeof input?.transcript === "string" && input.transcript.length > MAX_LENGTH) {
    return error("INPUT_TOO_LONG", 413)
  }
  const parsed = requestSchema.safeParse(input)
  if (!parsed.success) return error("INVALID_INPUT", 400)

  const key = process.env.DEEPSEEK_API_KEY
  if (!key) return error("NOT_CONFIGURED", 503)
  const retryAfter = process.env.NODE_ENV === "production" ? reserveCall() : 0
  if (retryAfter) {
    return Response.json({ code: "RATE_LIMITED" }, {
      status: 429,
      headers: { "Retry-After": String(retryAfter) },
    })
  }

  const timeout = AbortSignal.timeout(30_000)
  try {
    const result = await analyze(parsed.data.transcript, key, AbortSignal.any([timeout, request.signal]))
    if (!result) return error("INVALID_AI_RESPONSE", 502)
    if ("status" in result) return error("IRRELEVANT_INPUT", 422)
    return Response.json(result, { headers: { "Cache-Control": "no-store" } })
  } catch {
    return timeout.aborted ? error("TIMEOUT", 504) : error("SERVICE_UNAVAILABLE", 503)
  }
}
