/**
 * Cliente frontend hacia el Cloudflare Worker (/api/ai y /api/ai-health).
 * La clave GEMINI_API_KEY nunca toca el navegador.
 * Incluye intérprete local determinista de respaldo para comandos de agenda por voz.
 */

export async function askAssistantAI(message, kb) {
  try {
    const res = await fetch('/api/ai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ task: 'chat', message, kb }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok || !data.ok) return { ok: false, unconfigured: !!data.unconfigured }
    return data
  } catch {
    return { ok: false, offline: true }
  }
}

export async function correctMedicalDictationAI(text, glossary) {
  try {
    const res = await fetch('/api/ai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ task: 'rx-correct', text, glossary }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok || !data.ok) return { ok: false, unconfigured: !!data.unconfigured }
    return data
  } catch {
    return { ok: false, offline: true }
  }
}

export async function checkAIHealth() {
  try {
    const res = await fetch('/api/ai-health', { method: 'GET' })
    const data = await res.json().catch(() => ({}))
    return data
  } catch {
    return { status: 'offline', message: 'Endpoint /api/ai-health no disponible en local' }
  }
}

const WORD_NUMS = {
  una: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6,
  siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12,
}

function normalizeText(s = '') {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
}

function to24h(rawH, rawM = 0, meridiem = '') {
  let h = Number(rawH)
  const m = Number(rawM || 0)
  const mer = meridiem.toLowerCase()
  if (mer.includes('p') || mer.includes('tarde') || mer.includes('noche')) {
    if (h < 12) h += 12
  } else if (mer.includes('a') || mer.includes('manana')) {
    if (h === 12) h = 0
  } else {
    // En horario de consultorio (09:00 a 20:00), horas de 1 a 8 sin sufijo suelen ser PM (13:00 a 20:00)
    if (h >= 1 && h <= 8) h += 12
  }
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

function extractTimesFromText(command) {
  const clean = normalizeText(command)
    .replace(/\b(una|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce)\b/g, m => String(WORD_NUMS[m] || m))

  const found = []
  const rx = /(?:a\s+las?\s+|de\s+las?\s+|por\s+las?\s+|con\s+las?\s+)?(\b[01]?\d|2[0-3])(?::([0-5]\d)|\s+y\s+media)?\s*(am|a\.m\.|pm|p\.m\.|de la manana|de la tarde|de la noche)?\b/gi
  let match
  while ((match = rx.exec(clean)) !== null) {
    const rawNum = Number(match[1])
    const hasContext = /(a\s+las?|de\s+las?|por\s+las?|con\s+las?)/.test(match[0]) || !!match[2] || !!match[3] || /media/.test(match[0])
    if (!hasContext) continue
    if (rawNum < 1 || rawNum > 23) continue
    const mins = /media/.test(match[0]) ? 30 : Number(match[2] || 0)
    const t = to24h(rawNum, mins, match[3] || '')
    if (!found.includes(t)) found.push(t)
  }
  return found
}

function titleCaseName(str = '') {
  return str
    .trim()
    .split(/\s+/)
    .map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ')
}

export function parseVoiceCalendarLocal(command, appointments = [], today = '2026-11-11') {
  const norm = normalizeText(command)
  const times = extractTimesFromText(command)

  // 1. Intercambio (swap)
  if (/(intercambi|cambi.*por|viceversa|enroque)/.test(norm) && times.length >= 2) {
    const [t1, t2] = times
    // Soportar tanto dígitos ("a las 2") como palabras ("a las dos") del micrófono
    const cmdDigits = command.replace(/\b(una|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce)\b/gi, m => String(WORD_NUMS[m.toLowerCase()] || m))
    const assignRx = /([\p{L}]+(?:\s+[\p{L}]+){1,2})\s+a\s+las?\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)?/giu
    const explicit = {}
    let m
    while ((m = assignRx.exec(cmdDigits)) !== null) {
      const candidate = m[1].replace(/^(y|e|con|a|de|por|viceversa)\s+/i, '').trim()
      if (candidate.split(/\s+/).length >= 2 && !/pacientes|citas|horas|las|los/i.test(candidate)) {
        const targetTime = to24h(m[2], m[3] || 0, m[4] || '')
        explicit[targetTime] = titleCaseName(candidate)
      }
    }

    return {
      operation: 'swap',
      date: today,
      slotA: t1,
      slotB: t2,
      patientAtSlotA: explicit[t1] || null,
      patientAtSlotB: explicit[t2] || null,
      summary: `Se intercambiaron los horarios ${t1} y ${t2} en la agenda.`,
    }
  }

  // 2. Cancelar
  if (/(cancel|elimina|borra|quita)/.test(norm)) {
    const dayAppts = appointments.filter(a => a.date === today)
    const byPatient = dayAppts.find(a => norm.includes(normalizeText(a.patient)))
    const byTime = times[0] ? dayAppts.find(a => a.time === times[0]) : null
    const target = byPatient || byTime
    if (target) {
      return {
        operation: 'cancel',
        date: today,
        targetId: target.id,
        slotA: target.time,
        patient: target.patient,
        summary: `Cita de ${target.patient} (${target.time}) cancelada.`,
      }
    }
  }

  // 3. Mover / Reagendar
  if (/(muev|pasa|reagend|corre|cambia)/.test(norm) && times.length >= 1) {
    const dayAppts = appointments.filter(a => a.date === today)
    const byPatient = dayAppts.find(a => norm.includes(normalizeText(a.patient)))
    if (byPatient) {
      const destTime = times[times.length - 1]
      return {
        operation: 'move',
        date: today,
        targetId: byPatient.id,
        slotA: byPatient.time,
        newTime: destTime,
        patient: byPatient.patient,
        summary: `${byPatient.patient} pasó de las ${byPatient.time} a las ${destTime}.`,
      }
    }
    if (times.length >= 2) {
      const origin = dayAppts.find(a => a.time === times[0])
      if (origin) {
        return {
          operation: 'move',
          date: today,
          targetId: origin.id,
          slotA: times[0],
          newTime: times[1],
          patient: origin.patient,
          summary: `${origin.patient} pasó de las ${times[0]} a las ${times[1]}.`,
        }
      }
    }
  }

  // 4. Crear / Agendar nueva cita
  if (/(agend|crea|programa|anota|nueva cita|registra)/.test(norm) && times.length >= 1) {
    const nameMatch = command.match(/(?:agenda(?:r)?|programa(?:r)?|anota(?:r)?|registra(?:r)?)\s+(?:a\s+)?([A-ZÁÉÍÓÚÑa-záéíóúñ]+(?:\s+[A-ZÁÉÍÓÚÑa-záéíóúñ]+){1,2})/i)
    const patient = nameMatch ? titleCaseName(nameMatch[1]) : 'Paciente por confirmar'
    return {
      operation: 'create',
      date: today,
      newTime: times[0],
      patient,
      type: /colposcop/i.test(norm) ? 'Colposcopía' : /prenatal|embaraz/i.test(norm) ? 'Control prenatal' : /mama/i.test(norm) ? 'Revisión mamaria' : /seguimiento/i.test(norm) ? 'Seguimiento' : 'Primera vez',
      summary: `Nueva cita agendada para ${patient} a las ${times[0]}.`,
    }
  }

  return null
}

export async function parseVoiceCalendarCommand(command, appointments, today) {
  const localPlan = parseVoiceCalendarLocal(command, appointments, today)
  try {
    const res = await fetch('/api/ai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        task: 'calendar-voice',
        command,
        today,
        appointments: appointments.map(a => ({
          id: a.id,
          date: a.date,
          time: a.time,
          patient: a.patient,
          type: a.type,
        })),
      }),
    })
    const data = await res.json().catch(() => ({}))
    if (res.ok && data.ok && data.plan?.operation) {
      // Combinar asignaciones explícitas locales si la IA omitió algún nombre explícito
      if (data.plan.operation === 'swap' && localPlan?.operation === 'swap') {
        data.plan.patientAtSlotA = data.plan.patientAtSlotA || localPlan.patientAtSlotA
        data.plan.patientAtSlotB = data.plan.patientAtSlotB || localPlan.patientAtSlotB
      }
      return { ok: true, plan: data.plan, model: data.model, source: 'ai' }
    }
  } catch { /* usar respaldo local */ }

  if (localPlan) {
    return { ok: true, plan: localPlan, source: 'local' }
  }
  return { ok: false, error: 'No se identificó el horario o paciente en la instrucción. Ejemplo: "Intercambia las pacientes de las 4 pm por las 2 pm".' }
}
