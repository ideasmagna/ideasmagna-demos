import React, { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  X, Check, CaretDown, Lightning, ArrowRight, Question,
  WhatsappLogo, CalendarBlank, ShieldCheck, CheckCircle, Buildings
} from '@phosphor-icons/react'

/* ---------------- Protección contra errores de render / WebGL ---------------- */
export class SafeBoundary extends React.Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false }
  }
  static getDerivedStateFromError() {
    return { hasError: true }
  }
  componentDidCatch() { /* capturado de forma segura */ }
  render() {
    if (this.state.hasError) {
      return this.props.fallback || (
        <div style={{ padding: 20, textAlign: 'center', color: '#494949' }}>
          <p style={{ margin: '0 0 10px', fontSize: 14 }}>No se pudo cargar este módulo visual en este momento.</p>
          <button type="button" className="btn glass sm" onClick={() => this.setState({ hasError: false })}>
            Reintentar
          </button>
        </div>
      )
    }
    return this.props.children
  }
}

/* ---------------- Ventana Modal estilo Apple VisionOS ---------------- */
export function Modal({ open, onClose, title, subtitle, wide, full, small, children }) {
  useEffect(() => {
    if (!open) return
    const onKey = e => { if (e.key === 'Escape') onClose?.() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null
  return createPortal(
    <div className="modal-bg" onClick={onClose}>
      <div
        className={'modal' + (wide ? ' wide' : '') + (full ? ' full-modal' : '') + (small ? ' sm-modal' : '')}
        onClick={e => e.stopPropagation()}
      >
        <div className="modal-h">
          <div>
            <h3>{title}</h3>
            {subtitle && <div className="modal-sub">{subtitle}</div>}
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Cerrar">
            <X size={16} weight="bold" />
          </button>
        </div>
        <div className="modal-b">{children}</div>
      </div>
    </div>,
    document.body
  )
}

/* ---------------- Select Personalizado Estilo Apple ---------------- */
export function AppleSelect({ value, onChange, options }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  const norm = options.map(o => (typeof o === 'string' ? { value: o, label: o } : o))
  const current = norm.find(o => o.value === value) || norm[0]

  useEffect(() => {
    const out = e => { if (ref.current && !ref.current.contains(e.target)) setOpen(false) }
    document.addEventListener('mousedown', out)
    return () => document.removeEventListener('mousedown', out)
  }, [])

  return (
    <div className={'aselect' + (open ? ' open' : '')} ref={ref}>
      <button type="button" className="aselect-btn" onClick={() => setOpen(o => !o)}>
        <span>{current?.label}</span>
        <CaretDown size={15} weight="bold" style={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform .25s ease' }} />
      </button>
      {open && (
        <div className="aselect-menu">
          {norm.map(o => (
            <button
              type="button"
              key={o.value}
              className={'aselect-opt' + (o.value === current?.value ? ' on' : '')}
              onClick={() => { onChange?.(o.value); setOpen(false) }}
            >
              <span>{o.label}</span>
              {o.value === current?.value && <Check size={14} weight="bold" />}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

/* ---------------- Checkbox Personalizado Estilo Apple ---------------- */
export function AppleCheck({ checked, onChange, label, sub }) {
  return (
    <div className={'acheck' + (checked ? ' on' : '')} onClick={() => onChange?.(!checked)} role="checkbox" aria-checked={checked} tabIndex={0} onKeyDown={e => e.key === ' ' && (e.preventDefault(), onChange?.(!checked))}>
      <div className="acheck-box">
        {checked && <Check size={13} weight="bold" />}
      </div>
      <span>
        {label} {sub && <em>· {sub}</em>}
      </span>
    </div>
  )
}

/* ---------------- Switch Estilo iOS ---------------- */
export function AppleSwitch({ checked, onChange }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      className={'aswitch' + (checked ? ' on' : '')}
      onClick={() => onChange?.(!checked)}
    >
      <span className="aswitch-thumb" />
    </button>
  )
}

/* ---------------- Selector de Píldoras (Chips) ---------------- */
export function Chips({ options, value, onChange, single }) {
  const toggle = o => {
    if (single) return onChange(o)
    let v = value.includes(o) ? value.filter(x => x !== o) : [...value, o]
    if (o === 'Ninguna' || o === 'Ninguno') v = value.includes(o) ? [] : [o]
    else v = v.filter(x => x !== 'Ninguna' && x !== 'Ninguno')
    onChange(v)
  }
  return (
    <div className="chips">
      {options.map(o => {
        const active = single ? value === o : value.includes(o)
        return (
          <button type="button" key={o} className={'chip' + (active ? ' on' : '')} onClick={() => toggle(o)}>
            {active && <Check size={13} weight="bold" />}
            {o}
          </button>
        )
      })}
    </div>
  )
}

/* ---------------- Barra Superior Discreta de Producción ---------------- */
export function DemoTopBar({ goHome, showMobileMenu = false, onToggleMobileMenu }) {
  return (
    <header className="app-mini-bar">
      <button type="button" className="app-mini-brand" onClick={goHome} title="Demo Medic Care">
        <span className="brand-orb" />
        <span className="app-mini-heavy">Demo</span>
        <span className="app-mini-light">Medic Care</span>
      </button>
      {showMobileMenu && (
        <button
          type="button"
          className="app-mini-menu-btn"
          onClick={onToggleMobileMenu}
          aria-label="Abrir menú"
        >
          Menú
        </button>
      )}
    </header>
  )
}

/* ---------------- Modal de Guía Rápida (10 segundos) ---------------- */
export function QuickGuideModal({ open, onClose, goPatient, goDoctor }) {
  return (
    <Modal open={open} onClose={onClose} title="Entienda la magia en 10 segundos" subtitle="Recorrido interactivo sin conocimientos técnicos" small>
      <div className="feature-pills" style={{ marginTop: 0 }}>
        <div className="fpill">
          <WhatsappLogo size={22} weight="duotone" />
          <div><b>1. Pruebe como paciente</b><br />Escriba por WhatsApp, marque zonas en el cuerpo 3D y elija horario.</div>
        </div>
        <div className="fpill">
          <CalendarBlank size={22} weight="duotone" />
          <div><b>2. Cambie a Vista Doctora</b><br />Vea su caso aparecer al instante con resumen de IA, prioridad y cita en agenda.</div>
        </div>
        <div className="fpill">
          <ShieldCheck size={22} weight="duotone" />
          <div><b>100% privado y seguro</b><br />Esta demostración usa datos ficticios guardados únicamente en su navegador.</div>
        </div>
      </div>
      <div className="btns" style={{ justifyContent: 'flex-end' }}>
        <button className="btn glass" onClick={() => { onClose(); goDoctor() }}>Ir a Panel Doctora</button>
        <button className="btn primary-glow" onClick={() => { onClose(); goPatient() }}>Empezar Paso 1 <ArrowRight size={15} weight="bold" /></button>
      </div>
    </Modal>
  )
}

/* ---------------- Modal de Cierre Comercial ("Quiero esto en mi consultorio") ---------------- */
export function LeadModal({ open, onClose }) {
  const [kind, setKind] = useState('Mi consultorio médico')
  const [name, setName] = useState('')
  const [spec, setSpec] = useState('')
  const [phone, setPhone] = useState('')
  const [sent, setSent] = useState(false)

  const submit = e => {
    e.preventDefault()
    if (!name.trim() || !phone.trim()) return
    setSent(true)
  }

  const resetAndClose = () => {
    setSent(false)
    onClose()
  }

  return (
    <Modal
      open={open}
      onClose={resetAndClose}
      title="Implemente este sistema en su consulta o empresa"
      subtitle="Hecho a medida · Conectado a sus propias cuentas · Sin mensualidades forzosas"
    >
      {sent ? (
        <div style={{ textAlign: 'center', padding: '12px 6px' }}>
          <div className="okmark" style={{ margin: '0 auto 12px' }}>
            <CheckCircle size={28} weight="fill" />
          </div>
          <h3 style={{ fontSize: 20, marginBottom: 6 }}>¡Solicitud lista, {name.split(' ')[0]}!</h3>
          <p className="muted" style={{ maxWidth: 380, margin: '0 auto 18px' }}>
            Nuestro equipo de <b>Ideas Magna</b> preparará una propuesta adaptada a <b>{spec || kind.toLowerCase()}</b> y le contactará al <b>{phone}</b>.
          </p>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
            <a
              className="btn primary-glow"
              href={`https://ideasmagna.com`}
              target="_blank"
              rel="noreferrer"
            >
              <Buildings size={16} weight="bold" /> Conocer Ideas Magna
            </a>
            <button className="btn glass" onClick={resetAndClose}>Seguir explorando la demo</button>
          </div>
        </div>
      ) : (
        <form onSubmit={submit}>
          <div className="chips" style={{ marginBottom: 12 }}>
            <span className="badge p"><WhatsappLogo size={13} weight="fill" /> WhatsApp oficial 24/7</span>
            <span className="badge g"><CalendarBlank size={13} weight="fill" /> Google Calendar en vivo</span>
            <span className="badge n"><ShieldCheck size={13} weight="fill" /> Sistema propio sin renta mensual</span>
          </div>

          <label className="lbl">¿Dónde desea implementarlo?</label>
          <Chips
            single
            options={['Mi consultorio médico', 'Clínica o centro de salud', 'Mi empresa']}
            value={kind}
            onChange={setKind}
          />

          <label className="lbl">Su nombre</label>
          <input className="inp" placeholder="Ej. Dra. Sofía Ramírez" value={name} onChange={e => setName(e.target.value)} required />

          <label className="lbl">Especialidad o giro</label>
          <input className="inp" placeholder="Ej. Ginecología, Dermatología, Dental…" value={spec} onChange={e => setSpec(e.target.value)} />

          <label className="lbl">Su WhatsApp de contacto</label>
          <input className="inp" placeholder="Número con código de país o 10 dígitos" inputMode="tel" value={phone} onChange={e => setPhone(e.target.value)} required />

          <button type="submit" className="btn primary-glow block" style={{ marginTop: 18, padding: '14px 20px' }}>
            <ArrowRight size={16} weight="bold" /> Solicitar diagnóstico e implementación
          </button>
        </form>
      )}
    </Modal>
  )
}
