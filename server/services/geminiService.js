import AiUsage from '../models/AiUsage.js'

const DEFAULT_DAILY_LIMIT = 100
const DEFAULT_TIMEOUT_MS = 8000
const MAX_ATTEMPTS = 2
const quotaCooldownUntil = new Map()

function utcMidnight() {
  const now = new Date()
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1)).getTime()
}

function shortQuotaCooldown() {
  return Date.now() + (15 * 60 * 1000)
}

function createServiceError(message, status = 503) {
  const error = new Error(message)
  error.status = status
  return error
}

function readConfig() {
  const apiKey = (process.env.GEMINI_API_KEY || process.env.CHAT_MODERATION_API_KEY || '').trim()
  const model = (process.env.GEMINI_MODEL || process.env.CHAT_MODERATION_MODEL || 'gemini-2.5-flash').trim()
  const compatibilityUrl = (process.env.CHAT_MODERATION_URL || '').trim().replace(/\/+$/, '')
  if (!apiKey) throw createServiceError('Gemini AI is not configured')
  if ((process.env.AI_PROVIDER || 'gemini').trim().toLowerCase() !== 'gemini') {
    throw createServiceError('Only the Gemini AI provider is supported')
  }
  if (!/^[a-zA-Z0-9._-]{1,100}$/.test(model)) throw createServiceError('GEMINI_MODEL is invalid')
  return {
    apiKey,
    model,
    compatibilityUrl: process.env.GEMINI_API_KEY?.trim() ? '' : compatibilityUrl,
  }
}

function dailyLimit() {
  const limit = Number(process.env.AI_DAILY_REQUEST_LIMIT || DEFAULT_DAILY_LIMIT)
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100000) {
    throw new Error('AI_DAILY_REQUEST_LIMIT must be an integer from 1 to 100000')
  }
  return limit
}

async function reserveDailyRequest(model = AiUsage) {
  const day = new Date().toISOString().slice(0, 10)
  const limit = dailyLimit()
  try {
    await model.updateOne({ day }, { $setOnInsert: { day, requests: 0 } }, { upsert: true })
  } catch (error) {
    if (error.code !== 11000) throw error
  }
  const usage = await model.findOneAndUpdate(
    { day, requests: { $lt: limit } },
    { $inc: { requests: 1 } },
    { returnDocument: 'after' },
  ).lean()
  if (!usage) throw createServiceError('Gemini daily request budget is exhausted', 429)
  return usage
}

function retryDelay(response, attempt) {
  const retryAfter = Number(response?.headers?.get?.('retry-after'))
  if (Number.isFinite(retryAfter) && retryAfter >= 0) return Math.min(retryAfter * 1000, 2000)
  return 200 * (2 ** attempt)
}

export async function generateGeminiText(prompt, {
  systemInstruction,
  responseMimeType,
  temperature = 0.2,
  maxOutputTokens = 160,
  fetchImpl = fetch,
  usageModel = AiUsage,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  wait = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds)),
} = {}) {
  const { apiKey, model, compatibilityUrl } = readConfig()
  const cooldownUntil = quotaCooldownUntil.get(model)
  if (cooldownUntil && cooldownUntil > Date.now()) {
    throw createServiceError('Gemini daily request quota is exhausted', 429)
  }
  const endpoint = compatibilityUrl
    ? `${compatibilityUrl}/chat/completions`
    : `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`
  let response

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    await reserveDailyRequest(usageModel)
    try {
      response = await fetchImpl(endpoint, {
        method: 'POST',
        headers: compatibilityUrl ? {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        } : {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
          body: JSON.stringify(compatibilityUrl ? {
            model,
            messages: [
              ...(systemInstruction ? [{ role: 'system', content: systemInstruction }] : []),
              { role: 'user', content: prompt },
            ],
            temperature,
            max_tokens: maxOutputTokens,
            ...(responseMimeType ? { response_format: { type: 'json_object' } } : {}),
          } : {
          systemInstruction: { parts: [{ text: systemInstruction }] },
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: { temperature, maxOutputTokens, ...(responseMimeType ? { responseMimeType } : {}) },
        }),
        signal: AbortSignal.timeout(timeoutMs),
      })
    } catch (error) {
      if (attempt === MAX_ATTEMPTS - 1) {
        throw createServiceError('Gemini AI is temporarily unavailable')
      }
      await wait(200 * (2 ** attempt))
      continue
    }

    if (response.ok) break
    if (response.status === 429) {
      let detail = ''
      try { detail = await response.text() } catch {}
      const exhausted = /RESOURCE_EXHAUSTED|quota|rate.?limit/i.test(detail)
      quotaCooldownUntil.set(model, exhausted ? utcMidnight() : shortQuotaCooldown())
      throw createServiceError(
        exhausted ? 'Gemini daily request quota is exhausted' : 'Gemini request limit is temporarily unavailable',
        429,
      )
    }
    if (![500, 502, 503, 504].includes(response.status) || attempt === MAX_ATTEMPTS - 1) {
      throw createServiceError(
        'Gemini AI is temporarily unavailable',
        503,
      )
    }
    await wait(retryDelay(response, attempt))
  }

  if (!response?.ok) throw createServiceError('Gemini AI is temporarily unavailable')
  try {
    const result = await response.json()
    const text = compatibilityUrl
      ? result.choices?.[0]?.message?.content?.trim()
      : result.candidates?.[0]?.content?.parts
        ?.map(part => part.text || '')
        .join('')
        .trim()
    if (!text) throw new TypeError('Gemini returned no text')
    return text
  } catch (error) {
    const failure = createServiceError('Gemini returned an invalid response')
    failure.cause = error
    throw failure
  }
}

export { dailyLimit, reserveDailyRequest }
