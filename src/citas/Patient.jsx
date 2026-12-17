import React, { Suspense, useEffect, useRef, useState } from 'react'
import {
  WhatsappLogo, Heartbeat, PaperPlaneRight, Cpu, ShieldCheck,
  LockKey, Clock, Stethoscope, ArrowLeft, ArrowRight, Check,
  WarningCircle, FileText, UploadSimple, ArrowsClockwise, ListBullets, X
} from '@phosphor-icons/react'
import { BreastMap } from './BodyMap.jsx'
const Body3D = React.lazy(() => import('./Body3D.jsx'))
import { BRAND, DOCTORS, CLINIC, FREE_SLOTS, KB, ZONES_LABEL, BREAST_LABEL, DEFAULT_PREEVAL_TEXTS } from './data.js'
import { addSub, updateSub, loadCustomKB, loadPreevalTexts, nextFolio, nowLabel } from './store.js'
import { AppleCheck, Chips, Modal, SafeBoundary } from './ui.jsx'
import { askAssistantAI } from './lib/ai.js'
import { fetchPublicDoctorBySlug, submitPublicPreevaluationToDB } from './lib/supabase.js'

const T = () => {
  const d = new Date()
  return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0')
}
const kb = q => loadCustomKB(KB).flatMap(c => c.items).find(i => i.q === q)?.a || ''

const MAPS_URL = 'https://www.google.com/maps/search/?api=1&query=Hospital+Angeles+del+Pedregal+Camino+Santa+Teresa+1055+CDMX'

const TRIAGE_PREGNANT = [
  'Sangrado o salida de líquido vaginal',
  'Contracciones o el abdomen se pone duro de manera constante',
  'Dolor de cabeza, Zumbido de oídos o ves manchas negras o lucecitas',
  'Fiebre',
  'El bebé se mueve menos o no se mueve',
  'Otro (desarrollar)',
]

const TRIAGE_NOT_PREGNANT = [
  'Sangrado abundante',
  'Dolor pélvico/abdominal súbito e intenso',
  'Fiebre',
  'Desmayo/mareo/debilidad',
]

/* ---------------- Chat de WhatsApp Minimalista ---------------- */
function Chat({ doc, onOpenPreeval, pendingFolio, clearPending, goDoctor, onCaseCreated }) {
  const [msgs, setMsgs] = useState([])
  const [typing, setTyping] = useState(false)
  const [text, setText] = useState('')
  const [sheet, setSheet] = useState(null)
  const [privacyModal, setPrivacyModal] = useState(false)
  const [ctx, setCtx] = useState({
    name: '', folio: null, priority: 'normal', slotLabel: '',
    visitType: '', awaitingInput: null, triagePregnant: null,
  })
  const bodyRef = useRef(null)

  const say = (list, delay = 480) => {
    setTyping(true)
    setTimeout(() => {
      setTyping(false)
      setMsgs(m => [...m.map(x => ({ ...x, old: true })), ...list.map(x => ({ from: 'a', time: T(), ...x }))])
    }, delay)
  }
  const me = t => setMsgs(m => [...m.map(x => ({ ...x, old: true })), { from: 'p', text: t, time: T() }])

  const start = () => {
    setMsgs([])
    say([{
      text: `¡Bienvenida a ${BRAND.name}! Soy la asistente virtual de ${doc.name}. ¿Cómo te puedo ayudar hoy?`,
      buttons: [
        { label: 'Agendar cita', act: 'agendar' },
        { label: 'Ubicación', act: 'ubicacion' },
        { label: 'Costos', act: 'faq:¿Cuánto cuesta la consulta?' },
        { label: 'Tienes una urgencia/emergencia', act: 'triage' },
        { label: 'Ver aviso de privacidad', act: 'aviso' },
      ],
    }], 350)
  }

  useEffect(() => { if (!pendingFolio) start() }, [])
  useEffect(() => { bodyRef.current && (bodyRef.current.scrollTop = bodyRef.current.scrollHeight) }, [msgs, typing])

  useEffect(() => {
    if (!pendingFolio) return
    const { folio, name, priority } = pendingFolio
    const currentSlot = ctx.slotLabel
    setCtx(c => ({ ...c, name, folio, priority }))
    clearPending()
    setMsgs(m => [...m.map(x => ({ ...x, old: true })), { from: 'p', text: `Listo, completé mi formulario de preconsulta (${folio})`, time: T() }])
    if (currentSlot) {
      updateSub(folio, { booked: currentSlot, doctorId: doc.id, doctorName: doc.name })
      say([
        {
          text: `¡Gracias, ${name.split(' ')[0] || 'bienvenida'}! ${doc.name} ya recibió tu historia clínica básica y tu cita quedó confirmada para el ${currentSlot} en ${BRAND.name} (${doc.room}).`,
          ai: true,
          link: { label: 'Abrir ubicación en Google Maps', url: MAPS_URL },
          demo: [
            { label: 'Ver en Panel Especialista →', act: 'go-doc' },
            { label: 'Simular recordatorio 24h', act: 'recordatorio' },
          ],
        },
      ], 650)
    } else {
      say([
        { text: `¡Gracias, ${name.split(' ')[0] || 'bienvenida'}! ${doc.name} ya tiene tu resumen clínico.`, ai: true },
        {
          text: priority === 'alta'
            ? 'Por tus síntomas, te priorizamos los espacios más próximos en Google Calendar:'
            : 'Elige el horario que mejor te acomode en Google Calendar:',
          buttons: slotButtons(),
        },
      ], 650)
    }
  }, [pendingFolio])

  const slotButtons = () => FREE_SLOTS.slice(0, 3).map((s, i) => ({ label: s.label, act: 'slot:' + i }))

  const triggerUrgencyAlert = (symptomLabel, pregnantFlag) => {
    const folio = nextFolio()
    addSub({
      folio,
      doctorId: doc.id,
      doctorName: doc.name,
      name: ctx.name || 'Paciente Urgencia (WhatsApp)',
      age: 30,
      date: nowLabel(),
      priority: 'alta',
      booked: null,
      reviewed: false,
      demo: true,
      motive: ['Urgencia médica (Triage)'],
      zones: [],
      breast: [],
      intensity: 9,
      symptoms: [symptomLabel],
      profile: { embarazo: pregnantFlag ? 'Sí' : 'No', regla: '—', ciclos: '—', metodo: '—', enfermedades: '—', alergias: 'Por confirmar' },
      history: { embarazos: '—', cirugias: '—', papanicolaou: '—', familia: '—' },
      worries: [],
      note: `Triage de urgencias: ${symptomLabel}`,
      studies: [],
      summary: `ALERTA URGENTE (${pregnantFlag ? 'Paciente embarazada' : 'No embarazada'}): refiere "${symptomLabel}". Se indicó acudir a Urgencias del Hospital Ángeles del Pedregal o llamar al 911.`,
    })
    onCaseCreated?.()
    setCtx(c => ({ ...c, awaitingInput: null }))
    return say([
      {
        text: `Ya enviamos un mensaje urgente con el resumen completo de tus síntomas ("${symptomLabel}") a ${doc.name} para valoración inmediata.`,
        tag: 'Alerta enviada al médico',
      },
      {
        text: `Por seguridad, acude de inmediato al servicio de Urgencias del Hospital Ángeles del Pedregal (Camino Santa Teresa 1055, CDMX) o llama al 911.`,
        tag: 'Protocolo médico fijo',
        link: { label: 'Abrir Hospital Ángeles del Pedregal en Google Maps', url: MAPS_URL },
        demo: [
          { label: 'Ver alerta en Panel Doctora →', act: 'go-doc' },
          { label: 'Reiniciar chat', act: 'reset' },
        ],
      },
    ])
  }

  const act = (a, label) => {
    if (a === 'aviso') { setPrivacyModal(true); return }
    if (label) me(label)

    if (a === 'ubicacion') {
      return say([{
        text: `${CLINIC.place} · ${doc.room}.\n${CLINIC.address}`,
        link: { label: 'Ver ubicación en Google Maps', url: MAPS_URL },
        buttons: [{ label: 'Agendar cita', act: 'agendar' }, { label: 'Costos', act: 'faq:¿Cuánto cuesta la consulta?' }],
      }])
    }

    /* ---- MENÚ DE URGENCIAS (TRIAGE · DIAGRAMA 2) ---- */
    if (a === 'triage' || a === 'urg-si') {
      return say([{
        text: 'Menú de urgencias (Triage). Para orientarte de inmediato: ¿estás embarazada?',
        tag: 'Triage de urgencias',
        buttons: [
          { label: 'Sí, estoy embarazada', act: 'triage-emb-si' },
          { label: 'No estoy embarazada', act: 'triage-emb-no' },
        ],
      }])
    }
    if (a === 'triage-emb-si') {
      setCtx(c => ({ ...c, triagePregnant: true }))
      return say([{
        text: '¿Cuál es el síntoma o urgencia que presentas?',
        tag: 'Triage obstétrico',
        buttons: TRIAGE_PREGNANT.map((s, idx) => ({
          label: s,
          act: s.startsWith('Otro') ? 'triage-otro' : `triage-sym:si:${idx}`,
        })),
      }])
    }
    if (a === 'triage-emb-no') {
      setCtx(c => ({ ...c, triagePregnant: false }))
      return say([{
        text: '¿Cuál es el síntoma o urgencia que presentas?',
        tag: 'Triage ginecológico',
        buttons: TRIAGE_NOT_PREGNANT.map((s, idx) => ({
          label: s,
          act: s.startsWith('Otro') ? 'triage-otro' : `triage-sym:no:${idx}`,
        })),
      }])
    }
    if (a === 'triage-otro') {
      setCtx(c => ({ ...c, awaitingInput: 'triage-other' }))
      return say([{
        text: 'Por favor descríbeme brevemente tus síntomas en un mensaje para enviárselos de inmediato al médico:',
        tag: 'Triage de urgencias',
      }])
    }
    if (a.startsWith('triage-sym:')) {
      const [, flag, idxStr] = a.split(':')
      const isPreg = flag === 'si'
      const sym = (isPreg ? TRIAGE_PREGNANT : TRIAGE_NOT_PREGNANT)[Number(idxStr)] || 'Síntoma de urgencia'
      return triggerUrgencyAlert(sym, isPreg)
    }

    /* ---- FLUJO DE AGENDAR CITA (DIAGRAMA 1) ---- */
    if (a === 'agendar') {
      return say([{
        text: `Con gusto agendamos tu cita con ${doc.name}. ¿Es consulta de primera vez o ya eres paciente?`,
        buttons: [
          { label: 'Consulta de primera vez', act: 'agendar-primera' },
          { label: 'Ya soy paciente', act: 'agendar-subsecuente' },
        ],
      }])
    }
    if (a === 'agendar-primera') {
      setCtx(c => ({ ...c, visitType: 'primera' }))
      return say([{
        text: `Estos son los próximos espacios disponibles en Google Calendar con ${doc.name}. Elige fecha y hora:`,
        ai: true,
        buttons: slotButtons(),
      }])
    }
    if (a === 'agendar-subsecuente') {
      setCtx(c => ({ ...c, visitType: 'subsecuente' }))
      return say([{
        text: `¡Qué gusto saludarte de nuevo! Estos son los espacios disponibles en Google Calendar con ${doc.name}:`,
        ai: true,
        buttons: slotButtons(),
      }])
    }
    if (a === 'llenar') { onOpenPreeval(); return }
    if (a === 'horarios') {
      return say([{ text: `Horarios disponibles en Google Calendar con ${doc.name}:`, ai: true, buttons: slotButtons() }])
    }
    if (a.startsWith('slot:')) {
      const s = FREE_SLOTS[Number(a.split(':')[1])]
      setCtx(c => ({ ...c, slotLabel: s.label }))

      if (ctx.folio) {
        updateSub(ctx.folio, { booked: s.label, doctorId: doc.id, doctorName: doc.name })
        onCaseCreated?.()
        return say([{
          text: `¡Cita confirmada con ${doc.name}! Fecha y horario: ${s.label} en ${BRAND.name} (${doc.room}). Te enviaremos un recordatorio 24 h antes.`,
          link: { label: 'Ver ubicación en Google Maps', url: MAPS_URL },
          demo: [
            { label: 'Ver en Panel Especialista →', act: 'go-doc' },
            { label: 'Simular recordatorio 24h', act: 'recordatorio' },
          ],
        }])
      }

      if (ctx.visitType === 'subsecuente') {
        return say([{
          text: `Apartamos tu espacio el ${s.label}. ¿Cuál es el motivo de tu consulta?`,
          buttons: [
            { label: 'Control / Seguimiento', act: 'sub-mot:Control y seguimiento' },
            { label: 'Control prenatal', act: 'sub-mot:Control prenatal' },
            { label: 'Revisión anual / Papanicolaou', act: 'sub-mot:Revisión anual' },
            { label: 'Revisión de estudios', act: 'sub-mot:Revisión de estudios' },
          ],
        }])
      }

      // Consulta de primera vez: al agendar redirige al formulario de preconsulta (datos, privacidad e historia básica)
      return say([{
        text: `Apartamos tu espacio el ${s.label}. Para finalizar tu cita de primera vez, completa tu formulario de preconsulta (datos personales, aviso de privacidad e historia clínica básica):`,
        cta: { label: 'Completar formulario de preconsulta', act: 'llenar' },
        demo: [{ label: 'Simular recordatorio 24h', act: 'recordatorio' }],
      }])
    }
    if (a.startsWith('sub-mot:')) {
      const motiveText = a.slice(8)
      const whenTxt = ctx.slotLabel || FREE_SLOTS[0].label
      const folio = nextFolio()
      addSub({
        folio,
        doctorId: doc.id,
        doctorName: doc.name,
        name: 'Paciente Subsecuente (WhatsApp)',
        age: 34,
        date: nowLabel(),
        priority: 'normal',
        booked: whenTxt,
        reviewed: false,
        demo: true,
        motive: [motiveText],
        zones: [],
        breast: [],
        intensity: 0,
        symptoms: [],
        profile: { embarazo: 'No especificado', regla: '—', ciclos: '—', metodo: '—', enfermedades: '—', alergias: 'Ninguna' },
        history: { embarazos: '—', cirugias: '—', papanicolaou: '—', familia: '—' },
        worries: [],
        note: `Paciente subsecuente · Motivo: ${motiveText}`,
        studies: [],
        summary: `Paciente subsecuente agendada el ${whenTxt} con ${doc.name}. Motivo: ${motiveText}.`,
      })
      setCtx(c => ({ ...c, folio }))
      onCaseCreated?.()
      return say([{
        text: `¡Cita confirmada con ${doc.name}!\nFecha y hora: ${whenTxt}\nMotivo: ${motiveText}\nUbicación: ${CLINIC.place} (${doc.room}), ${CLINIC.address}.`,
        link: { label: 'Abrir ubicación en Google Maps', url: MAPS_URL },
        demo: [
          { label: 'Ver en Panel Especialista →', act: 'go-doc' },
          { label: 'Simular recordatorio 24h', act: 'recordatorio' },
        ],
      }])
    }
    if (a === 'go-doc') { goDoctor?.(); return }
    if (a === 'recordatorio') {
      const whenTxt = ctx.slotLabel || FREE_SLOTS[0].label
      return say([{
        text: `Recordatorio automático: tienes cita con ${doc.name} el ${whenTxt} en ${CLINIC.place} (${doc.room}), ${CLINIC.address}. ¿Confirmas tu asistencia?`,
        tag: 'Plantilla oficial Meta',
        link: { label: 'Ver ubicación en Google Maps', url: MAPS_URL },
        buttons: [{ label: 'Confirmo asistencia', act: 'confirmo' }, { label: 'Reagendar', act: 'horarios' }],
      }])
    }
    if (a === 'confirmo') {
      const whenTxt = ctx.slotLabel || FREE_SLOTS[0].label
      return say([{
        text: `¡Excelente! Tu cita del ${whenTxt} con ${doc.name} (${doc.room}) quedó confirmada. Te esperamos en ${CLINIC.address}.`,
        link: { label: 'Abrir ubicación en Google Maps', url: MAPS_URL },
        demo: [{ label: 'Ver en Panel Doctora →', act: 'go-doc' }, { label: 'Reiniciar chat', act: 'reset' }],
      }])
    }
    if (a === 'reset') {
      setCtx({ name: '', folio: null, priority: 'normal', slotLabel: '', visitType: '', awaitingInput: null, triagePregnant: null })
      return start()
    }
    if (a.startsWith('faq:')) {
      const q = a.slice(4)
      return say([{ text: kb(q), ai: true, buttons: [{ label: 'Agendar cita', act: 'agendar' }, { label: 'Más dudas', act: 'otra' }] }])
    }
    if (a === 'otra') {
      return say([{
        text: 'Elige un tema o escríbeme con tus palabras:',
        list: {
          button: 'Preguntas frecuentes',
          rows: [
            { label: 'Horarios de atención', act: 'faq:¿Cuál es el horario?' },
            { label: 'Formas de pago', act: 'faq:¿Qué formas de pago aceptan?' },
            { label: 'Preparación colposcopía', act: 'faq:¿Cómo me preparo para la colposcopía?' },
            { label: 'Ubicación exacta', act: 'ubicacion' },
            { label: 'Costos de consulta', act: 'faq:¿Cuánto cuesta la consulta?' },
          ],
        },
      }])
    }
  }

  const send = async e => {
    e.preventDefault()
    const t = text.trim(); if (!t) return
    setText(''); me(t)
    const s = t.toLowerCase()

    if (ctx.awaitingInput === 'triage-other') {
      return triggerUrgencyAlert(t, !!ctx.triagePregnant)
    }

    if (/(desmay|mucho sangr|sangrado abundante|fiebre|no puedo respirar|líquido|liquido|contracciones|zumbido|lucecitas|no se mueve)/.test(s)) {
      return act('triage')
    }

    // Intentamos primero IA real en Cloudflare Worker (/api/ai)
    setTyping(true)
    const live = await askAssistantAI(t, loadCustomKB(KB))
    if (live.ok && live.text) {
      setTyping(false)
      const wantsSlot = /(cita|agendar|horario|espacio|consulta|disponib)/i.test(t + ' ' + live.text)
      setMsgs(m => [
        ...m.map(x => ({ ...x, old: true })),
        {
          from: 'a',
          time: T(),
          text: live.text,
          ai: true,
          tag: live.urgent ? 'Protocolo médico fijo' : `IA real · ${live.model}`,
          buttons: live.urgent ? undefined : (wantsSlot ? slotButtons() : [{ label: 'Agendar cita', act: 'agendar' }, { label: 'Más dudas', act: 'otra' }]),
        },
      ])
      return
    }
    setTyping(false)

    // Respaldo local si aún no se ha configurado GEMINI_API_KEY
    if (/(cita|agendar|consulta|turno|horario|martes|miércoles|miercoles|jueves|viernes|lunes|sábado|sabado|mañana|tarde)/.test(s)) {
      return say([{ text: 'Con gusto. Estos son los espacios disponibles:', ai: true, buttons: slotButtons() }])
    }
    if (/(dónde|donde|ubicaci|direcci|llegar)/.test(s)) return act('faq:¿Dónde está el consultorio?')
    if (/(cuesta|precio|costo|cobran|valor)/.test(s)) return act('faq:¿Cuánto cuesta la consulta?')
    if (/(pago|tarjeta|transfer)/.test(s)) return act('faq:¿Qué formas de pago aceptan?')
    if (/(abren|atienden)/.test(s)) return act('faq:¿Cuál es el horario?')
    if (/(colposc)/.test(s)) return act('faq:¿Cómo me preparo para la colposcopía?')
    if (/(dolor|tomar|medic|pastilla|ibuprofeno|duele|embaraz|síntoma|sintoma)/.test(s)) {
      return say([{
        text: 'Como es una duda médica, ya se la envié con un resumen al Dr. Alejandro Mendoza para que te responda personalmente. ¿Deseas ir agendando consulta?',
        ai: true,
        buttons: [{ label: 'Agendar cita', act: 'agendar' }],
      }])
    }
    return say([{
      text: 'Puedo agendar, reprogramar tu cita o resolver dudas de ubicación, costos y estudios.',
      ai: true,
      buttons: [{ label: 'Agendar cita', act: 'agendar' }, { label: 'Preguntas frecuentes', act: 'otra' }],
    }])
  }

  return (
    <div className="wa">
      <div className="wa-head">
        <div className="wa-av">MC</div>
        <div className="grow">
          <b>{BRAND.name} · {doc.name.split(' ').slice(0, 2).join(' ')}</b>
          <span>
            <ShieldCheck size={13} weight="fill" />
            {typing ? 'escribiendo…' : BRAND.slogan}
          </span>
        </div>
      </div>

      <div className="wa-body" ref={bodyRef}>
        <div className="wa-day">Hoy</div>
        {msgs.map((m, i) => (
          <React.Fragment key={i}>
            {(m.tag || m.ai) && (
              <div className={'demo-note' + (m.ai ? ' ai' : '')}>
                <Cpu size={12} weight="bold" />
                {m.tag || 'IA en vivo'}
              </div>
            )}
            <div className={'bub ' + (m.from === 'p' ? 'me' : 'them')}>
              <div style={{ whiteSpace: 'pre-wrap' }}>{m.text}</div>
              {m.link && (
                <div className="bub-btns">
                  <a
                    href={m.link.url}
                    target="_blank"
                    rel="noreferrer"
                    style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, width: '100%', padding: '8px 10px', borderRadius: 10, background: 'rgba(12,188,173,0.12)', color: '#047857', fontWeight: 700, fontSize: 12.5, textDecoration: 'none' }}
                  >
                    📍 {m.link.label}
                  </a>
                </div>
              )}
              <div className="bub-time">{m.time}</div>
              {m.cta && (
                <div className="bub-btns">
                  <button onClick={() => act(m.cta.act)}>
                    <Heartbeat size={15} weight="bold" /> {m.cta.label}
                  </button>
                </div>
              )}
              {m.buttons && (
                <div className="bub-btns">
                  {m.buttons.map(b => (
                    <button key={b.label} disabled={m.old} onClick={() => act(b.act, b.label)}>
                      {b.label}
                    </button>
                  ))}
                </div>
              )}
              {m.list && (
                <div className="bub-btns">
                  <button disabled={m.old} onClick={() => setSheet(m.list)}>
                    <ListBullets size={15} weight="bold" /> {m.list.button}
                  </button>
                </div>
              )}
            </div>
            {m.demo && !m.old && (
              <div className="demo-ctl">
                {m.demo.map(b => (
                  <button key={b.label} onClick={() => act(b.act)}>
                    {b.label}
                  </button>
                ))}
              </div>
            )}
          </React.Fragment>
        ))}
        {typing && <div className="bub them typing"><i /><i /><i /></div>}
      </div>

      {sheet && (
        <div className="wa-sheet-bg" onClick={() => setSheet(null)}>
          <div className="wa-sheet" onClick={e => e.stopPropagation()}>
            <div className="wa-sheet-h">
              <b>{sheet.button}</b>
              <button className="icon-btn" onClick={() => setSheet(null)}><X size={14} weight="bold" /></button>
            </div>
            {sheet.rows.map(r => (
              <button key={r.label} className="wa-sheet-opt" onClick={() => { setSheet(null); act(r.act, r.label) }}>
                <span>{r.label}</span>
                <ArrowRight size={14} className="muted" />
              </button>
            ))}
          </div>
        </div>
      )}

      <form className="wa-input" onSubmit={send}>
        <input value={text} onChange={e => setText(e.target.value)} placeholder="Escribe un mensaje…" />
        <button type="submit" aria-label="Enviar"><PaperPlaneRight size={18} weight="fill" /></button>
      </form>

      <Modal open={privacyModal} onClose={() => setPrivacyModal(false)} title="Aviso de Privacidad Simplificado" small>
        <p className="muted" style={{ marginTop: 0 }}>
          El <b>Dr. Alejandro Mendoza</b> es responsable del resguardo de tus datos personales, utilizados únicamente para agendar y preparar tu valoración médica.
        </p>
        <p className="muted">
          En WhatsApp solo se registra tu nombre, número telefónico y horario elegido. Puedes solicitar la eliminación de tus datos en cualquier momento.
        </p>
        <button className="btn primary-glow block" onClick={() => { setPrivacyModal(false); act('acepto', 'Aceptar aviso') }}>
          Aceptar y continuar
        </button>
      </Modal>
    </div>
  )
}

/* ---------------- Preevaluación Clínica Minimalista ---------------- */
const FAMILY_DISEASES = ['Ninguna', 'Diabetes', 'Presión alta', 'Cáncer', 'Otra']
const CIVIL_STATUS = ['Soltera', 'Casada', 'Unión libre', 'Divorciada', 'Viuda']
const CONTRACEPTION = [
  'Ninguno',
  'Preservativo',
  'Pastillas anticonceptivas',
  'Dispositivo intrauterino',
  'Oclusión tubaria bilateral (OTB)',
  'Otro',
]
const MOTIVES = ['Dolor pélvico o menstrual', 'Sangrado irregular o abundante', 'Embarazo', 'Infertilidad y/o deseo de embarazo', 'Bolita o molestia en mama', 'Menopausia', 'Anticoncepción', 'Chequeo anual', 'Segunda opinión']
const DISEASES = ['Ninguna', 'Diabetes', 'Presión alta', 'Tiroides', 'SOP', 'Endometriosis', 'Anemia', 'Cáncer', 'Otros']
const SYMPTOMS = ['Cólico intenso', 'Molestia en relaciones', 'Molestia al orinar', 'Inflamación abdominal', 'Cambio en flujo']
const BREAST_SYM = ['Bolita palpable', 'Dolor localizado', 'Cambio en piel', 'Secreción en pezón']
const SURG = ['Ninguna', 'Cesárea', 'Laparoscopía', 'Histerectomía', 'Cirugía mamaria', 'Otros']
const SCALE = [[0, 'Nulo'], [2, 'Leve'], [4, 'Moderado'], [6, 'Fuerte'], [8, 'Severo'], [10, 'Máximo']]

function calcAgeFromDob(dob) {
  if (!dob) return ''
  const b = new Date(dob + 'T12:00:00')
  if (Number.isNaN(b.getTime())) return ''
  const today = new Date()
  let age = today.getFullYear() - b.getFullYear()
  const m = today.getMonth() - b.getMonth()
  if (m < 0 || (m === 0 && today.getDate() < b.getDate())) age--
  return age >= 0 && age <= 110 ? String(age) : ''
}

function Preeval({ doc, slug, publicMode = false, customTexts = null, onBook, onExit, goDoctor, onCaseCreated }) {
  const txt = customTexts && Object.keys(customTexts).length
    ? { ...DEFAULT_PREEVAL_TEXTS, ...customTexts }
    : loadPreevalTexts(DEFAULT_PREEVAL_TEXTS)
  const motivesList = (txt.motivesList || '').split(',').map(s => s.trim()).filter(Boolean)
  const diseasesList = (txt.diseasesList || '').split(',').map(s => s.trim()).filter(Boolean)
  const activeMotives = motivesList.length ? motivesList : MOTIVES
  const activeDiseases = diseasesList.length ? diseasesList : DISEASES

  const STEPS = ['inicio', 'datos', 'perfil', 'gineco', 'motivo', 'mapa', 'final']
  const [i, setI] = useState(0)
  const [privacyOpen, setPrivacyOpen] = useState(false)
  const [reviewOpen, setReviewOpen] = useState(false)
  const [sub, setSub] = useState(null)
  const [a, setA] = useState({
    consent: true, sign: '',
    name: '', phone: '', dob: '', age: '', civilStatus: 'Soltera', occupation: '', referredBy: '',
    familyHistory: ['Ninguna'], otherFamily: '',
    diseases: ['Ninguna'], otherDiseases: '',
    smokes: 'No', alcohol: 'No', allergies: '',
    surgeries: ['Ninguna'], otherSurgeries: '',
    menarcheAge: '', pregnant: 'No', lastPeriod: '', cycleLength: '', bleedingDays: '',
    hasCramps: 'No', crampsIntensity: 4,
    sexualLife: 'No', sexualStartAge: '',
    pregnancies: '0',
    contraception: 'Ninguno', otherContraception: '',
    lastPap: '', lastPapNever: false,
    lastMammo: '', lastMammoNever: false,
    motive: [], zones: [], breast: [], intensity: 4, symptoms: [], breastSym: [],
    note: '', files: [],
  })

  const set = (k, v) => setA(x => ({ ...x, [k]: v }))
  const step = STEPS[i]
  const mama = a.motive.includes('Bolita o molestia en mama') || a.zones.some(z => z.startsWith('mama-'))
  const scrollTop = () => document.querySelector('.pv-scroll')?.scrollTo(0, 0)
  const go = n => { setI(n); scrollTop() }

  const handleDob = val => {
    const computed = calcAgeFromDob(val)
    setA(x => ({ ...x, dob: val, age: computed || x.age }))
  }

  const canNext = () => {
    if (step === 'datos') return a.consent && a.name.trim().length > 2 && a.phone.trim().length >= 8 && String(a.age).trim().length > 0 && a.sign.trim().length > 2
    if (step === 'motivo') return a.motive.length > 0
    return true
  }

  const finish = () => {
    const priority = (a.intensity ?? 0) >= 7 || (mama && (a.breastSym.includes('Bolita palpable') || a.breast.length > 0)) ? 'alta' : 'normal'
    const zl = a.zones.map(z => ZONES_LABEL[z]).join(', ')
    const familyTxt = [
      ...a.familyHistory.filter(x => x !== 'Otra'),
      ...(a.familyHistory.includes('Otra') ? [a.otherFamily.trim() ? `Otra: ${a.otherFamily.trim()}` : 'Otra'] : []),
    ].join(', ') || 'Ninguna'
    const diseasesTxt = [
      ...a.diseases.filter(x => x !== 'Otros'),
      ...(a.diseases.includes('Otros') ? [a.otherDiseases.trim() ? `Otros: ${a.otherDiseases.trim()}` : 'Otros'] : []),
    ].join(', ') || 'Ninguna'
    const surgeriesTxt = [
      ...a.surgeries.filter(x => x !== 'Otros'),
      ...(a.surgeries.includes('Otros') ? [a.otherSurgeries.trim() ? `Otros: ${a.otherSurgeries.trim()}` : 'Otros'] : []),
    ].join(', ') || 'Ninguna'
    const methodTxt = a.contraception === 'Otro'
      ? (a.otherContraception.trim() ? `Otro: ${a.otherContraception.trim()}` : 'Otro')
      : a.contraception
    const cyclesTxt = [
      a.cycleLength ? `Cada ${a.cycleLength} días` : '',
      a.bleedingDays ? `${a.bleedingDays} días de sangrado` : '',
    ].filter(Boolean).join(' · ') || 'No especificado'
    const papTxt = a.lastPapNever ? 'Nunca' : (a.lastPap || 'No especificado')
    const mammoTxt = a.lastMammoNever ? 'Nunca / No aplica' : (a.lastMammo || 'No especificado')

    const summary = `Paciente de ${a.age} años (${doc.name}). Motivo: ${a.motive.join(', ').toLowerCase()}.` +
      (a.pregnant !== 'No' ? ` Embarazo: ${a.pregnant}.` : '') +
      (a.zones.length ? ` Zona marcada: ${zl.toLowerCase()} (intensidad ${a.intensity}/10).` : '') +
      (a.breast.length ? ` Mapa mamario: ${a.breast.map(b => BREAST_LABEL[b]).join(', ').toLowerCase()}.` : '') +
      (a.symptoms.length ? ` Síntomas: ${a.symptoms.join(', ').toLowerCase()}.` : '')
    const s = {
      folio: nextFolio(),
      doctorId: doc.id,
      doctorName: doc.name,
      name: a.name.trim(),
      phone: a.phone.trim(),
      age: Number(a.age) || a.age,
      date: nowLabel(),
      priority,
      booked: null,
      reviewed: false,
      demo: true,
      motive: a.motive,
      zones: a.zones,
      breast: a.breast,
      intensity: a.zones.length || a.breast.length ? (a.intensity ?? 0) : 0,
      symptoms: [...a.symptoms, ...a.breastSym],
      profile: {
        fechaNacimiento: a.dob || '—',
        estadoCivil: a.civilStatus || '—',
        ocupacion: a.occupation.trim() || '—',
        recomendadoPor: a.referredBy.trim() || '—',
        embarazo: a.pregnant,
        regla: a.lastPeriod || '—',
        ciclos: cyclesTxt,
        colicos: a.hasCramps === 'Sí' ? `Sí (${a.crampsIntensity}/10)` : 'No',
        metodo: methodTxt,
        fuma: a.smokes,
        alcohol: a.alcohol,
        enfermedades: diseasesTxt,
        alergias: a.allergies.trim() || 'Ninguna',
      },
      history: {
        menarca: a.menarcheAge ? `${a.menarcheAge} años` : '—',
        vidaSexual: a.sexualLife === 'Sí' ? (a.sexualStartAge ? `Sí (inicio a los ${a.sexualStartAge} años)` : 'Sí') : 'No',
        embarazos: a.pregnancies,
        cirugias: surgeriesTxt,
        papanicolaou: papTxt,
        mastografia: mammoTxt,
        familia: familyTxt,
      },
      worries: [],
      note: a.note,
      studies: a.files,
      summary,
    }
    addSub(s)
    submitPublicPreevaluationToDB(slug || doc.slug || 'dra-paola', s).catch(() => {})
    setSub(s)
    onCaseCreated?.()
    go(STEPS.length - 1)
  }

  const next = () => {
    if (step === 'mapa') return finish()
    go(i + 1)
  }

  const progress = Math.round((i / (STEPS.length - 1)) * 100)

  return (
    <div className="pv">
      <div className="pv-top">
        {!publicMode
          ? <button className="link" onClick={onExit}><ArrowLeft size={14} weight="bold" /> Chat</button>
          : <span style={{ fontSize: 12, fontWeight: 700, color: '#0CBCAD' }}>{BRAND.name}</span>}
        <div className="pv-brand">Formulario de Preconsulta</div>
        <div className="pv-saved">{i > 0 && step !== 'final' && <><Check size={12} weight="bold" /> Guardado</>}</div>
      </div>
      {step !== 'final' && <div className="pv-bar"><i style={{ width: progress + '%' }} /></div>}

      <div className="pv-scroll">
        {step === 'inicio' && (
          <div className="pv-card">
            <div className="pv-hero">
              <div className="avatar">{doc.initials}</div>
              <div>
                <b>{BRAND.name} · {BRAND.slogan}</b>
                <span>{BRAND.specialties}</span>
              </div>
            </div>
            <div className="badge p sm" style={{ marginBottom: 6 }}>Atención con {doc.name}</div>
            <h2>{txt.welcomeTitle}</h2>
            <p>{txt.welcomeIntro}</p>
            <div className="feature-pills">
              <div className="fpill"><LockKey size={18} weight="duotone" /><span>Cifrado privado y aviso de privacidad</span></div>
              <div className="fpill"><Stethoscope size={18} weight="duotone" /><span>Perfil clínico y antecedentes gineco-obstétricos</span></div>
              <div className="fpill"><Heartbeat size={18} weight="duotone" /><span>Mapa anatómico 3D y estudios recientes</span></div>
            </div>
          </div>
        )}

        {step === 'datos' && (
          <div className="pv-card">
            <div className="pv-tag">1 · Datos personales</div>
            <h2>{txt.contactTitle}</h2>
            <label className="lbl">{txt.nameLabel || 'Nombre completo'}</label>
            <input className="inp" value={a.name} onChange={e => set('name', e.target.value)} placeholder="Ej. Sofía Méndez" />

            <label className="lbl">{txt.phoneLabel || 'WhatsApp'}</label>
            <input className="inp" value={a.phone} onChange={e => set('phone', e.target.value)} placeholder="10 dígitos" inputMode="tel" />

            <div style={{ display: 'grid', gridTemplateColumns: '1.3fr .7fr', gap: 10 }}>
              <div>
                <label className="lbl">Fecha de nacimiento</label>
                <input className="inp" type="date" value={a.dob} onChange={e => handleDob(e.target.value)} />
              </div>
              <div>
                <label className="lbl">Edad</label>
                <input className="inp" value={a.age} onChange={e => set('age', e.target.value.replace(/\D/g, '').slice(0, 2))} inputMode="numeric" placeholder="Años" />
              </div>
            </div>

            <label className="lbl">Estado civil</label>
            <Chips single options={CIVIL_STATUS} value={a.civilStatus} onChange={v => set('civilStatus', v)} />

            <label className="lbl">Ocupación</label>
            <input className="inp" value={a.occupation} onChange={e => set('occupation', e.target.value)} placeholder="Ej. Arquitecta, estudiante, hogar…" />

            <label className="lbl">¿Quién te recomienda?</label>
            <input className="inp" value={a.referredBy} onChange={e => set('referredBy', e.target.value)} placeholder="Nombre de médico, familiar, Instagram, Google…" />

            <div style={{ marginTop: 12 }}>
              <AppleCheck
                checked={a.consent}
                onChange={v => set('consent', v)}
                label={txt.consentLabel}
              />
            </div>
            <label className="lbl">Firma del aviso de privacidad (escribe tu nombre completo)</label>
            <input className="inp sign" value={a.sign} onChange={e => set('sign', e.target.value)} placeholder="Firma con tu nombre completo" />
            <div style={{ marginTop: 8 }}>
              <button type="button" className="link sm" onClick={() => setPrivacyOpen(true)}>
                Ver aviso de privacidad y cifrado →
              </button>
            </div>
          </div>
        )}

        {step === 'perfil' && (
          <div className="pv-card">
            <div className="pv-tag">2 · Perfil clínico</div>
            <h2>Antecedentes y hábitos</h2>

            <label className="lbl">¿Alguien en tu familia padece alguna enfermedad relevante o hereditaria?</label>
            <Chips options={FAMILY_DISEASES} value={a.familyHistory} onChange={v => set('familyHistory', v)} />
            {a.familyHistory.includes('Otra') && (
              <input
                className="inp"
                style={{ marginTop: 8 }}
                value={a.otherFamily}
                onChange={e => set('otherFamily', e.target.value)}
                placeholder="Especifica qué enfermedad hereditaria o familiar…"
              />
            )}

            <label className="lbl">{txt.diseasesLabel || '¿Padeces alguna enfermedad o condición médica?'}</label>
            <Chips options={activeDiseases} value={a.diseases} onChange={v => set('diseases', v)} />
            {a.diseases.includes('Otros') && (
              <textarea
                className="inp"
                style={{ marginTop: 8 }}
                rows="2"
                value={a.otherDiseases}
                onChange={e => set('otherDiseases', e.target.value)}
                placeholder="Describe brevemente qué otras condiciones presentas…"
              />
            )}

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div>
                <label className="lbl">¿Fumas?</label>
                <Chips single options={['No', 'Sí', 'Ocasional']} value={a.smokes} onChange={v => set('smokes', v)} />
              </div>
              <div>
                <label className="lbl">¿Consumes bebidas alcohólicas?</label>
                <Chips single options={['No', 'Ocasional', 'Frecuente']} value={a.alcohol} onChange={v => set('alcohol', v)} />
              </div>
            </div>

            <label className="lbl">Alergias (especificar)</label>
            <input className="inp" value={a.allergies} onChange={e => set('allergies', e.target.value)} placeholder="Medicamentos, alimentos, látex o Ninguna" />

            <label className="lbl">{txt.surgeriesLabel || 'Cirugías previas'}</label>
            <Chips options={SURG} value={a.surgeries} onChange={v => set('surgeries', v)} />
            {a.surgeries.includes('Otros') && (
              <textarea
                className="inp"
                style={{ marginTop: 8 }}
                rows="2"
                value={a.otherSurgeries}
                onChange={e => set('otherSurgeries', e.target.value)}
                placeholder="Indica qué otra cirugía has tenido y el año aproximado…"
              />
            )}
          </div>
        )}

        {step === 'gineco' && (
          <div className="pv-card">
            <div className="pv-tag">3 · Antecedentes gineco-obstétricos</div>
            <h2>Historial ginecológico</h2>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div>
                <label className="lbl">Edad de la primera menstruación</label>
                <input className="inp" value={a.menarcheAge} onChange={e => set('menarcheAge', e.target.value.replace(/\D/g, '').slice(0, 2))} inputMode="numeric" placeholder="Ej. 12" />
              </div>
              <div>
                <label className="lbl">Fecha de inicio de la última menstruación</label>
                <input className="inp" type="date" value={a.lastPeriod} onChange={e => set('lastPeriod', e.target.value)} />
              </div>
            </div>

            <label className="lbl">¿Está embarazada?</label>
            <Chips single options={['Sí', 'No', 'No sé']} value={a.pregnant} onChange={v => set('pregnant', v)} />

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div>
                <label className="lbl">¿Cada cuántos días son tus ciclos?</label>
                <input className="inp" value={a.cycleLength} onChange={e => set('cycleLength', e.target.value)} placeholder="Ej. 28 o irregulares" />
              </div>
              <div>
                <label className="lbl">¿Cuántos días dura el sangrado?</label>
                <input className="inp" value={a.bleedingDays} onChange={e => set('bleedingDays', e.target.value)} placeholder="Ej. 4 a 5 días" />
              </div>
            </div>

            <label className="lbl">¿Tienes cólicos con la menstruación?</label>
            <Chips single options={['No', 'Sí']} value={a.hasCramps} onChange={v => set('hasCramps', v)} />
            {a.hasCramps === 'Sí' && (
              <>
                <label className="lbl">Intensidad del dolor menstrual (0 a 10)</label>
                <div className="scale-grid">
                  {SCALE.map(([n, l]) => (
                    <button type="button" key={n} className={'scale-btn' + (a.crampsIntensity === n ? ' on' : '')} onClick={() => set('crampsIntensity', n)}>
                      <b>{n}</b><small>{l}</small>
                    </button>
                  ))}
                </div>
              </>
            )}

            <label className="lbl">¿Ya iniciaste vida sexual activa?</label>
            <Chips single options={['No', 'Sí']} value={a.sexualLife} onChange={v => set('sexualLife', v)} />
            {a.sexualLife === 'Sí' && (
              <div style={{ marginTop: 8 }}>
                <label className="lbl" style={{ marginTop: 0 }}>¿A los cuántos años?</label>
                <input className="inp" value={a.sexualStartAge} onChange={e => set('sexualStartAge', e.target.value.replace(/\D/g, '').slice(0, 2))} inputMode="numeric" placeholder="Edad de inicio" />
              </div>
            )}

            <label className="lbl">Número de embarazos</label>
            <Chips single options={['0', '1', '2', '3 o más']} value={a.pregnancies} onChange={v => set('pregnancies', v)} />

            <label className="lbl">Método de planificación familiar</label>
            <Chips single options={CONTRACEPTION} value={a.contraception} onChange={v => set('contraception', v)} />
            {a.contraception === 'Otro' && (
              <input
                className="inp"
                style={{ marginTop: 8 }}
                value={a.otherContraception}
                onChange={e => set('otherContraception', e.target.value)}
                placeholder="Especifica tu método anticonceptivo…"
              />
            )}

            <label className="lbl">Fecha de último Papanicolaou (citología cérvico-vaginal)</label>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <input className="inp" type="date" disabled={a.lastPapNever} value={a.lastPap} onChange={e => set('lastPap', e.target.value)} style={{ flex: 1 }} />
              <button type="button" className={'chip' + (a.lastPapNever ? ' on' : '')} onClick={() => set('lastPapNever', !a.lastPapNever)}>Nunca</button>
            </div>

            <label className="lbl">Fecha de última mastografía y/o US mamario</label>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <input className="inp" type="date" disabled={a.lastMammoNever} value={a.lastMammo} onChange={e => set('lastMammo', e.target.value)} style={{ flex: 1 }} />
              <button type="button" className={'chip' + (a.lastMammoNever ? ' on' : '')} onClick={() => set('lastMammoNever', !a.lastMammoNever)}>Nunca</button>
            </div>
          </div>
        )}

        {step === 'motivo' && (
          <div className="pv-card">
            <div className="pv-tag">4 · Motivo y estudios</div>
            <h2>{txt.motiveTitle}</h2>
            <Chips options={activeMotives} value={a.motive} onChange={v => set('motive', v)} />

            <label className="lbl">Estudios realizados recientemente (se pueden adjuntar en PDF o JPEG)</label>
            <label className="drop">
              <input type="file" accept=".pdf,.jpg,.jpeg,.png" multiple onChange={e => set('files', [...a.files, ...Array.from(e.target.files).map(f => f.name)])} />
              <UploadSimple size={22} weight="bold" />
              <b>Adjuntar PDF o JPEG</b>
              <span>{txt.studiesHint || 'Ultrasonidos, laboratorios, mastografía o Papanicolaou'}</span>
            </label>
            {a.files.map(f => (
              <div className="file" key={f}>
                <span><FileText size={15} style={{ verticalAlign: -2 }} /> {f}</span>
                <em>Cifrado</em>
              </div>
            ))}

            <label className="lbl">{txt.noteLabel || '¿Algo más que quieras comentarle a la doctora?'}</label>
            <textarea className="inp" rows="2" value={a.note} onChange={e => set('note', e.target.value)} placeholder="Dudas, síntomas adicionales o medicamentos actuales…" />
          </div>
        )}

        {step === 'mapa' && (
          <div className="pv-card">
            <div className="pv-tag">5 · Mapa 3D (opcional)</div>
            <h2>{txt.mapTitle}</h2>
            <p className="muted">{txt.mapHint}</p>
            <SafeBoundary label="No se pudo cargar el modelo 3D en este navegador">
              <Suspense fallback={<div className="b3d-stage" style={{ height: 370 }}><div className="b3d-loading">Cargando anatomía 3D…</div></div>}>
                <Body3D height={370} selected={a.zones} onToggle={z => set('zones', a.zones.includes(z) ? a.zones.filter(x => x !== z) : [...a.zones, z])} />
              </Suspense>
            </SafeBoundary>

            {a.zones.length > 0 && (
              <div className="chips" style={{ marginTop: 10 }}>
                {a.zones.map(z => <span key={z} className="pill">{ZONES_LABEL[z]}</span>)}
              </div>
            )}

            {mama && (
              <>
                <h3>{txt.breastSectionTitle || 'Detalle mamario'}</h3>
                <BreastMap selected={a.breast} onToggle={z => set('breast', a.breast.includes(z) ? a.breast.filter(x => x !== z) : [...a.breast, z])} />
                <label className="lbl">{txt.breastSymLabel || '¿Qué percibes?'}</label>
                <Chips options={BREAST_SYM} value={a.breastSym} onChange={v => set('breastSym', v)} />
              </>
            )}

            {(a.zones.length > 0 || a.breast.length > 0) && (
              <>
                <label className="lbl">{txt.scaleLabel}</label>
                <div className="scale-grid">
                  {SCALE.map(([n, l]) => (
                    <button type="button" key={n} className={'scale-btn' + (a.intensity === n ? ' on' : '')} onClick={() => set('intensity', n)}>
                      <b>{n}</b><small>{l}</small>
                    </button>
                  ))}
                </div>
                {a.zones.length > 0 && (
                  <>
                    <label className="lbl">{txt.symptomsLabel}</label>
                    <Chips options={SYMPTOMS} value={a.symptoms} onChange={v => set('symptoms', v)} />
                  </>
                )}
              </>
            )}
          </div>
        )}

        {step === 'final' && sub && (
          <div className="pv-card">
            <div className="okmark"><Check size={26} weight="bold" /></div>
            <div className="pv-tag">Folio {sub.folio}</div>
            <h2>{txt.finalTitle}</h2>
            <p>{txt.finalBody}</p>

            <div className={'prio ' + sub.priority}>
              {sub.priority === 'alta'
                ? <><b>Prioridad sugerida: Preferente.</b> Te mostraremos los horarios más cercanos.</>
                : <><b>Lista para confirmar tu cita.</b> Vuelve a WhatsApp para recibir tu confirmación y recordatorio.</>}
            </div>

            {!publicMode ? (
              <>
                <button className="btn wa block" onClick={() => onBook(sub)}>
                  <WhatsappLogo size={18} weight="fill" /> {txt.finalBtn}
                </button>
                <button className="btn glass block" onClick={goDoctor}>
                  Ver cómo llegó al Panel Especialista <ArrowRight size={14} weight="bold" />
                </button>
              </>
            ) : (
              <div className="fpill" style={{ marginBottom: 12 }}>
                <Check size={18} weight="bold" style={{ color: '#0CBCAD' }} />
                <span>Tu información llegó de forma cifrada al expediente de <b>{doc.name}</b>. Ya puedes cerrar esta ventana o regresar a WhatsApp.</span>
              </div>
            )}
            <div style={{ textAlign: 'center', marginTop: 10 }}>
              <button className="link sm" onClick={() => setReviewOpen(true)}>Ver resumen enviado</button>
            </div>
          </div>
        )}
      </div>

      {step !== 'final' && (
        <div className="pv-nav">
          <button className="link" disabled={i === 0} onClick={() => go(i - 1)}>
            <ArrowLeft size={14} weight="bold" /> Atrás
          </button>
          <button className="btn primary-glow" disabled={!canNext()} onClick={next}>
            {step === 'inicio' ? (txt.welcomeBtn || 'Comenzar') : step === 'mapa' ? 'Enviar a la doctora' : 'Continuar'}
            <ArrowRight size={14} weight="bold" />
          </button>
        </div>
      )}

      <Modal open={privacyOpen} onClose={() => setPrivacyOpen(false)} title="Seguridad y Privacidad Médica" small>
        <p className="muted" style={{ marginTop: 0 }}>
          {txt.privacyNotice}
        </p>
        <p className="muted">
          La IA genera un resumen orientativo para agilizar tu consulta; nunca emite diagnósticos automatizados.
        </p>
        <button className="btn glass block" onClick={() => setPrivacyOpen(false)}>Entendido</button>
      </Modal>

      <Modal open={reviewOpen} onClose={() => setReviewOpen(false)} title={`Resumen · ${sub?.folio || ''}`} small>
        {sub && (
          <>
            <div className="kv"><span>Paciente</span><b>{sub.name} ({sub.age} años)</b></div>
            <div className="kv"><span>Motivo</span><b>{sub.motive.join(', ')}</b></div>
            <div className="kv"><span>Intensidad</span><b>{sub.intensity}/10</b></div>
            <div className="aibox" style={{ marginTop: 12 }}>
              <span className="ai-tag"><Cpu size={12} weight="bold" /> Síntesis IA</span>
              <p>{sub.summary}</p>
            </div>
          </>
        )}
      </Modal>
    </div>
  )
}

/* ---------------- Vista Pública Directa de Preconsulta (/p/:slug) ---------------- */
export function PublicPreconsultaView({ slug = 'dra-paola', onGoHome }) {
  const [docInfo, setDocInfo] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    setLoading(true)
    fetchPublicDoctorBySlug(slug).then(row => {
      if (!active) return
      if (row) {
        const clean = (row.full_name || DOCTORS[0].name).replace(/^dr(a)?\.?\s+/i, '').trim()
        const initials = clean.split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase() || 'CM'
        setDocInfo({
          id: row.id,
          slug: row.slug,
          name: row.full_name,
          specialty: row.specialty || DOCTORS[0].specialty,
          room: row.consulting_room || DOCTORS[0].room,
          initials,
          preconsultaTexts: row.preconsulta_texts || null,
        })
      } else {
        const fallback = DOCTORS.find(d => d.id === slug || ('dra-' + d.id) === slug) || DOCTORS[0]
        setDocInfo({ ...fallback, slug, preconsultaTexts: null })
      }
      setLoading(false)
    }).catch(() => {
      if (!active) return
      setDocInfo({ ...DOCTORS[0], slug, preconsultaTexts: null })
      setLoading(false)
    })
    return () => { active = false }
  }, [slug])

  if (loading || !docInfo) {
    return (
      <main className="pt-stage anim-in" style={{ minHeight: '100vh', justifyContent: 'center' }}>
        <div className="pv-card" style={{ maxWidth: 460, textAlign: 'center', padding: 32 }}>
          <p className="muted" style={{ margin: 0 }}>Cargando formulario de preconsulta…</p>
        </div>
      </main>
    )
  }

  return (
    <main className="pt-stage pub-pv-stage anim-in" style={{ minHeight: '100vh', padding: '16px 12px 32px' }}>
      <div className="pub-pv-box" style={{ width: '100%', maxWidth: 540, minHeight: 'calc(100vh - 48px)', background: '#fff', borderRadius: 24, boxShadow: '0 20px 60px rgba(15,23,42,0.08)', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
        <Preeval
          doc={docInfo}
          slug={docInfo.slug}
          publicMode
          customTexts={docInfo.preconsultaTexts}
          onExit={onGoHome}
          onBook={() => {}}
          goDoctor={() => {}}
        />
      </div>
    </main>
  )
}

/* ---------------- Escenario Limpio de Vista Paciente ---------------- */
export default function PatientView({ goDoctor, onCaseCreated }) {
  const [tab, setTab] = useState('wa')
  const [pending, setPending] = useState(null)
  const [pvKey, setPvKey] = useState(0)
  const doc = DOCTORS[0]

  return (
    <main className="pt-stage anim-in">
      <div className="pt-toolbar">
        <div className="seg">
          <button className={tab === 'wa' ? 'on' : ''} onClick={() => setTab('wa')}>
            <WhatsappLogo size={16} weight={tab === 'wa' ? 'fill' : 'regular'} />
            <span>Chat WhatsApp</span>
          </button>
          <button className={tab === 'pv' ? 'on' : ''} onClick={() => setTab('pv')}>
            <Heartbeat size={16} weight={tab === 'pv' ? 'fill' : 'regular'} />
            <span>Preevaluación 3D</span>
          </button>
        </div>
      </div>

      <div className="phone">
        <div className="notch" />
        <div className={'screen' + (tab === 'wa' ? '' : ' hide')}>
          <Chat
            doc={doc}
            onOpenPreeval={() => setTab('pv')}
            pendingFolio={pending}
            clearPending={() => setPending(null)}
            goDoctor={goDoctor}
            onCaseCreated={onCaseCreated}
          />
        </div>
        <div className={'screen' + (tab === 'pv' ? '' : ' hide')}>
          <Preeval
            key={pvKey}
            doc={doc}
            onExit={() => setTab('wa')}
            goDoctor={goDoctor}
            onCaseCreated={onCaseCreated}
            onBook={s => {
              setPending({ folio: s.folio, name: s.name, priority: s.priority })
              setTab('wa')
              setPvKey(k => k + 1)
            }}
          />
        </div>
      </div>
    </main>
  )
}
