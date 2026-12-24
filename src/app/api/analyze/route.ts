import { MAX_LENGTH, requestSchema } from "../../../lib/meeting"
import { analyze } from "../../../lib/server/analyze"

function error(code: string, status: number) {
  return Response.json({ code }, { status })
}

// Local to this process. A hosting-level quota is still needed for a public demo.
const calls: number[] = []
function overLimit() {
  const now = Date.now()
  while (calls.length && calls[0] <= now - 86_400_000) calls.shift()
  if (calls.length >= 200 || (calls.at(-5) ?? 0) > now - 60_000) return true
  calls.push(now)
  return false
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
  if (process.env.NODE_ENV === "production" && overLimit()) {
    return error("RATE_LIMITED", 429)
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
