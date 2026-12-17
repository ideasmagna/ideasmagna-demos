import React, { useEffect, useRef, useState } from 'react'
import {
  ArrowLeft, Microphone, MicrophoneSlash, Cpu, Printer, WhatsappLogo,
  FloppyDisk, Check, Heartbeat, FileText, Prescription, Clock,
  CalendarCheck, Stethoscope, PaperPlaneRight, Plus, BookOpen, ShieldCheck
} from '@phosphor-icons/react'
import { BreastMap } from './BodyMap.jsx'
import {
  BRAND, DEFAULT_LETTERHEAD, HISTORY, RX_GLOSSARY, TODAY_LABEL,
  ZONES_LABEL, BREAST_LABEL,
} from './data.js'
import {
  loadGlossary, loadLetterhead, normalizeMedicalDictation, updateSub,
} from './store.js'
import { AppleCheck, AppleSelect, SafeBoundary } from './ui.jsx'
import { correctMedicalDictationAI } from './lib/ai.js'
import { openCleanPrintPDF, VademecumQuickModal } from './Prescriptions.jsx'

const Body3D = React.lazy(() => import('./Body3D.jsx'))
const isBackZone = z => ['lumbar', 'sacro', 'gluteo-der', 'gluteo-izq', 'muslo-post'].includes(z)

const CHART_STORE_KEY = 'aura-patient-charts-v1'

function loadChartNotes(patKey) {
  try {
    const all = JSON.parse(localStorage.getItem(CHART_STORE_KEY) || '{}')
    return all[patKey] || null
  } catch {
    return null
  }
}

function saveChartNotes(patKey, data) {
  try {
    const all = JSON.parse(localStorage.getItem(CHART_STORE_KEY) || '{}')
    all[patKey] = data
    localStorage.setItem(CHART_STORE_KEY, JSON.stringify(all))
  } catch { /* sin almacenamiento */ }
}

export default function PatientChartView({ patient, preeval, onBack, onMarkPreReviewed, onOpenNewAppt, toast }) {
  const patKey = patient?.id || patient?.name || 'default'
  const saved = loadChartNotes(patKey)

  const [tab, setTab] = useState(preeval && !patient?.visits ? 'preeval' : 'historial')
  const [allergies, setAllergies] = useState(saved?.allergies ?? patient?.allergies ?? 'Ninguna conocida')
  const [entries, setEntries] = useState(() =>
    saved?.entries ||
    (patient?.visits === 0
      ? []
      : HISTORY.default.map((h, idx) => ({
          id: `h-${idx}`,
          date: h.date,
          kind: h.type,
          diagnosis: patient?.tag || h.type,
          note: h.note,
        })))
  )

  /* Nuevo diagnóstico / nota de evolución */
  const [diagTitle, setDiagTitle] = useState('')
  const [diagNote, setDiagNote] = useState('')
  const [noteMic, setNoteMic] = useState(false)
  const noteRecRef = useRef(null)

  /* Receta o Informe directo para esta paciente */
  const [rxKind, setRxKind] = useState('receta')
  const [rxDiag, setRxDiag] = useState(preeval?.motive?.join(', ') || patient?.tag || '')
  const [rxBody, setRxBody] = useState('')
  const [rxNotes, setRxNotes] = useState('')
  const [rxMic, setRxMic] = useState(false)
  const [rxPolishing, setRxPolishing] = useState(false)
  const [rxWarn, setRxWarn] = useState('')
  const [vadOpen, setVadOpen] = useState(false)
  const rxRecRef = useRef(null)

  /* Seguimiento / Plan post-consulta */
  const [planTpl, setPlanTpl] = useState('Plan después de primera consulta')
  const [planText, setPlanText] = useState('1. Seguir indicaciones de receta.\n2. Realizar estudios solicitados.\n3. Control de seguimiento en 3 semanas.')
  const [planAutoRemind, setPlanAutoRemind] = useState(true)
  const [followups, setFollowups] = useState(() => saved?.followups || [])

  useEffect(() => () => {
    noteRecRef.current?.stop?.()
    rxRecRef.current?.stop?.()
  }, [])

  if (!patient) return null

  const persist = (nextEntries, nextFollowups, nextAllergies) => {
    saveChartNotes(patKey, {
      entries: nextEntries ?? entries,
      followups: nextFollowups ?? followups,
      allergies: nextAllergies ?? allergies,
    })
  }

  /* Dictado por voz para nota clínica */
  const toggleNoteMic = () => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition
    if (noteMic) { noteRecRef.current?.stop?.(); setNoteMic(false); return }
    if (!SR) { toast('Su navegador no soporta dictado directo'); return }
    const rec = new SR()
    rec.lang = 'es-MX'
    rec.continuous = true
    rec.interimResults = false
    rec.onresult = ev => {
      let chunk = ''
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        if (ev.results[i].isFinal) chunk += ev.results[i][0].transcript + ' '
      }
      if (chunk.trim()) {
        const { text } = normalizeMedicalDictation(chunk.trim(), loadGlossary(RX_GLOSSARY))
        setDiagNote(prev => (prev ? prev + ' ' : '') + text)
      }
    }
    rec.onerror = () => setNoteMic(false)
    rec.onend = () => setNoteMic(false)
    noteRecRef.current = rec
    rec.start()
    setNoteMic(true)
  }

  /* Guardar diagnóstico en historial de la paciente */
  const saveDiagnosisEntry = e => {
    e.preventDefault()
    if (!diagTitle.trim() && !diagNote.trim()) {
      toast('Escriba o dicte el diagnóstico o la nota de evolución')
      return
    }
    const item = {
      id: 'e-' + Date.now(),
      date: TODAY_LABEL,
      kind: 'Consulta',
      diagnosis: diagTitle.trim() || 'Evolución clínica',
      note: diagNote.trim(),
    }
    const next = [item, ...entries]
    setEntries(next)
    persist(next, followups, allergies)
    if (!rxDiag) setRxDiag(item.diagnosis)
    setDiagTitle('')
    setDiagNote('')
    toast('Diagnóstico guardado en el historial de la paciente')
  }

  /* Dictado por voz para receta / informe */
  const toggleRxMic = () => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition
    if (rxMic) { rxRecRef.current?.stop?.(); setRxMic(false); return }
    if (!SR) { toast('Su navegador no soporta dictado directo'); return }
    const rec = new SR()
    rec.lang = 'es-MX'
    rec.continuous = true
    rec.interimResults = false
    rec.onresult = ev => {
      let chunk = ''
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        if (ev.results[i].isFinal) chunk += ev.results[i][0].transcript + ' '
      }
      if (chunk.trim()) {
        const { text } = normalizeMedicalDictation(chunk.trim(), loadGlossary(RX_GLOSSARY))
        setRxBody(prev => (prev ? prev + ' ' : '') + text)
      }
    }
    rec.onerror = () => setRxMic(false)
    rec.onend = () => setRxMic(false)
    rxRecRef.current = rec
    rec.start()
    setRxMic(true)
  }

  const polishRx = async () => {
    if (!rxBody.trim()) return
    setRxPolishing(true)
    const gl = loadGlossary(RX_GLOSSARY)
    const live = await correctMedicalDictationAI(rxBody, gl)
    setRxPolishing(false)
    if (live.ok && live.text) {
      setRxBody(live.text)
      toast('Ortografía y puntuación clínica corregidas')
      return
    }
    const local = normalizeMedicalDictation(rxBody, gl)
    setRxBody(local.text)
    toast('Texto verificado')
  }

  const insertFromVademecum = item => {
    const existingLines = (rxBody || '').split('\n').filter(Boolean).length
    const detail = [item.dose, item.instructions].filter(Boolean).join(' · ')
    const line = `${existingLines + 1}. ${item.term}${detail ? ` — ${detail}` : ''}`
    setRxBody(prev => (prev ? prev.replace(/\s*$/, '\n') : '') + line)
    toast(`${item.term} agregado a la receta`)
  }

  const recordRxInHistory = channel => {
    const item = {
      id: 'rx-' + Date.now(),
      date: TODAY_LABEL,
      kind: rxKind === 'receta' ? `Receta (${channel})` : `Informe (${channel})`,
      diagnosis: rxDiag || patient.tag || 'Valoración clínica',
      note: rxBody.slice(0, 260),
    }
    const next = [item, ...entries]
    setEntries(next)
    persist(next, followups, allergies)
  }

  const printPatientRx = mode => {
    if (!rxBody.trim()) {
      setRxWarn('Dicte o escriba el contenido antes de emitir el PDF')
      return
    }
    setRxWarn('')
    const lh = loadLetterhead(DEFAULT_LETTERHEAD)
    const folio = (rxKind === 'receta' ? 'RX-' : 'INF-') + String(Date.now()).slice(-4)
    openCleanPrintPDF({
      letterhead: lh,
      docMode: rxKind,
      formatMode: mode,
      patient: { ...patient, allergies },
      vitals: null,
      draft: { diagnosis: rxDiag, meds: rxBody, notes: rxNotes },
      folio,
    })
    recordRxInHistory(mode === 'digital' ? 'PDF Digital' : 'Impresa')
  }

  const sendPatientRxWhatsApp = () => {
    if (!rxBody.trim()) {
      setRxWarn('Dicte o escriba el contenido antes de enviar por WhatsApp')
      return
    }
    setRxWarn('')
    const lh = loadLetterhead(DEFAULT_LETTERHEAD)
    const digits = String(patient.phone || '').replace(/\D/g, '')
    const fullPhone = digits ? (digits.length === 10 ? '52' + digits : digits) : ''
    const title = rxKind === 'receta' ? 'RECETA MÉDICA DIGITAL' : 'INFORME MÉDICO CLÍNICO'
    const text = [
      `*${title} · ${lh.clinicName}*`,
      `*${lh.doctorName}* (Céd. Prof. ${lh.cedulaProf})`,
      `Paciente: *${patient.name}*${patient.docId ? ` (${patient.docId})` : ''}`,
      `Fecha: ${TODAY_LABEL}, 2026`,
      '',
      rxDiag ? `*Diagnóstico:* ${rxDiag}\n` : '',
      rxBody,
      rxNotes ? `\n*Indicaciones:*\n${rxNotes}` : '',
      '',
      `📞 ${lh.phoneMain} · WhatsApp: ${lh.whatsapp}`,
    ].filter(Boolean).join('\n')

    window.open(`https://wa.me/${fullPhone}?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer')
    recordRxInHistory('WhatsApp')
    toast(`${rxKind === 'receta' ? 'Receta' : 'Informe'} enviado a WhatsApp y registrado en el historial`)
  }

  const sendFollowupPlan = e => {
    e.preventDefault()
    if (!planText.trim()) return
    const item = {
      id: 'fl-' + Date.now(),
      date: TODAY_LABEL,
      title: planTpl,
      text: planText.trim(),
      autoRemind: planAutoRemind,
    }
    const nextF = [item, ...followups]
    setFollowups(nextF)
    persist(entries, nextF, allergies)
    toast(`Plan de seguimiento enviado al WhatsApp de ${patient.name.split(' ')[0]}`)
  }

  const preMotives = Array.isArray(preeval?.motive) ? preeval.motive : []
  const preZones = Array.isArray(preeval?.zones) ? preeval.zones : []
  const preBreast = Array.isArray(preeval?.breast) ? preeval.breast : []

  return (
    <div className="chart-shell anim-in">
      {/* Cabecera compacta y limpia */}
      <div className="chart-top">
        <button type="button" className="link" onClick={onBack}>
          <ArrowLeft size={16} weight="bold" /> Pacientes
        </button>

        <div className="chart-head-row">
          <div>
            <h1>{patient.name}</h1>
            {patient.docId && (
              <div className="chart-meta-line">
                <span>{patient.docId}{patient.curp ? ` · ${patient.curp}` : ''}</span>
              </div>
            )}
          </div>
        </div>

        {/* Navegación plana por pestañas (sin tarjetas sueltas) */}
        <div className="chart-tabs" role="tablist">
          <button type="button" className={tab === 'historial' ? 'on' : ''} onClick={() => setTab('historial')}>
            Historial y diagnóstico
          </button>
          <button type="button" className={tab === 'receta' ? 'on' : ''} onClick={() => setTab('receta')}>
            Receta e informe
          </button>
          <button type="button" className={tab === 'seguimiento' ? 'on' : ''} onClick={() => setTab('seguimiento')}>
            Seguimiento
          </button>
          {preeval && (
            <button type="button" className={tab === 'preeval' ? 'on' : ''} onClick={() => setTab('preeval')}>
              Preevaluación 3D
            </button>
          )}
        </div>
      </div>

      {/* Cuerpo plano unificado de máximo aprovechamiento */}
      <div className="chart-body">
        {tab === 'historial' && (
          <div className="chart-two-col">
            <div className="chart-section">
              <div className="chart-sec-head">
                <h3>Historial clínico ({entries.length})</h3>
              </div>

              {entries.length === 0 ? (
                <p className="muted" style={{ fontSize: 13.5 }}>Primera consulta registrada. Agregue su primer diagnóstico abajo.</p>
              ) : (
                <div className="chart-timeline">
                  {entries.map(item => (
                    <div className="chart-tl-item" key={item.id}>
                      <div className="chart-tl-top">
                        <b>{item.diagnosis}</b>
                        <span>{item.date} · {item.kind}</span>
                      </div>
                      {item.note && <p>{item.note}</p>}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <form className="chart-section" onSubmit={saveDiagnosisEntry}>
              <div className="chart-sec-head">
                <h3>Nuevo diagnóstico o nota de evolución</h3>
                <button
                  type="button"
                  className={'btn sm ' + (noteMic ? 'danger-soft' : 'glass')}
                  onClick={toggleNoteMic}
                >
                  {noteMic ? <MicrophoneSlash size={15} weight="fill" /> : <Microphone size={15} weight="fill" style={{ color: '#0CBCAD' }} />}
                  {noteMic ? 'Detener' : 'Dictar nota'}
                </button>
              </div>

              <label className="lbl" style={{ marginTop: 4 }}>Diagnóstico / Impresión clínica</label>
              <input
                className="inp"
                placeholder="Ej. Control prenatal semana 24 / Cervicovaginitis…"
                value={diagTitle}
                onChange={e => setDiagTitle(e.target.value)}
              />

              <label className="lbl">Nota clínica y hallazgos</label>
              <textarea
                className="inp"
                rows="3"
                placeholder="Dicte o escriba evolución, exploración física o estudios solicitados…"
                value={diagNote}
                onChange={e => setDiagNote(e.target.value)}
              />

              <div className="chart-inline-row">
                <div style={{ flex: 1 }}>
                  <label className="lbl" style={{ marginTop: 0 }}>Alergias registradas</label>
                  <input
                    className="inp"
                    value={allergies}
                    onChange={e => { setAllergies(e.target.value); persist(entries, followups, e.target.value) }}
                    placeholder="Ninguna conocida"
                  />
                </div>
                <button type="submit" className="btn primary-glow" style={{ alignSelf: 'flex-end' }}>
                  <FloppyDisk size={16} weight="fill" /> Guardar en historial
                </button>
              </div>
            </form>
          </div>
        )}

        {tab === 'receta' && (
          <div className="chart-section">
            <div className="chart-sec-head">
              <div className="seg">
                <button type="button" className={rxKind === 'receta' ? 'on' : ''} onClick={() => setRxKind('receta')}>
                  <Prescription size={15} weight="bold" /> Receta
                </button>
                <button type="button" className={rxKind === 'informe' ? 'on' : ''} onClick={() => setRxKind('informe')}>
                  <FileText size={15} weight="bold" /> Informe
                </button>
              </div>

              <button
                type="button"
                className="btn beige sm"
                onClick={() => setVadOpen(true)}
              >
                <BookOpen size={15} weight="bold" /> Vademécum
              </button>

              <button
                type="button"
                className="btn glass sm"
                onClick={polishRx}
                disabled={rxPolishing || !rxBody.trim()}
              >
                <Cpu size={15} weight="bold" style={{ color: '#0CBCAD' }} />
                {rxPolishing ? 'Corrigiendo…' : 'Corregir puntuación IA'}
              </button>
            </div>

            <button
              type="button"
              className={'rx-primary-mic' + (rxMic ? ' rec' : '')}
              style={{ width: '100%', marginBottom: 12 }}
              onClick={toggleRxMic}
            >
              {rxMic ? (
                <>
                  <MicrophoneSlash size={20} weight="fill" />
                  <span>Detener dictado</span>
                  <span className="wave-bars"><i /><i /><i /><i /></span>
                </>
              ) : (
                <>
                  <Microphone size={20} weight="fill" />
                  <span>{rxKind === 'receta' ? `Dictar receta para ${patient.name.split(' ')[0]}` : `Dictar informe para ${patient.name.split(' ')[0]}`}</span>
                </>
              )}
            </button>

            <textarea
              className="inp rx-main-editor"
              rows="8"
              placeholder={rxKind === 'receta' ? 'Dicte o escriba aquí los medicamentos, dosis y duración…' : 'Dicte o escriba los hallazgos y conclusiones del informe…'}
              value={rxBody}
              onChange={e => { setRxBody(e.target.value); if (rxWarn) setRxWarn('') }}
            />

            <div className="lh-2col" style={{ marginTop: 12 }}>
              <div>
                <label className="lbl" style={{ marginTop: 0 }}>Diagnóstico en la hoja</label>
                <input className="inp" value={rxDiag} onChange={e => setRxDiag(e.target.value)} placeholder="Ej. Control ginecológico" />
              </div>
              <div>
                <label className="lbl" style={{ marginTop: 0 }}>Indicaciones adicionales (opcional)</label>
                <input className="inp" value={rxNotes} onChange={e => setRxNotes(e.target.value)} placeholder="Ej. Control en 15 días / datos de alarma" />
              </div>
            </div>

            {rxWarn && (
              <div className="rx-inline-warn" role="alert">
                <ShieldCheck size={20} weight="fill" style={{ color: '#34D399', flexShrink: 0 }} />
                <span>{rxWarn}</span>
              </div>
            )}

            <div className="rx-bottom-actions" style={{ marginTop: rxWarn ? 10 : 16 }}>
              <button type="button" className="btn glass" onClick={() => printPatientRx('print')}>
                <Printer size={17} weight="bold" /> Imprimir físico / PDF
              </button>
              <button type="button" className="btn glass" onClick={() => printPatientRx('digital')}>
                <FileText size={17} weight="bold" /> PDF Digital
              </button>
              <button type="button" className="btn wa" onClick={sendPatientRxWhatsApp}>
                <WhatsappLogo size={18} weight="fill" /> Enviar por WhatsApp
              </button>
            </div>
          </div>
        )}

        {tab === 'seguimiento' && (
          <div className="chart-two-col">
            <form className="chart-section" onSubmit={sendFollowupPlan}>
              <div className="chart-sec-head">
                <h3>Enviar plan de seguimiento</h3>
              </div>

              <label className="lbl" style={{ marginTop: 4 }}>Tipo de plan</label>
              <AppleSelect
                value={planTpl}
                onChange={setPlanTpl}
                options={['Plan después de primera consulta', 'Indicaciones post colposcopía', 'Control prenatal', 'Seguimiento de estudios']}
              />

              <label className="lbl">Indicaciones para WhatsApp</label>
              <textarea
                className="inp"
                rows="4"
                value={planText}
                onChange={e => setPlanText(e.target.value)}
              />

              <AppleCheck
                checked={planAutoRemind}
                onChange={setPlanAutoRemind}
                label="Programar recordatorio automático de control"
              />

              <div className="btns" style={{ justifyContent: 'flex-end', marginTop: 14 }}>
                <button type="submit" className="btn wa">
                  <PaperPlaneRight size={16} weight="fill" /> Enviar plan por WhatsApp
                </button>
              </div>
            </form>

            <div className="chart-section">
              <div className="chart-sec-head">
                <h3>Seguimientos registrados</h3>
              </div>
              {followups.length === 0 ? (
                <p className="muted" style={{ fontSize: 14 }}>
                  Aún no hay planes enviados hoy a {patient.name.split(' ')[0]}.
                </p>
              ) : (
                <div className="chart-timeline">
                  {followups.map(f => (
                    <div className="chart-tl-item" key={f.id}>
                      <div className="chart-tl-top">
                        <b>{f.title}</b>
                        <span>{f.date}</span>
                      </div>
                      <p>{f.text}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {tab === 'preeval' && preeval && (
          <div className="chart-two-col">
            <div className="chart-section">
              <div className="chart-sec-head">
                <h3>Mapa anatómico y dolor</h3>
                <span className="muted" style={{ fontSize: 13 }}>Folio {preeval.folio}</span>
              </div>

              {preZones.length > 0 && (
                <SafeBoundary
                  fallback={
                    <div style={{ padding: 16, background: '#F8FAFC', borderRadius: 12 }}>
                      <b>Zonas señaladas por la paciente:</b>
                      <p style={{ margin: '6px 0 0' }}>{preZones.map(z => ZONES_LABEL[z] || z).join(', ')}</p>
                    </div>
                  }
                >
                  <React.Suspense fallback={<div className="b3d-stage" style={{ height: 300 }} />}>
                    <Body3D
                      key={preeval.folio}
                      readOnly
                      compact
                      height={300}
                      selected={preZones}
                      initialView={preZones.every(isBackZone) ? 'back' : 'front'}
                    />
                  </React.Suspense>
                </SafeBoundary>
              )}

              {preBreast.length > 0 && (
                <div style={{ marginTop: 12 }}>
                  <BreastMap selected={preBreast} readOnly size={220} />
                </div>
              )}

              {!preZones.length && !preBreast.length && (
                <div style={{ padding: '32px 12px', textAlign: 'center', color: 'var(--muted)' }}>
                  <Stethoscope size={26} weight="duotone" style={{ display: 'block', margin: '0 auto 6px' }} />
                  Sin zonas de dolor marcadas
                </div>
              )}
            </div>

            <div className="chart-section">
              <div className="chart-sec-head">
                <h3>Síntesis de preconsulta</h3>
                <button
                  type="button"
                  className="btn primary-glow sm"
                  onClick={() => {
                    onMarkPreReviewed?.(preeval)
                    toast('Preevaluación marcada como revisada')
                  }}
                >
                  <Check size={14} weight="bold" /> Marcar revisada
                </button>
              </div>

              {preeval.summary && (
                <p style={{ margin: '0 0 14px', fontSize: 14.5, lineHeight: 1.6, color: '#494949' }}>
                  {preeval.summary}
                </p>
              )}

              {preMotives.length > 0 && <div className="kv"><span>Motivo</span><b>{preMotives.join(', ')}</b></div>}
              {preeval.intensity > 0 && <div className="kv"><span>Intensidad</span><b>{preeval.intensity}/10</b></div>}
              {preZones.length > 0 && <div className="kv"><span>Zonas</span><b>{preZones.map(z => ZONES_LABEL[z] || z).join(', ')}</b></div>}
              {preBreast.length > 0 && <div className="kv"><span>Mama</span><b>{preBreast.map(b => BREAST_LABEL[b] || b).join(', ')}</b></div>}
              {preeval.profile?.fechaNacimiento && preeval.profile.fechaNacimiento !== '—' && <div className="kv"><span>Fecha de nacimiento</span><b>{preeval.profile.fechaNacimiento}</b></div>}
              {preeval.profile?.estadoCivil && preeval.profile.estadoCivil !== '—' && <div className="kv"><span>Estado civil / Ocupación</span><b>{preeval.profile.estadoCivil}{preeval.profile?.ocupacion && preeval.profile.ocupacion !== '—' ? ` · ${preeval.profile.ocupacion}` : ''}</b></div>}
              {preeval.profile?.recomendadoPor && preeval.profile.recomendadoPor !== '—' && <div className="kv"><span>Recomendado por</span><b>{preeval.profile.recomendadoPor}</b></div>}
              <div className="kv"><span>Embarazo</span><b>{preeval.profile?.embarazo || '—'}</b></div>
              <div className="kv"><span>Última regla</span><b>{preeval.profile?.regla || '—'}</b></div>
              {preeval.profile?.ciclos && preeval.profile.ciclos !== '—' && <div className="kv"><span>Ciclos / Sangrado</span><b>{preeval.profile.ciclos}</b></div>}
              {preeval.profile?.colicos && <div className="kv"><span>Cólicos menstruales</span><b>{preeval.profile.colicos}</b></div>}
              {preeval.profile?.metodo && preeval.profile.metodo !== '—' && <div className="kv"><span>Planificación familiar</span><b>{preeval.profile.metodo}</b></div>}
              <div className="kv"><span>Condiciones</span><b>{preeval.profile?.enfermedades || '—'}</b></div>
              {(preeval.profile?.fuma || preeval.profile?.alcohol) && <div className="kv"><span>Hábitos</span><b>Tabaco: {preeval.profile?.fuma || 'No'} · Alcohol: {preeval.profile?.alcohol || 'No'}</b></div>}
              <div className="kv"><span>Alergias</span><b>{preeval.profile?.alergias || '—'}</b></div>
              {preeval.history?.familia && preeval.history.familia !== '—' && <div className="kv"><span>Antecedentes familiares</span><b>{preeval.history.familia}</b></div>}
              {preeval.history?.menarca && preeval.history.menarca !== '—' && <div className="kv"><span>Menarca / Vida sexual</span><b>{preeval.history.menarca}{preeval.history?.vidaSexual ? ` · VSA: ${preeval.history.vidaSexual}` : ''}</b></div>}
              <div className="kv"><span>Embarazos / Cirugías</span><b>{preeval.history?.embarazos || '0'} · {preeval.history?.cirugias || 'Ninguna'}</b></div>
              <div className="kv"><span>Papanicolaou</span><b>{preeval.history?.papanicolaou || '—'}</b></div>
              {preeval.history?.mastografia && preeval.history.mastografia !== '—' && <div className="kv"><span>Mastografía / US mamario</span><b>{preeval.history.mastografia}</b></div>}
              {preeval.note && <div className="kv"><span>Nota paciente</span><b>“{preeval.note}”</b></div>}
            </div>
          </div>
        )}
      </div>

      <VademecumQuickModal open={vadOpen} onClose={() => setVadOpen(false)} onInsert={insertFromVademecum} />
    </div>
  )
}
