import React, { useEffect, useState } from 'react'
import {
  CaretDown, PlayCircle, Eye, EyeSlash, LockKey, CheckCircle,
  ShieldCheck, ArrowLeft, X, ArrowRight, GoogleLogo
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
          <img src="/imagenes/silueta.png" alt="Con M de Mi" className="login-sil" />
          <div>
            <div className="login-brand">
              <span className="heavy">Con M</span>
              <span className="light">de Mi</span>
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

/* ---------------- Modales Glassmorphic de Bienvenida (Referencias 2 y 3) ---------------- */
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
    <div className="modal-bg exp-bg" onClick={onClose}>
      <div className="exp-modal glow-frame" onClick={e => e.stopPropagation()}>
        <button className="icon-btn exp-close" onClick={onClose} aria-label="Cerrar">
          <X size={18} weight="bold" />
        </button>

        <div className="exp-icon-wrap">
          <span
            className="png-mask exp-png"
            style={{
              WebkitMaskImage: `url(/imagenes/${isDoc ? 'estetoscopio.png' : 'whatsapp.png'})`,
              maskImage: `url(/imagenes/${isDoc ? 'estetoscopio.png' : 'whatsapp.png'})`,
            }}
          />
        </div>

        {isDoc ? (
          <ul className="exp-list">
            <li>Agenda vinculada a Google Calendar.</li>
            <li>Vista detallada de pacientes.</li>
            <li>Área de informes médicos y recetas para pacientes.</li>
            <li>Botón de impresión en PDF o en físico de informes y recetas.</li>
            <li>Dictado de recetas por voz con transcripción automática por IA.</li>
            <li>Base de conocimiento personalizable.</li>
            <li>Indicadores y gráficos de rendimiento.</li>
            <li>Respuesta rápida a paciente por WhatsApp desde el panel.</li>
          </ul>
        ) : (
          <p className="exp-copy">
            Chatee con la asistente en WhatsApp, marque zonas en el mapa corporal 3D y elija su horario de consulta sin instalar nada.
          </p>
        )}

        <button className={'exp-cta-btn' + (isDoc ? '' : ' wa-grad')} onClick={onEnter}>
          <PlayCircle size={32} weight="light" />
          <span>{isDoc ? 'Dashboard especialista' : 'Probar en vivo como paciente'}</span>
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
        <main className="cover-shell">
          <div className="cover-ambient" aria-hidden="true" />

          <div className="cover-wrap anim-in">
            <div className="cover-stage">
              <div className="cover-sil-col">
                <img src="/imagenes/silueta.png" alt="Con M de Mi" className="cover-sil" />
              </div>

              <div className="cover-content-col">
                <h1 className="cover-brand">
                  <span className="cover-mujer">Con M</span>
                  <span className="cover-aura">de Mi</span>
                </h1>

                <div className="cover-slogan">{BRAND.slogan}</div>
                <div className="cover-specs">{BRAND.specialties}</div>

                <div className="cover-prompt">
                  <span>SELECCIONE LA EXPERIENCIA</span>
                  <CaretDown size={18} weight="bold" className="bounce-caret" />
                </div>

                <div className="cover-actions">
                  <button className="cover-btn cover-btn-wa" onClick={() => setExpModal('patient')}>
                    <span
                      className="png-mask cover-btn-ic wa-tint"
                      style={{
                        WebkitMaskImage: 'url(/imagenes/whatsapp.png)',
                        maskImage: 'url(/imagenes/whatsapp.png)',
                      }}
                    />
                    <span>Experiencia de la paciente</span>
                  </button>

                  <button className="cover-btn cover-btn-doc" onClick={() => setExpModal('doctor')}>
                    <span
                      className="png-mask cover-btn-ic white-tint"
                      style={{
                        WebkitMaskImage: 'url(/imagenes/estetoscopio.png)',
                        maskImage: 'url(/imagenes/estetoscopio.png)',
                      }}
                    />
                    <span>Panel del especialista</span>
                  </button>
                </div>
              </div>
            </div>

            <footer className="cover-foot">
              <button className="cover-foot-link" onClick={() => setHelpOpen(true)}>
                ¿Cómo recorrer la demo en 10 segundos?
              </button>
              <div className="cover-foot-sub">Demo interactiva en vivo con datos ficticios</div>
            </footer>
          </div>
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
