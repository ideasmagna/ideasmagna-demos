import React, { useMemo, useState, useEffect, useRef } from 'react'
import {
  SquaresFour, CalendarBlank, CalendarCheck, Users, UserCheck, Cpu,
  ChartBar, Sliders, WhatsappLogo, InstagramLogo, Globe, Heart,
  Plus, Clock, Check, CheckCircle, WarningCircle, ChatCircleDots,
  Heartbeat, MagnifyingGlass, PaperPlaneRight, FileText, LockKey, LockKeyOpen,
  ShieldCheck, ArrowsClockwise, ArrowsDownUp, CaretLeft, CaretRight, StopCircle,
  ArrowRight, ArrowUpRight, ArrowDownRight, PencilSimpleLine, UserCircle, Cake, FloppyDisk, Trash, X, List,
  Brain, Stethoscope, Lightning, TrendUp, Microphone, Prescription, SignOut
} from '@phosphor-icons/react'
import { BreastMap } from './BodyMap.jsx'
const isBackZone = z => ['lumbar', 'sacro', 'gluteo-der', 'gluteo-izq', 'muslo-post'].includes(z)
const Body3D = React.lazy(() => import('./Body3D.jsx'))
import {
  TODAY, TODAY_LABEL, BRAND, DOCTORS, DAYS, TYPES, APPOINTMENTS, BLOCKS, STAGES, PROSPECTS, PREEVALS, PATIENTS, HISTORY,
  THREADS, PLANS, CONTROLS, REMINDERS, STATS, HOURS, ZONES_LABEL, BREAST_LABEL, FREE_SLOTS,
} from './data.js'
import { loadSubs, updateSub, resetDemo, loadDoctorProfile, saveDoctorProfile } from './store.js'
import { Modal, AppleSelect, AppleCheck, AppleSwitch, Chips, SafeBoundary } from './ui.jsx'
import { RecetasView, KnowledgeUploadCenter, PreconsultaTextEditor } from './Prescriptions.jsx'
import PatientChartView from './PatientChart.jsx'
import {
  loadOnboardingState,
  saveOnboardingState,
  computeClinicReadiness,
  OnboardingWizardModal,
  ActivateClinicWarningModal,
  ClinicActivationCard,
} from './Onboarding.jsx'
import { checkAIHealth, parseVoiceCalendarCommand } from './lib/ai.js'
import {
  isSupabaseConfigured,
  syncDoctorPrefsToDB,
  fetchDoctorWorkspace,
  saveAppointmentToDB,
  updateAppointmentStatusInDB,
  deleteAppointmentInDB,
  markPreevalReviewedInDB,
} from './lib/supabase.js'
import { getCalendarStatus, fetchCalendarEvents, bookCalendarEvent } from './lib/calendar.js'

const NAV_ITEMS = [
  { key: 'hoy', label: 'Mi día', Icon: SquaresFour },
  { key: 'agenda', label: 'Agenda', Icon: CalendarBlank },
  { key: 'pacientes', label: 'Pacientes', Icon: Users },
  { key: 'recetas', label: 'Recetas', Icon: Prescription },
  { key: 'bandeja', label: 'Bandeja', Icon: ChatCircleDots },
  { key: 'asistente', label: 'Base IA', Icon: Brain },
  { key: 'preconsulta', label: 'Preconsulta', Icon: PencilSimpleLine },
  { key: 'pulso', label: 'Desempeño', Icon: ChartBar },
  { key: 'perfil', label: 'Mi perfil', Icon: UserCircle },
]

const ST = {
  'confirmada': ['Confirmada', 'g'],
  'por-confirmar': ['Pendiente', 'y'],
  'reagendada': ['Reagendada', 'p'],
  'atendida': ['Atendida', 'n'],
  'no-asistio': ['Ausente', 'r'],
  'cancelada': ['Cancelada', 'r'],
}
const Badge = ({ s }) => <span className={'badge ' + (ST[s]?.[1] || 'n')}>{ST[s]?.[0] || s}</span>
const Prio = ({ p }) => (
  <span className={'badge ' + (p === 'alta' ? 'r' : 'n')}>
    {p === 'alta' ? 'Alta' : 'Normal'}
  </span>
)
const AI = ({ children = 'IA' }) => (
  <span className="ai-tag"><Cpu size={12} weight="bold" /> {children}</span>
)

/* =========================================================
   MICRO-GRÁFICOS VISUALES ESTILO APPLE HEALTH / FITNESS
   ========================================================= */

function RadialRing({ pct = 85, size = 52, stroke = 5.5, color = '#6344F5', label }) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const off = c - (Math.min(100, Math.max(0, pct)) / 100) * c
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ flex: 'none' }}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(15,23,42,0.07)" strokeWidth={stroke} />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke={color}
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={off}
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
        style={{ transition: 'stroke-dashoffset 0.6s cubic-bezier(0.22,1,0.36,1)' }}
      />
      <text x="50%" y="53%" textAnchor="middle" dominantBaseline="middle" fontSize="11.5" fontWeight="700" fill="#0F172A">
        {label ?? `${pct}%`}
      </text>
    </svg>
  )
}

function ActivityRings({ r1 = 88, r2 = 96, r3 = 81 }) {
  const size = 138
  const cx = size / 2, cy = size / 2
  const rings = [
    { pct: r1, r: 58, color: '#6344F5' },
    { pct: r2, r: 43, color: '#10B981' },
    { pct: r3, r: 28, color: '#EC4899' },
  ]
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ flex: 'none' }}>
      {rings.map((ring, idx) => {
        const c = 2 * Math.PI * ring.r
        const off = c - (ring.pct / 100) * c
        return (
          <g key={idx}>
            <circle cx={cx} cy={cy} r={ring.r} fill="none" stroke={ring.color + '1F'} strokeWidth="10" />
            <circle
              cx={cx}
              cy={cy}
              r={ring.r}
              fill="none"
              stroke={ring.color}
              strokeWidth="10"
              strokeLinecap="round"
              strokeDasharray={c}
              strokeDashoffset={off}
              transform={`rotate(-90 ${cx} ${cy})`}
              style={{ transition: 'stroke-dashoffset 0.7s cubic-bezier(0.22,1,0.36,1)' }}
            />
          </g>
        )
      })}
    </svg>
  )
}

function smoothPath(pts) {
  if (pts.length < 2) return ''
  let d = `M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i]
    const [x1, y1] = pts[i + 1]
    const mx = (x0 + x1) / 2
    d += ` C ${mx.toFixed(1)} ${y0.toFixed(1)}, ${mx.toFixed(1)} ${y1.toFixed(1)}, ${x1.toFixed(1)} ${y1.toFixed(1)}`
  }
  return d
}

function Sparkline({ data = [12, 16, 15, 20, 23, 28], color = '#6344F5', w = 96, h = 38, id = 'sp' }) {
  const min = Math.min(...data)
  const max = Math.max(...data)
  const span = max - min || 1
  const pad = 4
  const pts = data.map((v, i) => [
    pad + (i / (data.length - 1)) * (w - pad * 2),
    h - pad - ((v - min) / span) * (h - pad * 2),
  ])
  const line = smoothPath(pts)
  const area = `${line} L ${pts[pts.length - 1][0].toFixed(1)} ${h} L ${pts[0][0].toFixed(1)} ${h} Z`
  const last = pts[pts.length - 1]

  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ flex: 'none', overflow: 'visible' }}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.28" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${id})`} />
      <path d={line} fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" />
      <circle cx={last[0]} cy={last[1]} r="3.4" fill="#fff" stroke={color} strokeWidth="2.2" />
    </svg>
  )
}

function AreaTrendChart({ seriesA, seriesB, labels }) {
  const W = 320, H = 138, padX = 16, padY = 16
  const max = Math.max(...seriesA, ...seriesB) * 1.12
  const toPts = arr => arr.map((v, i) => [
    padX + (i / (arr.length - 1)) * (W - padX * 2),
    H - padY - (v / max) * (H - padY * 2),
  ])
  const ptsA = toPts(seriesA)
  const ptsB = toPts(seriesB)
  const lineA = smoothPath(ptsA)
  const lineB = smoothPath(ptsB)
  const areaA = `${lineA} L ${ptsA[ptsA.length - 1][0]} ${H - padY} L ${ptsA[0][0]} ${H - padY} Z`
  const areaB = `${lineB} L ${ptsB[ptsB.length - 1][0]} ${H - padY} L ${ptsB[0][0]} ${H - padY} Z`

  return (
    <svg viewBox={`0 0 ${W} ${H + 18}`} width="100%" role="img">
      <defs>
        <linearGradient id="gradA" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#6344F5" stopOpacity="0.26" />
          <stop offset="100%" stopColor="#6344F5" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="gradB" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#10B981" stopOpacity="0.24" />
          <stop offset="100%" stopColor="#10B981" stopOpacity="0" />
        </linearGradient>
      </defs>
      {[0.3, 0.65, 1].map(f => (
        <line key={f} x1={padX} x2={W - padX} y1={H - padY - (H - padY * 2) * f} y2={H - padY - (H - padY * 2) * f} stroke="rgba(15,23,42,0.05)" strokeDasharray="3 3" />
      ))}
      <path d={areaA} fill="url(#gradA)" />
      <path d={areaB} fill="url(#gradB)" />
      <path d={lineA} fill="none" stroke="#6344F5" strokeWidth="2.6" strokeLinecap="round" />
      <path d={lineB} fill="none" stroke="#10B981" strokeWidth="2.4" strokeLinecap="round" />
      {ptsA.map(([x, y], idx) => (
        <g key={idx}>
          <circle cx={x} cy={y} r="3.2" fill="#fff" stroke="#6344F5" strokeWidth="2" />
          <text x={x} y={H + 8} textAnchor="middle" fontSize="10" fill="#8492A6" fontWeight="600">{labels[idx]}</text>
        </g>
      ))}
    </svg>
  )
}

function DonutChart({ rows, totalLabel = '71' }) {
  const colors = ['#6344F5', '#10B981', '#EC4899', '#0EA5E9', '#F59E0B', '#8B5CF6']
  const size = 132, stroke = 15, r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const total = rows.reduce((s, x) => s + x[1], 0)
  let acc = 0

  return (
    <div className="donut-layout">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ flex: 'none' }}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(15,23,42,0.05)" strokeWidth={stroke} />
        {rows.slice(0, 5).map(([k, v], idx) => {
          const frac = v / total
          const len = Math.max(2, frac * c - 3)
          const rot = (acc / total) * 360 - 90
          acc += v
          return (
            <circle
              key={k}
              cx={size / 2}
              cy={size / 2}
              r={r}
              fill="none"
              stroke={colors[idx % colors.length]}
              strokeWidth={stroke}
              strokeLinecap="round"
              strokeDasharray={`${len} ${c}`}
              transform={`rotate(${rot} ${size / 2} ${size / 2})`}
            />
          )
        })}
        <text x="50%" y="47%" textAnchor="middle" dominantBaseline="middle" fontSize="22" fontWeight="700" fill="#0F172A">{totalLabel}</text>
        <text x="50%" y="63%" textAnchor="middle" fontSize="10" fontWeight="600" fill="#8492A6">CITAS</text>
      </svg>

      <div className="donut-leg">
        {rows.slice(0, 5).map(([k, v], idx) => (
          <div className="dleg-row" key={k}>
            <span className="dleg-left">
              <i className="dleg-swatch" style={{ background: colors[idx % colors.length] }} />
              <span>{k}</span>
            </span>
            <b>{v}%</b>
          </div>
        ))}
      </div>
    </div>
  )
}

function WeeklyHeatmap() {
  const days = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb']
  const shifts = [
    ['AM', [85, 92, 78, 88, 95, 96]],
    ['MD', [70, 82, 68, 75, 80, 72]],
    ['PM', [90, 96, 88, 60, 84, 0]],
  ]
  const bg = v => {
    if (!v) return { background: 'rgba(15,23,42,0.04)', color: '#94A3B8' }
    if (v >= 90) return { background: 'rgba(99,68,245,0.88)', color: '#fff' }
    if (v >= 80) return { background: 'rgba(99,68,245,0.52)', color: '#fff' }
    return { background: 'rgba(99,68,245,0.18)', color: '#4338CA' }
  }
  return (
    <div className="heatmap">
      <div />
      {days.map(d => <div className="hm-lbl" key={d}>{d}</div>)}
      {shifts.map(([lbl, vals]) => (
        <React.Fragment key={lbl}>
          <div className="hm-lbl">{lbl}</div>
          {vals.map((v, idx) => (
            <div className="hm-cell" key={idx} style={bg(v)} title={v ? `${v}% ocupación` : 'Cerrado'}>
              {v ? `${v}%` : '—'}
            </div>
          ))}
        </React.Fragment>
      ))}
    </div>
  )
}

function HeatBar({ value = 0 }) {
  const active = Math.round(value)
  return (
    <div className="heat-strip" title={`Intensidad ${value}/10`}>
      <Heartbeat size={14} weight="fill" style={{ color: value >= 7 ? 'var(--red)' : 'var(--accent)', flex: 'none' }} />
      <div className="heat-dots">
        {Array.from({ length: 10 }, (_, idx) => (
          <i key={idx} className={(idx < active ? 'on' : '') + (value >= 7 ? ' hi' : '')} />
        ))}
      </div>
      <b style={{ fontSize: 11.5, color: 'var(--text)' }}>{value}/10</b>
    </div>
  )
}

function useToast() {
  const [t, setT] = useState(null)
  useEffect(() => {
    if (!t) return
    const id = setTimeout(() => setT(null), 2600)
    return () => clearTimeout(id)
  }, [t])
  return [t, setT]
}

const APPTS_STORAGE_KEY = 'aura-doctor-appts-v2'
const WEEKDAY_SHORT = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb']
const MONTH_NAMES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre']
const MONTH_SHORT = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
const ALL_SLOT_HOURS = [
  '09:00', '09:30', '10:00', '10:30', '11:00', '11:30',
  '12:00', '12:30', '13:00', '13:30', '14:00', '14:30',
  '16:00', '16:30', '17:00', '17:30', '18:00', '18:30', '19:00', '19:30',
]

function parseISODate(iso) {
  const [y, m, d] = (iso || TODAY).split('-').map(Number)
  return new Date(y, (m || 1) - 1, d || 1)
}

function toISODate(dt) {
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`
}

function formatDateShort(iso) {
  const dt = parseISODate(iso)
  return `${WEEKDAY_SHORT[dt.getDay()]} ${dt.getDate()} ${MONTH_SHORT[dt.getMonth()]}`
}

function getMondayISO(iso) {
  const dt = parseISODate(iso)
  const diff = (dt.getDay() + 6) % 7
  dt.setDate(dt.getDate() - diff)
  return toISODate(dt)
}

function buildWeekDays(mondayISO) {
  const start = parseISODate(mondayISO)
  return Array.from({ length: 6 }, (_, i) => {
    const dt = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i)
    const key = toISODate(dt)
    return { key, label: `${WEEKDAY_SHORT[dt.getDay()]} ${dt.getDate()}` }
  })
}

function shortDoctorTitle(fullName = 'Dr. Alejandro Mendoza') {
  const parts = fullName.trim().split(/\s+/)
  if (/^dr(a)?\.?$/i.test(parts[0]) && parts[1]) {
    const prefix = parts[0].endsWith('.') ? parts[0] : parts[0] + '.'
    return `${prefix} ${parts[1]}`
  }
  return `Dr. ${parts[0]}`
}

function useData(docId = 'paola') {
  const [subs, setSubs] = useState(loadSubs())
  const [storedAppts, setStoredAppts] = useState(() => {
    try {
      const raw = localStorage.getItem(APPTS_STORAGE_KEY)
      return raw ? JSON.parse(raw) : APPOINTMENTS
    } catch {
      return APPOINTMENTS
    }
  })

  const [cloudSubs, setCloudSubs] = useState([])
  const [cloudAppts, setCloudAppts] = useState([])
  const [cloudDoctor, setCloudDoctor] = useState(null)

  useEffect(() => {
    const f = () => setSubs(loadSubs())
    window.addEventListener('focus', f)
    window.addEventListener('storage', f)
    return () => {
      window.removeEventListener('focus', f)
      window.removeEventListener('storage', f)
    }
  }, [])

  useEffect(() => {
    if (!isSupabaseConfigured) return
    let active = true
    fetchDoctorWorkspace().then(ws => {
      if (!active || !ws) return
      setCloudDoctor(ws.doctor || null)
      if (ws.preevals?.length) setCloudSubs(ws.preevals)
      if (ws.appointments?.length) setCloudAppts(ws.appointments)
    }).catch(() => {})
    return () => { active = false }
  }, [])

  const updateAppts = updater => {
    setStoredAppts(prev => {
      const next = typeof updater === 'function' ? updater(prev) : updater
      try { localStorage.setItem(APPTS_STORAGE_KEY, JSON.stringify(next)) } catch { /* sin almacenamiento */ }
      return next
    })
  }

  return useMemo(() => {
    const slot = label => FREE_SLOTS.find(s => s.label === label)
    const docIdx = Math.max(0, DOCTORS.findIndex(x => x.id === docId))
    const localDocSubs = subs.filter(s => (s.doctorId || 'paola') === docId)
    const mergedSubsMap = new Map()
    cloudSubs.forEach(s => mergedSubsMap.set(s.folio, s))
    localDocSubs.forEach(s => { if (!mergedSubsMap.has(s.folio)) mergedSubsMap.set(s.folio, s) })
    const docSubs = Array.from(mergedSubsMap.values())

    const basePreevals = docId === 'paola' ? PREEVALS : PREEVALS.filter((_, idx) => idx % 2 === (docIdx % 2))
    const baseProspects = docId === 'paola' ? PROSPECTS : PROSPECTS.filter((_, idx) => (idx + docIdx) % 2 === 0)
    const localAppts = docId === 'paola'
      ? storedAppts.filter(a => !a.doctorId || a.doctorId === 'paola')
      : storedAppts.filter((a, idx) => a.doctorId === docId || (!a.doctorId && (idx + docIdx) % 2 === 0))
    const baseAppts = [...cloudAppts, ...localAppts.filter(la => !cloudAppts.some(ca => ca.id === la.id))]

    const preevals = [...docSubs, ...basePreevals]
    const prospects = [
      ...docSubs.map(s => ({
        id: s.folio,
        name: s.name,
        phone: s.phone || 'WhatsApp verificado',
        source: s.fromCloud ? 'Preconsulta web' : 'WhatsApp',
        stage: s.booked ? 'agendada' : 'preeval',
        motive: s.motive?.[0] || 'Consulta',
        when: s.date,
        last: s.booked ? s.booked : 'Preevaluación 3D',
        pre: s.folio,
        priority: s.priority,
        demo: true,
      })),
      ...baseProspects,
    ]
    const appts = [...baseAppts]
    docSubs.filter(s => s.booked && slot(s.booked)).forEach(s => {
      const sl = slot(s.booked)
      const demoId = 'demo-' + s.folio
      if (!appts.some(x => x.id === demoId)) {
        appts.push({
          id: demoId,
          date: sl.date,
          time: sl.label.split('· ').pop(),
          patient: s.name,
          type: 'Primera vez',
          status: 'confirmada',
          pre: s.folio,
          demo: true,
        })
      }
    })
    return {
      docIdx,
      cloudDoctor,
      subs,
      setSubs,
      markReviewed: folio => {
        setSubs(updateSub(folio, { reviewed: true }))
        setCloudSubs(prev => prev.map(x => (x.folio === folio ? { ...x, reviewed: true } : x)))
        markPreevalReviewedInDB(folio, true)
      },
      preevals,
      prospects,
      appts,
      updateAppts,
      addManualAppt: a => {
        updateAppts(x => [...x, { ...a, doctorId: docId }])
        saveAppointmentToDB(a).catch(() => {})
      },
    }
  }, [subs, storedAppts, cloudSubs, cloudAppts, cloudDoctor, docId])
}

/* =========================================================
   MODALES CLÍNICOS REUTILIZABLES + RUEDITA MÓVIL + VOZ IA
   ========================================================= */

function ApptModal({ appt, onClose, openPre, onUpdateAppts, toast }) {
  return (
    <Modal
      open={!!appt}
      onClose={onClose}
      title={appt?.patient}
      subtitle={appt ? `${appt.date === TODAY ? 'Hoy · ' : ''}${formatDateShort(appt.date)} · ${appt.time}` : ''}
      small
    >
      {appt && (
        <>
          <div className="kv"><span>Consulta</span><b>{appt.type}</b></div>
          <div className="kv"><span>Estado</span><Badge s={appt.status} /></div>
          <div className="kv"><span>Canal</span><b><WhatsappLogo size={14} weight="fill" style={{ color: '#10B981', verticalAlign: -2 }} /> {appt.demo ? 'Agenda directa' : 'WhatsApp IA'}</b></div>

          {appt.pre && (
            <button
              className="btn glass block"
              style={{ marginTop: 14 }}
              onClick={() => { const p = appt.pre; onClose(); openPre(p) }}
            >
              <Heartbeat size={16} weight="bold" /> Preevaluación 3D ({appt.pre})
            </button>
          )}

          <div className="btns" style={{ justifyContent: 'flex-end' }}>
            <button
              className="btn danger-soft sm"
              onClick={() => {
                onUpdateAppts?.(list => list.filter(x => x.id !== appt.id))
                deleteAppointmentInDB(appt.id)
                toast('Cita cancelada · espacio liberado')
                onClose()
              }}
            >
              Cancelar
            </button>
            <button className="btn glass sm" onClick={() => { toast('Propuesta enviada por WhatsApp'); onClose() }}>
              Mover
            </button>
            <button
              className="btn primary-glow sm"
              onClick={() => {
                onUpdateAppts?.(list => list.map(x => (x.id === appt.id ? { ...x, status: 'confirmada' } : x)))
                updateAppointmentStatusInDB(appt.id, { status: 'confirmada' })
                toast('Confirmada por WhatsApp')
                onClose()
              }}
            >
              <Check size={14} weight="bold" /> Confirmar
            </button>
          </div>
        </>
      )}
    </Modal>
  )
}

/* Selector tipo Ruedita (Drum Picker estilo iOS) para versión móvil */
function WheelColumn({ label, items, value, onChange }) {
  const ITEM_H = 44
  const ref = useRef(null)
  const mounted = useRef(false)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const idx = Math.max(0, items.findIndex(i => i.value === value))
    if (!mounted.current) {
      el.scrollTop = idx * ITEM_H
      mounted.current = true
    }
  }, [items, value])

  const handleScroll = e => {
    const idx = Math.max(0, Math.min(items.length - 1, Math.round(e.currentTarget.scrollTop / ITEM_H)))
    const picked = items[idx]
    if (picked && picked.value !== value && !picked.disabled) {
      onChange(picked.value)
    }
  }

  const selectIndex = idx => {
    const picked = items[idx]
    if (!picked || picked.disabled) return
    ref.current?.scrollTo({ top: idx * ITEM_H, behavior: 'smooth' })
    onChange(picked.value)
  }

  return (
    <div className="wheel-col-wrap">
      <div className="wheel-col-lbl">{label}</div>
      <div className="wheel-drum">
        <div className="wheel-fade top" />
        <div className="wheel-center-bar" />
        <div className="wheel-fade bot" />
        <div className="wheel-scroller" ref={ref} onScroll={handleScroll}>
          <div style={{ height: ITEM_H }} />
          {items.map((item, idx) => {
            const active = item.value === value
            return (
              <button
                type="button"
                key={item.value}
                className={'wheel-item' + (active ? ' on' : '') + (item.disabled ? ' busy' : '')}
                onClick={() => selectIndex(idx)}
              >
                <span>{item.label}</span>
              </button>
            )
          })}
          <div style={{ height: ITEM_H }} />
        </div>
      </div>
    </div>
  )
}

function NewApptModal({ open, onClose, onAdd, appts = [], toast }) {
  const [patient, setPatient] = useState('')
  const [type, setType] = useState('Primera vez')
  const [day, setDay] = useState(TODAY)
  const [time, setTime] = useState('12:00')
  const [notify, setNotify] = useState(false)
  const [calMonth, setCalMonth] = useState(() => {
    const dt = parseISODate(TODAY)
    return { year: dt.getFullYear(), month: dt.getMonth() }
  })

  const occupiedOnDay = useMemo(
    () => new Set(appts.filter(a => a.date === day && a.status !== 'cancelada').map(a => a.time)),
    [appts, day]
  )

  useEffect(() => {
    if (!open) return
    if (occupiedOnDay.has(time)) {
      const firstFree = ALL_SLOT_HOURS.find(h => !occupiedOnDay.has(h))
      if (firstFree) setTime(firstFree)
    }
  }, [day, open])

  // Días próximos para la ruedita móvil (24 días hábiles Lun–Sáb desde el lunes actual)
  const wheelDays = useMemo(() => {
    const base = parseISODate('2026-11-10')
    const out = []
    for (let i = 0; out.length < 24 && i < 35; i++) {
      const dt = new Date(base.getFullYear(), base.getMonth(), base.getDate() + i)
      if (dt.getDay() === 0) continue
      const iso = toISODate(dt)
      out.push({
        value: iso,
        label: iso === TODAY ? `Hoy · ${WEEKDAY_SHORT[dt.getDay()]} ${dt.getDate()}` : `${WEEKDAY_SHORT[dt.getDay()]} ${dt.getDate()} ${MONTH_SHORT[dt.getMonth()]}`,
      })
    }
    return out
  }, [])

  const wheelHours = useMemo(() => ALL_SLOT_HOURS.map(h => ({
    value: h,
    label: occupiedOnDay.has(h) ? `${h} · Ocup.` : `${h} hrs`,
    disabled: occupiedOnDay.has(h),
  })), [occupiedOnDay])

  // Celdas del mes para el calendario cómodo de escritorio
  const monthCells = useMemo(() => {
    const first = new Date(calMonth.year, calMonth.month, 1)
    const daysInMonth = new Date(calMonth.year, calMonth.month + 1, 0).getDate()
    const startPad = (first.getDay() + 6) % 7 // Lunes = 0
    const cells = []
    for (let i = 0; i < startPad; i++) cells.push(null)
    for (let dNum = 1; dNum <= daysInMonth; dNum++) {
      const dt = new Date(calMonth.year, calMonth.month, dNum)
      const iso = toISODate(dt)
      const count = appts.filter(a => a.date === iso && a.status !== 'cancelada').length
      cells.push({
        iso,
        dayNum: dNum,
        isSunday: dt.getDay() === 0,
        isToday: iso === TODAY,
        count,
      })
    }
    return cells
  }, [calMonth, appts])

  const stepMonth = dir => {
    setCalMonth(prev => {
      const dt = new Date(prev.year, prev.month + dir, 1)
      return { year: dt.getFullYear(), month: dt.getMonth() }
    })
  }

  const submit = async e => {
    e.preventDefault()
    if (!patient.trim()) return
    const created = {
      id: 'm-' + Date.now(),
      date: day,
      time,
      patient: patient.trim(),
      type,
      status: 'confirmada',
      demo: true,
    }
    onAdd(created)
    let calSaved = false
    try {
      const savedCalId = localStorage.getItem('aura-doctor-calendar-id')
      if (savedCalId) {
        const res = await bookCalendarEvent({
          calendarId: savedCalId,
          patient: patient.trim(),
          type,
          startISO: `${day}T${time}:00-06:00`,
          durationMin: TYPES[type]?.min || 30,
        })
        calSaved = !!res.ok
      }
    } catch { /* fallback silencioso */ }
    setPatient('')
    onClose()
    toast(calSaved ? 'Cita creada directamente en su Google Calendar' : (notify ? 'Agendada + aviso WhatsApp enviado' : 'Cita registrada en agenda'))
  }

  const tpInfo = TYPES[type] || { min: 30, color: '#0CBCAD' }

  return (
    <Modal open={open} onClose={onClose} title="Nueva cita" subtitle="Sincronización directa con Google Calendar" full>
      <form onSubmit={submit} className="new-appt-form">
        <div className="new-appt-grid">
          {/* Columna izquierda: Paciente, tipo de consulta y confirmación */}
          <div className="new-appt-side">
            <label className="lbl" style={{ marginTop: 0 }}>Paciente</label>
            <input
              className="inp"
              list="aura-patients-list"
              placeholder="Ej. Valeria Montes"
              value={patient}
              onChange={e => setPatient(e.target.value)}
              required
            />
            <datalist id="aura-patients-list">
              {PATIENTS.map(p => <option key={p.id} value={p.name} />)}
            </datalist>

            <label className="lbl">Consulta</label>
            <AppleSelect value={type} onChange={setType} options={Object.keys(TYPES)} />

            {/* Selector tipo Ruedita exclusivo para versión móvil */}
            <div className="mobile-wheel-picker">
              <div className="sec-label" style={{ marginTop: 14, marginBottom: 8 }}>Deslice la ruedita para elegir día y hora</div>
              <div className="wheels-row">
                <WheelColumn key={open ? 'wd-open' : 'wd'} label="Día" items={wheelDays} value={day} onChange={setDay} />
                <WheelColumn key={open ? `wh-${day}` : 'wh'} label="Hora" items={wheelHours} value={time} onChange={setTime} />
              </div>
            </div>

            {/* Tarjeta resumen clara de la selección */}
            <div className="appt-sel-summary">
              <div className="appt-sel-ic" style={{ background: tpInfo.color + '1F', color: tpInfo.color }}>
                <CalendarCheck size={22} weight="fill" />
              </div>
              <div className="grow">
                <small>Horario seleccionado</small>
                <b>{day === TODAY ? 'Hoy · ' : ''}{formatDateShort(day)} · {time} hrs</b>
                <span>{type} · {tpInfo.min} min</span>
              </div>
            </div>

            <AppleCheck checked={notify} onChange={setNotify} label="Confirmar automáticamente por WhatsApp" />

            <button type="submit" className="btn primary-glow block" style={{ marginTop: 14, minHeight: 48 }}>
              <Plus size={16} weight="bold" /> Guardar cita
            </button>
          </div>

          {/* Columna derecha: Calendario completo cómodo exclusivo para escritorio */}
          <div className="desktop-cal-picker">
            <div className="mcal-box">
              <div className="mcal-head">
                <button type="button" className="icon-btn" onClick={() => stepMonth(-1)} aria-label="Mes anterior">
                  <CaretLeft size={16} weight="bold" />
                </button>
                <h4>{MONTH_NAMES[calMonth.month]} {calMonth.year}</h4>
                <button type="button" className="icon-btn" onClick={() => stepMonth(1)} aria-label="Mes siguiente">
                  <CaretRight size={16} weight="bold" />
                </button>
              </div>

              <div className="mcal-weekdays">
                {['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'].map(w => <span key={w}>{w}</span>)}
              </div>

              <div className="mcal-days">
                {monthCells.map((cell, idx) => {
                  if (!cell) return <div key={'pad-' + idx} className="mcal-pad" />
                  const active = cell.iso === day
                  return (
                    <button
                      type="button"
                      key={cell.iso}
                      disabled={cell.isSunday}
                      onClick={() => setDay(cell.iso)}
                      className={
                        'mcal-day' +
                        (active ? ' on' : '') +
                        (cell.isToday ? ' today' : '') +
                        (cell.isSunday ? ' off' : '')
                      }
                    >
                      <span className="mcal-num">{cell.dayNum}</span>
                      {cell.isToday && <em className="mcal-hoy">Hoy</em>}
                      {cell.count > 0 && (
                        <span className="mcal-dots">
                          {Array.from({ length: Math.min(3, cell.count) }, (_, k) => <i key={k} />)}
                        </span>
                      )}
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="mslots-box">
              <div className="mslots-head">
                <span>Horarios para <b>{day === TODAY ? 'Hoy (' + formatDateShort(day) + ')' : formatDateShort(day)}</b></span>
                <small>{ALL_SLOT_HOURS.length - occupiedOnDay.size} libres</small>
              </div>
              <div className="mslots-grid">
                {ALL_SLOT_HOURS.map(h => {
                  const busy = occupiedOnDay.has(h)
                  const active = time === h
                  return (
                    <button
                      type="button"
                      key={h}
                      disabled={busy}
                      onClick={() => setTime(h)}
                      className={'mslot-btn' + (active ? ' on' : '') + (busy ? ' busy' : '')}
                    >
                      <b>{h}</b>
                      <small>{busy ? 'Ocupado' : 'Libre'}</small>
                    </button>
                  )
                })}
              </div>
            </div>
          </div>
        </div>
      </form>
    </Modal>
  )
}

/* Modal de Administración de Citas por Voz con IA */
function VoiceCalendarModal({ open, onClose, appts, onExecutePlan }) {
  const [command, setCommand] = useState('')
  const [listening, setListening] = useState(false)
  const [processing, setProcessing] = useState(false)
  const [errMsg, setErrMsg] = useState('')
  const recRef = useRef(null)

  useEffect(() => {
    if (!open) {
      recRef.current?.stop?.()
      setListening(false)
      setProcessing(false)
      setErrMsg('')
    }
  }, [open])

  const toggleMic = () => {
    setErrMsg('')
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!SR) {
      setErrMsg('Su navegador no soporta micrófono directo. Puede usar el ejemplo o escribir la instrucción abajo.')
      return
    }
    if (listening) {
      recRef.current?.stop?.()
      setListening(false)
      return
    }
    const rec = new SR()
    rec.lang = 'es-MX'
    rec.continuous = true
    rec.interimResults = true
    const base = command ? command.trim() + ' ' : ''
    rec.onresult = ev => {
      let txt = ''
      for (let i = 0; i < ev.results.length; i++) txt += ev.results[i][0].transcript
      setCommand((base + txt).trim())
    }
    rec.onerror = () => setListening(false)
    rec.onend = () => setListening(false)
    recRef.current = rec
    rec.start()
    setListening(true)
  }

  const runCommand = async e => {
    e?.preventDefault()
    if (!command.trim()) {
      setErrMsg('Dicte o escriba una instrucción para su agenda.')
      return
    }
    if (listening) {
      recRef.current?.stop?.()
      setListening(false)
    }
    setProcessing(true)
    setErrMsg('')
    const res = await parseVoiceCalendarCommand(command.trim(), appts, TODAY)
    setProcessing(false)
    if (!res.ok || !res.plan) {
      setErrMsg(res.error || 'No se pudo interpretar la instrucción. Intente indicar las horas con claridad.')
      return
    }
    onExecutePlan(res.plan)
    setCommand('')
  }

  const sampleSwap = 'Intercambia las pacientes de las 4 pm por las 2 pm y viceversa, Ligia Ramírez a las 2 y Estefanía López a las 4'

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Administrar cita por voz"
      subtitle="Hable con naturalidad para intercambiar, mover o agendar pacientes en su calendario"
    >
      <form onSubmit={runCommand}>
        <div className="voice-hero">
          <button
            type="button"
            className={'voice-mic-btn' + (listening ? ' rec' : '')}
            onClick={toggleMic}
          >
            {listening ? <StopCircle size={30} weight="fill" /> : <Microphone size={30} weight="fill" />}
          </button>
          <div className="grow">
            <b>{listening ? 'Escuchando su indicación…' : 'Presione el micrófono y hable'}</b>
            <small>
              {listening
                ? 'Diga por ejemplo qué horarios o pacientes desea intercambiar y toque de nuevo al terminar.'
                : 'Compatible con dictado en español (México) e interpretación inteligente con IA.'}
            </small>
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 14, marginBottom: 6, gap: 8, flexWrap: 'wrap' }}>
          <label className="lbl" style={{ margin: 0 }}>Instrucción para la agenda</label>
          <button
            type="button"
            className="chip"
            style={{ padding: '4px 11px', fontSize: 12 }}
            onClick={() => { setCommand(sampleSwap); setErrMsg('') }}
          >
            <ArrowsDownUp size={13} weight="bold" /> Cargar ejemplo 2 pm ⇄ 4 pm
          </button>
        </div>

        <textarea
          className="inp"
          rows="3"
          placeholder="Ej. Intercambia las pacientes de las 4 pm por las 2 pm y viceversa, Ligia Ramírez a las 2 y Estefanía López a las 4…"
          value={command}
          onChange={e => setCommand(e.target.value)}
        />

        {errMsg && (
          <small style={{ display: 'block', marginTop: 8, color: '#DC2626', fontWeight: 600 }}>
            {errMsg}
          </small>
        )}

        <div className="btns" style={{ justifyContent: 'flex-end', marginTop: 16 }}>
          <button type="button" className="btn glass" onClick={onClose}>Cancelar</button>
          <button type="submit" className="btn primary-glow" disabled={processing}>
            <ArrowsDownUp size={16} weight="bold" />
            {processing ? 'Interpretando con IA…' : 'Aplicar en calendario'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

/* Modal de Confirmación "¡Listo, Dra. Paola!" tras ejecutar cambio en el calendario */
function VoiceDoneModal({ info, docName, onClose }) {
  const shortDoc = shortDoctorTitle(docName)
  return (
    <Modal
      open={!!info}
      onClose={onClose}
      title={`¡Listo, ${shortDoc}!`}
      subtitle="El ajuste por voz se aplicó directamente en su calendario"
      small
    >
      {info && (
        <div style={{ textAlign: 'center', padding: '6px 4px 2px' }}>
          <div className="voice-ok-badge">
            <CheckCircle size={34} weight="fill" />
          </div>

          <p style={{ fontSize: 15, color: '#494949', margin: '10px 0 14px', lineHeight: 1.55, fontWeight: 500 }}>
            {info.summary}
          </p>

          {info.items?.length > 0 && (
            <div className="voice-swap-cards">
              {info.items.map((it, idx) => (
                <React.Fragment key={idx}>
                  <div className="vswap-pill">
                    <span className="vswap-time">{it.time}</span>
                    <b>{it.patient}</b>
                    {it.type && <small>{it.type}</small>}
                  </div>
                  {idx === 0 && info.items.length === 2 && (
                    <div className="vswap-icon"><ArrowsDownUp size={18} weight="bold" /></div>
                  )}
                </React.Fragment>
              ))}
            </div>
          )}

          <button
            type="button"
            className="btn primary-glow block"
            style={{ marginTop: 18, minHeight: 46 }}
            onClick={onClose}
          >
            Aceptar
          </button>
        </div>
      )}
    </Modal>
  )
}

function PreevalModal({ pre, onClose, d, toast }) {
  const [tab, setTab] = useState('clinico')
  if (!pre) return null

  return (
    <Modal
      open={!!pre}
      onClose={onClose}
      title={`${pre.name} · ${pre.age}a`}
      subtitle={`${pre.folio} · ${pre.booked ? pre.booked : 'Sin cita aún'}`}
      wide
    >
      <div className="aibox">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <AI>Síntesis clínica</AI>
          <Prio p={pre.priority} />
        </div>
        <p>{pre.summary}</p>
      </div>

      <div className="det-grid">
        <div className="det-map">
          {pre.zones?.length > 0 && (
            <>
              <SafeBoundary
                fallback={
                  <div style={{ padding: 14, textAlign: 'left', fontSize: 13 }}>
                    <b>Zonas señaladas:</b> {(pre.zones || []).map(z => ZONES_LABEL[z] || z).join(', ')}
                  </div>
                }
              >
                <React.Suspense fallback={<div className="b3d-stage" style={{ height: 300 }} />}>
                  <Body3D
                    key={pre.folio}
                    readOnly
                    compact
                    height={300}
                    selected={pre.zones}
                    initialView={pre.zones.every(isBackZone) ? 'back' : 'front'}
                  />
                </React.Suspense>
              </SafeBoundary>
              <div style={{ marginTop: 10 }}>
                <HeatBar value={pre.intensity} />
              </div>
            </>
          )}
          {pre.breast?.length > 0 && (
            <div style={{ marginTop: pre.zones?.length ? 12 : 0 }}>
              <div className="sec-label">Mapa mamario</div>
              <BreastMap selected={pre.breast} readOnly size={220} />
            </div>
          )}
          {!pre.zones?.length && !pre.breast?.length && (
            <div style={{ padding: '40px 12px', color: 'var(--muted)', fontSize: 13 }}>
              <Stethoscope size={28} weight="duotone" style={{ display: 'block', margin: '0 auto 8px' }} />
              Sin zonas de dolor
            </div>
          )}
        </div>

        <div>
          <div className="seg mb">
            <button className={tab === 'clinico' ? 'on' : ''} onClick={() => setTab('clinico')}>Clínico</button>
            <button className={tab === 'historia' ? 'on' : ''} onClick={() => setTab('historia')}>Historia</button>
            <button className={tab === 'archivos' ? 'on' : ''} onClick={() => setTab('archivos')}>Estudios</button>
          </div>

          {tab === 'clinico' && (
            <>
              <div className="chips" style={{ marginBottom: 12 }}>
                {(pre.motive || []).map(x => <span className="pill" key={x}>{x}</span>)}
              </div>
              {(pre.zones?.length > 0 || pre.breast?.length > 0) && (
                <div className="kv">
                  <span>Zonas</span>
                  <b>{[...(pre.zones || []).map(z => ZONES_LABEL[z]), ...(pre.breast || []).map(b => BREAST_LABEL[b])].join(', ')}</b>
                </div>
              )}
              {pre.symptoms?.length > 0 && <div className="kv"><span>Síntomas</span><b>{pre.symptoms.join(', ')}</b></div>}
              {pre.profile?.fechaNacimiento && pre.profile.fechaNacimiento !== '—' && <div className="kv"><span>Nacimiento</span><b>{pre.profile.fechaNacimiento}</b></div>}
              {pre.profile?.estadoCivil && pre.profile.estadoCivil !== '—' && <div className="kv"><span>Estado civil / Ocupación</span><b>{pre.profile.estadoCivil}{pre.profile?.ocupacion && pre.profile.ocupacion !== '—' ? ` · ${pre.profile.ocupacion}` : ''}</b></div>}
              {pre.profile?.recomendadoPor && pre.profile.recomendadoPor !== '—' && <div className="kv"><span>Recomendado por</span><b>{pre.profile.recomendadoPor}</b></div>}
              <div className="kv"><span>Embarazo</span><b>{pre.profile?.embarazo || '—'}</b></div>
              <div className="kv"><span>Última regla</span><b>{pre.profile?.regla || '—'}</b></div>
              {pre.profile?.ciclos && pre.profile.ciclos !== '—' && <div className="kv"><span>Ciclos</span><b>{pre.profile.ciclos}</b></div>}
              {pre.profile?.colicos && <div className="kv"><span>Cólicos</span><b>{pre.profile.colicos}</b></div>}
              <div className="kv"><span>Condiciones</span><b>{pre.profile?.enfermedades || '—'}</b></div>
              {(pre.profile?.fuma || pre.profile?.alcohol) && <div className="kv"><span>Hábitos</span><b>Tabaco: {pre.profile?.fuma || 'No'} · Alcohol: {pre.profile?.alcohol || 'No'}</b></div>}
              <div className="kv"><span>Alergias</span><b>{pre.profile?.alergias || '—'}</b></div>
            </>
          )}

          {tab === 'historia' && (
            <>
              {pre.history?.menarca && pre.history.menarca !== '—' && <div className="kv"><span>1.ª menstruación</span><b>{pre.history.menarca}</b></div>}
              {pre.history?.vidaSexual && <div className="kv"><span>Vida sexual activa</span><b>{pre.history.vidaSexual}</b></div>}
              <div className="kv"><span>Embarazos</span><b>{pre.history?.embarazos || '—'}</b></div>
              {pre.profile?.metodo && pre.profile.metodo !== '—' && <div className="kv"><span>Planificación</span><b>{pre.profile.metodo}</b></div>}
              <div className="kv"><span>Cirugías</span><b>{pre.history?.cirugias || '—'}</b></div>
              <div className="kv"><span>Papanicolaou</span><b>{pre.history?.papanicolaou || '—'}</b></div>
              {pre.history?.mastografia && pre.history.mastografia !== '—' && <div className="kv"><span>Mastografía / US</span><b>{pre.history.mastografia}</b></div>}
              <div className="kv"><span>Herencia</span><b>{pre.history?.familia || '—'}</b></div>
            </>
          )}

          {tab === 'archivos' && (
            <>
              {pre.note && <p className="muted" style={{ marginTop: 0 }}>“{pre.note}”</p>}
              {pre.studies?.length
                ? pre.studies.map(s => (
                    <div className="file" key={s}>
                      <span><FileText size={15} style={{ verticalAlign: -2 }} /> {s}</span>
                      <em>AES-256</em>
                    </div>
                  ))
                : <p className="muted">Sin archivos adjuntos.</p>}
            </>
          )}

          <div className="btns" style={{ justifyContent: 'flex-end', marginTop: 20 }}>
            {!pre.booked && (
              <button className="btn glass sm" onClick={() => { toast('Horarios enviados por WhatsApp'); onClose() }}>
                <WhatsappLogo size={15} weight="fill" /> Agendar
              </button>
            )}
            <button
              className="btn primary-glow sm"
              onClick={() => {
                d.markReviewed(pre.folio)
                toast('Marcada como revisada')
                onClose()
              }}
            >
              <Check size={14} weight="bold" /> Revisada
            </button>
          </div>
        </div>
      </div>
    </Modal>
  )
}

function ScheduleModal({ open, onClose, toast }) {
  const [hours, setHours] = useState(() => {
    try { const s = localStorage.getItem('aura-doctor-hours'); return s ? JSON.parse(s) : HOURS } catch { return HOURS }
  })
  const [calId, setCalId] = useState(() => {
    try { return localStorage.getItem('aura-doctor-calendar-id') || '' } catch { return '' }
  })
  const [calStatus, setCalStatus] = useState(null)
  const [testingCal, setTestingCal] = useState(false)
  const [calResult, setCalResult] = useState(null)

  useEffect(() => {
    if (open && !calStatus) getCalendarStatus().then(setCalStatus)
  }, [open])

  const copyServiceEmail = () => {
    if (!calStatus?.serviceEmail) return
    navigator.clipboard?.writeText(calStatus.serviceEmail)
    toast('Correo de sincronización copiado')
  }

  const testCalendar = async () => {
    if (!calId.trim()) { toast('Escriba su correo Gmail o Calendar ID'); return }
    try { localStorage.setItem('aura-doctor-calendar-id', calId.trim()) } catch { /* nada */ }
    setTestingCal(true)
    const res = await fetchCalendarEvents(calId.trim())
    setCalResult(res)
    setTestingCal(false)
    if (res.ok) toast(`Conectado a ${res.calendarName} (${res.count} eventos próximos)`)
    else toast(res.error || 'No se pudo conectar aún')
  }

  return (
    <Modal open={open} onClose={onClose} title="Disponibilidad y Google Calendar" subtitle="Sincronización permanente sin caducidad de tokens">
      <div className="aibox" style={{ marginBottom: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 8 }}>
          <span className="ai-tag"><CalendarCheck size={12} weight="bold" /> Google Calendar</span>
          <span className={'badge ' + (calResult?.ok ? 'g' : calStatus?.configured ? 'p' : 'y')}>
            {calResult?.ok ? 'Conectado en vivo' : calStatus?.configured ? 'Listo para vincular' : 'Pendiente Secret JSON'}
          </span>
        </div>

        {calStatus?.serviceEmail && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
            <small style={{ color: '#494949', wordBreak: 'break-all', flex: 1 }}>
              Comparta su calendario con: <b>{calStatus.serviceEmail}</b>
            </small>
            <button type="button" className="btn glass sm" onClick={copyServiceEmail}>Copiar correo</button>
          </div>
        )}

        <div style={{ display: 'flex', gap: 8 }}>
          <input
            className="inp"
            placeholder="Su Gmail o ID del calendario de consulta…"
            value={calId}
            onChange={e => setCalId(e.target.value)}
          />
          <button type="button" className="btn primary-glow sm" onClick={testCalendar} disabled={testingCal}>
            {testingCal ? 'Probando…' : 'Probar'}
          </button>
        </div>
        {calResult && (
          <small style={{ display: 'block', marginTop: 8, color: calResult.ok ? '#065F46' : '#DC2626', fontWeight: 600 }}>
            {calResult.ok
              ? `✓ Sincronizado con "${calResult.calendarName}" · ${calResult.count} eventos leídos en los próximos 14 días.`
              : `⚠ ${calResult.error}`}
          </small>
        )}
      </div>

      <div className="sec-label">Horario habitual</div>
      {hours.map((h, i) => (
        <div className="kv" key={h.day}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <AppleSwitch checked={h.on} onChange={v => setHours(hs => hs.map((x, j) => (j === i ? { ...x, on: v } : x)))} />
            <b style={{ color: 'var(--ink)' }}>{h.day}</b>
          </div>
          <span>{h.on ? `${h.from} – ${h.to}` : 'Cerrado'}</span>
        </div>
      ))}

      <div className="sec-label" style={{ marginTop: 16 }}>Bloqueos activos</div>
      {BLOCKS.map(b => (
        <div className="kv" key={b.label}>
          <span>{DAYS.find(x => x.key === b.date)?.label} · {b.label}</span>
          <b>{b.from} – {b.to}</b>
        </div>
      ))}
      <div className="kv"><span>22 – 30 dic · Vacaciones</span><b>Todo el día</b></div>

      <div className="btns" style={{ justifyContent: 'space-between' }}>
        <button className="btn glass sm" onClick={() => toast('Bloqueo sincronizado')}>
          <Plus size={14} weight="bold" /> Bloquear fecha
        </button>
        <button
          className="btn primary-glow sm"
          onClick={() => {
            try {
              localStorage.setItem('aura-doctor-hours', JSON.stringify(hours))
              if (calId.trim()) localStorage.setItem('aura-doctor-calendar-id', calId.trim())
            } catch { /* nada */ }
            syncDoctorPrefsToDB({ schedule_hours: hours, google_calendar_id: calId.trim() || null }).catch(() => {})
            toast('Horario y calendario guardados')
            onClose()
          }}
        >
          Guardar
        </button>
      </div>
    </Modal>
  )
}

const DEFAULT_ALERTS = [
  ['Agenda matutina (7:30)', true],
  ['Alertas de urgencia', true],
  ['Preevaluaciones prioritarias', true],
  ['Cambios y cancelaciones', true],
  ['Dudas médicas escaladas', true],
]

function SettingsModal({ open, onClose, toast, onLogout }) {
  const [alerts, setAlerts] = useState(() => {
    try { const s = localStorage.getItem('aura-doctor-alerts'); return s ? JSON.parse(s) : DEFAULT_ALERTS } catch { return DEFAULT_ALERTS }
  })
  const [unlocked, setUnlocked] = useState(false)
  const [aiStatus, setAiStatus] = useState(null)
  const [calStatus, setCalStatus] = useState(null)
  const [checkingAI, setCheckingAI] = useState(false)

  const runHealthCheck = async (silent = false) => {
    setCheckingAI(true)
    const [res, cal] = await Promise.all([checkAIHealth(), getCalendarStatus()])
    setAiStatus(res)
    setCalStatus(cal)
    setCheckingAI(false)
    if (!silent) {
      if (res.status === 'healthy') toast(`Sistema estable (${res.activeModel})`)
      else if (res.status === 'fallback') toast(`Operando con modelo de respaldo (${res.activeModel})`)
      else toast(res.message || 'Revise diagnóstico de soporte')
    }
  }

  useEffect(() => {
    if (open && !aiStatus) runHealthCheck(true)
    if (!open) setUnlocked(false)
  }, [open])

  // Semáforo simple para el médico: green ('ok') | yellow ('warn') | red ('err')
  const healthLevel = (() => {
    if (!isSupabaseConfigured) return 'err'
    if (!aiStatus || checkingAI) return 'ok'
    if (aiStatus.status === 'healthy') return calStatus?.configured === false ? 'warn' : 'ok'
    if (aiStatus.status === 'fallback') return 'warn'
    return 'err'
  })()

  const savePrefs = () => {
    try { localStorage.setItem('aura-doctor-alerts', JSON.stringify(alerts)) } catch { /* nada */ }
    syncDoctorPrefsToDB({ alert_prefs: Object.fromEntries(alerts) }).catch(() => {})
    toast('Preferencias guardadas')
    onClose()
  }

  return (
    <Modal open={open} onClose={onClose} title="Avisos y preferencias" subtitle="Notificaciones en su WhatsApp personal">
      {alerts.map(([label, on], idx) => (
        <div className="kv" key={label}>
          <span style={{ color: 'var(--ink)' }}>{label}</span>
          <AppleSwitch checked={on} onChange={v => setAlerts(a => a.map((row, j) => (j === idx ? [row[0], v] : row)))} />
        </div>
      ))}

      {/* Área de Soporte y Desarrollo con Semáforo y Candado */}
      <div className="support-box">
        <div className="support-head">
          <span className="support-title">Área de soporte y desarrollo</span>
          <button type="button" className="unlock-btn" onClick={() => setUnlocked(u => !u)}>
            {unlocked ? <LockKeyOpen size={14} weight="bold" /> : <LockKey size={14} weight="bold" />}
            <span>{unlocked ? 'Bloquear' : 'Desbloquear'}</span>
          </button>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--ink)' }}>Salud del sistema</span>
          <span className={'sem-plain ' + healthLevel}>
            <i />
            {healthLevel === 'ok' ? 'Estable' : healthLevel === 'warn' ? 'Revisar' : 'Contactar soporte'}
          </span>
        </div>

        {unlocked && (
          <div className="support-details">
            <div className="kv">
              <span>Base de datos Supabase</span>
              <span className={'badge ' + (isSupabaseConfigured ? 'g' : 'r')}>
                {isSupabaseConfigured ? 'Conectada (RLS activo)' : 'Falta VITE_SUPABASE_ANON_KEY'}
              </span>
            </div>
            <div className="kv">
              <span>Motor de IA (anti-caducidad)</span>
              <span className={'badge ' + (aiStatus?.status === 'healthy' ? 'g' : aiStatus?.status === 'fallback' ? 'y' : 'r')}>
                {checkingAI
                  ? 'Verificando…'
                  : aiStatus?.status === 'healthy'
                    ? `Óptimo · ${aiStatus.activeModel}`
                    : aiStatus?.status === 'fallback'
                      ? `Respaldo · ${aiStatus.activeModel}`
                      : 'Sin respuesta IA'}
              </span>
            </div>
            <div className="kv">
              <span>Google Calendar API</span>
              <span className={'badge ' + (calStatus?.configured ? 'g' : 'y')}>
                {calStatus?.configured ? 'Service Account activa' : 'Pendiente Secret JSON'}
              </span>
            </div>
            <div className="kv">
              <span>Transporte y almacenamiento</span>
              <b>TLS 1.3 + Cifrado en reposo</b>
            </div>

            <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
              <button type="button" className="btn glass sm" onClick={() => runHealthCheck(false)} disabled={checkingAI}>
                <Cpu size={14} weight="bold" /> Probar IA ahora
              </button>
              <button
                type="button"
                className="btn danger-soft sm"
                onClick={() => { resetDemo(); toast('Datos locales de prueba reiniciados'); setTimeout(() => location.reload(), 500) }}
              >
                <ArrowsClockwise size={14} weight="bold" /> Reiniciar pruebas locales
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="btns" style={{ justifyContent: 'flex-end', marginTop: 18 }}>
        <button type="button" className="btn primary-glow" onClick={savePrefs}>
          Guardar preferencias
        </button>
      </div>
    </Modal>
  )
}

/* =========================================================
   1. ESPACIO: MI DÍA (KPIS VISUALES + CERO TEXTO EXTRA)
   ========================================================= */
function MiDia({ doc, d, nav, openAppt, openPre, onOpenNewAppt, onOpenVoiceAppt, onOpenSettings }) {
  const today = d.appts.filter(a => a.date === TODAY).sort((a, b) => a.time.localeCompare(b.time))
  const pending = d.preevals.filter(p => !p.reviewed)

  return (
    <div className="anim-in">
      <div className="page-h">
        <div>
          <h1>{doc.name}</h1>
          <div className="page-sub">{TODAY_LABEL} · {doc.room}</div>
        </div>
      </div>

      <div className="grid2">
        <div className="card">
          <div className="card-h">
            <h3><CalendarBlank size={18} weight="duotone" /> Agenda del día</h3>
            <button className="link sm" onClick={() => nav('agenda')}>Calendario <ArrowRight size={13} /></button>
          </div>
          {today.map(a => {
            const tp = TYPES[a.type] || { color: '#6344F5' }
            return (
              <div className="row-appt clickable" key={a.id} onClick={() => openAppt(a)}>
                <span className="time">{a.time}</span>
                <i style={{ width: 8, height: 8, borderRadius: '50%', background: tp.color, flex: 'none' }} />
                <div className="grow">
                  <div>
                    <b>{a.patient}</b>
                    {a.demo && <span className="badge p sm" style={{ marginLeft: 6 }}>En vivo</span>}
                  </div>
                  <small>{a.type}</small>
                </div>
                {a.pre && <Heartbeat size={16} weight="fill" style={{ color: 'var(--pink)' }} title="Preevaluación 3D" />}
                <Badge s={a.status} />
              </div>
            )
          })}
        </div>

        <div className="card">
          <div className="card-h">
            <h3><Lightning size={18} weight="duotone" style={{ color: 'var(--accent)' }} /> Atención prioritaria</h3>
            <span className="badge p sm">{pending.length + 2}</span>
          </div>

          {pending.slice(0, 3).map(p => (
            <button className={'att' + (p.priority === 'alta' ? ' r' : '')} key={p.folio} onClick={() => openPre(p.folio)}>
              <div className="att-ic">
                {p.priority === 'alta' ? <WarningCircle size={19} weight="fill" /> : <Heartbeat size={19} weight="duotone" />}
              </div>
              <div className="grow">
                <b>{p.name} {p.demo && <span className="badge p sm">En vivo</span>}</b>
                <span>{p.motive[0]}{p.intensity ? ` · ${p.intensity}/10` : ''}</span>
              </div>
              <ArrowRight size={15} className="muted" />
            </button>
          ))}

          <button className="att" onClick={() => nav('bandeja')}>
            <div className="att-ic"><ChatCircleDots size={19} weight="duotone" /></div>
            <div className="grow">
              <b>Bandeja WhatsApp</b>
              <span>2 dudas clínicas</span>
            </div>
            <span className="badge p sm">2</span>
          </button>

          <button className="att" onClick={() => nav('pacientes')}>
            <div className="att-ic"><ArrowsClockwise size={19} weight="duotone" /></div>
            <div className="grow">
              <b>Controles anuales</b>
              <span>3 por recordar</span>
            </div>
            <ArrowRight size={15} className="muted" />
          </button>
        </div>
      </div>
    </div>
  )
}

/* =========================================================
   2. ESPACIO: AGENDA
   ========================================================= */
function AgendaView({ d, openAppt, onOpenNewAppt, onOpenVoiceAppt, focusDate, voiceAnim, toast }) {
  const [mode, setMode] = useState('semana')
  const [schedOpen, setSchedOpen] = useState(false)
  const [selectedDay, setSelectedDay] = useState(() => focusDate || TODAY)
  const [mondayISO, setMondayISO] = useState(() => getMondayISO(focusDate || TODAY))
  const calWrapRef = useRef(null)

  useEffect(() => {
    if (focusDate) {
      setSelectedDay(focusDate)
      setMondayISO(getMondayISO(focusDate))
    }
  }, [focusDate])

  useEffect(() => {
    if (voiceAnim?.ids?.length && calWrapRef.current) {
      calWrapRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
  }, [voiceAnim])

  const startMin = 8 * 60, endMin = 20 * 60 + 30, PX = 1.12
  const hours = Array.from({ length: 13 }, (_, i) => 8 + i)
  const toMin = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m }
  const weekDays = useMemo(() => buildWeekDays(mondayISO), [mondayISO])
  const activeSingleDay = selectedDay || focusDate || TODAY
  const days = mode === 'semana' ? weekDays : [{ key: activeSingleDay, label: formatDateShort(activeSingleDay) }]

  const shiftWeek = dir => {
    const dt = parseISODate(mondayISO)
    dt.setDate(dt.getDate() + dir * 7)
    const nextMon = toISODate(dt)
    setMondayISO(nextMon)
    setSelectedDay(nextMon)
  }

  const mobileDaysToShow = mode === 'dia'
    ? [{ key: activeSingleDay, label: formatDateShort(activeSingleDay) }]
    : weekDays

  return (
    <div className="anim-in">
      <div className="page-h agenda-page-h">
        <div className="agenda-title-row">
          <h1>Agenda</h1>
          {voiceAnim?.ids?.length > 0 && (
            <div className="meta-pills">
              <span className="mpill voice-live-pill">
                <ArrowsDownUp size={13} weight="bold" /> Reorganizando horario por voz…
              </span>
            </div>
          )}
        </div>
        <div className="page-actions agenda-actions-bar">
          {mode === 'semana' && (
            <div className="cal-nav-grp desktop-cal-nav">
              <button className="icon-btn" onClick={() => shiftWeek(-1)} title="Semana anterior">
                <CaretLeft size={15} weight="bold" />
              </button>
              <button className="btn glass sm" onClick={() => { setMondayISO(getMondayISO(TODAY)); setSelectedDay(TODAY) }}>Hoy</button>
              <button className="icon-btn" onClick={() => shiftWeek(1)} title="Semana siguiente">
                <CaretRight size={15} weight="bold" />
              </button>
            </div>
          )}
          <div className="seg agenda-seg">
            <button className={mode === 'dia' ? 'on' : ''} onClick={() => setMode('dia')}>Día</button>
            <button className={mode === 'semana' ? 'on' : ''} onClick={() => setMode('semana')}>Semana</button>
          </div>
          <div className="agenda-btn-row">
            <button className="btn glass agenda-voice-btn" onClick={onOpenVoiceAppt}>
              <Microphone size={16} weight="fill" style={{ color: '#0CBCAD' }} />
              <span className="hide-sm">Administrar cita por voz</span>
              <span className="show-sm-inline">Por voz</span>
            </button>
            <button className="btn glass" onClick={() => setSchedOpen(true)}>
              <Clock size={16} weight="bold" /> Horarios
            </button>
            <button className="btn primary-glow" onClick={onOpenNewAppt}>
              <Plus size={15} weight="bold" /> Cita
            </button>
          </div>
        </div>
      </div>

      <div className="legend">
        {Object.entries(TYPES).map(([k, v]) => <span key={k}><i style={{ background: v.color }} />{k}</span>)}
        <span><i className="blk" />Bloqueo</span>
      </div>

      {/* Vista Móvil Optimizada: tira de días + tarjetas limpias sin espacios muertos */}
      <div className="mobile-agenda">
        <div className="mag-week-bar">
          <button type="button" className="icon-btn sm" onClick={() => shiftWeek(-1)} aria-label="Semana anterior">
            <CaretLeft size={15} weight="bold" />
          </button>
          <div className="mag-days">
            {weekDays.map(wd => {
              const parts = wd.label.split(' ')
              const dayName = parts[0] || wd.label
              const dayNum = parts[1] || ''
              const count = d.appts.filter(a => a.date === wd.key && a.status !== 'cancelada').length
              const isSelected = mode === 'dia' && wd.key === activeSingleDay
              return (
                <button
                  type="button"
                  key={wd.key}
                  className={'mag-day' + (isSelected ? ' on' : '') + (wd.key === TODAY ? ' today' : '')}
                  onClick={() => { setSelectedDay(wd.key); setMode('dia') }}
                >
                  <small>{dayName}</small>
                  <b>{dayNum}</b>
                  {count > 0 && <i />}
                </button>
              )
            })}
          </div>
          <button type="button" className="icon-btn sm" onClick={() => shiftWeek(1)} aria-label="Semana siguiente">
            <CaretRight size={15} weight="bold" />
          </button>
        </div>

        <div className="mag-list">
          {mobileDaysToShow.map(dayObj => {
            const dayAppts = d.appts
              .filter(a => a.date === dayObj.key && a.status !== 'cancelada')
              .sort((x, y) => x.time.localeCompare(y.time))
            const dayBlocks = BLOCKS.filter(b => b.date === dayObj.key)

            if (mode === 'semana' && dayAppts.length === 0 && dayBlocks.length === 0) return null

            return (
              <div className="mag-day-group" key={dayObj.key}>
                <div className="mag-day-head">
                  <b>{dayObj.key === TODAY ? `Hoy · ${dayObj.label}` : dayObj.label}</b>
                  <span>{dayAppts.length} {dayAppts.length === 1 ? 'cita' : 'citas'}</span>
                </div>

                {dayAppts.length === 0 && dayBlocks.length === 0 ? (
                  <div className="mag-empty">
                    <span>Sin citas programadas este día</span>
                    <button type="button" className="btn glass sm" onClick={onOpenNewAppt}>
                      <Plus size={14} weight="bold" /> Agendar
                    </button>
                  </div>
                ) : (
                  <div className="mag-cards">
                    {dayAppts.map(a => {
                      const t = TYPES[a.type] || { min: 30, color: '#0CBCAD' }
                      const isVoiceTarget = voiceAnim?.ids?.includes(a.id)
                      const animCls = isVoiceTarget ? (voiceAnim.phase === 'moving' ? ' voice-swapped' : ' voice-focus') : ''
                      return (
                        <button
                          type="button"
                          key={a.id}
                          className={'mag-card ' + a.status + animCls}
                          style={{ borderLeftColor: t.color }}
                          onClick={() => openAppt(a)}
                        >
                          <div className="mag-time">
                            <b>{a.time}</b>
                            <small>{t.min} min</small>
                          </div>
                          <div className="mag-info">
                            <div className="mag-name">
                              {isVoiceTarget && <ArrowsDownUp size={13} weight="bold" style={{ color: '#0CBCAD', marginRight: 4 }} />}
                              {a.patient}
                            </div>
                            <div className="mag-meta">
                              <span>{a.type}</span>
                              <Badge s={a.status} />
                            </div>
                          </div>
                          <CaretRight size={16} weight="bold" className="mag-arrow" />
                        </button>
                      )
                    })}
                    {dayBlocks.map(b => (
                      <div key={b.label} className="mag-block">
                        <b>{b.from} – {b.to}</b>
                        <span>{b.label}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </div>

      {/* Vista Escritorio: cuadrícula horaria completa */}
      <div className="cal card desktop-agenda-cal" ref={calWrapRef}>
        <div className="cal-grid" style={{ gridTemplateColumns: `52px repeat(${days.length}, 1fr)` }}>
          <div />
          {days.map(x => <div key={x.key} className={'cal-dh' + (x.key === TODAY ? ' today' : '')}>{x.label}</div>)}
          <div className="cal-times" style={{ height: (endMin - startMin) * PX }}>
            {hours.map(h => <div key={h} style={{ top: (h * 60 - startMin) * PX }}>{h}:00</div>)}
          </div>
          {days.map(x => (
            <div key={x.key} className="cal-col" style={{ height: (endMin - startMin) * PX }}>
              {hours.map(h => <div key={h} className="cal-line" style={{ top: (h * 60 - startMin) * PX }} />)}
              {BLOCKS.filter(b => b.date === x.key).map(b => (
                <div key={b.label} className="cal-block" style={{ top: (toMin(b.from) - startMin) * PX, height: (toMin(b.to) - toMin(b.from)) * PX }}>
                  {b.label}
                </div>
              ))}
              {d.appts.filter(a => a.date === x.key && a.status !== 'cancelada').map(a => {
                const t = TYPES[a.type] || { min: 30, color: '#6344F5' }
                const isVoiceTarget = voiceAnim?.ids?.includes(a.id)
                const animCls = isVoiceTarget ? (voiceAnim.phase === 'moving' ? ' voice-swapped' : ' voice-focus') : ''
                return (
                  <button
                    key={a.id}
                    className={'cal-ev ' + a.status + animCls}
                    style={{ top: (toMin(a.time) - startMin) * PX, height: t.min * PX - 3, borderLeftColor: t.color }}
                    onClick={() => openAppt(a)}
                  >
                    <b>
                      {isVoiceTarget && <ArrowsDownUp size={12} weight="bold" style={{ marginRight: 4, verticalAlign: -1, color: '#0CBCAD' }} />}
                      {a.time} · {a.patient}
                    </b>
                    <span>{a.type}</span>
                  </button>
                )
              })}
            </div>
          ))}
        </div>
      </div>

      <ScheduleModal open={schedOpen} onClose={() => setSchedOpen(false)} toast={toast} />
    </div>
  )
}

/* =========================================================
   3. ESPACIO: PACIENTES (VISUAL E ICONOGRÁFICO)
   ========================================================= */
const MOTIVE_TAGS_KEY = 'aura-patient-motives-v1'
const DEFAULT_MOTIVE_TAGS = [...new Set(PATIENTS.map(p => p.motive))].map(m => ({ key: m, label: m }))

function PacientesHub({ d, openPre, toast, defaultTab, onEditPreconsulta, onOpenNewAppt, initialPatient, clearInitialPatient }) {
  const [tab, setTab] = useState(defaultTab || 'expedientes')
  const [q, setQ] = useState('')
  const [voiceSearching, setVoiceSearching] = useState(false)
  const [motive, setMotive] = useState('Todos')
  const [motiveTags, setMotiveTags] = useState(() => {
    try {
      const raw = localStorage.getItem(MOTIVE_TAGS_KEY)
      return raw ? JSON.parse(raw) : DEFAULT_MOTIVE_TAGS
    } catch {
      return DEFAULT_MOTIVE_TAGS
    }
  })
  const [tagsModalOpen, setTagsModalOpen] = useState(false)
  const [newTagName, setNewTagName] = useState('')
  const [src, setSrc] = useState('Todas')
  const [patPage, setPatPage] = useState(1)
  const [selPat, setSelPat] = useState(initialPatient || null)
  const [selPros, setSelPros] = useState(null)
  const patRecRef = useRef(null)

  useEffect(() => {
    if (initialPatient) {
      setSelPat(initialPatient)
      clearInitialPatient?.()
    }
  }, [initialPatient])

  const saveMotiveTags = next => {
    setMotiveTags(next)
    try { localStorage.setItem(MOTIVE_TAGS_KEY, JSON.stringify(next)) } catch { /* nada */ }
  }

  const labelForMotive = rawMotive => motiveTags.find(t => t.key === rawMotive)?.label || rawMotive

  useEffect(() => { if (defaultTab) setTab(defaultTab) }, [defaultTab])
  useEffect(() => { setPatPage(1) }, [q, motive])
  useEffect(() => () => { patRecRef.current?.stop?.() }, [])

  const openPatientFromPre = pre => {
    const matched = PATIENTS.find(p => p.pre === pre.folio || p.name.toLowerCase() === (pre.name || '').toLowerCase())
    setSelPat(
      matched || {
        id: pre.folio,
        name: pre.name,
        age: pre.age,
        docId: 'Expediente ' + pre.folio,
        curp: '',
        phone: 'WhatsApp verificado',
        allergies: pre.profile?.alergias || 'Ninguna conocida',
        tag: (pre.motive || [])[0] || 'Primera vez',
        next: pre.booked || 'Por agendar',
        visits: 0,
        pre: pre.folio,
      }
    )
  }

  if (selPat) {
    const linkedPre = d.preevals.find(
      p => (selPat.pre && p.folio === selPat.pre) || p.name.toLowerCase() === (selPat.name || '').toLowerCase()
    ) || null

    return (
      <PatientChartView
        patient={selPat}
        preeval={linkedPre}
        onBack={() => setSelPat(null)}
        onOpenNewAppt={onOpenNewAppt}
        onMarkPreReviewed={pre => {
          if (pre?.demo) d.setSubs(updateSub(pre.folio, { reviewed: true }))
        }}
        toast={toast}
      />
    )
  }

  const togglePatVoiceSearch = () => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition
    if (voiceSearching) {
      patRecRef.current?.stop?.()
      setVoiceSearching(false)
      return
    }
    if (!SR) {
      toast('Su navegador no soporta búsqueda por voz directa')
      return
    }
    const rec = new SR()
    rec.lang = 'es-MX'
    rec.interimResults = true
    rec.onresult = ev => {
      let txt = ''
      for (let i = 0; i < ev.results.length; i++) txt += ev.results[i][0].transcript
      setQ(txt.replace(/[.,;]+$/, '').trim())
    }
    rec.onerror = () => setVoiceSearching(false)
    rec.onend = () => setVoiceSearching(false)
    patRecRef.current = rec
    rec.start()
    setVoiceSearching(true)
  }

  const normStr = s => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  const qNorm = normStr(q)

  const preList = [...d.preevals].sort((a, b) => (a.reviewed - b.reviewed) || (a.priority === 'alta' ? -1 : 1) - (b.priority === 'alta' ? -1 : 1))
  const patList = PATIENTS.filter(p =>
    (motive === 'Todos' || p.motive === motive || labelForMotive(p.motive) === motive) &&
    (!qNorm || normStr(p.name).includes(qNorm) || normStr(p.docId).includes(qNorm) || normStr(p.curp).includes(qNorm) || normStr(p.phone).includes(qNorm))
  )
  const PAT_PAGE_SIZE = 5
  const patTotalPages = Math.max(1, Math.ceil(patList.length / PAT_PAGE_SIZE))
  const safePatPage = Math.min(patPage, patTotalPages)
  const patPageItems = patList.slice((safePatPage - 1) * PAT_PAGE_SIZE, safePatPage * PAT_PAGE_SIZE)
  const prosList = d.prospects.filter(p => src === 'Todas' || p.source === src)

  return (
    <div className="anim-in">
      <div className="page-h">
        <h1>Pacientes</h1>
        <div className="page-actions">
          <div className="seg">
            <button className={tab === 'expedientes' ? 'on' : ''} onClick={() => setTab('expedientes')}>
              <Users size={15} weight="bold" /> Expedientes
            </button>
            <button className={tab === 'preeval' ? 'on' : ''} onClick={() => setTab('preeval')}>
              <Heartbeat size={15} weight="bold" /> Preevaluaciones ({d.preevals.filter(p => !p.reviewed).length})
            </button>
            <button className={tab === 'prospectos' ? 'on' : ''} onClick={() => setTab('prospectos')}>
              <TrendUp size={15} weight="bold" /> Prospectos
            </button>
          </div>
        </div>
      </div>

      {tab === 'preeval' && (
        <>
          <div className="cards-grid">
          {preList.map(p => (
            <button key={p.folio} className="pcard" onClick={() => openPatientFromPre(p)}>
              <div className="pcard-top">
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div className="doc-av" style={{ width: 34, height: 34, fontSize: 12 }}>
                    {p.name.split(' ').map(w => w[0]).slice(0, 2).join('')}
                  </div>
                  <div>
                    <h3>{p.name} <span className="muted" style={{ fontWeight: 400 }}>· {p.age}a</span></h3>
                    <small className="muted">{p.folio}</small>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
                  {p.demo && <span className="badge p sm">En vivo</span>}
                  <Prio p={p.priority} />
                </div>
              </div>

              <div className="chips">
                {p.motive.map(m => <span className="pill" key={m}>{m}</span>)}
              </div>

              <HeatBar value={p.intensity || 0} />

              <div className="pcard-foot">
                <span>
                  <CalendarBlank size={13} style={{ verticalAlign: -2, marginRight: 4 }} />
                  {p.booked ? p.booked : 'Por agendar'}
                </span>
                <span className="link sm">Ver 3D <ArrowRight size={12} /></span>
              </div>
            </button>
          ))}
        </div>
        </>
      )}

      {tab === 'expedientes' && (
        <>
          <div className="pat-controls-row">
            {/* Escritorio: chips visibles */}
            <div className="chips pat-chips-desktop" style={{ alignItems: 'center' }}>
              <button className={'chip' + (motive === 'Todos' ? ' on' : '')} onClick={() => setMotive('Todos')}>Todos</button>
              {motiveTags.map(t => (
                <button key={t.key} className={'chip' + (motive === t.key ? ' on' : '')} onClick={() => setMotive(t.key)}>
                  {t.label}
                </button>
              ))}
              <button
                type="button"
                className="chip"
                style={{ borderStyle: 'dashed', color: '#0CBCAD', borderColor: 'rgba(12,188,173,0.45)' }}
                onClick={() => setTagsModalOpen(true)}
                title="Personalizar etiquetas con su vocabulario"
              >
                <PencilSimpleLine size={13} weight="bold" /> Editar etiquetas
              </button>
            </div>

            {/* Móvil: 1 solo dropdown de etiquetas + botón lápiz compacto */}
            <div className="pat-filter-mobile">
              <div style={{ flex: 1 }}>
                <AppleSelect
                  value={motive}
                  onChange={setMotive}
                  options={[
                    { value: 'Todos', label: 'Filtrar: Todos' },
                    ...motiveTags.map(t => ({ value: t.key, label: t.label })),
                  ]}
                />
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setTagsModalOpen(true)}
                title="Editar etiquetas"
                aria-label="Editar etiquetas"
              >
                <PencilSimpleLine size={16} weight="bold" style={{ color: '#0CBCAD' }} />
              </button>
            </div>

            <div className="search-box voice-search-box pat-search-full">
              <MagnifyingGlass size={16} weight="bold" className="s-lead-ic" />
              <input
                className="inp"
                placeholder={voiceSearching ? 'Escuchando nombre o documento…' : 'Buscar por nombre, INE o CURP…'}
                value={q}
                onChange={e => setQ(e.target.value)}
              />
              <button
                type="button"
                className={'vsearch-mic' + (voiceSearching ? ' rec' : '')}
                onClick={togglePatVoiceSearch}
                title="Buscar paciente por voz"
              >
                {voiceSearching ? <StopCircle size={17} weight="fill" /> : <Microphone size={17} weight="fill" />}
              </button>
            </div>
          </div>
          <div className="card table-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Paciente</th>
                  <th className="hide-sm">Documento</th>
                  <th className="hide-sm">Especialidad</th>
                  <th className="hide-sm">Última</th>
                  <th>Próxima</th>
                </tr>
              </thead>
              <tbody>
                {patPageItems.map(p => (
                  <tr key={p.id} onClick={() => setSelPat(p)}>
                    <td><b>{p.name}</b><small>{p.age}a · {p.tag}</small></td>
                    <td className="hide-sm"><b style={{ fontSize: 12.5 }}>{p.docId}</b><small>{p.curp}</small></td>
                    <td className="hide-sm"><span className="badge n">{labelForMotive(p.motive)}</span></td>
                    <td className="hide-sm">{p.last}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>{p.next}</td>
                  </tr>
                ))}
                {patPageItems.length === 0 && (
                  <tr>
                    <td colSpan="5" style={{ textAlign: 'center', color: 'var(--muted)', padding: '18px 10px' }}>
                      No se encontraron pacientes con ese filtro.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
            {patTotalPages > 1 && (
              <div className="pat-pager">
                <button
                  type="button"
                  className="btn glass sm"
                  disabled={safePatPage <= 1}
                  onClick={() => setPatPage(p => Math.max(1, p - 1))}
                >
                  <CaretLeft size={14} weight="bold" /> Anterior
                </button>
                <span className="pat-pager-info">
                  Página <b>{safePatPage}</b> de {patTotalPages} · {patList.length} pacientes
                </span>
                <button
                  type="button"
                  className="btn glass sm"
                  disabled={safePatPage >= patTotalPages}
                  onClick={() => setPatPage(p => Math.min(patTotalPages, p + 1))}
                >
                  Siguiente <CaretRight size={14} weight="bold" />
                </button>
              </div>
            )}
          </div>
        </>
      )}

      {tab === 'prospectos' && (
        <>
          <div className="desktop-only-chips" style={{ marginBottom: 14 }}>
            <Chips single options={['Todas', 'WhatsApp', 'Instagram', 'Web']} value={src} onChange={setSrc} />
          </div>
          <div className="mobile-only-select" style={{ marginBottom: 14 }}>
            <AppleSelect
              value={src}
              onChange={setSrc}
              options={[
                { value: 'Todas', label: 'Canal: Todas' },
                { value: 'WhatsApp', label: 'WhatsApp' },
                { value: 'Instagram', label: 'Instagram' },
                { value: 'Web', label: 'Web' },
              ]}
            />
          </div>
          <div className="kanban">
            {STAGES.map(s => {
              const items = prosList.filter(p => p.stage === s.key)
              return (
                <div className="kcol" key={s.key}>
                  <div className="kcol-h"><b>{s.label}</b><span>{items.length}</span></div>
                  {items.map(p => (
                    <button key={p.id} className={'kcard' + (p.demo ? ' demo' : '')} onClick={() => setSelPros(p)}>
                      <div className="kc-top">
                        <b>{p.name}</b>
                        {p.priority === 'alta' && <span className="dot r" />}
                      </div>
                      <small>{p.motive}</small>
                      <div className="kc-bot">
                        <span className={'src ' + p.source.toLowerCase()}>{p.source}</span>
                        <span>{p.when}</span>
                      </div>
                    </button>
                  ))}
                </div>
              )
            })}
          </div>
        </>
      )}

      {tab === 'seguimiento' && (
        <>
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 14 }}>
            <button className="btn primary-glow sm" onClick={() => setPlanOpen(true)}>
              <Plus size={14} weight="bold" /> Nuevo plan
            </button>
          </div>
          <div className="grid2-eq">
            <div className="card">
              <div className="card-h"><h3><CheckCircle size={18} weight="duotone" /> Planes activos</h3></div>
              {PLANS.map(p => (
                <div className="row-appt" key={p.id}>
                  <div className="grow"><b>{p.name}</b><small>{p.title}</small></div>
                  <span className="badge g">{p.status}</span>
                </div>
              ))}
            </div>
            <div className="card">
              <div className="card-h"><h3><Clock size={18} weight="duotone" /> Controles preventivos</h3></div>
              {CONTROLS.map(c => (
                <div className="row-appt" key={c.name}>
                  <div className="grow"><b>{c.name}</b><small>{c.reason}</small></div>
                  <span className={'badge ' + (c.due === 'Vencido' ? 'r' : 'n')}>{c.due}</span>
                  <button className="btn glass sm" onClick={() => toast(`Recordatorio enviado a ${c.name.split(' ')[0]}`)}>
                    {c.action}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      {/* Modal Editar Etiquetas de Filtro */}
      <Modal
        open={tagsModalOpen}
        onClose={() => setTagsModalOpen(false)}
        title="Etiquetas de clasificación"
        subtitle="Personalice los nombres según el vocabulario de su consulta"
        small
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 300, overflowY: 'auto', paddingRight: 4 }}>
          {motiveTags.map((t, idx) => (
            <div key={t.key} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <input
                className="inp"
                style={{ padding: '9px 12px', fontSize: 14 }}
                value={t.label}
                onChange={e => {
                  const val = e.target.value
                  saveMotiveTags(motiveTags.map((x, j) => (j === idx ? { ...x, label: val } : x)))
                }}
              />
              <button
                type="button"
                className="icon-btn"
                title="Eliminar etiqueta"
                onClick={() => {
                  const next = motiveTags.filter((_, j) => j !== idx)
                  saveMotiveTags(next)
                  if (motive === t.key) setMotive('Todos')
                }}
              >
                <Trash size={14} />
              </button>
            </div>
          ))}
        </div>

        <form
          style={{ display: 'flex', gap: 8, marginTop: 14 }}
          onSubmit={e => {
            e.preventDefault()
            if (!newTagName.trim()) return
            const clean = newTagName.trim()
            saveMotiveTags([...motiveTags, { key: clean, label: clean }])
            setNewTagName('')
          }}
        >
          <input
            className="inp"
            style={{ padding: '9px 12px', fontSize: 14 }}
            placeholder="Agregar nueva etiqueta (ej. Fertilidad)…"
            value={newTagName}
            onChange={e => setNewTagName(e.target.value)}
          />
          <button type="submit" className="btn glass sm"><Plus size={14} weight="bold" /> Agregar</button>
        </form>

        <div className="btns" style={{ justifyContent: 'space-between', marginTop: 16 }}>
          <button
            type="button"
            className="link sm"
            onClick={() => { saveMotiveTags(DEFAULT_MOTIVE_TAGS); setMotive('Todos'); toast('Etiquetas restauradas') }}
          >
            Restaurar originales
          </button>
          <button type="button" className="btn primary-glow sm" onClick={() => { setTagsModalOpen(false); toast('Etiquetas guardadas') }}>
            Listo
          </button>
        </div>
      </Modal>

      {/* Modal Prospecto */}
      <Modal open={!!selPros} onClose={() => setSelPros(null)} title={selPros?.name} subtitle={selPros ? `${selPros.source} · ${STAGES.find(s => s.key === selPros.stage)?.label}` : ''} small>
        {selPros && (
          <>
            <div className="kv"><span>Motivo</span><b>{selPros.motive}</b></div>
            <div className="kv"><span>Estado</span><b>{selPros.last}</b></div>

            {selPros.pre && (
              <button className="btn glass block" onClick={() => { const f = selPros.pre; setSelPros(null); openPre(f) }}>
                <Heartbeat size={16} weight="bold" /> Ver 3D ({selPros.pre})
              </button>
            )}

            <label className="lbl">Mensaje WhatsApp</label>
            <textarea
              className="inp"
              rows="2"
              defaultValue={`Hola ${selPros.name.split(' ')[0]}, recibimos tu mensaje en ${BRAND.name}. ¿Agendamos esta semana?`}
            />
            <button className="btn primary-glow block" onClick={() => { toast('Enviado por WhatsApp'); setSelPros(null) }}>
              <PaperPlaneRight size={15} weight="fill" /> Enviar
            </button>
          </>
        )}
      </Modal>
    </div>
  )
}

/* =========================================================
   4. ESPACIO: BANDEJA DE CONSULTAS (WHATSAPP PACIENTES)
   ========================================================= */
function BandejaView({ toast }) {
  const [threads, setThreads] = useState(THREADS)
  const [id, setId] = useState(THREADS[0].id)
  const [txt, setTxt] = useState('')

  const t = threads.find(x => x.id === id) || threads[0]
  const send = () => {
    if (!txt.trim()) return
    setThreads(ts => ts.map(x => (x.id === id ? { ...x, unread: false, messages: [...x.messages, { from: 'd', text: txt, time: 'Ahora' }] } : x)))
    setTxt('')
    toast('Enviado al WhatsApp de la paciente')
  }

  return (
    <div className="anim-in">
      <div className="page-h">
        <div>
          <h1>Bandeja de consultas</h1>
          <div className="page-sub">Mensajes de WhatsApp pendientes de respuesta médica</div>
        </div>
      </div>

      <div className="mobile-only-select" style={{ marginBottom: 10 }}>
        <AppleSelect
          value={id}
          onChange={setId}
          options={threads.map(x => ({
            value: x.id,
            label: `${x.unread ? '● ' : ''}${x.name} · ${x.kind}`,
          }))}
        />
      </div>

      <div className="split">
        <div className="card list desktop-only-list">
          {threads.map(x => (
            <button key={x.id} className={'li' + (x.id === id ? ' on' : '')} onClick={() => setId(x.id)}>
              <div className="li-top">
                <b>{x.name}</b>
                {x.unread && <span className="dot p" />}
              </div>
              <small>{x.kind} · {x.when}</small>
            </button>
          ))}
        </div>

        <div className="card bandeja-chat-card">
          <div className="card-h">
            <h3>{t.name}</h3>
            <span className="badge n" title="Número de WhatsApp de la paciente">
              <WhatsappLogo size={14} weight="fill" style={{ color: '#10B981' }} /> {t.phone}
            </span>
          </div>
          <div className="aibox">
            <AI>Síntesis</AI>
            <p>{t.summary}</p>
          </div>
          <div className="thread">
            {t.messages.map((m, i) => (
              <div key={i} className={'tm ' + m.from}>
                <small>{m.from === 'p' ? t.name.split(' ')[0] : m.from === 'a' ? 'IA' : 'Usted'} · {m.time}</small>
                <div>{m.text}</div>
              </div>
            ))}
          </div>
          <div className="reply">
            <textarea className="inp" rows="2" value={txt} onChange={e => setTxt(e.target.value)} placeholder="Responder a WhatsApp…" />
            <button className="btn primary-glow" onClick={send}>
              <PaperPlaneRight size={16} weight="fill" />
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

/* =========================================================
   4A. ESPACIO: BASE IA (VADEMÉCUM, RECETAS Y CHATBOT)
   ========================================================= */
function BaseIAView({ toast }) {
  return (
    <div className="anim-in">
      <div className="page-h">
        <div>
          <h1>Base IA</h1>
          <div className="page-sub">Vademécum, plantillas de recetas y respuestas del chatbot</div>
        </div>
      </div>
      <KnowledgeUploadCenter toast={toast} />
    </div>
  )
}

/* =========================================================
   4B. ESPACIO PROPIO: PRECONSULTA (EDITOR PAGINADO DE TEXTOS)
   ========================================================= */
function PreconsultaView({ toast }) {
  return (
    <div className="anim-in">
      <div className="page-h">
        <div>
          <h1>Preconsulta</h1>
          <div className="page-sub">Edite por etapas los textos que ven sus pacientes antes de la cita</div>
        </div>
      </div>
      <PreconsultaTextEditor toast={toast} />
    </div>
  )
}

/* =========================================================
   6. ESPACIO: MI PERFIL (DATOS, HORARIO Y CUMPLEAÑOS EQUIPO)
   ========================================================= */
const TIME_OPTIONS = [
  '07:00', '08:00', '08:30', '09:00', '09:30', '10:00', '11:00', '12:00',
  '13:00', '14:00', '15:00', '16:00', '17:00', '18:00', '19:00', '20:00', '21:00',
]

function PerfilView({ profile, setProfile, onboarding, setOnboarding, readiness, onOpenWizard, onRequestActivate, onDeactivate, toast }) {
  const [tab, setTab] = useState('datos')
  const [hours, setHours] = useState(() => {
    try { const s = localStorage.getItem('aura-doctor-hours'); return s ? JSON.parse(s) : HOURS } catch { return HOURS }
  })

  const update = (k, v) => setProfile(prev => ({ ...prev, [k]: v }))

  const publicSlug = profile.slug || 'dra-paola'
  const publicPreconsultaUrl = `${window.location.origin}/p/${publicSlug}`

  const saveProfile = e => {
    e?.preventDefault()
    saveDoctorProfile(profile)
    syncDoctorPrefsToDB({
      full_name: profile.name,
      specialty: profile.specialty,
      consulting_room: profile.room,
      whatsapp_personal: profile.phone,
      email: profile.email,
      birth_date: profile.birthDate || null,
      notify_team_birthday: !!profile.notifyTeamBirthday,
      alert_prefs: {
        email: profile.email,
        phone: profile.phone,
        birthDate: profile.birthDate,
        notifyTeamBirthday: profile.notifyTeamBirthday,
      },
    }).catch(() => {})
    toast('Datos de perfil guardados en la nube')
  }

  const copyPublicLink = () => {
    navigator.clipboard?.writeText(publicPreconsultaUrl).then(
      () => toast('Enlace de preconsulta copiado'),
      () => toast('Copia el enlace desde el campo de texto')
    )
  }

  const saveHours = () => {
    try { localStorage.setItem('aura-doctor-hours', JSON.stringify(hours)) } catch { /* nada */ }
    syncDoctorPrefsToDB({ schedule_hours: hours }).catch(() => {})
    toast('Horario de atención guardado')
  }

  return (
    <div className="anim-in">
      <div className="page-h">
        <div>
          <h1>Mi perfil</h1>
          <div className="page-sub">Datos principales, cumpleaños y horario de consulta</div>
        </div>
        <div className="seg">
          <button type="button" className={tab === 'datos' ? 'on' : ''} onClick={() => setTab('datos')}>
            <UserCircle size={15} weight="bold" /> Datos personales
          </button>
          <button type="button" className={tab === 'horario' ? 'on' : ''} onClick={() => setTab('horario')}>
            <Clock size={15} weight="bold" /> Horario de atención
          </button>
        </div>
      </div>

      {tab === 'datos' ? (
        <>
          <ClinicActivationCard
            profile={profile}
            onboarding={onboarding}
            setOnboarding={setOnboarding}
            readiness={readiness}
            onOpenWizard={onOpenWizard}
            onRequestActivate={onRequestActivate}
            onDeactivate={onDeactivate}
            toast={toast}
          />
          <form className="card profile-card" onSubmit={saveProfile}>
          <div className="profile-grid">
            <div>
              <label className="lbl" style={{ marginTop: 0 }}>Nombre completo</label>
              <input className="inp" value={profile.name} onChange={e => update('name', e.target.value)} required />
            </div>
            <div>
              <label className="lbl" style={{ marginTop: 0 }}>Especialidad</label>
              <input className="inp" value={profile.specialty} onChange={e => update('specialty', e.target.value)} required />
            </div>
            <div>
              <label className="lbl">Correo electrónico</label>
              <input className="inp" type="email" value={profile.email} onChange={e => update('email', e.target.value)} required />
            </div>
            <div>
              <label className="lbl">Número de contacto (WhatsApp)</label>
              <input className="inp" value={profile.phone} onChange={e => update('phone', e.target.value)} placeholder="Ej. 55 4120 8890" />
            </div>
            <div>
              <label className="lbl">Consultorio / Ubicación</label>
              <input className="inp" value={profile.room} onChange={e => update('room', e.target.value)} />
            </div>
            <div>
              <label className="lbl">Fecha de nacimiento</label>
              <input className="inp" type="date" value={profile.birthDate || ''} onChange={e => update('birthDate', e.target.value)} />
            </div>
          </div>

          <div className="bday-box">
            <div className="bday-ic">
              <Cake size={22} weight="duotone" />
            </div>
            <div className="grow">
              <b>Aviso automático de cumpleaños al equipo médico</b>
              <small>El día de su cumpleaños se enviará un mensaje automático a todos los doctores de {BRAND.name} para felicitarle.</small>
            </div>
            <AppleSwitch checked={!!profile.notifyTeamBirthday} onChange={v => update('notifyTeamBirthday', v)} />
          </div>

          <div className="public-link-box" style={{ marginTop: 14 }}>
            <div className="public-link-top">
              <div className="bday-ic" style={{ background: 'rgba(12,188,173,0.12)', color: '#0CBCAD' }}>
                <Globe size={20} weight="duotone" />
              </div>
              <b>Enlace directo de preconsulta para sus pacientes</b>
            </div>
            <div className="public-link-url" title={publicPreconsultaUrl}>{publicPreconsultaUrl}</div>
            <div className="public-link-actions">
              <button type="button" className="btn glass sm" onClick={copyPublicLink}>Copiar enlace</button>
              <a className="btn glass sm" href={publicPreconsultaUrl} target="_blank" rel="noopener noreferrer">Abrir</a>
            </div>
          </div>

          <div className="btns" style={{ justifyContent: 'flex-end', marginTop: 18 }}>
            <button type="submit" className="btn primary-glow">
              <FloppyDisk size={16} weight="fill" /> Guardar perfil
            </button>
          </div>
        </form>
        </>
      ) : (
        <div className="card profile-card">
          {hours.map((h, i) => (
            <div className="profile-hour-row" key={h.day}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 140 }}>
                <AppleSwitch checked={h.on} onChange={v => setHours(hs => hs.map((x, j) => (j === i ? { ...x, on: v } : x)))} />
                <b style={{ color: '#494949' }}>{h.day}</b>
              </div>

              {h.on ? (
                <div className="profile-hour-pickers">
                  <AppleSelect
                    value={h.from === '—' ? '09:00' : h.from}
                    onChange={v => setHours(hs => hs.map((x, j) => (j === i ? { ...x, from: v } : x)))}
                    options={TIME_OPTIONS}
                  />
                  <span className="muted">a</span>
                  <AppleSelect
                    value={h.to === '—' ? '20:00' : h.to}
                    onChange={v => setHours(hs => hs.map((x, j) => (j === i ? { ...x, to: v } : x)))}
                    options={TIME_OPTIONS}
                  />
                </div>
              ) : (
                <span className="muted" style={{ fontSize: 13.5 }}>Sin consulta</span>
              )}
            </div>
          ))}

          <div className="btns" style={{ justifyContent: 'flex-end', marginTop: 18 }}>
            <button type="button" className="btn primary-glow" onClick={saveHours}>
              <FloppyDisk size={16} weight="fill" /> Guardar horario
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

/* =========================================================
   5. ESPACIO: DESEMPEÑO MÉDICO (100% VISUAL E ICONOGRÁFICO)
   ========================================================= */
function PulsoView({ doc, docIdx = 0 }) {
  const [range, setRange] = useState('30D')
  const mult = range === '7D' ? 0.26 : range === '12M' ? 11.4 : 1
  const baseAttended = Math.round((78 - docIdx * 3) * mult)
  const occRing = Math.min(96, 88 - docIdx * 2)
  const attRing = Math.min(98, 96 - (docIdx % 2))
  const retRing = Math.min(94, 82 + (docIdx % 3) * 3)
  const hoursSaved = Math.max(6, Math.round((26 - docIdx) * (range === '7D' ? 0.25 : range === '12M' ? 12 : 1)))

  const chanIcons = [
    { label: 'WhatsApp', pct: 46, color: '#10B981', bg: 'rgba(16,185,129,0.12)', Icon: WhatsappLogo },
    { label: 'Instagram', pct: 28, color: '#EC4899', bg: 'rgba(236,72,153,0.12)', Icon: InstagramLogo },
    { label: 'Web 3D', pct: 18, color: '#6344F5', bg: 'rgba(99,68,245,0.12)', Icon: Globe },
    { label: 'Referidas', pct: 8, color: '#F59E0B', bg: 'rgba(245,158,11,0.13)', Icon: Heart },
  ]

  return (
    <div className="anim-in">
      <div className="page-h">
        <h1>Desempeño</h1>
        <div className="seg">
          {['7D', '30D', '12M'].map(r => (
            <button key={r} className={range === r ? 'on' : ''} onClick={() => setRange(r)}>{r}</button>
          ))}
        </div>
      </div>

      {/* Fila Superior Bento: Anillos Concéntricos + 4 KPIs con Sparklines */}
      <div className="perf-hero">
        <div className="card rings-card">
          <div className="card-h" style={{ width: '100%', marginBottom: 4 }}>
            <h3><TrendUp size={17} weight="bold" style={{ color: 'var(--accent)' }} /> Índice global</h3>
            <span className="badge g">Óptimo</span>
          </div>
          <div className="rings-wrap">
            <ActivityRings r1={occRing} r2={attRing} r3={retRing} />
            <div className="rings-legend">
              <div className="rleg">
                <div className="rleg-dot" style={{ background: 'rgba(99,68,245,0.12)', color: '#6344F5' }}><CalendarBlank size={15} weight="fill" /></div>
                <div><b>{occRing}%</b><small>Ocupación</small></div>
              </div>
              <div className="rleg">
                <div className="rleg-dot" style={{ background: 'rgba(16,185,129,0.12)', color: '#10B981' }}><UserCheck size={15} weight="fill" /></div>
                <div><b>{attRing}%</b><small>Asistencia</small></div>
              </div>
              <div className="rleg">
                <div className="rleg-dot" style={{ background: 'rgba(236,72,153,0.12)', color: '#EC4899' }}><ArrowsClockwise size={15} weight="bold" /></div>
                <div><b>{retRing}%</b><small>Retención</small></div>
              </div>
            </div>
          </div>
        </div>

        <div className="perf-kpis-grid">
          <div className="kpi">
            <div className="vkpi">
              <div className="vkpi-left">
                <span className="vkpi-ic v-purple"><Stethoscope size={16} weight="fill" /></span>
                <div className="vkpi-val"><b>{baseAttended}</b><span className="delta up"><ArrowUpRight size={11} weight="bold" />12%</span></div>
                <span className="vkpi-lbl">Consultas realizadas</span>
              </div>
              <Sparkline data={STATS.attended} color="#6344F5" id="p-att" w={104} h={42} />
            </div>
          </div>

          <div className="kpi">
            <div className="vkpi">
              <div className="vkpi-left">
                <span className="vkpi-ic v-green"><WhatsappLogo size={16} weight="fill" /></span>
                <div className="vkpi-val"><b>68%</b><span className="delta up"><ArrowUpRight size={11} weight="bold" />18%</span></div>
                <span className="vkpi-lbl">Conversión chat → cita</span>
              </div>
              <Sparkline data={[46, 50, 53, 58, 63, 68]} color="#10B981" id="p-cnv" w={104} h={42} />
            </div>
          </div>

          <div className="kpi">
            <div className="vkpi">
              <div className="vkpi-left">
                <span className="vkpi-ic v-cyan"><CheckCircle size={16} weight="fill" /></span>
                <div className="vkpi-val"><b>4%</b><span className="delta good"><ArrowDownRight size={11} weight="bold" />11%</span></div>
                <span className="vkpi-lbl">Inasistencia (No-show)</span>
              </div>
              <Sparkline data={STATS.noShow} color="#0EA5E9" id="p-ns" w={104} h={42} />
            </div>
          </div>

          <div className="kpi">
            <div className="vkpi">
              <div className="vkpi-left">
                <span className="vkpi-ic v-pink"><Lightning size={16} weight="fill" /></span>
                <div className="vkpi-val"><b>{hoursSaved}h</b><span className="delta up">IA</span></div>
                <span className="vkpi-lbl">Tiempo administrativo ahorrado</span>
              </div>
              <Sparkline data={[12, 15, 18, 21, 24, 26]} color="#EC4899" id="p-hr" w={104} h={42} />
            </div>
          </div>
        </div>
      </div>

      {/* Fila Inferior 2x2: Curvas de Área, Dona, Mapa de Calor y Canales Iconográficos */}
      <div className="grid2-eq">
        <div className="card">
          <div className="card-h">
            <h3><TrendUp size={17} weight="bold" style={{ color: 'var(--accent)' }} /> Evolución clínica vs. IA</h3>
            <div style={{ display: 'flex', gap: 10, fontSize: 11.5, fontWeight: 600 }}>
              <span style={{ color: '#6344F5' }}>● Atendidas</span>
              <span style={{ color: '#10B981' }}>● Captadas IA</span>
            </div>
          </div>
          <AreaTrendChart seriesA={STATS.attended} seriesB={STATS.newProspects} labels={STATS.months} />
        </div>

        <div className="card">
          <div className="card-h">
            <h3><Heartbeat size={17} weight="fill" style={{ color: 'var(--pink)' }} /> Distribución clínica</h3>
          </div>
          <DonutChart rows={STATS.motives} totalLabel={String(baseAttended)} />
        </div>

        <div className="card">
          <div className="card-h">
            <h3><Clock size={17} weight="duotone" style={{ color: 'var(--accent)' }} /> Saturación por turno</h3>
            <span className="badge p sm">Lun – Sáb</span>
          </div>
          <WeeklyHeatmap />
        </div>

        <div className="card">
          <div className="card-h">
            <h3><WhatsappLogo size={17} weight="fill" style={{ color: 'var(--green)' }} /> Origen de pacientes</h3>
          </div>
          <div className="chan-grid">
            {chanIcons.map(({ label, pct, color, bg, Icon }) => (
              <div className="chan-pill" key={label}>
                <div className="chan-ic" style={{ background: bg, color }}>
                  <Icon size={20} weight="fill" />
                </div>
                <div className="grow">
                  <b>{pct}%</b>
                  <small>{label}</small>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

/* =========================================================
   SHELL PRINCIPAL DEL PANEL DEL ESPECIALISTA
   ========================================================= */
const normalizeSec = s => {
  if (!s || s === 'inicio' || s === 'hoy') return 'hoy'
  if (s === 'recetas') return 'recetas'
  if (s === 'preconsulta') return 'preconsulta'
  if (s === 'perfil') return 'perfil'
  if (s === 'preevaluaciones' || s === 'prospectos' || s === 'seguimiento' || s === 'pacientes') return 'pacientes'
  if (s === 'mensajes' || s === 'bandeja') return 'bandeja'
  if (s === 'conocimiento' || s === 'asistente') return 'asistente'
  if (s === 'estadisticas' || s === 'pulso') return 'pulso'
  if (s === 'agenda' || s === 'horarios') return 'agenda'
  return 'hoy'
}

const DEFAULT_PROFILE = {
  id: 'paola',
  slug: 'dr-mendoza',
  name: DOCTORS[0].name,
  specialty: DOCTORS[0].specialty,
  room: DOCTORS[0].room,
  email: 'dr.mendoza@medicare.com',
  phone: '55 4120 8890',
  birthDate: '1984-06-15',
  notifyTeamBirthday: true,
}

export default function DoctorView({ section, nav, goPatient, onLogout }) {
  const [profile, setProfile] = useState(() => loadDoctorProfile(DEFAULT_PROFILE))
  const d = useData('paola')

  useEffect(() => {
    const cd = d.cloudDoctor
    if (!cd) return
    setProfile(prev => {
      const merged = {
        ...prev,
        slug: cd.slug || prev.slug || 'dra-paola',
        name: cd.full_name || prev.name,
        specialty: cd.specialty || prev.specialty,
        room: cd.consulting_room || prev.room,
        phone: cd.whatsapp_personal || cd.alert_prefs?.phone || prev.phone,
        email: cd.email || cd.alert_prefs?.email || prev.email,
        birthDate: cd.birth_date || cd.alert_prefs?.birthDate || prev.birthDate,
        notifyTeamBirthday: cd.notify_team_birthday ?? cd.alert_prefs?.notifyTeamBirthday ?? prev.notifyTeamBirthday,
      }
      saveDoctorProfile(merged)
      return merged
    })
  }, [d.cloudDoctor])

  const doc = useMemo(() => {
    const clean = (profile.name || DOCTORS[0].name).replace(/^dr(a)?\.?\s+/i, '').trim()
    const initials = clean.split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase() || 'PI'
    return { ...DOCTORS[0], ...profile, initials }
  }, [profile])
  const [toast, setToast] = useToast()
  const [selAppt, setSelAppt] = useState(null)
  const [newApptOpen, setNewApptOpen] = useState(false)
  const [voiceOpen, setVoiceOpen] = useState(false)
  const [voiceAnim, setVoiceAnim] = useState(null)
  const [voiceDone, setVoiceDone] = useState(null)
  const [agendaFocusDate, setAgendaFocusDate] = useState(TODAY)
  const [preFolio, setPreFolio] = useState(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [chartPatient, setChartPatient] = useState(null)
  const [onboarding, setOnboarding] = useState(() => loadOnboardingState())
  const [wizardOpen, setWizardOpen] = useState(() => {
    try {
      if (sessionStorage.getItem('conmdemi-open-onboarding') === '1') {
        sessionStorage.removeItem('conmdemi-open-onboarding')
        return true
      }
    } catch { /* nada */ }
    return false
  })
  const [wizardStep, setWizardStep] = useState(0)
  const [activateWarnOpen, setActivateWarnOpen] = useState(false)

  const readiness = useMemo(() => computeClinicReadiness({ profile, onboarding }), [profile, onboarding, wizardOpen])

  const openWizardAt = (stepIdx = 0) => {
    setWizardStep(stepIdx)
    setWizardOpen(true)
  }

  const requestActivateClinic = () => {
    const fresh = computeClinicReadiness({ profile, onboarding })
    if (!fresh.isReady) {
      setActivateWarnOpen(true)
      return
    }
    const next = saveOnboardingState({ ...onboarding, clinicActive: true })
    setOnboarding(next)
    setToast('¡Consultorio activado y listo para atender pacientes!')
  }

  const forceActivateClinic = () => {
    setActivateWarnOpen(false)
    const next = saveOnboardingState({ ...onboarding, clinicActive: true })
    setOnboarding(next)
    setToast('Consultorio activado. Recuerde completar los pasos pendientes en Mi perfil.')
  }

  const deactivateClinic = () => {
    const next = saveOnboardingState({ ...onboarding, clinicActive: false })
    setOnboarding(next)
    setToast('Consultorio pausado en modo configuración')
  }

  useEffect(() => {
    const onToggle = () => setMobileMenuOpen(o => !o)
    window.addEventListener('toggle-doctor-menu', onToggle)
    return () => window.removeEventListener('toggle-doctor-menu', onToggle)
  }, [])

  const S = normalizeSec(section)
  const activePre = d.preevals.find(p => p.folio === preFolio) || null

  const badges = {
    pacientes: d.preevals.filter(p => !p.reviewed).length,
    bandeja: 2,
  }

  const handleAddAppt = created => {
    d.addManualAppt(created)
    setAgendaFocusDate(created.date)
  }

  const handleExecuteVoicePlan = plan => {
    const targetDate = plan.date || TODAY
    setVoiceOpen(false)
    setAgendaFocusDate(targetDate)
    nav('agenda')

    if (plan.operation === 'swap' && plan.slotA && plan.slotB) {
      const slotA = plan.slotA
      const slotB = plan.slotB
      const existingA = d.appts.find(a => a.date === targetDate && a.time === slotA && a.status !== 'cancelada')
      const existingB = d.appts.find(a => a.date === targetDate && a.time === slotB && a.status !== 'cancelada')
      const idA = existingA?.id || 'v-a-' + Date.now()
      const idB = existingB?.id || 'v-b-' + Date.now()

      setVoiceAnim({ ids: [idA, idB], phase: 'focus' })

      setTimeout(() => {
        const finalBPatient = plan.patientAtSlotB || existingA?.patient || 'Paciente'
        const finalAPatient = plan.patientAtSlotA || existingB?.patient || 'Paciente'

        d.updateAppts(prev => {
          let next = [...prev]
          if (existingA && existingB) {
            next = next.map(item => {
              if (item.id === existingA.id) {
                return { ...item, time: slotB, patient: finalBPatient, status: 'reagendada' }
              }
              if (item.id === existingB.id) {
                return { ...item, time: slotA, patient: finalAPatient, status: 'reagendada' }
              }
              return item
            })
          } else if (existingA && !existingB) {
            next = next.map(item => (item.id === existingA.id ? { ...item, time: slotB, patient: finalBPatient, status: 'reagendada' } : item))
            if (plan.patientAtSlotA) {
              next.push({ id: idB, date: targetDate, time: slotA, patient: plan.patientAtSlotA, type: 'Seguimiento', status: 'confirmada', demo: true })
            }
          } else if (!existingA && existingB) {
            next = next.map(item => (item.id === existingB.id ? { ...item, time: slotA, patient: finalAPatient, status: 'reagendada' } : item))
            if (plan.patientAtSlotB) {
              next.push({ id: idA, date: targetDate, time: slotB, patient: plan.patientAtSlotB, type: 'Seguimiento', status: 'confirmada', demo: true })
            }
          } else {
            next.push(
              { id: idB, date: targetDate, time: slotB, patient: finalBPatient, type: 'Control prenatal', status: 'confirmada', demo: true },
              { id: idA, date: targetDate, time: slotA, patient: finalAPatient, type: 'Seguimiento', status: 'confirmada', demo: true }
            )
          }
          return next
        })

        setVoiceAnim({ ids: [idA, idB], phase: 'moving' })

        const sortedItems = [
          { time: slotB, patient: finalBPatient, type: existingA?.type || 'Consulta' },
          { time: slotA, patient: finalAPatient, type: existingB?.type || 'Consulta' },
        ].sort((x, y) => x.time.localeCompare(y.time))

        setTimeout(() => {
          setVoiceDone({
            summary: `Se intercambiaron exitosamente los horarios de las ${sortedItems[0].time} y las ${sortedItems[1].time} en su calendario.`,
            items: sortedItems,
          })
          setTimeout(() => setVoiceAnim(null), 1800)
        }, 1250)
      }, 420)
      return
    }

    if (plan.operation === 'move' && plan.newTime) {
      const target = d.appts.find(a =>
        a.id === plan.targetId ||
        (a.date === targetDate && plan.slotA && a.time === plan.slotA) ||
        (plan.patient && a.patient.toLowerCase().includes(plan.patient.toLowerCase()))
      )
      if (target) {
        const destDate = plan.newDate || targetDate
        setVoiceAnim({ ids: [target.id], phase: 'focus' })
        setTimeout(() => {
          d.updateAppts(prev => prev.map(x => (x.id === target.id ? { ...x, date: destDate, time: plan.newTime, status: 'reagendada' } : x)))
          setVoiceAnim({ ids: [target.id], phase: 'moving' })
          setTimeout(() => {
            setVoiceDone({
              summary: plan.summary || `${target.patient} se movió a las ${plan.newTime}.`,
              items: [{ time: plan.newTime, patient: target.patient, type: target.type }],
            })
            setTimeout(() => setVoiceAnim(null), 1800)
          }, 1150)
        }, 380)
        return
      }
    }

    if (plan.operation === 'cancel') {
      const target = d.appts.find(a =>
        a.id === plan.targetId ||
        (a.date === targetDate && plan.slotA && a.time === plan.slotA) ||
        (plan.patient && a.patient.toLowerCase().includes(plan.patient.toLowerCase()))
      )
      if (target) {
        setVoiceAnim({ ids: [target.id], phase: 'focus' })
        setTimeout(() => {
          d.updateAppts(prev => prev.filter(x => x.id !== target.id))
          setVoiceAnim(null)
          setVoiceDone({
            summary: plan.summary || `Se canceló la cita de ${target.patient} (${target.time}) y el horario quedó libre.`,
            items: [{ time: target.time, patient: `${target.patient} (Cancelada)`, type: 'Espacio liberado' }],
          })
        }, 650)
        return
      }
    }

    if (plan.operation === 'create' && plan.newTime) {
      const newId = 'v-new-' + Date.now()
      const created = {
        id: newId,
        date: targetDate,
        time: plan.newTime,
        patient: plan.patient || 'Nueva paciente',
        type: plan.type || 'Primera vez',
        status: 'confirmada',
        demo: true,
      }
      setTimeout(() => {
        d.addManualAppt(created)
        setVoiceAnim({ ids: [newId], phase: 'moving' })
        setTimeout(() => {
          setVoiceDone({
            summary: plan.summary || `Se agendó a ${created.patient} a las ${created.time}.`,
            items: [{ time: created.time, patient: created.patient, type: created.type }],
          })
          setTimeout(() => setVoiceAnim(null), 1800)
        }, 950)
      }, 300)
    }
  }

  return (
    <div className="dash-shell">
      <aside className="sidebar">
        <div className="doc-profile">
          <div className="doc-av">{doc.initials}</div>
          <div className="grow">
            <b>{doc.name}</b>
            <small>{BRAND.name} · {doc.room}</small>
          </div>
        </div>

        <nav>
          {NAV_ITEMS.map(({ key, label, Icon }) => (
            <button
              key={key}
              className={'nav' + (S === key ? ' on' : '')}
              onClick={() => nav(key)}
            >
              <Icon size={20} weight={S === key ? 'fill' : 'duotone'} />
              <span className="nl">{label}</span>
              {badges[key] ? <em>{badges[key]}</em> : null}
            </button>
          ))}
        </nav>

        <div className="side-foot">
          <button className="nav" onClick={() => setSettingsOpen(true)}>
            <Sliders size={18} weight="duotone" />
            <span className="nl">Ajustes</span>
          </button>
          {onLogout && (
            <button className="nav" onClick={onLogout}>
              <SignOut size={18} weight="duotone" />
              <span className="nl">Cerrar sesión</span>
            </button>
          )}
        </div>
      </aside>

      <main className="main">
        {S === 'hoy' && (
          <MiDia
            doc={doc}
            d={d}
            nav={nav}
            openAppt={setSelAppt}
            openPre={setPreFolio}
            onOpenNewAppt={() => setNewApptOpen(true)}
            onOpenVoiceAppt={() => setVoiceOpen(true)}
            onOpenSettings={() => setSettingsOpen(true)}
          />
        )}
        {S === 'agenda' && (
          <AgendaView
            d={d}
            openAppt={setSelAppt}
            onOpenNewAppt={() => setNewApptOpen(true)}
            onOpenVoiceAppt={() => setVoiceOpen(true)}
            focusDate={agendaFocusDate}
            voiceAnim={voiceAnim}
            toast={setToast}
          />
        )}
        {S === 'pacientes' && (
          <PacientesHub
            d={d}
            openPre={setPreFolio}
            toast={setToast}
            onEditPreconsulta={() => nav('preconsulta')}
            onOpenNewAppt={() => setNewApptOpen(true)}
            initialPatient={chartPatient}
            clearInitialPatient={() => setChartPatient(null)}
            defaultTab={section === 'prospectos' ? 'prospectos' : section === 'preevaluaciones' ? 'preeval' : 'expedientes'}
          />
        )}
        {S === 'recetas' && (
          <RecetasView
            toast={setToast}
            goKnowledge={() => nav('conocimiento')}
            onOpenPatientChart={pat => { setChartPatient(pat); nav('pacientes') }}
          />
        )}
        {S === 'bandeja' && <BandejaView toast={setToast} />}
        {S === 'asistente' && <BaseIAView toast={setToast} />}
        {S === 'preconsulta' && <PreconsultaView toast={setToast} />}
        {S === 'pulso' && <PulsoView doc={doc} docIdx={0} />}
        {S === 'perfil' && (
          <PerfilView
            profile={profile}
            setProfile={setProfile}
            onboarding={onboarding}
            setOnboarding={setOnboarding}
            readiness={readiness}
            onOpenWizard={openWizardAt}
            onRequestActivate={requestActivateClinic}
            onDeactivate={deactivateClinic}
            toast={setToast}
          />
        )}
      </main>

      {/* Menú móvil simplificado: botón único "Menú" con expansión elástica diagonal */}
      <div className="mobile-menu-root">
        {mobileMenuOpen && (
          <div className="mmenu-backdrop" onClick={() => setMobileMenuOpen(false)} />
        )}

        {mobileMenuOpen && (
          <nav className="mmenu-panel" aria-label="Menú móvil">
            <div className="mmenu-head">
              <b>Menú</b>
              <button
                type="button"
                className="icon-btn mmenu-close"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Cerrar menú"
              >
                <X size={16} weight="bold" />
              </button>
            </div>
            <div className="mmenu-list">
              {NAV_ITEMS.map(({ key, label, Icon }) => (
                <button
                  key={key}
                  type="button"
                  className={'mmenu-item' + (S === key ? ' on' : '')}
                  onClick={() => { nav(key); setMobileMenuOpen(false) }}
                >
                  <Icon size={19} weight={S === key ? 'fill' : 'duotone'} />
                  <span>{label}</span>
                  {badges[key] ? <em>{badges[key]}</em> : null}
                </button>
              ))}
              <div className="mmenu-sep" />
              <button
                type="button"
                className="mmenu-item"
                onClick={() => { setMobileMenuOpen(false); setSettingsOpen(true) }}
              >
                <Sliders size={18} weight="duotone" />
                <span>Ajustes</span>
              </button>
              {onLogout && (
                <button
                  type="button"
                  className="mmenu-item"
                  onClick={() => { setMobileMenuOpen(false); onLogout() }}
                >
                  <SignOut size={18} weight="duotone" />
                  <span>Cerrar sesión</span>
                </button>
              )}
            </div>
          </nav>
        )}
      </div>

      <ApptModal appt={selAppt} onClose={() => setSelAppt(null)} openPre={setPreFolio} onUpdateAppts={d.updateAppts} toast={setToast} />
      <NewApptModal open={newApptOpen} onClose={() => setNewApptOpen(false)} onAdd={handleAddAppt} appts={d.appts} toast={setToast} />
      <VoiceCalendarModal open={voiceOpen} onClose={() => setVoiceOpen(false)} appts={d.appts} onExecutePlan={handleExecuteVoicePlan} />
      <VoiceDoneModal info={voiceDone} docName={doc.name} onClose={() => setVoiceDone(null)} />
      <PreevalModal pre={activePre} onClose={() => setPreFolio(null)} d={d} toast={setToast} />
      <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} toast={setToast} onLogout={onLogout} />
      <OnboardingWizardModal
        open={wizardOpen}
        initialStep={wizardStep}
        onClose={() => setWizardOpen(false)}
        profile={profile}
        setProfile={setProfile}
        onboarding={onboarding}
        setOnboarding={setOnboarding}
        onRequestActivate={requestActivateClinic}
        toast={setToast}
      />
      <ActivateClinicWarningModal
        open={activateWarnOpen}
        onClose={() => setActivateWarnOpen(false)}
        readiness={readiness}
        onGoToStep={openWizardAt}
        onForceActivate={forceActivateClinic}
      />

      {toast && (
        <div className="toast">
          <ShieldCheck size={17} weight="fill" style={{ color: '#34D399' }} />
          <span>{toast}</span>
        </div>
      )}
    </div>
  )
}
