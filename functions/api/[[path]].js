/**
 * Aura Mujer · Cloudflare Worker API
 * - /api/ai               : Chatbot WhatsApp, corrección fonética estricta de recetas/informes y resúmenes.
 * - /api/ai-health        : Chequeo preventivo anti-caducidad de modelos IA.
 * - /api/calendar/status  : Estado de la Service Account (devuelve client_email público).
 * - /api/calendar/events  : Lee eventos reales del Google Calendar compartido del médico.
 * - /api/calendar/book    : Crea una cita real en el Google Calendar del médico.
 * - Todo lo demás         : Sirve la aplicación React estática desde ASSETS (./dist).
 */

const DEFAULT_MODEL_CHAIN = [
  'gemini-flash-lite-latest',
  'gemini-flash-latest',
  'gemini-2.5-flash-lite',
  'gemini-2.5-flash',
]

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  })
}

/* =========================================================
   GOOGLE CALENDAR · SERVICE ACCOUNT (JWT RS256 CON WEB CRYPTO)
   ========================================================= */
function b64url(input) {
  const bytes = typeof input === 'string' ? new TextEncoder().encode(input) : new Uint8Array(input)
  let str = ''
  for (let i = 0; i < bytes.length; i++) str += String.fromCharCode(bytes[i])
  return btoa(str).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function pemToArrayBuffer(pem) {
  const clean = pem.replace(/-----BEGIN PRIVATE KEY-----/g, '').replace(/-----END PRIVATE KEY-----/g, '').replace(/\s+/g, '')
  const bin = atob(clean)
  const buf = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i)
  return buf.buffer
}

function parseServiceAccount(env) {
  const raw = env.GOOGLE_SERVICE_ACCOUNT_JSON
  if (!raw) return null
  try { return JSON.parse(raw) } catch { return null }
}

async function getGoogleAccessToken(sa) {
  const now = Math.floor(Date.now() / 1000)
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))
  const payload = b64url(JSON.stringify({
    iss: sa.client_email,
    scope: 'https://www.googleapis.com/auth/calendar',
    aud: 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600,
  }))
  const signingInput = `${header}.${payload}`
  const key = await crypto.subtle.importKey(
    'pkcs8',
    pemToArrayBuffer(sa.private_key),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign']
  )
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(signingInput))
  const assertion = `${signingInput}.${b64url(sig)}`

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
  })
  const data = await res.json()
  if (!res.ok || !data.access_token) {
    throw new Error(data.error_description || data.error || 'No se pudo autenticar con Google')
  }
  return data.access_token
}

async function handleCalendarStatus(env) {
  const sa = parseServiceAccount(env)
  if (!sa?.client_email || !sa?.private_key) {
    return json({ configured: false, message: 'Falta configurar GOOGLE_SERVICE_ACCOUNT_JSON en Cloudflare Secrets' })
  }
  return json({ configured: true, serviceEmail: sa.client_email, projectId: sa.project_id })
}

async function handleCalendarEvents(request, env) {
  const sa = parseServiceAccount(env)
  if (!sa) return json({ ok: false, unconfigured: true, error: 'GOOGLE_SERVICE_ACCOUNT_JSON no configurada' }, 503)

  const url = new URL(request.url)
  const calendarId = (url.searchParams.get('calendarId') || '').trim()
  if (!calendarId) return json({ ok: false, error: 'Falta calendarId' }, 400)

  try {
    const token = await getGoogleAccessToken(sa)
    const now = new Date()
    const timeMin = new Date(now.getTime() - 2 * 86400000).toISOString()
    const timeMax = new Date(now.getTime() + 14 * 86400000).toISOString()
    const gUrl = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events?singleEvents=true&orderBy=startTime&timeMin=${encodeURIComponent(timeMin)}&timeMax=${encodeURIComponent(timeMax)}&maxResults=50`

    const res = await fetch(gUrl, { headers: { Authorization: `Bearer ${token}` } })
    const data = await res.json()
    if (!res.ok) {
      return json({
        ok: false,
        error: data?.error?.message || 'No se pudo acceder al calendario. Verifique que fue compartido con ' + sa.client_email,
      }, res.status)
    }

    const events = (data.items || []).map(ev => ({
      id: ev.id,
      summary: ev.summary || 'Ocupado',
      start: ev.start?.dateTime || ev.start?.date,
      end: ev.end?.dateTime || ev.end?.date,
      status: ev.status,
    }))
    return json({ ok: true, calendarName: data.summary || calendarId, count: events.length, events })
  } catch (e) {
    return json({ ok: false, error: e.message }, 500)
  }
}

async function handleCalendarBook(request, env) {
  const sa = parseServiceAccount(env)
  if (!sa) return json({ ok: false, unconfigured: true, error: 'GOOGLE_SERVICE_ACCOUNT_JSON no configurada' }, 503)

  let body
  try { body = await request.json() } catch { return json({ ok: false, error: 'JSON inválido' }, 400) }
  const { calendarId, patient, type, startISO, durationMin = 30, notes = '' } = body || {}
  if (!calendarId || !patient || !startISO) {
    return json({ ok: false, error: 'Faltan calendarId, patient o startISO' }, 400)
  }

  try {
    const token = await getGoogleAccessToken(sa)
    const startDate = new Date(startISO)
    const endDate = new Date(startDate.getTime() + Number(durationMin) * 60000)

    const gUrl = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events`
    const res = await fetch(gUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        summary: `${type || 'Consulta'} · ${patient}`,
        description: notes || 'Agendada desde Con M de Mi · Asistente IA',
        start: { dateTime: startDate.toISOString(), timeZone: 'America/Mexico_City' },
        end: { dateTime: endDate.toISOString(), timeZone: 'America/Mexico_City' },
      }),
    })
    const data = await res.json()
    if (!res.ok) {
      return json({ ok: false, error: data?.error?.message || 'Error al crear evento en Google Calendar' }, res.status)
    }
    return json({ ok: true, eventId: data.id, htmlLink: data.htmlLink })
  } catch (e) {
    return json({ ok: false, error: e.message }, 500)
  }
}

/* =========================================================
   GEMINI IA · CASCADA DE MODELOS + AUTODESCUBRIMIENTO
   ========================================================= */
async function discoverActiveFlashModel(apiKey) {
  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`)
    if (!res.ok) return null
    const data = await res.json()
    const list = (data.models || []).filter(m =>
      Array.isArray(m.supportedGenerationMethods) &&
      m.supportedGenerationMethods.includes('generateContent') &&
      /gemini/i.test(m.name) &&
      /flash/i.test(m.name) &&
      !/vision|embedding|thinking-exp/i.test(m.name)
    )
    if (!list.length) return null
    list.sort((a, b) => {
      const aLite = /lite/i.test(a.name) ? 1 : 0
      const bLite = /lite/i.test(b.name) ? 1 : 0
      if (aLite !== bLite) return bLite - aLite
      return b.name.localeCompare(a.name)
    })
    return list[0].name.replace(/^models\//, '')
  } catch {
    return null
  }
}

async function callGeminiModel(apiKey, model, systemInstruction, userPrompt, temperature = 0.2, maxOutputTokens = 320) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemInstruction }] },
      contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
      generationConfig: { temperature, maxOutputTokens },
    }),
  })
  if (!res.ok) {
    const errText = await res.text().catch(() => '')
    const err = new Error(`Gemini ${model} HTTP ${res.status}: ${errText.slice(0, 180)}`)
    err.status = res.status
    throw err
  }
  const data = await res.json()
  const text = data?.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('').trim()
  if (!text) throw new Error(`Gemini ${model} empty response`)
  return { text, model, usage: data?.usageMetadata || null }
}

async function generateWithFallback(env, systemInstruction, userPrompt, opts = {}) {
  const apiKey = env.GEMINI_API_KEY
  if (!apiKey) return { configured: false, error: 'GEMINI_API_KEY no configurada en Cloudflare Secrets' }

  const primary = env.AI_MODEL_PRIMARY ? [env.AI_MODEL_PRIMARY.trim()] : []
  const chain = Array.from(new Set([...primary, ...DEFAULT_MODEL_CHAIN]))
  const errors = []

  for (const model of chain) {
    try {
      const result = await callGeminiModel(apiKey, model, systemInstruction, userPrompt, opts.temperature ?? 0.2, opts.maxOutputTokens ?? 320)
      return { configured: true, ...result, fallbackUsed: model !== chain[0], primaryModel: chain[0] }
    } catch (e) {
      errors.push({ model, status: e.status || 500, msg: e.message })
    }
  }

  const discovered = await discoverActiveFlashModel(apiKey)
  if (discovered && !chain.includes(discovered)) {
    try {
      const result = await callGeminiModel(apiKey, discovered, systemInstruction, userPrompt, opts.temperature ?? 0.2, opts.maxOutputTokens ?? 320)
      return { configured: true, ...result, fallbackUsed: true, autoDiscovered: true, primaryModel: chain[0] }
    } catch (e) {
      errors.push({ model: discovered, status: e.status || 500, msg: e.message })
    }
  }

  return { configured: true, failed: true, errors }
}

const URGENCY_RX = /(desmay|mucho sangr|sangrado abundante|empapando|fiebre alta|no puedo respirar|p[eé]rdida de l[ií]quido|dolor insoportable)/i

async function handleAI(request, env) {
  let body
  try { body = await request.json() } catch { return json({ error: 'JSON inválido' }, 400) }
  const { task } = body || {}

  if (task === 'chat') {
    const message = String(body.message || '').trim()
    if (!message) return json({ error: 'Mensaje vacío' }, 400)
    if (URGENCY_RX.test(message)) {
      return json({
        ok: true,
        urgent: true,
        model: 'reglas-fijas-urgencias',
        text: 'Por los síntomas que describes necesitas valoración médica inmediata. Acude a Urgencias del Hospital Ángeles del Pedregal (Camino Santa Teresa 1055) o llama al 911. Ya alertamos a la Dra. Paola.',
      })
    }
    const kbText = (body.kb || [])
      .map(c => `[${c.cat}]\n` + (c.items || []).map(i => `P: ${i.q}\nR: ${i.a}`).join('\n'))
      .join('\n\n')
      .slice(0, 6000)

    const system = [
      'Eres la asistente virtual de Con M de Mi · Consultorio de la Dra. Paola Iturralde (Ginecología, Obstetricia, Mama y Fertilidad) en CDMX.',
      'Reglas estrictas:',
      '1. Responde en español cordial, breve (máximo 3 líneas) y claro.',
      '2. Usa EXCLUSIVAMENTE la Base de Conocimiento aprobada abajo para ubicación, horarios, precios, pagos y preparación de estudios. No inventes datos.',
      '3. NUNCA des consejos médicos, diagnósticos ni dosis de medicamentos. Si la paciente pregunta algo médico o de síntomas/fármacos, indícale amablemente que ya se lo pasaste con un resumen a la Dra. Paola para que le responda personalmente y ofrece agendar cita.',
      '4. Si quiere agendar o pregunta por horarios disponibles, invítala a elegir uno de los horarios disponibles.',
      '',
      'BASE DE CONOCIMIENTO APROBADA:',
      kbText,
    ].join('\n')

    const res = await generateWithFallback(env, system, message, { temperature: 0.2, maxOutputTokens: 220 })
    if (!res.configured) return json({ ok: false, unconfigured: true, error: res.error }, 503)
    if (res.failed) return json({ ok: false, error: 'Modelos IA no disponibles', details: res.errors }, 502)
    return json({ ok: true, text: res.text, model: res.model, fallbackUsed: res.fallbackUsed, usage: res.usage })
  }

  if (task === 'rx-correct') {
    const dictated = String(body.text || '').trim()
    if (!dictated) return json({ error: 'Texto vacío' }, 400)
    const terms = (body.glossary || []).map(g => `${g.term}${g.dose ? ` (${g.dose})` : ''}`).join(', ').slice(0, 4000)
    const system = [
      'Eres un corrector clínico ultraconservador para dictado por voz de recetas e informes médicos en español.',
      'Reglas ABSOLUTAS:',
      '1. Restaura la puntuación clínica natural (comas, puntos y coma, puntos, mayúsculas y preposiciones omitidas por el micrófono) y elimina saltos de línea arbitrarios.',
      '2. Corrige ortografía médica, homófonos clínicos evidentes (ej. "irsutismo" -> "hirsutismo", "calemia" -> "kalemia", "disolución seriada" -> "dilución seriada", "tiroiditis hashimoto" -> "tiroiditis de Hashimoto") y compara contra el GLOSARIO MÉDICO aprobado abajo.',
      '3. PROHIBIDO resumir, parafrasear, omitir partes, inventar datos, agregar explicaciones o cambiar dosis, unidades, frecuencias o fármacos dictados.',
      '4. Devuelve ÚNICAMENTE el texto clínico corregido y bien puntuado, sin comillas ni comentarios adicionales.',
      '',
      'GLOSARIO MÉDICO DEL ESPECIALISTA:',
      terms,
    ].join('\n')

    const res = await generateWithFallback(env, system, dictated, { temperature: 0, maxOutputTokens: 900 })
    if (!res.configured) return json({ ok: false, unconfigured: true, error: res.error }, 503)
    if (res.failed) return json({ ok: false, error: 'Modelos IA no disponibles', details: res.errors }, 502)
    return json({ ok: true, text: res.text, model: res.model, fallbackUsed: res.fallbackUsed })
  }

  if (task === 'summarize') {
    const raw = String(body.text || '').trim()
    const system = 'Eres un asistente clínico. Genera un resumen ejecutivo de máximo 3 líneas en español para la Dra. Paola basado únicamente en los datos proporcionados por la paciente. No emitas diagnósticos definitivos.'
    const res = await generateWithFallback(env, system, raw, { temperature: 0.1, maxOutputTokens: 180 })
    if (!res.configured) return json({ ok: false, unconfigured: true, error: res.error }, 503)
    if (res.failed) return json({ ok: false, error: 'Modelos IA no disponibles', details: res.errors }, 502)
    return json({ ok: true, text: res.text, model: res.model, fallbackUsed: res.fallbackUsed })
  }

  if (task === 'calendar-voice') {
    const command = String(body.command || '').trim()
    if (!command) return json({ error: 'Comando vacío' }, 400)
    const today = String(body.today || '2026-11-11')
    const apptsJson = JSON.stringify((body.appointments || []).slice(0, 40))

    const system = [
      'Eres el motor de control de agenda por voz para un médico especialista en México.',
      `Hoy es ${today}. Convierte horas de 12h a formato 24h HH:MM (ej. "2 pm" -> "14:00", "4 pm" -> "16:00", "10 de la mañana" -> "10:00", "1 pm" -> "13:00").`,
      'Analiza la instrucción de voz del doctor y las citas actuales, y responde EXCLUSIVAMENTE con un objeto JSON válido (sin bloques markdown ```json) con esta estructura:',
      '{"operation":"swap"|"move"|"create"|"cancel","date":"YYYY-MM-DD","slotA":"HH:MM","slotB":"HH:MM","patientAtSlotA":"Nombre opcional","patientAtSlotB":"Nombre opcional","targetId":"id opcional","newTime":"HH:MM opcional","newDate":"YYYY-MM-DD opcional","patient":"Nombre opcional","type":"Primera vez|Seguimiento|Control prenatal|Colposcopía|Revisión mamaria|Ultrasonido|Climaterio","summary":"Resumen breve en español de 1 línea de lo que se aplicó"}',
      'Reglas:',
      '1. Si pide intercambiar dos horas o dos pacientes (ej. "intercambia las de las 4 pm por las 2 pm, Ligia Ramírez a las 2 y Estefanía López a las 4"), usa operation="swap", slotA="14:00", slotB="16:00", y si menciona qué paciente queda en cada hora colócalo en patientAtSlotA y patientAtSlotB.',
      '2. Si pide mover o cambiar una cita a otra hora, usa operation="move", identifica targetId (o patient/slotA) y pon newTime="HH:MM" (y newDate si cambia de día).',
      '3. Si pide agendar o crear una nueva cita, usa operation="create", patient, date, newTime y type.',
      '4. Si pide cancelar una cita, usa operation="cancel" e identifica targetId o slotA o patient.',
      '',
      'CITAS ACTUALES EN AGENDA:',
      apptsJson,
    ].join('\n')

    const res = await generateWithFallback(env, system, command, { temperature: 0, maxOutputTokens: 320 })
    if (!res.configured) return json({ ok: false, unconfigured: true, error: res.error }, 503)
    if (res.failed) return json({ ok: false, error: 'Modelos IA no disponibles', details: res.errors }, 502)

    const clean = res.text.replace(/^```(?:json)?/i, '').replace(/```$/i, '').trim()
    try {
      const plan = JSON.parse(clean)
      return json({ ok: true, plan, model: res.model, fallbackUsed: res.fallbackUsed })
    } catch {
      return json({ ok: false, error: 'Respuesta JSON no válida del modelo', raw: res.text }, 422)
    }
  }

  return json({ error: 'Tarea no soportada' }, 400)
}

async function handleAIHealth(env) {
  if (!env.GEMINI_API_KEY) {
    return json({ status: 'unconfigured', message: 'Falta configurar GEMINI_API_KEY en Cloudflare Secrets', chain: DEFAULT_MODEL_CHAIN })
  }
  const res = await generateWithFallback(env, 'Responde únicamente con la palabra OK.', 'ping', { temperature: 0, maxOutputTokens: 8 })
  if (res.failed) return json({ status: 'error', message: 'Ningún modelo respondió', errors: res.errors }, 502)
  return json({
    status: res.fallbackUsed ? 'fallback' : 'healthy',
    activeModel: res.model,
    primaryModel: res.primaryModel,
    fallbackUsed: !!res.fallbackUsed,
    autoDiscovered: !!res.autoDiscovered,
    checkedAt: new Date().toISOString(),
  })
}

export async function onRequest({ request, env }) {
  const url = new URL(request.url)
  if (url.pathname === '/api/ai' && request.method === 'POST') return handleAI(request, env)
  if (url.pathname === '/api/ai-health' && request.method === 'GET') return handleAIHealth(env)
  if (url.pathname === '/api/calendar/status' && request.method === 'GET') return handleCalendarStatus(env)
  if (url.pathname === '/api/calendar/events' && request.method === 'GET') return handleCalendarEvents(request, env)
  if (url.pathname === '/api/calendar/book' && request.method === 'POST') return handleCalendarBook(request, env)
  return json({ error: 'Not found' }, 404)
}