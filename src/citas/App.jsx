import React, { useEffect, useState } from 'react'
import {
  PlayCircle, Eye, EyeSlash, LockKey, CheckCircle,
  ShieldCheck, ArrowLeft, X, ArrowRight, GoogleLogo,
  ChatTeardropDots, Stethoscope, Cube, CalendarCheck, Pulse
} from '@phosphor-icons/react'
import PatientView, { PublicPreconsultaView } from './Patient.jsx'
import DoctorView from './Doctor.jsx'
import { BRAND } from './data.js'
import { loadSubs } from './store.js'
import { DemoTopBar, LeadModal, QuickGuideModal, AppleCheck, SafeBoundary } from './ui.jsx'
import { isSupabaseConfigured, signInWithSupabase, signInWithGoogle, signOutFromSupabase, hasActiveSupabaseSession } from './lib/supabase.js'

const parse = () => {
  const pathMatch = location.pathname.match(/^\/p\/([^/]+)/i)
  if (pathMatch) return ['p', decodeURIComponent(pathMatch[1])]
  if (/^\/registro\/?$/i.test(location.pathname)) return ['registro']
  return (location.hash.replace(/^#\/?/, '') || '').split('/')
}
const AUTH_KEY = 'aura-mujer-demo-auth'

/* ---------------- Pantalla de Login y Registro con Google ---------------- */
function DoctorLogin({ onSuccess, onBack, isRegister = false }) {
  const [email, setEmail] = useState('dra.paola@auramujer.mx')
  const [pass, setPass] = useState('AuraMujer2026')
  const [showPass, setShowPass] = useState(false)
  const [remember, setRemember] = useState(true)
  const [stage, setStage] = useState('idle') // idle | loading | ok
  const [errMsg, setErrMsg] = useState('')

  const submit = async e => {
    e.preventDefault()
    if (!email.trim() || !pass.trim() || stage !== 'idle') return
    setErrMsg('')
    setStage('loading')
    try {
      if (isSupabaseConfigured) {
        await signInWithSupabase(email.trim(), pass)
      } else {
        await new Promise(r => setTimeout(r, 550))
      }
      setStage('ok')
      setTimeout(() => {
        try { sessionStorage.setItem(AUTH_KEY, '1') } catch { /* nada */ }
        onSuccess()
      }, 550)
    } catch (err) {
      setStage('idle')
      const msg = String(err?.message || '')
      if (/invalid login credentials/i.test(msg)) {
        setErrMsg('Correo o contraseña incorrectos. Verifique sus datos e intente nuevamente.')
      } else {
        setErrMsg(msg || 'No se pudo iniciar sesión. Verifique correo y contraseña.')
      }
    }
  }

  const handleGoogleAuth = async () => {
    if (stage !== 'idle') return
    setErrMsg('')
    setStage('loading')
    try {
      if (isRegister) {
        try { sessionStorage.setItem('conmdemi-open-onboarding', '1') } catch { /* nada */ }
      }
      if (isSupabaseConfigured) {
        await signInWithGoogle()
      }
      setStage('ok')
      setTimeout(() => {
        try { sessionStorage.setItem(AUTH_KEY, '1') } catch { /* nada */ }
        onSuccess()
      }, 450)
    } catch (err) {
      setStage('idle')
      setErrMsg(err?.message || 'No se pudo conectar con Google. Intente nuevamente.')
    }
  }

  return (
    <main className="login-shell anim-in">
      <div className="login-card glow-frame">
        <button type="button" className="link" onClick={onBack} style={{ marginBottom: 14 }}>
          <ArrowLeft size={16} weight="bold" /> Volver a portada
        </button>

        <div className="login-head">
          <div className="mc-modal__ico" aria-hidden="true">
            <Stethoscope size={24} weight="duotone" />
          </div>
          <div>
            <div className="login-brand">
              <span className="heavy">Demo</span>
              <span className="light">Medic Care</span>
            </div>
            <div className="login-sub">
              {isRegister ? 'Alta rápida de consultorio · Paso a paso opcional' : 'Acceso privado para especialistas'}
            </div>
          </div>
        </div>

        {stage === 'ok' ? (
          <div style={{ textAlign: 'center', padding: '28px 10px' }}>
            <div className="okmark" style={{ margin: '0 auto 14px', width: 62, height: 62 }}>
              <CheckCircle size={34} weight="fill" />
            </div>
            <h2 style={{ fontSize: 22, marginBottom: 6 }}>Bienvenida, Dra. Paola</h2>
            <p className="muted" style={{ fontSize: 15 }}>Cargando su agenda y pacientes…</p>
          </div>
        ) : (
          <form onSubmit={submit}>
            {errMsg && <div className="prio alta" style={{ margin: '0 0 12px' }}>{errMsg}</div>}

            <button
              type="button"
              className="btn glass block google-login-btn"
              onClick={handleGoogleAuth}
              disabled={stage === 'loading'}
            >
              <GoogleLogo size={20} weight="bold" style={{ color: '#0CBCAD' }} />
              <span>{isRegister ? 'Registrarme con Google (Calendar + Drive)' : 'Continuar con Google'}</span>
            </button>

            <div className="login-divider"><span>o con correo y contraseña</span></div>

            <label className="lbl">Correo electrónico</label>
            <input
              className="inp lg-inp"
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="nombre@auramujer.mx"
              required
            />

            <label className="lbl">Contraseña</label>
            <div className="pass-wrap">
              <input
                className="inp lg-inp"
                type={showPass ? 'text' : 'password'}
                value={pass}
                onChange={e => setPass(e.target.value)}
                required
              />
              <button
                type="button"
                className="pass-eye"
                onClick={() => setShowPass(s => !s)}
                aria-label="Mostrar u ocultar contraseña"
              >
                {showPass ? <EyeSlash size={20} /> : <Eye size={20} />}
              </button>
            </div>

            <AppleCheck
              checked={remember}
              onChange={setRemember}
              label="Mantener mi sesión abierta en este dispositivo"
            />

            <button
              type="submit"
              className="exp-cta-btn block"
              style={{ marginTop: 22 }}
              disabled={stage === 'loading'}
            >
              <LockKey size={20} weight="bold" />
              <span>{stage === 'loading' ? 'Verificando acceso seguro…' : 'Ingresar a mi consultorio'}</span>
            </button>
          </form>
        )}
      </div>
    </main>
  )
}

/* ---------------- Modales de Bienvenida · Demo Medic Care ---------------- */
function ExperienceModal({ kind, onClose, onEnter }) {
  useEffect(() => {
    if (!kind) return
    const onKey = e => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [kind, onClose])

  if (!kind) return null
  const isDoc = kind === 'doctor'

  return (
    <div className="modal-bg mc-modal-bg" onClick={onClose}>
      <div className="mc-modal" onClick={e => e.stopPropagation()}>
        <button className="mc-modal__close" onClick={onClose} aria-label="Cerrar">
          <X size={18} weight="bold" />
        </button>

        <div className="mc-modal__head">
          <span className="mc-modal__ico" aria-hidden="true">
            {isDoc ? <Stethoscope size={28} weight="duotone" /> : <ChatTeardropDots size={28} weight="duotone" />}
          </span>
          <div>
            <p className="mc-modal__kicker">{isDoc ? 'ENTORNO CLÍNICO' : 'FLUJO DEL PACIENTE'}</p>
            <h2 className="mc-modal__title">{isDoc ? 'Panel del especialista' : 'Experiencia del paciente'}</h2>
          </div>
        </div>

        {isDoc ? (
          <ul className="mc-modal__list">
            <li>Agenda vinculada a Google Calendar en tiempo real.</li>
            <li>Expediente clínico detallado y alertas prioritarias.</li>
            <li>Informes médicos y recetas con impresión en PDF.</li>
            <li>Dictado por voz con transcripción asistida por IA.</li>
            <li>Indicadores de rendimiento y base de conocimiento.</li>
          </ul>
        ) : (
          <p className="mc-modal__copy">
            Converse con el asistente inteligente de preconsulta, marque síntomas en el mapa corporal 3D interactivo y reserve su horario de atención en segundos, sin instalar aplicaciones.
          </p>
        )}

        <button className={'mc-modal__cta' + (isDoc ? ' is-navy' : ' is-sky')} onClick={onEnter}>
          <PlayCircle size={24} weight="duotone" />
          <span>{isDoc ? 'Entrar al dashboard especialista' : 'Probar en vivo como paciente'}</span>
          <ArrowRight size={17} weight="bold" />
        </button>
      </div>
    </div>
  )
}

/* ---------------- Aplicación Principal ---------------- */
export default function App() {
  const [route, setRoute] = useState(parse())
  const [leadOpen, setLeadOpen] = useState(false)
  const [helpOpen, setHelpOpen] = useState(false)
  const [expModal, setExpModal] = useState(null) // 'patient' | 'doctor' | null
  const [authed, setAuthed] = useState(() => {
    try { return sessionStorage.getItem(AUTH_KEY) === '1' } catch { return false }
  })
  const [hasCase, setHasCase] = useState(() => loadSubs().length > 0)

  useEffect(() => {
    hasActiveSupabaseSession().then(ok => {
      if (ok) {
        setAuthed(true)
        try { sessionStorage.setItem(AUTH_KEY, '1') } catch { /* nada */ }
      }
    })
  }, [])

  const refreshSubs = () => setHasCase(loadSubs().length > 0)

  useEffect(() => {
    const f = () => { setRoute(parse()); refreshSubs(); window.scrollTo(0, 0) }
    window.addEventListener('hashchange', f)
    window.addEventListener('storage', refreshSubs)
    return () => {
      window.removeEventListener('hashchange', f)
      window.removeEventListener('storage', refreshSubs)
    }
  }, [])

  const go = h => { location.hash = '#/' + h; refreshSubs() }
  const [view, sec] = route
  const activeView = view === 'paciente' || view === 'doctora' || view === 'login' || view === 'registro' || view === 'p' ? view : 'home'

  const goDoctorFlow = () => {
    if (authed) go('doctora/hoy')
    else go('login')
  }

  const logout = () => {
    signOutFromSupabase()
    try { sessionStorage.removeItem(AUTH_KEY) } catch { /* nada */ }
    setAuthed(false)
    go('login')
  }

  return (
    <>
      {activeView !== 'home' && activeView !== 'p' && (
        <DemoTopBar
          view={activeView === 'login' ? 'doctora' : activeView}
          hasCase={hasCase}
          goHome={() => go('')}
          goPatient={() => go('paciente')}
          goDoctor={goDoctorFlow}
          onOpenLead={() => setLeadOpen(true)}
          onOpenHelp={() => setHelpOpen(true)}
          showMobileMenu={activeView === 'doctora' && authed}
          onToggleMobileMenu={() => window.dispatchEvent(new CustomEvent('toggle-doctor-menu'))}
        />
      )}

      {activeView === 'p' && (
        <SafeBoundary>
          <PublicPreconsultaView
            slug={sec || 'dra-paola'}
            onGoHome={() => {
              if (location.pathname.startsWith('/p/')) window.history.replaceState({}, '', '/')
              go('')
            }}
          />
        </SafeBoundary>
      )}

      {activeView === 'paciente' && (
        <SafeBoundary>
          <PatientView
            goDoctor={goDoctorFlow}
            onCaseCreated={refreshSubs}
          />
        </SafeBoundary>
      )}

      {(activeView === 'login' || activeView === 'registro') && (
        <DoctorLogin
          isRegister={activeView === 'registro'}
          onBack={() => {
            if (location.pathname === '/registro') window.history.replaceState({}, '', '/')
            go('')
          }}
          onSuccess={() => {
            if (activeView === 'registro') {
              try { sessionStorage.setItem('conmdemi-open-onboarding', '1') } catch { /* nada */ }
              if (location.pathname === '/registro') window.history.replaceState({}, '', '/')
            }
            setAuthed(true)
            go(activeView === 'registro' ? 'doctora/perfil' : 'doctora/hoy')
          }}
        />
      )}

      {activeView === 'doctora' && (
        authed ? (
          <SafeBoundary>
            <DoctorView
              section={sec}
              nav={s => go('doctora/' + s)}
              goPatient={() => go('paciente')}
              onLogout={logout}
            />
          </SafeBoundary>
        ) : (
          <DoctorLogin
            onBack={() => go('')}
            onSuccess={() => { setAuthed(true); go('doctora/' + (sec || 'hoy')) }}
          />
        )
      )}

      {activeView === 'home' && (
        <main className="mc-cover">
          <div className="mc-bg" aria-hidden="true">
            <div className="mc-orb mc-orb--1" />
            <div className="mc-orb mc-orb--2" />
            <div className="mc-grid-lines" />
          </div>

          <header className="mc-top">
            <a className="mc-top__link" href="/">
              <ArrowLeft size={15} weight="bold" />
              <span>Volver a Demos</span>
            </a>

            <div className="mc-top__brand">
              <Pulse size={18} weight="bold" />
              <span>DEMO MEDIC CARE</span>
            </div>

            <button type="button" className="mc-top__link" onClick={() => setHelpOpen(true)}>
              <span>Guía rápida (10s)</span>
            </button>
          </header>

          <section className="mc-stage">
            <div className="mc-hero">
              <p className="mc-kicker">PLATAFORMA CLÍNICA INTELIGENTE · ENTORNO INTERACTIVO</p>

              <h1 className="mc-title">
                <span className="mc-title__light">Demo</span>
                <span className="mc-title__strong">Medic Care</span>
              </h1>

              <p className="mc-sub">
                Preconsulta conversacional, <strong>mapa corporal 3D</strong> y gestión médica sincronizada en tiempo real.
              </p>

              <div className="mc-metrics" aria-label="Capacidades principales">
                <div className="mc-metric">
                  <span className="mc-metric__val">3D</span>
                  <span className="mc-metric__lbl">Mapa de síntomas</span>
                </div>
                <span className="mc-metric__sep" aria-hidden="true" />
                <div className="mc-metric">
                  <span className="mc-metric__val">24/7</span>
                  <span className="mc-metric__lbl">Triaje automático</span>
                </div>
                <span className="mc-metric__sep" aria-hidden="true" />
                <div className="mc-metric">
                  <span className="mc-metric__val">100%</span>
                  <span className="mc-metric__lbl">Agenda sincronizada</span>
                </div>
              </div>
            </div>

            <div className="mc-cards">
              <p className="mc-choose">SELECCIONE LA EXPERIENCIA PARA EXPLORAR</p>

              <div className="mc-cards__grid">
                <button type="button" className="mc-card mc-card--patient" onClick={() => setExpModal('patient')}>
                  <div className="mc-card__top">
                    <span className="mc-card__ico" aria-hidden="true">
                      <ChatTeardropDots size={26} weight="duotone" />
                    </span>
                    <span className="mc-card__num">01</span>
                  </div>
                  <div className="mc-card__body">
                    <span className="mc-card__tag">PORTAL PACIENTE</span>
                    <h2>Experiencia del paciente</h2>
                    <p>Chat de preconsulta inteligente, selección anatómica 3D y reserva inmediata.</p>
                  </div>
                  <div className="mc-card__foot">
                    <span>Iniciar recorrido</span>
                    <ArrowRight size={17} weight="bold" />
                  </div>
                </button>

                <button type="button" className="mc-card mc-card--doctor" onClick={() => setExpModal('doctor')}>
                  <div className="mc-card__top">
                    <span className="mc-card__ico" aria-hidden="true">
                      <Stethoscope size={26} weight="duotone" />
                    </span>
                    <span className="mc-card__num">02</span>
                  </div>
                  <div className="mc-card__body">
                    <span className="mc-card__tag">PANEL MÉDICO</span>
                    <h2>Panel del especialista</h2>
                    <p>Agenda sincronizada, expedientes clínicos, dictado de recetas por voz e informes.</p>
                  </div>
                  <div className="mc-card__foot">
                    <span>Abrir consultorio</span>
                    <ArrowRight size={17} weight="bold" />
                  </div>
                </button>
              </div>
            </div>
          </section>

          <footer className="mc-foot">
            <span className="mc-foot__txt">DEMO INTERACTIVA EN VIVO · DATOS FICTICIOS LOCALES</span>
            <div className="mc-foot__feats">
              <span><Cube size={14} weight="duotone" /> Anatomía 3D</span>
              <span><CalendarCheck size={14} weight="duotone" /> Agenda en vivo</span>
              <span><ShieldCheck size={14} weight="duotone" /> Sin instalación</span>
            </div>
          </footer>
        </main>
      )}

      <ExperienceModal
        kind={expModal}
        onClose={() => setExpModal(null)}
        onEnter={() => {
          const k = expModal
          setExpModal(null)
          if (k === 'patient') go('paciente')
          else goDoctorFlow()
        }}
      />

      <QuickGuideModal
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
        goPatient={() => go('paciente')}
        goDoctor={goDoctorFlow}
      />
      <LeadModal open={leadOpen} onClose={() => setLeadOpen(false)} />
    </>
  )
}
