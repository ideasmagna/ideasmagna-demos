const KEY = 'demo-paola-envios-v1'
const RX_KEY = 'demo-paola-rx-templates-v1'
const GL_KEY = 'demo-paola-rx-glossary-v1'
const KB_KEY = 'demo-paola-kb-v1'
const DOCS_KEY = 'demo-paola-kb-docs-v1'
const LH_KEY = 'aura-doctor-letterhead-v1'
const PV_TXT_KEY = 'aura-preconsulta-texts-v1'
const PROFILE_KEY = 'aura-doctor-profile-v1'

export function loadDoctorProfile(fallback = {}) {
  try {
    const raw = localStorage.getItem(PROFILE_KEY)
    return raw ? { ...fallback, ...JSON.parse(raw) } : fallback
  } catch { return fallback }
}
export function saveDoctorProfile(profile) {
  try { localStorage.setItem(PROFILE_KEY, JSON.stringify(profile)) } catch { /* sin almacenamiento */ }
  return profile
}

export function loadPreevalTexts(fallback = {}) {
  try {
    const raw = localStorage.getItem(PV_TXT_KEY)
    return raw ? { ...fallback, ...JSON.parse(raw) } : fallback
  } catch { return fallback }
}
export function savePreevalTexts(texts) {
  try { localStorage.setItem(PV_TXT_KEY, JSON.stringify(texts)) } catch { /* sin almacenamiento */ }
  return texts
}

export function loadLetterhead(fallback = {}) {
  try {
    const raw = localStorage.getItem(LH_KEY)
    return raw ? { ...fallback, ...JSON.parse(raw) } : fallback
  } catch { return fallback }
}
export function saveLetterhead(cfg) {
  try { localStorage.setItem(LH_KEY, JSON.stringify(cfg)) } catch { /* sin almacenamiento */ }
  return cfg
}

export function loadSubs() {
  try { return JSON.parse(localStorage.getItem(KEY) || '[]') } catch { return [] }
}
export function saveSubs(list) {
  try { localStorage.setItem(KEY, JSON.stringify(list)) } catch { /* sin almacenamiento */ }
}
export function addSub(sub) {
  const list = loadSubs().filter(s => s.folio !== sub.folio)
  list.unshift(sub); saveSubs(list); return list
}
export function updateSub(folio, patch) {
  const list = loadSubs().map(s => (s.folio === folio ? { ...s, ...patch } : s))
  saveSubs(list); return list
}

export function loadRxTemplates(fallback = []) {
  try {
    const raw = localStorage.getItem(RX_KEY)
    return raw ? JSON.parse(raw) : fallback
  } catch { return fallback }
}
export function saveRxTemplates(list) {
  try { localStorage.setItem(RX_KEY, JSON.stringify(list)) } catch { /* nada */ }
  return list
}

export function loadGlossary(fallback = []) {
  try {
    const raw = localStorage.getItem(GL_KEY)
    return raw ? JSON.parse(raw) : fallback
  } catch { return fallback }
}
export function saveGlossary(list) {
  try { localStorage.setItem(GL_KEY, JSON.stringify(list)) } catch { /* nada */ }
  return list
}

export function loadCustomKB(fallback = []) {
  try {
    const raw = localStorage.getItem(KB_KEY)
    return raw ? JSON.parse(raw) : fallback
  } catch { return fallback }
}
export function saveCustomKB(list) {
  try { localStorage.setItem(KB_KEY, JSON.stringify(list)) } catch { /* nada */ }
  return list
}

export function loadKbDocs() {
  try {
    return JSON.parse(localStorage.getItem(DOCS_KEY) || '[]')
  } catch { return [] }
}
export function saveKbDocs(list) {
  try { localStorage.setItem(DOCS_KEY, JSON.stringify(list)) } catch { /* nada */ }
  return list
}

/* Genera variantes fonéticas comunes en español médico sin alterar el término real */
export function buildPhoneticAliases(term) {
  const clean = term.trim().toLowerCase()
  const noAcc = clean.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  const set = new Set([noAcc])
  set.add(noAcc.replace(/z/g, 's'))
  set.add(noAcc.replace(/c([ei])/g, 's$1'))
  set.add(noAcc.replace(/qu/g, 'k'))
  set.add(noAcc.replace(/k/g, 'qu'))
  set.add(noAcc.replace(/v/g, 'b'))
  if (noAcc.length > 7) {
    const mid = Math.floor(noAcc.length / 2)
    set.add(noAcc.slice(0, mid) + ' ' + noAcc.slice(mid))
  }
  set.delete(clean)
  return Array.from(set).filter(Boolean)
}

/* Compara el dictado con la Base de Conocimiento Médica y corrige SOLO términos médicos sin alterar la frase */
export function normalizeMedicalDictation(text, glossary = []) {
  if (!text) return { text: '', matches: [] }
  let out = text
  const matches = []

  const escapeRx = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

  glossary.forEach(item => {
    const target = item.term
    const allVariants = Array.from(new Set([
      ...(item.aliases || []),
      ...buildPhoneticAliases(target),
      target.toLowerCase(),
    ])).filter(Boolean).sort((a, b) => b.length - a.length)

    allVariants.forEach(alias => {
      const rx = new RegExp(`(?<![\\p{L}])(${escapeRx(alias)})(?![\\p{L}])`, 'giu')
      out = out.replace(rx, found => {
        if (found !== target) {
          if (!matches.some(m => m.to === target)) {
            matches.push({ from: found, to: target, dose: item.dose })
          }
          return target
        }
        return target
      })
    })
  })

  return { text: out, matches }
}

export function resetDemo() {
  try {
    localStorage.removeItem(KEY)
    localStorage.removeItem(RX_KEY)
    localStorage.removeItem(GL_KEY)
    localStorage.removeItem(KB_KEY)
    localStorage.removeItem(DOCS_KEY)
    localStorage.removeItem('aura-doctor-appts-v1')
    localStorage.removeItem('aura-doctor-appts-v2')
    localStorage.removeItem(LH_KEY)
    localStorage.removeItem(PV_TXT_KEY)
    localStorage.removeItem(PROFILE_KEY)
  } catch { /* nada */ }
}
export function nextFolio() {
  return 'PI-' + (1044 + loadSubs().length)
}
export function nowLabel() {
  const d = new Date()
  return 'Hoy · ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0')
}
