import { createClient } from '@supabase/supabase-js'

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || 'https://tqvagevvhdisjrgzbbvk.supabase.co'
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || ''

export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY)

export const supabase = isSupabaseConfigured
  ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
      },
    })
  : null

export async function signInWithSupabase(email, password) {
  if (!supabase) return { mode: 'demo', user: { email } }
  const { data, error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) throw error
  return { mode: 'live', user: data.user }
}

export async function signInWithGoogle() {
  if (!supabase) return { mode: 'demo' }
  const redirectTo = `${window.location.origin}/#/doctora/hoy`
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo,
      scopes: 'https://www.googleapis.com/auth/calendar https://www.googleapis.com/auth/drive.file',
      queryParams: { access_type: 'offline', prompt: 'consent' },
    },
  })
  if (error) throw error
  return { mode: 'live', url: data?.url }
}

export async function signOutFromSupabase() {
  if (!supabase) return
  await supabase.auth.signOut().catch(() => {})
}

export async function hasActiveSupabaseSession() {
  if (!supabase) return false
  const { data } = await supabase.auth.getSession()
  return Boolean(data?.session)
}

export async function getActiveDoctorRow() {
  if (!supabase) return null
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null
  const { data } = await supabase
    .from('doctors')
    .select('*')
    .eq('auth_user_id', user.id)
    .maybeSingle()
  return data || null
}

export async function syncDoctorPrefsToDB(patch) {
  if (!supabase) return
  const doc = await getActiveDoctorRow()
  if (!doc) return
  await supabase.from('doctors').update(patch).eq('id', doc.id)
}

/* Sincronización sin duplicados de plantillas y vademécum con Supabase */
export async function syncRxTemplateToDB(tpl) {
  if (!supabase) return
  const doc = await getActiveDoctorRow()
  if (!doc) return
  const { data: existing } = await supabase
    .from('rx_templates')
    .select('id')
    .eq('doctor_id', doc.id)
    .eq('title', tpl.title)
    .maybeSingle()

  const payload = {
    doctor_id: doc.id,
    title: tpl.title,
    category: tpl.category,
    diagnosis: tpl.diagnosis,
    medications: tpl.meds,
    care_notes: tpl.notes,
    updated_at: new Date().toISOString(),
  }
  if (existing?.id) {
    await supabase.from('rx_templates').update(payload).eq('id', existing.id)
  } else {
    await supabase.from('rx_templates').insert(payload)
  }
}

export async function syncGlossaryTermToDB(entry) {
  if (!supabase) return
  const doc = await getActiveDoctorRow()
  if (!doc) return
  await supabase.from('rx_glossary').insert({
    doctor_id: doc.id,
    term: entry.term,
    category: entry.category,
    default_dose: entry.dose,
    phonetic_aliases: entry.aliases || [],
  })
}

/* =====================================================================
   SINCRONIZACIÓN COMPLETA MULTI-DOCTOR EN VIVO (CON M DE MI)
   ===================================================================== */

export async function fetchDoctorWorkspace() {
  if (!supabase) return null
  const doc = await getActiveDoctorRow()
  if (!doc) return null

  const [preRes, apptRes, patRes, rxRes, glRes, kbRes] = await Promise.all([
    supabase.from('preevaluations').select('*').eq('doctor_id', doc.id).order('created_at', { ascending: false }).limit(100),
    supabase.from('appointments').select('*').eq('doctor_id', doc.id).order('starts_at', { ascending: true }).limit(200),
    supabase.from('patients').select('*').eq('doctor_id', doc.id).order('created_at', { ascending: false }).limit(200),
    supabase.from('rx_templates').select('*').eq('doctor_id', doc.id).order('updated_at', { ascending: false }),
    supabase.from('rx_glossary').select('*').eq('doctor_id', doc.id).order('created_at', { ascending: false }),
    supabase.from('chatbot_kb').select('*').eq('doctor_id', doc.id).order('updated_at', { ascending: false }),
  ])

  const preevals = (preRes.data || []).map(row => ({
    folio: row.folio,
    doctorId: 'paola',
    doctorDbId: row.doctor_id,
    doctorName: doc.full_name,
    name: row.patient_name,
    age: row.age || '',
    date: row.created_at ? new Date(row.created_at).toLocaleDateString('es-MX', { day: '2-digit', month: 'short' }) : 'Hoy',
    priority: row.priority || 'normal',
    booked: null,
    reviewed: Boolean(row.reviewed),
    motive: row.motives || [],
    zones: row.body_zones || [],
    breast: row.breast_zones || [],
    intensity: row.pain_intensity || 0,
    symptoms: row.symptoms || [],
    profile: row.profile_data || {},
    history: row.history_data || {},
    note: row.patient_note || '',
    summary: row.ai_summary || '',
    studies: [],
    fromCloud: true,
  }))

  const appointments = (apptRes.data || []).map(row => {
    const dt = row.starts_at ? new Date(row.starts_at) : new Date()
    const dateStr = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`
    const timeStr = `${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`
    return {
      id: row.id,
      date: dateStr,
      time: timeStr,
      patient: row.patient_name,
      phone: row.patient_phone || '',
      type: row.appointment_type || 'Consulta',
      status: row.status || 'confirmada',
      googleEventId: row.google_event_id || null,
      fromCloud: true,
    }
  })

  return {
    doctor: doc,
    preevals,
    appointments,
    patients: patRes.data || [],
    rxTemplates: rxRes.data || [],
    glossary: glRes.data || [],
    kb: kbRes.data || [],
  }
}

export async function saveAppointmentToDB(appt) {
  if (!supabase) return null
  const doc = await getActiveDoctorRow()
  if (!doc) return null
  try {
    const startsAt = new Date(`${appt.date}T${appt.time || '10:00'}:00`).toISOString()
    const { data, error } = await supabase
      .from('appointments')
      .insert({
        doctor_id: doc.id,
        patient_name: appt.patient,
        patient_phone: appt.phone || null,
        appointment_type: appt.type || 'Consulta',
        starts_at: startsAt,
        duration_min: appt.durationMin || 30,
        status: appt.status || 'confirmada',
        source: appt.source || 'panel',
      })
      .select('id')
      .single()
    if (error) return null
    return data?.id || null
  } catch {
    return null
  }
}

export async function updateAppointmentStatusInDB(id, patch) {
  if (!supabase || !id || !/^[0-9a-f-]{36}$/i.test(String(id))) return
  const payload = {}
  if (patch.status) payload.status = patch.status
  if (patch.date && patch.time) {
    payload.starts_at = new Date(`${patch.date}T${patch.time}:00`).toISOString()
  }
  if (!Object.keys(payload).length) return
  await supabase.from('appointments').update(payload).eq('id', id).catch(() => {})
}

export async function deleteAppointmentInDB(id) {
  if (!supabase || !id || !/^[0-9a-f-]{36}$/i.test(String(id))) return
  await supabase.from('appointments').delete().eq('id', id).catch(() => {})
}

export async function markPreevalReviewedInDB(folio, reviewed = true) {
  if (!supabase || !folio) return
  await supabase.from('preevaluations').update({ reviewed }).eq('folio', folio).catch(() => {})
}

/* Acceso público seguro por slug del consultorio (ej. /#/p/dra-paola) */
export async function fetchPublicDoctorBySlug(slug) {
  if (!supabase || !slug) return null
  try {
    const { data, error } = await supabase.rpc('doctor_public_profile', { p_slug: slug })
    if (error || !data) return null
    return data
  } catch {
    return null
  }
}

export async function submitPublicPreevaluationToDB(slug, sub) {
  if (!supabase || !slug) return { ok: false, localOnly: true }
  try {
    const { data, error } = await supabase.rpc('submit_public_preevaluation', {
      p_slug: slug,
      p_payload: {
        folio: sub.folio,
        name: sub.name,
        age: String(sub.age || ''),
        priority: sub.priority,
        motive: sub.motive || [],
        zones: sub.zones || [],
        breast: sub.breast || [],
        intensity: sub.intensity || 0,
        symptoms: sub.symptoms || [],
        profile: sub.profile || {},
        history: sub.history || {},
        note: sub.note || '',
        summary: sub.summary || '',
      },
    })
    if (error || !data?.ok) return { ok: false, error: error?.message || data?.error }
    return { ok: true, folio: data.folio, id: data.id }
  } catch (e) {
    return { ok: false, error: e.message }
  }
}
