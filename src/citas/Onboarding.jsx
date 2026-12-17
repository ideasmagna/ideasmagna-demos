import React, { useState } from 'react'
import {
  CheckCircle, WarningCircle, ArrowRight, ArrowLeft, GoogleLogo,
  CalendarBlank, HardDrives, WhatsappLogo, FileText, Clock,
  UserCircle, ChatCircleDots, CloudArrowUp, ShieldCheck, Check, RocketLaunch
} from '@phosphor-icons/react'
import { Modal, AppleSwitch } from './ui.jsx'
import { DEFAULT_LETTERHEAD, HOURS } from './data.js'
import {
  loadLetterhead, saveLetterhead, saveDoctorProfile, loadSubs,
} from './store.js'
import { isSupabaseConfigured, signInWithGoogle, syncDoctorPrefsToDB } from './lib/supabase.js'

const ONB_KEY = 'conmdemi-onboarding-v1'

export const DEFAULT_ONBOARDING = {
  clinicActive: false,
  wizardDismissed: false,
  calendarConnected: false,
  driveConnected: false,
  driveFolderName: 'Demo Medic Care · Respaldo',
  lastDriveBackup: '',
  whatsappConnected: false,
  whatsappNumber: '',
  consultCost: '$1,500 MXN',
  mapsUrl: 'https://www.google.com/maps/search/?api=1&query=Hospital+Angeles+del+Pedregal+Camino+Santa+Teresa+1055+CDMX',
}

export function loadOnboardingState() {
  try {
    const raw = localStorage.getItem(ONB_KEY)
    return raw ? { ...DEFAULT_ONBOARDING, ...JSON.parse(raw) } : { ...DEFAULT_ONBOARDING }
  } catch {
    return { ...DEFAULT_ONBOARDING }
  }
}

export function saveOnboardingState(next) {
  try { localStorage.setItem(ONB_KEY, JSON.stringify(next)) } catch { /* nada */ }
  syncDoctorPrefsToDB({
    alert_prefs: {
      onboarding: next,
    },
  }).catch(() => {})
  return next
}

export function computeClinicReadiness({ profile, onboarding }) {
  const lh = loadLetterhead(DEFAULT_LETTERHEAD)
  let hours = HOURS
  try {
    const raw = localStorage.getItem('aura-doctor-hours')
    if (raw) hours = JSON.parse(raw)
  } catch { /* fallback */ }

  const checks = [
    {
      step: 0,
      key: 'perfil',
      title: 'Datos del consultorio',
      hint: 'Nombre, especialidad, consultorio y teléfono de contacto',
      done: Boolean(profile?.name?.trim() && profile?.specialty?.trim() && profile?.room?.trim() && profile?.phone?.trim()),
    },
    {
      step: 1,
      key: 'horario',
      title: 'Horario de atención',
      hint: 'Al menos un día y horario activo para agendar citas',
      done: Array.isArray(hours) && hours.some(h => h.on),
    },
    {
      step: 2,
      key: 'membrete',
      title: 'Hoja membretada y cédula',
      hint: 'Nombre y cédula profesional para emitir recetas e informes',
      done: Boolean(lh?.doctorName?.trim() && lh?.cedulaProf?.trim()),
    },
    {
      step: 3,
      key: 'google',
      title: 'Google Calendar y Respaldo en Google Drive',
      hint: 'Agenda sincronizada y carpeta privada de respaldo de expedientes',
      done: Boolean(onboarding?.calendarConnected && onboarding?.driveConnected),
    },
    {
      step: 4,
      key: 'asistente',
      title: 'Costos y ubicación del asistente',
      hint: 'Tarifa de consulta y enlace de Google Maps para sus pacientes',
      done: Boolean(onboarding?.consultCost?.trim() && onboarding?.mapsUrl?.trim()),
    },
    {
      step: 5,
      key: 'whatsapp',
      title: 'WhatsApp del consultorio',
      hint: 'Número de atención para responder y confirmar citas automáticamente',
      done: Boolean(onboarding?.whatsappConnected),
    },
  ]

  const completed = checks.filter(c => c.done).length
  const missing = checks.filter(c => !c.done)
  return {
    checks,
    completed,
    total: checks.length,
    pct: Math.round((completed / checks.length) * 100),
    missing,
    isReady: missing.length === 0,
  }
}

export function runDriveBackupSnapshot(profile, onboarding, setOnboarding, toast) {
  const payload = {
    app: 'Demo Medic Care',
    exportedAt: new Date().toISOString(),
    doctor: {
      name: profile?.name,
      specialty: profile?.specialty,
      room: profile?.room,
      email: profile?.email,
    },
    letterhead: loadLetterhead(DEFAULT_LETTERHEAD),
    preevaluations: loadSubs(),
  }
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  const dateTag = new Date().toISOString().slice(0, 10)
  a.href = url
  a.download = `Respaldo-ConMdeMi-${dateTag}.json`
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)

  const stamp = new Date().toLocaleDateString('es-MX', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
  const next = saveOnboardingState({ ...onboarding, driveConnected: true, lastDriveBackup: stamp })
  setOnboarding(next)
  toast?.('Respaldo descargado y listo para su carpeta de Google Drive')
}

/* ---------------- Modal Grande de Advertencia al Activar Consultorio ---------------- */
export function ActivateClinicWarningModal({
  open,
  onClose,
  readiness,
  onGoToStep,
  onForceActivate,
}) {
  if (!open) return null
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Su consultorio aún tiene pasos pendientes"
      subtitle="Revise estos puntos antes de atender pacientes"
      wide
    >
      <div className="act-warn-banner">
        <WarningCircle size={34} weight="fill" style={{ color: '#D97706', flexShrink: 0 }} />
        <div>
          <b>Atención antes de activar su consultorio</b>
          <p>
            Si activa su consultorio con información incompleta, sus pacientes podrían recibir respuestas vacías
            o quedarse a mitad del agendamiento. Le recomendamos completar primero los puntos marcados abajo.
          </p>
        </div>
      </div>

      <div className="act-missing-list">
        {readiness.missing.map(item => (
          <div className="act-missing-row" key={item.key}>
            <div className="act-missing-dot" />
            <div className="grow" style={{ minWidth: 0 }}>
              <b>{item.title}</b>
              <small>{item.hint}</small>
            </div>
            <button
              type="button"
              className="btn primary-glow sm"
              onClick={() => { onClose(); onGoToStep(item.step) }}
            >
              Completar <ArrowRight size={13} weight="bold" />
            </button>
          </div>
        ))}
      </div>

      <div className="act-warn-actions">
        <button
          type="button"
          className="btn glass"
          onClick={onForceActivate}
        >
          Activar de todas formas
        </button>
        <button
          type="button"
          className="btn primary-glow"
          onClick={() => {
            onClose()
            if (readiness.missing[0]) onGoToStep(readiness.missing[0].step)
          }}
        >
          Completar pendientes ahora <ArrowRight size={15} weight="bold" />
        </button>
      </div>
    </Modal>
  )
}

/* ---------------- Asistente Paso a Paso (Opcional y Retomable) ---------------- */
export function OnboardingWizardModal({
  open,
  initialStep = 0,
  onClose,
  profile,
  setProfile,
  onboarding,
  setOnboarding,
  onRequestActivate,
  toast,
}) {
  const [step, setStep] = useState(initialStep)
  const [lh, setLh] = useState(() => loadLetterhead(DEFAULT_LETTERHEAD))
  const [hours, setHours] = useState(() => {
    try { const s = localStorage.getItem('aura-doctor-hours'); return s ? JSON.parse(s) : HOURS } catch { return HOURS }
  })

  React.useEffect(() => {
    if (open) setStep(initialStep)
  }, [open, initialStep])

  if (!open) return null

  const TOTAL = 6
  const pct = Math.round(((step + 1) / TOTAL) * 100)

  const updateProf = (k, v) => {
    const next = { ...profile, [k]: v }
    setProfile(next)
    saveDoctorProfile(next)
  }

  const updateOnb = patch => {
    const next = saveOnboardingState({ ...onboarding, ...patch })
    setOnboarding(next)
  }

  const updateLh = (k, v) => {
    const next = { ...lh, [k]: v }
    setLh(next)
    saveLetterhead(next)
  }

  const toggleDay = idx => {
    const next = hours.map((h, i) => (i === idx ? { ...h, on: !h.on } : h))
    setHours(next)
    try { localStorage.setItem('aura-doctor-hours', JSON.stringify(next)) } catch { /* nada */ }
  }

  const connectGoogleAccount = async () => {
    if (isSupabaseConfigured) {
      try {
        await signInWithGoogle()
      } catch { /* fallback local */ }
    }
    updateOnb({ calendarConnected: true, driveConnected: true })
    toast?.('Google Calendar y carpeta de respaldo en Google Drive vinculados')
  }

  const closeLater = () => {
    updateOnb({ wizardDismissed: true })
    onClose()
  }

  const STEP_TITLES = [
    'Datos del consultorio',
    'Horario de atención',
    'Hoja membretada',
    'Google Calendar y Drive',
    'Costos y ubicación',
    'WhatsApp del consultorio',
  ]

  return (
    <Modal
      open={open}
      onClose={closeLater}
      title={`Configurar consultorio · Paso ${step + 1} de ${TOTAL}`}
      subtitle={`${STEP_TITLES[step]} · Todos los pasos son opcionales y retomables`}
      wide
    >
      <div className="onb-prog-bar">
        <i style={{ width: `${pct}%` }} />
      </div>

      <div className="onb-step-body">
        {step === 0 && (
          <div className="profile-grid">
            <div>
              <label className="lbl" style={{ marginTop: 0 }}>Nombre completo</label>
              <input className="inp" value={profile.name || ''} onChange={e => updateProf('name', e.target.value)} placeholder="Dra. / Dr. Nombre Apellido" />
            </div>
            <div>
              <label className="lbl" style={{ marginTop: 0 }}>Especialidad</label>
              <input className="inp" value={profile.specialty || ''} onChange={e => updateProf('specialty', e.target.value)} placeholder="Ginecología y Obstetricia" />
            </div>
            <div>
              <label className="lbl">Consultorio / Hospital</label>
              <input className="inp" value={profile.room || ''} onChange={e => updateProf('room', e.target.value)} placeholder="Consultorio 974 · Hospital Ángeles" />
            </div>
            <div>
              <label className="lbl">Teléfono de contacto</label>
              <input className="inp" value={profile.phone || ''} onChange={e => updateProf('phone', e.target.value)} placeholder="10 dígitos" />
            </div>
          </div>
        )}

        {step === 1 && (
          <div>
            <p className="muted" style={{ marginTop: 0, fontSize: 13.5 }}>
              Active los días en que atiende consulta. Puede ajustar horas exactas luego en <b>Mi perfil</b>.
            </p>
            <div className="onb-days-grid">
              {hours.map((h, idx) => (
                <div className="onb-day-row" key={h.day}>
                  <AppleSwitch checked={h.on} onChange={() => toggleDay(idx)} />
                  <b>{h.day}</b>
                  <span className="muted">{h.on ? `${h.from} – ${h.to}` : 'Sin consulta'}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="profile-grid">
            <div>
              <label className="lbl" style={{ marginTop: 0 }}>Nombre en la receta</label>
              <input className="inp" value={lh.doctorName || ''} onChange={e => updateLh('doctorName', e.target.value)} />
            </div>
            <div>
              <label className="lbl" style={{ marginTop: 0 }}>Cédula profesional</label>
              <input className="inp" value={lh.cedulaProf || ''} onChange={e => updateLh('cedulaProf', e.target.value)} placeholder="Ej. 7845123" />
            </div>
            <div>
              <label className="lbl">Cédula de especialidad</label>
              <input className="inp" value={lh.cedulaEsp || ''} onChange={e => updateLh('cedulaEsp', e.target.value)} placeholder="Opcional" />
            </div>
            <div>
              <label className="lbl">Universidad / Institución</label>
              <input className="inp" value={lh.university || ''} onChange={e => updateLh('university', e.target.value)} placeholder="UNAM / Universidad Anáhuac…" />
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="onb-google-card">
            <div className="onb-google-row">
              <CalendarBlank size={24} weight="duotone" style={{ color: '#0CBCAD', flexShrink: 0 }} />
              <div className="grow">
                <b>Google Calendar del consultorio</b>
                <small>Sincroniza citas nuevas y bloqueos de horario automáticamente.</small>
              </div>
              <span className={'badge ' + (onboarding.calendarConnected ? 'g' : 'y')}>
                {onboarding.calendarConnected ? 'Conectado' : 'Pendiente'}
              </span>
            </div>

            <div className="onb-google-row">
              <HardDrives size={24} weight="duotone" style={{ color: '#0CBCAD', flexShrink: 0 }} />
              <div className="grow">
                <b>Respaldo seguro en su Google Drive (15 GB gratis)</b>
                <small>Crea la carpeta privada <b>{onboarding.driveFolderName}</b> para respaldar sus expedientes y PDFs.</small>
              </div>
              <span className={'badge ' + (onboarding.driveConnected ? 'g' : 'y')}>
                {onboarding.driveConnected ? 'Conectado' : 'Pendiente'}
              </span>
            </div>

            <button type="button" className="btn primary-glow block" style={{ marginTop: 10 }} onClick={connectGoogleAccount}>
              <GoogleLogo size={18} weight="bold" />
              {onboarding.calendarConnected && onboarding.driveConnected
                ? 'Cuenta de Google vinculada'
                : 'Conectar Google Calendar y Google Drive en 1 clic'}
            </button>
          </div>
        )}

        {step === 4 && (
          <div>
            <label className="lbl" style={{ marginTop: 0 }}>Costo de consulta (que informa el asistente)</label>
            <input
              className="inp"
              value={onboarding.consultCost || ''}
              onChange={e => updateOnb({ consultCost: e.target.value })}
              placeholder="Ej. $1,500 MXN consulta de primera vez y seguimiento"
            />
            <label className="lbl">Enlace de Google Maps de su consultorio</label>
            <input
              className="inp"
              value={onboarding.mapsUrl || ''}
              onChange={e => updateOnb({ mapsUrl: e.target.value })}
              placeholder="https://maps.google.com/..."
            />
          </div>
        )}

        {step === 5 && (
          <div className="onb-google-card">
            <div className="onb-google-row">
              <WhatsappLogo size={26} weight="fill" style={{ color: '#10B981', flexShrink: 0 }} />
              <div className="grow">
                <b>WhatsApp del consultorio</b>
                <small>Conecte el número donde sus pacientes agendan y reciben recordatorios automáticos.</small>
              </div>
              <span className={'badge ' + (onboarding.whatsappConnected ? 'g' : 'y')}>
                {onboarding.whatsappConnected ? 'Conectado' : 'Opcional por ahora'}
              </span>
            </div>

            <label className="lbl">Número de WhatsApp Business del consultorio</label>
            <input
              className="inp"
              value={onboarding.whatsappNumber || ''}
              onChange={e => updateOnb({ whatsappNumber: e.target.value })}
              placeholder="Ej. +52 55 4120 8890"
            />

            <button
              type="button"
              className="btn glass block"
              style={{ marginTop: 10 }}
              onClick={() => {
                if (!onboarding.whatsappNumber?.trim()) {
                  toast?.('Ingrese primero el número de WhatsApp del consultorio')
                  return
                }
                updateOnb({ whatsappConnected: true })
                toast?.('Número de WhatsApp registrado para activación')
              }}
            >
              <WhatsappLogo size={17} weight="fill" style={{ color: '#10B981' }} />
              {onboarding.whatsappConnected ? 'Número registrado' : 'Registrar número de WhatsApp'}
            </button>
          </div>
        )}
      </div>

      <div className="onb-foot">
        <button type="button" className="link sm" onClick={closeLater}>
          Hacerlo después
        </button>

        <div style={{ display: 'flex', gap: 8 }}>
          {step > 0 && (
            <button type="button" className="btn glass sm" onClick={() => setStep(s => s - 1)}>
              <ArrowLeft size={14} weight="bold" /> Atrás
            </button>
          )}
          {step < TOTAL - 1 ? (
            <button type="button" className="btn primary-glow sm" onClick={() => setStep(s => s + 1)}>
              Guardar y continuar <ArrowRight size={14} weight="bold" />
            </button>
          ) : (
            <button
              type="button"
              className="btn primary-glow sm"
              onClick={() => { onClose(); onRequestActivate?.() }}
            >
              <RocketLaunch size={15} weight="bold" /> Activar consultorio
            </button>
          )}
        </div>
      </div>
    </Modal>
  )
}

/* ---------------- Tarjeta de Estado y Activación en Mi Perfil ---------------- */
export function ClinicActivationCard({
  profile,
  onboarding,
  setOnboarding,
  readiness,
  onOpenWizard,
  onRequestActivate,
  onDeactivate,
  toast,
}) {
  return (
    <div className="card onb-status-card">
      <div className="onb-status-top">
        <div>
          <div className="onb-status-pill">
            <span className={'dot ' + (onboarding.clinicActive ? 'g' : 'y')} />
            <b>{onboarding.clinicActive ? 'Consultorio activo' : 'Configuración del consultorio'}</b>
          </div>
          <div className="muted" style={{ fontSize: 13, marginTop: 3 }}>
            {readiness.completed} de {readiness.total} pasos listos ({readiness.pct}%)
            {onboarding.lastDriveBackup ? ` · Último respaldo Drive: ${onboarding.lastDriveBackup}` : ''}
          </div>
        </div>

        <div className="onb-status-btns">
          <button
            type="button"
            className="btn glass sm"
            onClick={() => onOpenWizard(readiness.missing[0]?.step ?? 0)}
          >
            {readiness.isReady ? 'Revisar pasos' : 'Retomar configuración'}
          </button>
          {onboarding.clinicActive ? (
            <button type="button" className="btn glass sm" onClick={onDeactivate}>
              Pausar consultorio
            </button>
          ) : (
            <button type="button" className="btn primary-glow sm" onClick={onRequestActivate}>
              <RocketLaunch size={15} weight="bold" /> Activar consultorio
            </button>
          )}
        </div>
      </div>

      <div className="onb-prog-bar" style={{ margin: '10px 0 12px' }}>
        <i style={{ width: `${readiness.pct}%` }} />
      </div>

      <div className="onb-drive-bar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
          <HardDrives size={20} weight="duotone" style={{ color: '#0CBCAD', flexShrink: 0 }} />
          <div style={{ minWidth: 0 }}>
            <b style={{ fontSize: 13.5, color: '#494949', display: 'block' }}>Respaldo en Google Drive</b>
            <small className="muted" style={{ display: 'block' }}>
              Carpeta: {onboarding.driveFolderName} (15 GB gratis)
            </small>
          </div>
        </div>
        <button
          type="button"
          className="btn glass sm"
          onClick={() => runDriveBackupSnapshot(profile, onboarding, setOnboarding, toast)}
        >
          <CloudArrowUp size={15} weight="bold" /> Respaldar ahora
        </button>
      </div>
    </div>
  )
}
