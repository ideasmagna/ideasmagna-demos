import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  Microphone, MicrophoneSlash, Prescription, Pill, BookOpen,
  UploadSimple, Printer, FloppyDisk, Sliders, Trash, Plus, X,
  Check, CheckCircle, Cpu, WhatsappLogo, FileText, MagnifyingGlass,
  Brain, ArrowRight, Buildings, IdentificationCard, Phone, MapPin,
  Stamp, FilePdf, StopCircle, ShieldCheck, UserCircle, ArrowsClockwise,
  CaretLeft, CaretRight, PencilSimpleLine
} from '@phosphor-icons/react'
import { BRAND, PATIENTS, RX_TEMPLATES, RX_GLOSSARY, KB, DEFAULT_LETTERHEAD, DEFAULT_PREEVAL_TEXTS, PREEVAL_EDITOR_PAGES, TODAY_LABEL } from './data.js'
import {
  loadRxTemplates, saveRxTemplates,
  loadGlossary, saveGlossary,
  loadCustomKB, saveCustomKB,
  loadKbDocs, saveKbDocs,
  loadLetterhead, saveLetterhead,
  loadPreevalTexts, savePreevalTexts,
  buildPhoneticAliases, normalizeMedicalDictation,
} from './store.js'
import { Modal, AppleSelect, AppleSwitch } from './ui.jsx'
import { correctMedicalDictationAI } from './lib/ai.js'
import { syncRxTemplateToDB, syncGlossaryTermToDB } from './lib/supabase.js'

const REPORT_DEFAULTS = [
  {
    id: 'rep-1',
    title: 'Informe de Colposcopía y Citología',
    category: 'Estudios',
    diagnosis: 'Colposcopía satisfactoria · Zona de transformación tipo 1',
    meds: 'Hallazgos colposcópicos: epitelio escamoso original íntegro, sin lesiones acetoblancas ni mosaico. Prueba de Schiller negativa para áreas sospechosas. Se toma muestra de Papanicolaou en base líquida.',
    notes: 'Control anual preventivo con citología. Entregar resultado de laboratorio en 10 días hábiles.',
  },
  {
    id: 'rep-2',
    title: 'Informe de Control Prenatal',
    category: 'Obstetricia',
    diagnosis: 'Embarazo normoevolutivo · 24 semanas de gestación',
    meds: 'Exploración clínica y ultrasonido obstétrico: producto único vivo, frecuencia cardíaca fetal 146 lpm, placenta normoinserta, líquido amniótico normal. Peso fetal acorde a edad gestacional.',
    notes: 'Continuar suplementación prenatal. Solicitar curva de tolerancia a la glucosa y biometría hemática para próxima cita en 4 semanas.',
  },
]

const ACCENT_PRESETS = [
  { color: '#0CBCAD', label: 'Turquesa Aura' },
  { color: '#4F46E5', label: 'Índigo Clínico' },
  { color: '#0369A1', label: 'Azul Hospital' },
  { color: '#7E22CE', label: 'Violeta Especialidad' },
  { color: '#0F766E', label: 'Verde Quirúrgico' },
  { color: '#334155', label: ' Pizarra Sobrio' },
]

function normSearch(str = '') {
  return String(str).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
}

function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

/* =========================================================
   BUSCADOR DE PACIENTES POR VOZ Y TEXTO (NOMBRE O DOCUMENTO)
   ========================================================= */
function PatientVoiceSearch({ selectedPatient, onSelectPatient, vitals, setVitals, compact = false, toast }) {
  const [query, setQuery] = useState('')
  const [openDrop, setOpenDrop] = useState(false)
  const [listening, setListening] = useState(false)
  const [editManual, setEditManual] = useState(false)
  const wrapRef = useRef(null)
  const recRef = useRef(null)

  useEffect(() => {
    const out = e => { if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpenDrop(false) }
    document.addEventListener('mousedown', out)
    return () => {
      document.removeEventListener('mousedown', out)
      recRef.current?.stop?.()
    }
  }, [])

  const results = useMemo(() => {
    const q = normSearch(query)
    if (!q) return PATIENTS.slice(0, 8)
    return PATIENTS.filter(p =>
      normSearch(p.name).includes(q) ||
      normSearch(p.docId).includes(q) ||
      normSearch(p.curp).includes(q) ||
      normSearch(p.phone).includes(q)
    )
  }, [query])

  const toggleVoiceSearch = () => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition
    if (listening) {
      recRef.current?.stop?.()
      setListening(false)
      return
    }
    if (!SR) {
      toast?.('Su navegador no soporta búsqueda por voz directa · escriba nombre o documento')
      return
    }
    const rec = new SR()
    rec.lang = 'es-MX'
    rec.interimResults = true
    rec.onresult = ev => {
      let txt = ''
      for (let i = 0; i < ev.results.length; i++) txt += ev.results[i][0].transcript
      const clean = txt.replace(/[.,;]+$/, '').trim()
      setQuery(clean)
      setOpenDrop(true)
      const q = normSearch(clean)
      const exactHit = PATIENTS.find(p =>
        normSearch(p.name).includes(q) ||
        normSearch(p.docId).replace(/\s+/g, '').includes(q.replace(/\s+/g, '')) ||
        normSearch(p.curp).includes(q.replace(/\s+/g, ''))
      )
      if (exactHit && ev.results[ev.results.length - 1]?.isFinal) {
        onSelectPatient(exactHit)
        setOpenDrop(false)
        setQuery('')
        toast?.(`Paciente seleccionada: ${exactHit.name}`)
      }
    }
    rec.onerror = () => setListening(false)
    rec.onend = () => setListening(false)
    recRef.current = rec
    rec.start()
    setListening(true)
  }

  const pick = p => {
    onSelectPatient(p)
    setQuery('')
    setOpenDrop(false)
  }

  return (
    <div className="pat-finder" ref={wrapRef}>
      <div className="pat-finder-top">
        <div className="pat-search-bar">
          <MagnifyingGlass size={17} weight="bold" className="pat-s-ic" />
          <input
            className="pat-s-inp"
            placeholder={listening ? 'Escuchando nombre, INE o CURP…' : 'Buscar paciente por nombre o documento (INE / CURP)…'}
            value={query}
            onFocus={() => setOpenDrop(true)}
            onChange={e => { setQuery(e.target.value); setOpenDrop(true) }}
          />
          {query && (
            <button type="button" className="pat-clear-btn" onClick={() => setQuery('')} aria-label="Limpiar búsqueda">
              <X size={14} weight="bold" />
            </button>
          )}
          <button
            type="button"
            className={'pat-mic-btn' + (listening ? ' rec' : '')}
            onClick={toggleVoiceSearch}
            title="Buscar paciente por voz"
          >
            {listening ? <StopCircle size={16} weight="fill" /> : <Microphone size={16} weight="fill" />}
            <span>{listening ? 'Escuchando' : 'Voz'}</span>
          </button>
        </div>

        {openDrop && (
          <div className="pat-results-menu">
            {results.length > 0 ? (
              results.map(p => (
                <button
                  type="button"
                  key={p.id}
                  className={'pat-res-item' + (selectedPatient?.name === p.name ? ' on' : '')}
                  onClick={() => pick(p)}
                >
                  <div className="pat-res-main">
                    <b>{p.name}</b>
                    <span>{p.age} años · {p.docId} · {p.curp}</span>
                  </div>
                  <div className="pat-res-meta">
                    {p.allergies && p.allergies !== 'Ninguna conocida' && (
                      <span className="badge r sm">Alergia: {p.allergies}</span>
                    )}
                    <small>{p.phone}</small>
                  </div>
                </button>
              ))
            ) : (
              <div className="pat-res-empty">
                <span>No figura en el padrón con “{query}”.</span>
                <button
                  type="button"
                  className="btn primary-glow sm"
                  onClick={() => {
                    onSelectPatient({
                      id: 'manual-' + Date.now(),
                      name: query.trim(),
                      docId: 'Por registrar',
                      curp: '',
                      age: '',
                      phone: '',
                      allergies: 'Ninguna conocida',
                    })
                    setQuery('')
                    setOpenDrop(false)
                    setEditManual(true)
                  }}
                >
                  <Plus size={13} weight="bold" /> Usar “{query.trim()}” como paciente nueva
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Ficha activa de la paciente seleccionada */}
      <div className="pat-selected-strip">
        <div className="pat-sel-info">
          <UserCircle size={26} weight="duotone" style={{ color: '#0CBCAD', flex: 'none' }} />
          <div>
            <b>{selectedPatient.name} {selectedPatient.age ? `· ${selectedPatient.age} años` : ''}</b>
            <span>
              <IdentificationCard size={13} weight="bold" style={{ verticalAlign: -2, marginRight: 4 }} />
              {selectedPatient.docId || 'Sin INE'}{selectedPatient.curp ? ` · ${selectedPatient.curp}` : ''}
              {selectedPatient.phone ? ` · Tel. ${selectedPatient.phone}` : ''}
            </span>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          {selectedPatient.allergies && selectedPatient.allergies !== 'Ninguna conocida' && (
            <span className="badge r">Alergia: {selectedPatient.allergies}</span>
          )}
          <button type="button" className="btn glass sm" onClick={() => setEditManual(v => !v)}>
            {editManual ? 'Ocultar ficha' : (compact ? 'Editar datos' : 'Signos y datos')}
          </button>
        </div>
      </div>

      {editManual && (
        <div className="pat-manual-grid">
          <div>
            <label className="lbl" style={{ marginTop: 0 }}>Nombre de la paciente</label>
            <input
              className="inp"
              value={selectedPatient.name}
              onChange={e => onSelectPatient({ ...selectedPatient, name: e.target.value })}
            />
          </div>
          <div>
            <label className="lbl" style={{ marginTop: 0 }}>Documento (INE / CURP / Pasaporte)</label>
            <input
              className="inp"
              placeholder="Ej. INE 48291034 / CURP"
              value={selectedPatient.docId}
              onChange={e => onSelectPatient({ ...selectedPatient, docId: e.target.value })}
            />
          </div>
          <div>
            <label className="lbl" style={{ marginTop: 0 }}>Edad</label>
            <input
              className="inp"
              placeholder="Ej. 32"
              value={selectedPatient.age}
              onChange={e => onSelectPatient({ ...selectedPatient, age: e.target.value })}
            />
          </div>
          <div>
            <label className="lbl" style={{ marginTop: 0 }}>WhatsApp paciente</label>
            <input
              className="inp"
              placeholder="Ej. 55 2210 4471"
              value={selectedPatient.phone}
              onChange={e => onSelectPatient({ ...selectedPatient, phone: e.target.value })}
            />
          </div>
          {vitals && setVitals && (
            <>
              <div>
                <label className="lbl" style={{ marginTop: 0 }}>Peso / Talla</label>
                <input
                  className="inp"
                  placeholder="Ej. 61 kg · 1.63 m"
                  value={vitals.weightHeight}
                  onChange={e => setVitals(v => ({ ...v, weightHeight: e.target.value }))}
                />
              </div>
              <div>
                <label className="lbl" style={{ marginTop: 0 }}>T/A y Temp.</label>
                <input
                  className="inp"
                  placeholder="Ej. 110/70 mmHg · 36.5 °C"
                  value={vitals.bpTemp}
                  onChange={e => setVitals(v => ({ ...v, bpTemp: e.target.value }))}
                />
              </div>
              <div style={{ gridColumn: '1 / -1' }}>
                <label className="lbl" style={{ marginTop: 0 }}>Alergias medicamentosas</label>
                <input
                  className="inp"
                  placeholder="Ej. Ninguna conocida / Penicilina"
                  value={selectedPatient.allergies || ''}
                  onChange={e => onSelectPatient({ ...selectedPatient, allergies: e.target.value })}
                />
              </div>
            </>
          )}
        </div>
      )}
    </div>
  )
}

/* =========================================================
   HOJA MÉDICA MEXICANA OFICIAL (DIGITAL WHATSAPP vs IMPRIMIBLE)
   ========================================================= */
function MedicalDocumentSheet({ letterhead, docMode, formatMode = 'digital', patient, vitals, draft, folio }) {
  const lh = { ...DEFAULT_LETTERHEAD, ...letterhead }
  const isDigital = formatMode === 'digital'
  const hideHeader = !isDigital && lh.preprintedPaper
  const accent = isDigital ? (lh.accentColor || '#0CBCAD') : '#1E293B'
  const docTitle = docMode === 'receta' ? 'RECETA MÉDICA' : 'INFORME MÉDICO CLÍNICO'

  return (
    <div
      className={
        'med-sheet' +
        (isDigital ? ' digital-mode' : ' print-mode') +
        (lh.paperSize === 'half' ? ' half-sheet' : '')
      }
      style={{ '--sheet-accent': accent }}
    >
      {isDigital && <div className="med-sheet-topbar" />}

      {!hideHeader ? (
        <header className="med-head">
          <div className="med-head-left">
            {lh.logoUrl && (
              <img src={lh.logoUrl} alt="Logo consultorio" className="med-logo" />
            )}
            <div className="med-doc-block">
              <h2>{lh.doctorName}</h2>
              <div className="med-spec">{lh.specialty}</div>
              {lh.subspecialty && <div className="med-subspec">{lh.subspecialty}</div>}
              {lh.university && <div className="med-univ">{lh.university}</div>}
              <div className="med-cedulas">
                {lh.cedulaProf && <span><b>Céd. Prof.</b> {lh.cedulaProf}</span>}
                {lh.cedulaEsp && <span><b>Céd. Esp.</b> {lh.cedulaEsp}</span>}
                {lh.ssaReg && <span><b>Reg.</b> {lh.ssaReg}</span>}
              </div>
            </div>
          </div>

          <div className="med-head-right">
            {lh.secondaryLogoUrl && (
              <img src={lh.secondaryLogoUrl} alt="Institución" className="med-logo secondary" />
            )}
            <span className="med-kind-pill">{docTitle}</span>
            <div className="med-folio">Folio: <b>{folio}</b></div>
            <div className="med-date">{TODAY_LABEL}, 2026</div>
          </div>
        </header>
      ) : (
        <div className="med-preprinted-spacer">
          <span>Espacio reservado para su hoja membretada física · Folio {folio} · {TODAY_LABEL}, 2026</span>
        </div>
      )}

      {/* Banda de datos de la paciente + signos vitales */}
      <section className="med-patient-box">
        <div className="med-pt-row">
          <div><span>Paciente:</span> <b>{patient?.name || '—'}</b></div>
          <div><span>Documento:</span> <b>{patient?.docId || '—'}{patient?.curp ? ` (${patient.curp})` : ''}</b></div>
          {patient?.age && <div><span>Edad:</span> <b>{patient.age} años</b></div>}
        </div>
        {(lh.showVitals || (patient?.allergies && patient.allergies !== 'Ninguna conocida')) && (
          <div className="med-pt-row vitals">
            {lh.showVitals && vitals?.weightHeight && <div><span>Peso/Talla:</span> <b>{vitals.weightHeight}</b></div>}
            {lh.showVitals && vitals?.bpTemp && <div><span>Signos:</span> <b>{vitals.bpTemp}</b></div>}
            <div>
              <span>Alergias:</span>{' '}
              <b className={patient?.allergies && patient.allergies !== 'Ninguna conocida' ? 'allergy-hi' : ''}>
                {patient?.allergies || 'Ninguna conocida'}
              </b>
            </div>
          </div>
        )}
        <div className="med-pt-diag">
          <span>{docMode === 'receta' ? 'Diagnóstico / Impresión clínica:' : 'Diagnóstico / Estudio:'}</span>{' '}
          <b>{draft?.diagnosis || 'Valoración ginecológica especializada'}</b>
        </div>
      </section>

      {/* Cuerpo clínico principal */}
      <section className="med-body">
        <div className="med-sec-title">
          {docMode === 'receta' ? 'Rx · Prescripción médica' : 'Hallazgos clínicos y descripción'}
        </div>
        <div className="med-pre-text">
          {draft?.meds || 'Sin contenido especificado.'}
        </div>

        {draft?.notes && (
          <>
            <div className="med-sec-title" style={{ marginTop: 16 }}>
              {docMode === 'receta' ? 'Indicaciones generales y datos de alarma' : 'Conclusiones y plan de seguimiento'}
            </div>
            <div className="med-pre-text notes">
              {draft.notes}
            </div>
          </>
        )}
      </section>

      {/* Firma (Sello Digital para WhatsApp vs Línea Autógrafa para Impresión Física) */}
      <footer className="med-foot">
        <div className="med-sign-row">
          <div className="med-legal-note">
            {lh.footerNote}
          </div>

          {isDigital ? (
            <div className="med-digital-stamp">
              <div className="stamp-badge">
                <ShieldCheck size={16} weight="fill" />
                <span>Documento Médico Digital Verificado</span>
              </div>
              <b>{lh.doctorName}</b>
              <small>Céd. Prof. {lh.cedulaProf} · Céd. Esp. {lh.cedulaEsp}</small>
              <small className="stamp-hash">Folio electrónico {folio} · {lh.clinicName}</small>
            </div>
          ) : (
            <div className="med-physical-sign">
              <div className="sign-line" />
              <b>{lh.doctorName}</b>
              <small>Firma autógrafa y sello · Céd. Prof. {lh.cedulaProf}</small>
            </div>
          )}
        </div>

        {!hideHeader && (
          <div className="med-clinic-bar">
            <div><b>{lh.clinicName}</b> · {lh.address}</div>
            <div>
              {lh.phoneMain && <span>Tel. {lh.phoneMain}</span>}
              {lh.whatsapp && <span> · WhatsApp / Urgencias: {lh.whatsapp}</span>}
              {lh.email && <span> · {lh.email}</span>}
              {lh.website && <span> · {lh.website}</span>}
            </div>
          </div>
        )}
      </footer>
    </div>
  )
}

/* =========================================================
   GENERADOR DE HTML PDF REAL (VISOR EXACTO + IMPRESIÓN)
   ========================================================= */
export function buildPrintPDFHtml({ letterhead, docMode, formatMode, patient, vitals, draft, folio, autoPrint = false }) {
  const lh = { ...DEFAULT_LETTERHEAD, ...letterhead }
  const isDigital = formatMode === 'digital'
  const hideHeader = !isDigital && lh.preprintedPaper
  const accent = isDigital ? (lh.accentColor || '#0CBCAD') : '#111827'
  const isHalf = lh.paperSize === 'half'
  const docTitle = docMode === 'receta' ? 'RECETA MÉDICA' : 'INFORME MÉDICO CLÍNICO'
  const logoSrc = lh.logoUrl && lh.logoUrl.startsWith('/') ? window.location.origin + lh.logoUrl : lh.logoUrl
  const secLogoSrc = lh.secondaryLogoUrl && lh.secondaryLogoUrl.startsWith('/') ? window.location.origin + lh.secondaryLogoUrl : lh.secondaryLogoUrl

  return `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(docTitle)} - ${escapeHtml(patient?.name || '')}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link href="https://fonts.googleapis.com/css2?family=Montserrat:wght@400;500;600;700;800&display=swap" rel="stylesheet">
  <style>
    @page {
      size: ${isHalf ? '5.5in 8.5in' : 'letter'};
      margin: ${isHalf ? '10mm 11mm' : '14mm 16mm'};
    }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    body {
      margin: 0;
      padding: ${autoPrint ? '0' : '22px'};
      font-family: 'Montserrat', -apple-system, BlinkMacSystemFont, sans-serif;
      color: #1F2937;
      background: ${autoPrint ? '#FFFFFF' : '#E2E8F0'};
      font-size: ${isHalf ? '11px' : '12.5px'};
      line-height: 1.5;
    }
    .sheet {
      width: ${isHalf ? '139.7mm' : '215.9mm'};
      min-height: ${isHalf ? '215.9mm' : '279.4mm'};
      padding: ${autoPrint ? '0' : (isHalf ? '11mm 12mm' : '16mm 18mm')};
      margin: 0 auto;
      background: #FFFFFF;
      ${autoPrint ? '' : 'box-shadow: 0 12px 36px rgba(15, 23, 42, 0.18);'}
      display: flex;
      flex-direction: column;
    }
    .topbar {
      height: 6px;
      border-radius: 999px;
      background: ${accent};
      margin-bottom: 14px;
    }
    .head {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 14px;
      padding-bottom: 12px;
      border-bottom: 1.5px solid ${isDigital ? accent : '#CBD5E1'};
      margin-bottom: 12px;
    }
    .head-left { display: flex; gap: 12px; align-items: center; }
    .logo { max-height: 58px; max-width: 72px; object-fit: contain; }
    h1 { margin: 0; font-size: ${isHalf ? '15px' : '18px'}; font-weight: 800; color: #111827; }
    .spec { font-weight: 700; color: ${accent}; font-size: ${isHalf ? '11px' : '12.5px'}; margin-top: 2px; }
    .sub { font-size: 11px; color: #4B5563; margin-top: 1px; }
    .ceds { font-size: 10.5px; color: #374151; margin-top: 4px; }
    .ceds span { margin-right: 10px; }
    .head-right { text-align: right; font-size: 11px; color: #4B5563; }
    .kind {
      display: inline-block;
      padding: 3px 10px;
      border-radius: 999px;
      font-size: 10px;
      font-weight: 700;
      background: ${isDigital ? accent + '1A' : '#F1F5F9'};
      color: ${accent};
      border: 1px solid ${isDigital ? accent + '55' : '#CBD5E1'};
      margin-bottom: 4px;
    }
    .pt-box {
      border: 1px solid #CBD5E1;
      background: ${isDigital ? '#F8FAFC' : '#FFFFFF'};
      border-radius: 10px;
      padding: 9px 12px;
      margin-bottom: 14px;
    }
    .pt-row { display: flex; flex-wrap: wrap; gap: 14px; margin-bottom: 4px; }
    .pt-row span { color: #6B7280; }
    .allergy { color: #DC2626; }
    .sec-lbl {
      font-size: 10.5px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: ${accent};
      margin: 10px 0 5px;
      border-bottom: 1px dashed #E2E8F0;
      padding-bottom: 3px;
    }
    .content {
      white-space: pre-wrap;
      font-size: ${isHalf ? '11.5px' : '13px'};
      line-height: 1.65;
      color: #111827;
    }
    .spacer { flex: 1; min-height: 24px; }
    .foot { margin-top: 18px; padding-top: 10px; border-top: 1px solid #CBD5E1; }
    .sign-grid { display: flex; justify-content: space-between; align-items: flex-end; gap: 18px; margin-bottom: 10px; }
    .legal { font-size: 9.8px; color: #6B7280; max-width: 54%; line-height: 1.4; }
    .sign-box { text-align: center; min-width: 210px; }
    .sign-line { border-top: 1.2px solid #111827; margin-bottom: 5px; }
    .stamp {
      text-align: right;
      padding: 8px 12px;
      border-radius: 10px;
      border: 1px solid ${accent}55;
      background: ${accent}0D;
    }
    .stamp-tag { font-size: 10px; font-weight: 700; color: ${accent}; display: block; }
    .clinic-bar {
      text-align: center;
      font-size: 10px;
      color: #4B5563;
      padding-top: 8px;
      border-top: 1px dotted #CBD5E1;
      line-height: 1.45;
    }
  </style>
</head>
<body>
  <div class="sheet">
    ${isDigital ? '<div class="topbar"></div>' : ''}
    ${!hideHeader ? `
      <div class="head">
        <div class="head-left">
          ${logoSrc ? `<img class="logo" src="${escapeHtml(logoSrc)}" alt="Logo" />` : ''}
          <div>
            <h1>${escapeHtml(lh.doctorName)}</h1>
            <div class="spec">${escapeHtml(lh.specialty)}</div>
            ${lh.subspecialty ? `<div class="sub">${escapeHtml(lh.subspecialty)}</div>` : ''}
            ${lh.university ? `<div class="sub">${escapeHtml(lh.university)}</div>` : ''}
            <div class="ceds">
              ${lh.cedulaProf ? `<span><b>Céd. Prof.</b> ${escapeHtml(lh.cedulaProf)}</span>` : ''}
              ${lh.cedulaEsp ? `<span><b>Céd. Esp.</b> ${escapeHtml(lh.cedulaEsp)}</span>` : ''}
              ${lh.ssaReg ? `<span><b>Reg.</b> ${escapeHtml(lh.ssaReg)}</span>` : ''}
            </div>
          </div>
        </div>
        <div class="head-right">
          ${secLogoSrc ? `<img class="logo" style="margin-bottom:4px" src="${escapeHtml(secLogoSrc)}" alt="Institución" /><br/>` : ''}
          <span class="kind">${escapeHtml(docTitle)}</span>
          <div>Folio: <b>${escapeHtml(folio)}</b></div>
          <div>${escapeHtml(TODAY_LABEL)}, 2026</div>
        </div>
      </div>
    ` : `<div style="height:32mm;border-bottom:1px dashed #E2E8F0;margin-bottom:10px;display:flex;align-items:flex-end;justify-content:flex-end;font-size:10px;color:#6B7280;padding-bottom:4px;">Folio ${escapeHtml(folio)} · ${escapeHtml(TODAY_LABEL)}, 2026</div>`}

    <div class="pt-box">
      <div class="pt-row">
        <div><span>Paciente:</span> <b>${escapeHtml(patient?.name || '—')}</b></div>
        <div><span>Documento:</span> <b>${escapeHtml(patient?.docId || '—')}${patient?.curp ? ` (${escapeHtml(patient.curp)})` : ''}</b></div>
        ${patient?.age ? `<div><span>Edad:</span> <b>${escapeHtml(patient.age)} años</b></div>` : ''}
      </div>
      <div class="pt-row">
        ${lh.showVitals && vitals?.weightHeight ? `<div><span>Peso/Talla:</span> <b>${escapeHtml(vitals.weightHeight)}</b></div>` : ''}
        ${lh.showVitals && vitals?.bpTemp ? `<div><span>Signos:</span> <b>${escapeHtml(vitals.bpTemp)}</b></div>` : ''}
        <div><span>Alergias:</span> <b class="${patient?.allergies && patient.allergies !== 'Ninguna conocida' ? 'allergy' : ''}">${escapeHtml(patient?.allergies || 'Ninguna conocida')}</b></div>
      </div>
      <div style="margin-top:3px"><span>Diagnóstico:</span> <b>${escapeHtml(draft?.diagnosis || 'Valoración ginecológica especializada')}</b></div>
    </div>

    <div>
      <div class="sec-lbl">${docMode === 'receta' ? 'Rx · Prescripción médica' : 'Hallazgos clínicos y descripción'}</div>
      <div class="content">${escapeHtml(draft?.meds || '')}</div>
      ${draft?.notes ? `
        <div class="sec-lbl" style="margin-top:14px">${docMode === 'receta' ? 'Indicaciones generales y datos de alarma' : 'Conclusiones y plan de seguimiento'}</div>
        <div class="content">${escapeHtml(draft.notes)}</div>
      ` : ''}
    </div>

    <div class="spacer"></div>

    <div class="foot">
      <div class="sign-grid">
        <div class="legal">${escapeHtml(lh.footerNote || '')}</div>
        ${isDigital ? `
          <div class="stamp">
            <span class="stamp-tag">✓ Documento Médico Digital Verificado</span>
            <b>${escapeHtml(lh.doctorName)}</b><br/>
            <small>Céd. Prof. ${escapeHtml(lh.cedulaProf)} · Céd. Esp. ${escapeHtml(lh.cedulaEsp)}</small><br/>
            <small>Folio electrónico ${escapeHtml(folio)}</small>
          </div>
        ` : `
          <div class="sign-box">
            <div class="sign-line"></div>
            <b>${escapeHtml(lh.doctorName)}</b><br/>
            <small>Firma autógrafa y sello · Céd. Prof. ${escapeHtml(lh.cedulaProf)}</small>
          </div>
        `}
      </div>
      ${!hideHeader ? `
        <div class="clinic-bar">
          <b>${escapeHtml(lh.clinicName)}</b> · ${escapeHtml(lh.address)}<br/>
          Tel. ${escapeHtml(lh.phoneMain)} · WhatsApp / Urgencias: ${escapeHtml(lh.whatsapp)} · ${escapeHtml(lh.email)} ${lh.website ? `· ${escapeHtml(lh.website)}` : ''}
        </div>
      ` : ''}
    </div>
  </div>
  ${autoPrint ? `<script>window.onload = function() { setTimeout(function() { window.focus(); window.print(); }, 300); };</script>` : ''}
</body>
</html>`
}

export function openCleanPrintPDF(params) {
  const html = buildPrintPDFHtml({ ...params, autoPrint: true })
  const win = window.open('', '_blank', 'width=920,height=980')
  if (!win) {
    window.print()
    return
  }
  win.document.open()
  win.document.write(html)
  win.document.close()
}

/* =========================================================
   CONFIGURADOR DE HOJA MEMBRETADA DE CONSULTORIO MEXICANO
   (2 SUBPESTAÑAS: DATOS A ANCHO COMPLETO | VISTA PREVIA PDF REAL)
   ========================================================= */
function LetterheadStudio({ letterhead, setLetterhead, samplePatient, sampleDraft, toast }) {
  const [subTab, setSubTab] = useState('datos') // 'datos' | 'preview'
  const [prevDocKind, setPrevDocKind] = useState('receta')
  const [prevFormat, setPrevFormat] = useState('digital')

  const readLogoFile = (ev, key) => {
    const file = ev.target.files?.[0]
    if (!file) return
    if (file.size > 2 * 1024 * 1024) {
      toast('El logotipo debe pesar menos de 2 MB')
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      const next = { ...letterhead, [key]: String(reader.result) }
      setLetterhead(next)
      saveLetterhead(next)
      toast('Logotipo cargado en su hoja membretada')
    }
    reader.readAsDataURL(file)
    ev.target.value = ''
  }

  const updateField = (k, v) => {
    setLetterhead(prev => ({ ...prev, [k]: v }))
  }

  const persistAll = e => {
    e?.preventDefault()
    saveLetterhead(letterhead)
    toast('Membrete médico oficial guardado para sus PDFs y recetas')
  }

  const restoreDefault = () => {
    setLetterhead(DEFAULT_LETTERHEAD)
    saveLetterhead(DEFAULT_LETTERHEAD)
    toast('Membrete predeterminado restaurado')
  }

  const previewHtml = useMemo(
    () =>
      buildPrintPDFHtml({
        letterhead,
        docMode: prevDocKind,
        formatMode: prevFormat,
        patient: samplePatient,
        vitals: { weightHeight: '61 kg · 1.64 m', bpTemp: '110/70 mmHg · 36.5 °C' },
        draft: sampleDraft,
        folio: prevDocKind === 'receta' ? 'RX-1084' : 'INF-041',
        autoPrint: false,
      }),
    [letterhead, prevDocKind, prevFormat, samplePatient, sampleDraft]
  )

  return (
    <div className="lh-single-wrap">
      <div className="lh-subtabs">
        <div className="seg">
          <button type="button" className={subTab === 'datos' ? 'on' : ''} onClick={() => setSubTab('datos')}>
            <Stamp size={15} weight="bold" /> Datos del membrete
          </button>
          <button type="button" className={subTab === 'preview' ? 'on' : ''} onClick={() => setSubTab('preview')}>
            <FilePdf size={15} weight="bold" /> Vista previa real PDF
          </button>
        </div>

        {subTab === 'datos' && (
          <button type="button" className="btn glass sm" onClick={restoreDefault} title="Restaurar ejemplo base">
            <ArrowsClockwise size={14} weight="bold" /> Restaurar base
          </button>
        )}
      </div>

      {subTab === 'datos' ? (
      <form className="card lh-form-col" onSubmit={persistAll}>

        {/* Carga de Logotipos */}
        <div className="lh-logos-row">
          <div className="lh-logo-box">
            <span className="sec-label" style={{ marginBottom: 6 }}>Logo del consultorio / clínica</span>
            <div className="lh-logo-preview-row">
              {letterhead.logoUrl ? (
                <img src={letterhead.logoUrl} alt="Logo" className="lh-thumb" />
              ) : (
                <div className="lh-thumb empty"><Buildings size={22} /></div>
              )}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <label className="btn glass sm" style={{ cursor: 'pointer' }}>
                  <UploadSimple size={14} weight="bold" /> Subir logo
                  <input type="file" accept="image/*" style={{ display: 'none' }} onChange={e => readLogoFile(e, 'logoUrl')} />
                </label>
                {letterhead.logoUrl && (
                  <button type="button" className="link sm" onClick={() => updateField('logoUrl', '')}>Quitar</button>
                )}
              </div>
            </div>
          </div>

          <div className="lh-logo-box">
            <span className="sec-label" style={{ marginBottom: 6 }}>Logo hospital / universidad (opcional)</span>
            <div className="lh-logo-preview-row">
              {letterhead.secondaryLogoUrl ? (
                <img src={letterhead.secondaryLogoUrl} alt="Logo secundario" className="lh-thumb" />
              ) : (
                <div className="lh-thumb empty"><IdentificationCard size={22} /></div>
              )}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <label className="btn glass sm" style={{ cursor: 'pointer' }}>
                  <UploadSimple size={14} weight="bold" /> Subir escudo
                  <input type="file" accept="image/*" style={{ display: 'none' }} onChange={e => readLogoFile(e, 'secondaryLogoUrl')} />
                </label>
                {letterhead.secondaryLogoUrl && (
                  <button type="button" className="link sm" onClick={() => updateField('secondaryLogoUrl', '')}>Quitar</button>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="sec-label" style={{ marginTop: 16 }}>Identificación médica y aval académico (COFEPRIS)</div>
        <label className="lbl">Nombre completo y título del médico</label>
        <input className="inp" value={letterhead.doctorName} onChange={e => updateField('doctorName', e.target.value)} required />

        <div className="lh-2col">
          <div>
            <label className="lbl">Especialidad principal</label>
            <input className="inp" value={letterhead.specialty} onChange={e => updateField('specialty', e.target.value)} />
          </div>
          <div>
            <label className="lbl">Subespecialidad / Alta especialidad</label>
            <input className="inp" value={letterhead.subspecialty} onChange={e => updateField('subspecialty', e.target.value)} />
          </div>
        </div>

        <label className="lbl">Universidad / Consejo certificador</label>
        <input className="inp" placeholder="Ej. Facultad de Medicina UNAM · Consejo Mexicano…" value={letterhead.university} onChange={e => updateField('university', e.target.value)} />

        <div className="lh-3col">
          <div>
            <label className="lbl">Cédula Profesional</label>
            <input className="inp" placeholder="Ej. 7845129" value={letterhead.cedulaProf} onChange={e => updateField('cedulaProf', e.target.value)} />
          </div>
          <div>
            <label className="lbl">Cédula Especialidad</label>
            <input className="inp" placeholder="Ej. 10948231" value={letterhead.cedulaEsp} onChange={e => updateField('cedulaEsp', e.target.value)} />
          </div>
          <div>
            <label className="lbl">Registro SSA / Cert.</label>
            <input className="inp" placeholder="Opcional" value={letterhead.ssaReg} onChange={e => updateField('ssaReg', e.target.value)} />
          </div>
        </div>

        <div className="sec-label" style={{ marginTop: 18 }}>Consultorio, teléfonos y ubicación</div>
        <label className="lbl">Nombre del consultorio, torre u hospital</label>
        <input className="inp" value={letterhead.clinicName} onChange={e => updateField('clinicName', e.target.value)} />

        <label className="lbl"><MapPin size={14} weight="fill" style={{ verticalAlign: -2 }} /> Dirección completa del consultorio</label>
        <textarea className="inp" rows="2" value={letterhead.address} onChange={e => updateField('address', e.target.value)} />

        <div className="lh-2col">
          <div>
            <label className="lbl"><Phone size={14} weight="fill" style={{ verticalAlign: -2 }} /> Teléfono consultorio</label>
            <input className="inp" value={letterhead.phoneMain} onChange={e => updateField('phoneMain', e.target.value)} />
          </div>
          <div>
            <label className="lbl"><WhatsappLogo size={14} weight="fill" style={{ verticalAlign: -2, color: '#10B981' }} /> WhatsApp / Urgencias</label>
            <input className="inp" value={letterhead.whatsapp} onChange={e => updateField('whatsapp', e.target.value)} />
          </div>
        </div>

        <div className="lh-2col">
          <div>
            <label className="lbl">Correo electrónico</label>
            <input className="inp" value={letterhead.email} onChange={e => updateField('email', e.target.value)} />
          </div>
          <div>
            <label className="lbl">Sitio web o redes profesionales</label>
            <input className="inp" value={letterhead.website} onChange={e => updateField('website', e.target.value)} />
          </div>
        </div>

        <label className="lbl">Leyenda al pie de receta (farmacia y urgencias)</label>
        <textarea className="inp" rows="2" value={letterhead.footerNote} onChange={e => updateField('footerNote', e.target.value)} />

        <div className="sec-label" style={{ marginTop: 18 }}>Estilo visual y formato de papel</div>
        <label className="lbl">Color institucional (para PDF Digital de WhatsApp)</label>
        <div className="lh-colors-row">
          {ACCENT_PRESETS.map(p => (
            <button
              type="button"
              key={p.color}
              className={'lh-swatch' + (letterhead.accentColor === p.color ? ' on' : '')}
              style={{ background: p.color }}
              title={p.label}
              onClick={() => updateField('accentColor', p.color)}
            >
              {letterhead.accentColor === p.color && <Check size={14} weight="bold" color="#fff" />}
            </button>
          ))}
          <input
            type="color"
            value={letterhead.accentColor || '#0CBCAD'}
            onChange={e => updateField('accentColor', e.target.value)}
            title="Elegir otro color"
            style={{ width: 34, height: 34, border: 0, borderRadius: 10, padding: 0, cursor: 'pointer', background: 'none' }}
          />
        </div>

        <label className="lbl">Tamaño de hoja al imprimir</label>
        <div className="seg" style={{ marginBottom: 12 }}>
          <button type="button" className={letterhead.paperSize === 'letter' ? 'on' : ''} onClick={() => updateField('paperSize', 'letter')}>
            Carta completa (21.5 × 28 cm)
          </button>
          <button type="button" className={letterhead.paperSize === 'half' ? 'on' : ''} onClick={() => updateField('paperSize', 'half')}>
            Media Carta médica (14 × 21.5 cm)
          </button>
        </div>

        <div className="kv">
          <span>Mostrar barra de signos vitales (Peso, T/A, Temp.)</span>
          <AppleSwitch checked={!!letterhead.showVitals} onChange={v => updateField('showVitals', v)} />
        </div>
        <div className="kv">
          <span>Modo papel pre-membretado en impresora física (oculta encabezado al imprimir)</span>
          <AppleSwitch checked={!!letterhead.preprintedPaper} onChange={v => updateField('preprintedPaper', v)} />
        </div>

        <div className="btns" style={{ justifyContent: 'flex-end', marginTop: 18 }}>
          <button type="button" className="btn glass" onClick={() => setSubTab('preview')}>
            <FilePdf size={16} weight="bold" /> Ver vista previa real PDF
          </button>
          <button type="submit" className="btn primary-glow">
            <FloppyDisk size={17} weight="fill" /> Guardar configuración de membrete
          </button>
        </div>
      </form>
      ) : (
        <div className="card pdf-viewer-card">
          <div className="pdf-viewer-toolbar">
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <div className="seg">
                <button type="button" className={prevDocKind === 'receta' ? 'on' : ''} onClick={() => setPrevDocKind('receta')}>
                  Receta
                </button>
                <button type="button" className={prevDocKind === 'informe' ? 'on' : ''} onClick={() => setPrevDocKind('informe')}>
                  Informe
                </button>
              </div>
              <div className="seg">
                <button type="button" className={prevFormat === 'digital' ? 'on' : ''} onClick={() => setPrevFormat('digital')}>
                  PDF Digital (WhatsApp)
                </button>
                <button type="button" className={prevFormat === 'print' ? 'on' : ''} onClick={() => setPrevFormat('print')}>
                  PDF Imprimible (Físico)
                </button>
              </div>
            </div>

            <button
              type="button"
              className="btn primary-glow sm"
              onClick={() =>
                openCleanPrintPDF({
                  letterhead,
                  docMode: prevDocKind,
                  formatMode: prevFormat,
                  patient: samplePatient,
                  vitals: { weightHeight: '61 kg · 1.64 m', bpTemp: '110/70 mmHg · 36.5 °C' },
                  draft: sampleDraft,
                  folio: prevDocKind === 'receta' ? 'RX-1084' : 'INF-041',
                })
              }
            >
              <Printer size={15} weight="bold" /> Imprimir / Guardar PDF
            </button>
          </div>

          <div className="pdf-viewer-stage">
            <iframe
              title="Vista previa real del documento PDF"
              srcDoc={previewHtml}
              className="pdf-real-iframe"
            />
          </div>
        </div>
      )}
    </div>
  )
}

/* =========================================================
   MODAL RÁPIDA DE VADEMÉCUM (BUSCADOR E INSERCIÓN EN RECETA)
   ========================================================= */
export function VademecumQuickModal({ open, onClose, onInsert }) {
  const [q, setQ] = useState('')
  const [catFilter, setCatFilter] = useState('Todas')
  const [addedIds, setAddedIds] = useState([])
  const list = open ? loadGlossary(RX_GLOSSARY) : []

  useEffect(() => {
    if (!open) { setQ(''); setCatFilter('Todas'); setAddedIds([]) }
  }, [open])

  const categories = ['Todas', ...Array.from(new Set(list.map(g => g.category).filter(Boolean)))]
  const qNorm = normSearch(q)
  const filtered = list.filter(g =>
    (catFilter === 'Todas' || g.category === catFilter) &&
    (!qNorm || normSearch(g.term).includes(qNorm) || normSearch(g.dose).includes(qNorm) || normSearch(g.instructions).includes(qNorm) || normSearch(g.category).includes(qNorm))
  )

  const handlePick = g => {
    onInsert?.(g)
    setAddedIds(prev => (prev.includes(g.id) ? prev : [...prev, g.id]))
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Vademécum"
      subtitle="Busque e inserte medicinas con sus dosis prediseñadas"
      wide
    >
      <div className="vad-controls">
        <div className="search-box" style={{ flex: 1, width: '100%' }}>
          <MagnifyingGlass size={16} weight="bold" />
          <input
            className="inp"
            placeholder="Buscar medicamento, dosis o categoría…"
            value={q}
            onChange={e => setQ(e.target.value)}
          />
        </div>

        {/* Móvil: un solo dropdown de categorías */}
        <div className="mobile-only-select">
          <AppleSelect
            value={catFilter}
            onChange={setCatFilter}
            options={categories.map(c => ({ value: c, label: c === 'Todas' ? 'Categoría: Todas' : c }))}
          />
        </div>
      </div>

      {/* Escritorio: chips de categorías */}
      <div className="chips desktop-only-chips" style={{ marginBottom: 14 }}>
        {categories.map(c => (
          <button type="button" key={c} className={'chip' + (catFilter === c ? ' on' : '')} onClick={() => setCatFilter(c)}>
            {c}
          </button>
        ))}
      </div>

      <div className="vad-list">
        {filtered.length === 0 ? (
          <p className="muted" style={{ textAlign: 'center', padding: '24px 0', fontSize: 14 }}>
            No se encontraron medicamentos con “{q}”.
          </p>
        ) : (
          filtered.map(g => {
            const added = addedIds.includes(g.id)
            return (
              <div className="vad-row" key={g.id}>
                <div className="grow">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <b>{g.term}</b>
                    <span className="badge n sm">{g.category}</span>
                  </div>
                  <div className="vad-dose">{g.dose}</div>
                  {g.instructions && <small className="muted">{g.instructions}</small>}
                </div>
                <button
                  type="button"
                  className={'btn sm ' + (added ? 'glass' : 'beige')}
                  onClick={() => handlePick(g)}
                >
                  {added ? <><Check size={14} weight="bold" /> Agregado</> : <><Plus size={14} weight="bold" /> Insertar</>}
                </button>
              </div>
            )
          })
        )}
      </div>

      <div className="btns" style={{ justifyContent: 'flex-end', marginTop: 14 }}>
        <button type="button" className="btn primary-glow sm" onClick={onClose}>Listo</button>
      </div>
    </Modal>
  )
}

/* =========================================================
   1. ESTUDIO DE RECETAS, INFORMES Y MEMBRETE
   ========================================================= */
export function RecetasView({ toast, goKnowledge, onOpenPatientChart }) {
  const [docMode, setDocMode] = useState('receta') // 'receta' | 'informe' | 'membrete'
  const [vadOpen, setVadOpen] = useState(false)
  const [templates, setTemplates] = useState(() => loadRxTemplates(RX_TEMPLATES))
  const [reports, setReports] = useState(() => {
    try { const r = localStorage.getItem('demo-paola-reports-v1'); return r ? JSON.parse(r) : REPORT_DEFAULTS } catch { return REPORT_DEFAULTS }
  })
  const [letterhead, setLetterhead] = useState(() => loadLetterhead(DEFAULT_LETTERHEAD))

  const [selId, setSelId] = useState(() => loadRxTemplates(RX_TEMPLATES)[0]?.id || 'new')
  const [listening, setListening] = useState(false)
  const [liveTranscript, setLiveTranscript] = useState('')
  const [polishing, setPolishing] = useState(false)
  const [showExtras, setShowExtras] = useState(false)
  const [lastMatches, setLastMatches] = useState([])

  /* Paciente seleccionada + signos vitales */
  const [selectedPatient, setSelectedPatient] = useState(PATIENTS[0])
  const [vitals, setVitals] = useState({ weightHeight: '62 kg · 1.63 m', bpTemp: '112/72 mmHg · 36.5 °C' })

  /* Modal de Emisión PDF Digital vs Imprimible + Envío WhatsApp */
  const [previewOpen, setPreviewOpen] = useState(false)
  const [formatMode, setFormatMode] = useState('digital') // 'digital' | 'print'
  const [waPhone, setWaPhone] = useState(PATIENTS[0].phone)

  const initialTpl = templates[0] || { id: 'new', title: '', category: 'Ginecología', diagnosis: '', meds: '', notes: '' }
  const [draft, setDraft] = useState(initialTpl)
  const recRef = useRef(null)

  const activeDocKind = docMode === 'informe' ? 'informe' : 'receta'
  const activeList = activeDocKind === 'receta' ? templates : reports
  const docFolio = useMemo(() => (activeDocKind === 'receta' ? 'RX-2026-084' : 'INF-2026-041'), [activeDocKind])

  useEffect(() => {
    setWaPhone(selectedPatient?.phone || '')
  }, [selectedPatient])

  const switchMode = nextMode => {
    setDocMode(nextMode)
    if (nextMode === 'membrete') return
    const list = nextMode === 'receta' ? templates : reports
    if (list[0]) { setSelId(list[0].id); setDraft({ ...list[0] }) }
    setLastMatches([])
  }

  const selectTemplate = tpl => {
    setSelId(tpl.id)
    setDraft({ ...tpl })
    setLastMatches([])
  }

  const startNew = () => {
    if (docMode === 'membrete') setDocMode('receta')
    setSelId('new')
    setDraft({
      id: 'rx-' + Date.now(),
      title: '',
      category: 'Ginecología',
      diagnosis: '',
      meds: '',
      notes: '',
    })
    setLastMatches([])
  }

  const applyDictatedChunk = rawChunk => {
    const currentGlossary = loadGlossary(RX_GLOSSARY)
    const { text: cleanChunk, matches } = normalizeMedicalDictation(rawChunk, currentGlossary)
    setDraft(d => {
      const prev = d.meds || ''
      const sep = prev && !prev.endsWith('\n') && !prev.endsWith(' ') ? ' ' : ''
      return { ...d, meds: prev + sep + cleanChunk }
    })
    if (matches.length) {
      setLastMatches(prev => {
        const merged = [...prev]
        matches.forEach(m => { if (!merged.some(x => x.to === m.to)) merged.push(m) })
        return merged
      })
    }
  }

  const toggleVoice = () => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition
    if (listening) {
      recRef.current?.stop()
      setListening(false)
      setLiveTranscript('')
      return
    }
    if (!SR) {
      toast('Su navegador no soporta micrófono directo · use "Probar dictado IA"')
      return
    }
    const rec = new SR()
    rec.lang = 'es-MX'
    rec.continuous = true
    rec.interimResults = true
    rec.onresult = ev => {
      let interim = ''
      for (let idx = ev.resultIndex; idx < ev.results.length; idx++) {
        const txt = ev.results[idx][0].transcript
        if (ev.results[idx].isFinal) {
          applyDictatedChunk(txt.trim())
        } else {
          interim += txt
        }
      }
      setLiveTranscript(interim)
    }
    rec.onerror = () => { setListening(false); setLiveTranscript('') }
    rec.onend = () => { setListening(false); setLiveTranscript('') }
    recRef.current = rec
    rec.start()
    setListening(true)
  }

  useEffect(() => () => { recRef.current?.stop() }, [])

  const simulateVoiceDictation = () => {
    const rawDictation = targetField === 'diagnosis'
      ? 'Control posterior a colpos copia y toma de papa nicolau'
      : targetField === 'notes'
        ? 'Realizar ultra sonido transvaginal en 14 días y evitar esfuerzos.'
        : '1. metronida sol 500 mg vía oral cada 12 horas por 7 días.\n2. quetorolaco 10 mg vía oral cada 8 horas por 3 días en caso de dolor.'
    applyDictatedChunk(rawDictation)
    toast('Dictado transcrito y verificado con su Base de Conocimiento')
  }

  const recheckWithGlossary = async () => {
    if (!draft.meds.trim()) {
      toast('Dicte o escriba primero el texto de la receta')
      return
    }
    setPolishing(true)
    const currentGlossary = loadGlossary(RX_GLOSSARY)
    const live = await correctMedicalDictationAI(draft.meds, currentGlossary)
    setPolishing(false)
    if (live.ok && live.text) {
      setDraft(d => ({ ...d, meds: live.text }))
      toast('Ortografía y puntuación clínica corregidas')
      return
    }
    const rMeds = normalizeMedicalDictation(draft.meds, currentGlossary)
    setDraft(d => ({ ...d, meds: rMeds.text }))
    setLastMatches(rMeds.matches)
    toast(rMeds.matches.length ? `${rMeds.matches.length} término(s) médico(s) corregidos` : 'Texto verificado sin cambios')
  }

  const saveTemplate = () => {
    if (!draft.title.trim() || !draft.meds.trim()) {
      toast('Complete el título y el contenido clínico')
      return
    }
    if (activeDocKind === 'receta') {
      const exists = templates.some(t => t.id === draft.id)
      const next = exists ? templates.map(t => (t.id === draft.id ? { ...draft } : t)) : [{ ...draft }, ...templates]
      setTemplates(next); saveRxTemplates(next)
      syncRxTemplateToDB(draft).catch(() => {})
    } else {
      const exists = reports.some(t => t.id === draft.id)
      const next = exists ? reports.map(t => (t.id === draft.id ? { ...draft } : t)) : [{ ...draft }, ...reports]
      setReports(next)
      try { localStorage.setItem('demo-paola-reports-v1', JSON.stringify(next)) } catch { /* nada */ }
    }
    setSelId(draft.id)
    toast(activeDocKind === 'receta' ? 'Plantilla de receta guardada' : 'Plantilla de informe guardada')
  }

  const deleteTemplate = id => {
    if (activeDocKind === 'receta') {
      const next = templates.filter(t => t.id !== id)
      setTemplates(next); saveRxTemplates(next)
      if (selId === id) { if (next[0]) selectTemplate(next[0]); else startNew() }
    } else {
      const next = reports.filter(t => t.id !== id)
      setReports(next)
      try { localStorage.setItem('demo-paola-reports-v1', JSON.stringify(next)) } catch { /* nada */ }
      if (selId === id) { if (next[0]) selectTemplate(next[0]); else startNew() }
    }
    toast('Plantilla eliminada')
  }

  const insertDrug = item => {
    const existingLines = (draft.meds || '').split('\n').filter(Boolean).length
    const detail = [item.dose, item.instructions].filter(Boolean).join(' · ')
    const line = `${existingLines + 1}. ${item.term}${detail ? ` — ${detail}` : ''}`
    setDraft(d => ({ ...d, meds: (d.meds ? d.meds.replace(/\s*$/, '\n') : '') + line }))
    toast(`${item.term} agregado a la receta`)
  }

  const sendViaWhatsApp = () => {
    const digits = String(waPhone || '').replace(/\D/g, '')
    const fullPhone = digits ? (digits.length === 10 ? '52' + digits : digits) : ''
    const headerTitle = activeDocKind === 'receta' ? 'RECETA MÉDICA DIGITAL' : 'INFORME MÉDICO CLÍNICO'
    const msgLines = [
      `*${headerTitle} · ${letterhead.clinicName}*`,
      `*${letterhead.doctorName}* (Céd. Prof. ${letterhead.cedulaProf})`,
      `Paciente: *${selectedPatient.name}*${selectedPatient.docId ? ` (${selectedPatient.docId})` : ''}`,
      `Fecha: ${TODAY_LABEL}, 2026 · Folio ${docFolio}`,
      '',
      `*Diagnóstico:* ${draft.diagnosis || 'Valoración ginecológica'}`,
      '',
      activeDocKind === 'receta' ? '*Prescripción médica:*' : '*Hallazgos clínicos:*',
      draft.meds || '',
      draft.notes ? `\n*Indicaciones:*\n${draft.notes}` : '',
      '',
      `📍 ${letterhead.address}`,
      `📞 Consultorio: ${letterhead.phoneMain} · Urgencias: ${letterhead.whatsapp}`,
    ].filter(Boolean).join('\n')

    const waUrl = `https://wa.me/${fullPhone}?text=${encodeURIComponent(msgLines)}`
    window.open(waUrl, '_blank', 'noopener,noreferrer')
    toast(`${activeDocKind === 'receta' ? 'Receta digital lista' : 'Informe digital listo'} en WhatsApp para ${selectedPatient.name}`)
  }

  const handlePickTemplate = val => {
    if (val === 'new') { startNew(); return }
    const found = activeList.find(t => t.id === val)
    if (found) selectTemplate(found)
  }

  return (
    <div className="anim-in">
      <div className="page-h">
        <div>
          <h1>Recetas e informes</h1>
          {docMode !== 'membrete' && (
            <div className="rx-patient-bar">
              <span>
                Paciente: <b>{selectedPatient.name}</b>{selectedPatient.age ? ` - ${selectedPatient.age} años` : ''}
              </span>
              {onOpenPatientChart && (
                <button
                  type="button"
                  className="btn glass sm"
                  onClick={() => onOpenPatientChart(selectedPatient)}
                >
                  Ver ficha
                </button>
              )}
            </div>
          )}
        </div>
        <div className="page-actions">
          <div className="seg">
            <button className={docMode === 'receta' ? 'on' : ''} onClick={() => switchMode('receta')}>
              <Prescription size={16} weight="bold" /> Recetas
            </button>
            <button className={docMode === 'informe' ? 'on' : ''} onClick={() => switchMode('informe')}>
              <FileText size={16} weight="bold" /> Informes
            </button>
            <button className={docMode === 'membrete' ? 'on' : ''} onClick={() => switchMode('membrete')}>
              <Stamp size={16} weight="bold" /> Membrete
            </button>
          </div>
        </div>
      </div>

      {docMode === 'membrete' ? (
        <LetterheadStudio
          letterhead={letterhead}
          setLetterhead={setLetterhead}
          samplePatient={selectedPatient}
          sampleDraft={templates[0] || draft}
          toast={toast}
        />
      ) : (
        <div className="card rx-simple-card">
          {/* Fila superior: Dictar receta y Vademécum uno al lado del otro */}
          <div className="rx-dual-top">
            <button
              type="button"
              className={'rx-primary-mic' + (listening ? ' rec' : '')}
              onClick={toggleVoice}
            >
              {listening ? (
                <>
                  <MicrophoneSlash size={19} weight="fill" />
                  <span>Detener</span>
                  <span className="wave-bars"><i /><i /><i /><i /></span>
                </>
              ) : (
                <>
                  <Microphone size={19} weight="fill" />
                  <span>{activeDocKind === 'receta' ? 'Dictar receta' : 'Dictar informe'}</span>
                </>
              )}
            </button>

            <button
              type="button"
              className="btn beige rx-vad-btn"
              onClick={() => setVadOpen(true)}
            >
              <BookOpen size={18} weight="bold" /> Vademécum
            </button>
          </div>

          {liveTranscript && (
            <div className="rx-live-preview">
              <Microphone size={14} weight="fill" style={{ color: '#EF4444', flex: 'none' }} />
              <span>{liveTranscript}</span>
            </div>
          )}

          {/* Campo amplio, scrolleable y editable justo debajo */}
          <textarea
            className="inp rx-main-editor"
            rows="9"
            placeholder={
              activeDocKind === 'receta'
                ? 'Presione "Dictar receta" o escriba aquí los medicamentos, dosis e indicaciones…'
                : 'Presione "Dictar informe" o escriba aquí los hallazgos y conclusiones clínicas…'
            }
            value={draft.meds}
            onChange={e => setDraft(d => ({ ...d, meds: e.target.value }))}
          />

          {lastMatches.length > 0 && (
            <div className="fix-banner" style={{ marginTop: 6, marginBottom: 0 }}>
              <CheckCircle size={16} weight="fill" style={{ color: '#059669' }} />
              {lastMatches.map(m => (
                <span className="fix-chip" key={m.to}>
                  <s>{m.from}</s> <ArrowRight size={11} /> {m.to}
                </span>
              ))}
            </div>
          )}

          {/* Justo debajo del editor: Corregir puntuación IA + Plantilla rápida */}
          <div className="rx-below-editor">
            <button
              type="button"
              className="btn glass"
              onClick={recheckWithGlossary}
              disabled={polishing || !draft.meds.trim()}
            >
              <Cpu size={16} weight="bold" style={{ color: '#0CBCAD' }} />
              {polishing ? 'Corrigiendo…' : 'Corregir puntuación IA'}
            </button>

            <div className="rx-tpl-inline">
              <AppleSelect
                value={selId}
                onChange={handlePickTemplate}
                options={[
                  { value: 'new', label: 'Plantilla: En blanco' },
                  ...activeList.map(t => ({ value: t.id, label: t.title || 'Sin título' })),
                ]}
              />
            </div>
          </div>

          {/* Detalles adicionales colapsables para no saturar */}
          <div className="rx-extras-wrap">
            <button type="button" className="link sm" onClick={() => setShowExtras(v => !v)}>
              {showExtras ? 'Ocultar diagnóstico y opciones de plantilla' : '+ Diagnóstico, indicaciones adicionales o guardar plantilla'}
            </button>

            {showExtras && (
              <div className="rx-extras-box">
                <div className="lh-2col">
                  <div>
                    <label className="lbl" style={{ marginTop: 0 }}>Diagnóstico o motivo</label>
                    <input
                      className="inp"
                      placeholder="Ej. Control ginecológico / Hipotiroidismo…"
                      value={draft.diagnosis}
                      onChange={e => setDraft(d => ({ ...d, diagnosis: e.target.value }))}
                    />
                  </div>
                  <div>
                    <label className="lbl" style={{ marginTop: 0 }}>Nombre para guardar plantilla</label>
                    <input
                      className="inp"
                      placeholder="Ej. Control prenatal · 1er trimestre"
                      value={draft.title}
                      onChange={e => setDraft(d => ({ ...d, title: e.target.value }))}
                    />
                  </div>
                </div>

                <label className="lbl">Indicaciones adicionales (opcional)</label>
                <textarea
                  className="inp"
                  rows="2"
                  placeholder="Cuidados en casa, cita de control o signos de alarma…"
                  value={draft.notes}
                  onChange={e => setDraft(d => ({ ...d, notes: e.target.value }))}
                />

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 10 }}>
                  <button type="button" className="btn glass sm" onClick={saveTemplate}>
                    <FloppyDisk size={14} weight="fill" /> Guardar plantilla
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Paso 3: Solo 2 acciones concretas de salida */}
          <div className="rx-bottom-actions">
            <button
              type="button"
              className="btn glass"
              onClick={() => { setFormatMode('print'); setPreviewOpen(true) }}
            >
              <Printer size={17} weight="bold" /> Imprimir / PDF
            </button>
            <button
              type="button"
              className="btn wa"
              onClick={() => { setFormatMode('digital'); setPreviewOpen(true) }}
            >
              <WhatsappLogo size={18} weight="fill" /> Enviar por WhatsApp
            </button>
          </div>
        </div>
      )}

      <VademecumQuickModal open={vadOpen} onClose={() => setVadOpen(false)} onInsert={insertDrug} />

      {/* Modal Vista Previa Oficial: PDF Digital (WhatsApp) vs PDF Imprimible Físico */}
      <Modal
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        title={activeDocKind === 'receta' ? 'Emisión de Receta Médica Oficial' : 'Emisión de Informe Médico Clínico'}
        subtitle="Elija entre formato PDF Digital para WhatsApp o formato Imprimible para papel físico"
        full
      >
        {/* Barra superior de selección de formato + ajuste rápido de papel */}
        <div className="emit-toolbar">
          <div className="seg">
            <button type="button" className={formatMode === 'digital' ? 'on' : ''} onClick={() => setFormatMode('digital')}>
              <WhatsappLogo size={15} weight="fill" style={{ color: '#10B981' }} /> PDF Digital (WhatsApp)
            </button>
            <button type="button" className={formatMode === 'print' ? 'on' : ''} onClick={() => setFormatMode('print')}>
              <Printer size={15} weight="bold" /> PDF Imprimible (Físico)
            </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            {formatMode === 'print' && (
              <div className="seg">
                <button
                  type="button"
                  className={letterhead.paperSize === 'letter' ? 'on' : ''}
                  onClick={() => { const n = { ...letterhead, paperSize: 'letter' }; setLetterhead(n); saveLetterhead(n) }}
                >
                  Carta
                </button>
                <button
                  type="button"
                  className={letterhead.paperSize === 'half' ? 'on' : ''}
                  onClick={() => { const n = { ...letterhead, paperSize: 'half' }; setLetterhead(n); saveLetterhead(n) }}
                >
                  Media Carta
                </button>
              </div>
            )}
            <button
              type="button"
              className="btn glass sm"
              onClick={() => { setPreviewOpen(false); setDocMode('membrete') }}
            >
              <Stamp size={14} weight="bold" /> Configurar membrete
            </button>
          </div>
        </div>

        {/* Buscador rápido de paciente también disponible dentro de la modal */}
        <div style={{ marginBottom: 14 }}>
          <PatientVoiceSearch
            selectedPatient={selectedPatient}
            onSelectPatient={setSelectedPatient}
            vitals={vitals}
            setVitals={setVitals}
            compact
            toast={toast}
          />
        </div>

        {/* Hoja Membretada Oficial renderizada según el formato elegido */}
        <MedicalDocumentSheet
          letterhead={letterhead}
          docMode={activeDocKind}
          formatMode={formatMode}
          patient={selectedPatient}
          vitals={vitals}
          draft={draft}
          folio={docFolio}
        />

        {/* Acciones de salida: Guardar PDF / Imprimir o Enviar directo a WhatsApp */}
        <div className="emit-footer">
          <div className="emit-wa-phone">
            <WhatsappLogo size={18} weight="fill" style={{ color: '#10B981', flex: 'none' }} />
            <input
              className="inp"
              style={{ padding: '9px 12px', fontSize: 14 }}
              placeholder="WhatsApp de la paciente (10 dígitos)…"
              value={waPhone}
              onChange={e => setWaPhone(e.target.value)}
            />
          </div>

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
            <button
              type="button"
              className="btn glass"
              onClick={() =>
                openCleanPrintPDF({
                  letterhead,
                  docMode: activeDocKind,
                  formatMode,
                  patient: selectedPatient,
                  vitals,
                  draft,
                  folio: docFolio,
                })
              }
            >
              {formatMode === 'digital' ? <FilePdf size={17} weight="fill" /> : <Printer size={17} weight="bold" />}
              {formatMode === 'digital' ? 'Guardar PDF Digital' : 'Imprimir en físico / PDF'}
            </button>

            <button type="button" className="btn wa" onClick={sendViaWhatsApp}>
              <WhatsappLogo size={17} weight="fill" /> Enviar por WhatsApp
            </button>
          </div>
        </div>
      </Modal>
    </div>
  )
}

/* =========================================================
   2. ÁREA DE CARGA DE BASE DE CONOCIMIENTO (RECETAS + CHATBOT)
   ========================================================= */
export function KnowledgeUploadCenter({ toast }) {
  const [scope, setScope] = useState('recetas')
  const [glossary, setGlossary] = useState(() => loadGlossary(RX_GLOSSARY))
  const [kb, setKb] = useState(() => loadCustomKB(KB))
  const [docs, setDocs] = useState(() => loadKbDocs())
  const [search, setSearch] = useState('')
  const [addTermOpen, setAddTermOpen] = useState(false)
  const [addFaqOpen, setAddFaqOpen] = useState(false)
  const [simOpen, setSimOpen] = useState(false)

  const [editingTermId, setEditingTermId] = useState(null)
  const [term, setTerm] = useState('')
  const [cat, setCat] = useState('Fármaco')
  const [dose, setDose] = useState('')
  const [instructions, setInstructions] = useState('')
  const [aliases, setAliases] = useState('')

  const openNewTermModal = () => {
    setEditingTermId(null)
    setTerm(''); setCat('Fármaco'); setDose(''); setInstructions(''); setAliases('')
    setAddTermOpen(true)
  }

  const openEditTermModal = g => {
    setEditingTermId(g.id)
    setTerm(g.term || '')
    setCat(g.category || 'Fármaco')
    setDose(g.dose || '')
    setInstructions(g.instructions || '')
    setAliases((g.aliases || []).join(', '))
    setAddTermOpen(true)
  }

  const [faqCat, setFaqCat] = useState('Consultorio')
  const [faqQ, setFaqQ] = useState('')
  const [faqA, setFaqA] = useState('')

  const [simMode, setSimMode] = useState('dictado')
  const [simInput, setSimInput] = useState('1. metronida sol 500 mg cada 12 h y colpos copia de control')
  const [simResult, setSimResult] = useState(null)

  const handleFileUpload = async ev => {
    const files = Array.from(ev.target.files || [])
    if (!files.length) return
    let importedCount = 0
    const nextGlossary = [...glossary]
    const nextDocs = [...docs]

    for (const file of files) {
      const isText = /\.(txt|csv|md)$/i.test(file.name)
      if (isText && scope === 'recetas') {
        const content = await file.text()
        const lines = content.split(/\r?\n/).map(l => l.trim()).filter(Boolean)
        lines.forEach(line => {
          const [rawTerm, rawDose] = line.split(/[,;\t|—-]/).map(s => s?.trim())
          if (rawTerm && rawTerm.length > 2 && !nextGlossary.some(g => g.term.toLowerCase() === rawTerm.toLowerCase())) {
            nextGlossary.unshift({
              id: 'g-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
              term: rawTerm,
              category: 'Importado',
              dose: rawDose || 'Dosis personalizada',
              aliases: buildPhoneticAliases(rawTerm),
            })
            importedCount++
          }
        })
      }
      nextDocs.unshift({
        id: 'doc-' + Date.now() + '-' + file.name,
        name: file.name,
        scope,
        size: Math.max(1, Math.round(file.size / 1024)) + ' KB',
      })
    }

    setGlossary(nextGlossary)
    saveGlossary(nextGlossary)
    setDocs(nextDocs)
    saveKbDocs(nextDocs)
    ev.target.value = ''
    toast(
      importedCount > 0
        ? `Archivo procesado · ${importedCount} términos médicos aprendidos`
        : `Documento cargado en la base de ${scope === 'recetas' ? 'Recetas' : 'Chatbot'}`
    )
  }

  const saveNewTerm = e => {
    e.preventDefault()
    if (!term.trim()) return
    const manualAliases = aliases.split(',').map(s => s.trim().toLowerCase()).filter(Boolean)
    const entry = {
      id: editingTermId || ('g-' + Date.now()),
      term: term.trim(),
      category: cat,
      dose: dose.trim() || 'Según indicación médica',
      instructions: instructions.trim(),
      aliases: Array.from(new Set([...manualAliases, ...buildPhoneticAliases(term.trim())])),
    }
    const next = editingTermId
      ? glossary.map(g => (g.id === editingTermId ? entry : g))
      : [entry, ...glossary]
    setGlossary(next)
    saveGlossary(next)
    if (!editingTermId) syncGlossaryTermToDB(entry).catch(() => {})
    setEditingTermId(null)
    setTerm(''); setDose(''); setInstructions(''); setAliases('')
    setAddTermOpen(false)
    toast(editingTermId ? `"${entry.term}" actualizado en su Vademécum` : `"${entry.term}" agregado al Vademécum`)
  }

  const removeTerm = id => {
    const next = glossary.filter(g => g.id !== id)
    setGlossary(next)
    saveGlossary(next)
  }

  const saveNewFaq = e => {
    e.preventDefault()
    if (!faqQ.trim() || !faqA.trim()) return
    const next = kb.map(c => (c.cat === faqCat ? { ...c, items: [...c.items, { q: faqQ.trim(), a: faqA.trim() }] } : c))
    setKb(next)
    saveCustomKB(next)
    setFaqQ(''); setFaqA('')
    setAddFaqOpen(false)
    toast('Respuesta agregada al Chatbot de WhatsApp')
  }

  const runSimulation = () => {
    if (simMode === 'dictado') {
      const res = normalizeMedicalDictation(simInput, glossary)
      setSimResult({ kind: 'dictado', ...res })
    } else {
      const s = simInput.toLowerCase()
      const all = kb.flatMap(c => c.items)
      const hit = all.find(i => i.q.toLowerCase().split(/\W+/).filter(w => w.length > 4).some(w => s.includes(w)))
      setSimResult({
        kind: 'chat',
        text: hit ? hit.a : 'No está en la base aprobada: se escala al Dr. Alejandro Mendoza con resumen.',
      })
    }
  }

  const filteredGlossary = glossary.filter(g =>
    g.term.toLowerCase().includes(search.toLowerCase()) ||
    g.category.toLowerCase().includes(search.toLowerCase())
  )

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 16 }}>
        <div className="seg">
          <button className={scope === 'recetas' ? 'on' : ''} onClick={() => setScope('recetas')}>
            <Pill size={15} weight="bold" /> Vademécum y Recetas ({glossary.length})
          </button>
          <button className={scope === 'chatbot' ? 'on' : ''} onClick={() => setScope('chatbot')}>
            <WhatsappLogo size={15} weight="bold" /> Respuestas Chatbot
          </button>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button className="btn glass sm" onClick={() => { setSimMode(scope === 'recetas' ? 'dictado' : 'chat'); setSimResult(null); setSimOpen(true) }}>
            <Cpu size={15} weight="bold" /> Probar IA
          </button>
          {scope === 'recetas' ? (
            <button className="btn primary-glow sm" onClick={openNewTermModal}>
              <Plus size={14} weight="bold" /> Agregar fármaco o término
            </button>
          ) : (
            <button className="btn primary-glow sm" onClick={() => setAddFaqOpen(true)}>
              <Plus size={14} weight="bold" /> Nueva respuesta
            </button>
          )}
        </div>
      </div>

      <div className="card" style={{ padding: 16 }}>
        <label className="drop" style={{ padding: '18px 16px' }}>
          <input type="file" multiple accept=".txt,.csv,.md,.pdf,.doc,.docx" onChange={handleFileUpload} />
          <UploadSimple size={22} weight="bold" />
          <b>
            {scope === 'recetas'
              ? 'Subir vademécum, lista de fármacos o recetas base (.TXT, .CSV, .PDF)'
              : 'Subir guía del consultorio, precios o preparación de estudios (.PDF, .TXT, .DOCX)'}
          </b>
          <span>
            {scope === 'recetas'
              ? 'La IA usa esta base únicamente para escribir el término médico exacto cuando usted dicta, sin cambiar sus indicaciones.'
              : 'El asistente de WhatsApp responderá únicamente con la información aprobada aquí.'}
          </span>
        </label>

        {docs.filter(d => d.scope === scope).length > 0 && (
          <div className="chips" style={{ marginTop: 10 }}>
            {docs.filter(d => d.scope === scope).map(d => (
              <span className="mpill" key={d.id}>
                <FileText size={13} weight="fill" style={{ color: 'var(--accent)' }} />
                {d.name} <span className="muted">({d.size})</span>
              </span>
            ))}
          </div>
        )}
      </div>

      {scope === 'recetas' ? (
        <>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 12, flexWrap: 'wrap' }}>
            <span className="small muted" style={{ fontWeight: 600 }}>
              Diccionario clínico activo para corrección fonética en dictado por voz
            </span>
            <div className="search-box">
              <MagnifyingGlass size={15} weight="bold" />
              <input className="inp" placeholder="Buscar fármaco o término…" value={search} onChange={e => setSearch(e.target.value)} />
            </div>
          </div>

          <div className="gl-grid">
            {filteredGlossary.map(g => (
              <div className="gl-card" key={g.id}>
                <div>
                  <span className="badge p sm" style={{ marginBottom: 4 }}>{g.category}</span>
                  <b>{g.term}</b>
                  <small>{g.dose}</small>
                  {g.instructions && <small style={{ color: '#494949', marginTop: 2 }}>{g.instructions}</small>}
                  {g.aliases?.length > 0 && (
                    <small style={{ color: 'var(--accent)', marginTop: 4 }}>
                      Reconoce voz: “{g.aliases.slice(0, 2).join('”, “')}”
                    </small>
                  )}
                </div>
                <div style={{ display: 'flex', gap: 4, flex: 'none' }}>
                  <button className="icon-btn" style={{ width: 28, height: 28 }} onClick={() => openEditTermModal(g)} title="Editar ficha">
                    <PencilSimpleLine size={13} weight="bold" />
                  </button>
                  <button className="icon-btn" style={{ width: 28, height: 28 }} onClick={() => removeTerm(g.id)} title="Eliminar">
                    <Trash size={13} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </>
      ) : (
        <div className="grid2-eq">
          {kb.map((c, ci) => (
            <div className="card" key={c.cat}>
              <div className="card-h"><h3>{c.cat}</h3></div>
              {c.items.map((it, ii) => (
                <div key={it.q} style={{ marginBottom: 12 }}>
                  <label className="lbl" style={{ marginTop: 6 }}>{it.q}</label>
                  <textarea
                    className="inp"
                    rows="2"
                    value={it.a}
                    onChange={e => {
                      const next = kb.map((cc, x) => (x !== ci ? cc : { ...cc, items: cc.items.map((t2, y) => (y !== ii ? t2 : { ...t2, a: e.target.value })) }))
                      setKb(next)
                    }}
                  />
                </div>
              ))}
              <button className="btn glass sm" onClick={() => { saveCustomKB(kb); toast('Base del Chatbot actualizada') }}>
                Guardar cambios
              </button>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={addTermOpen}
        onClose={() => { setAddTermOpen(false); setEditingTermId(null) }}
        title={editingTermId ? 'Editar ficha del Vademécum' : 'Agregar a su Vademécum'}
        subtitle="Configure el medicamento, dosis prediseñada y cómo se reconoce por voz"
        small
      >
        <form onSubmit={saveNewTerm}>
          <label className="lbl">Término o medicamento exacto</label>
          <input className="inp" placeholder="Ej. Nitrofurantoína" value={term} onChange={e => setTerm(e.target.value)} required />

          <label className="lbl">Categoría</label>
          <AppleSelect value={cat} onChange={setCat} options={['Fármaco', 'Hormonal', 'Suplemento', 'Anticoncepción', 'Estudio', 'Diagnóstico']} />

          <label className="lbl">Presentación / dosis habitual</label>
          <input className="inp" placeholder="Ej. 100 mg cápsulas cada 12 h" value={dose} onChange={e => setDose(e.target.value)} />

          <label className="lbl">Configuración / indicación prediseñada (opcional)</label>
          <textarea className="inp" rows="2" placeholder="Ej. Tomar vía oral con alimentos durante 7 días" value={instructions} onChange={e => setInstructions(e.target.value)} />

          <label className="lbl">Cómo suele escucharse mal al dictar (opcional, separado por comas)</label>
          <input className="inp" placeholder="Ej. nitro furantoina, nitrofurantoina" value={aliases} onChange={e => setAliases(e.target.value)} />

          <button type="submit" className="btn primary-glow block" style={{ marginTop: 16 }}>
            <FloppyDisk size={15} weight="fill" /> {editingTermId ? 'Guardar cambios' : 'Guardar en Vademécum'}
          </button>
        </form>
      </Modal>

      <Modal open={addFaqOpen} onClose={() => setAddFaqOpen(false)} title="Nueva respuesta para WhatsApp" small>
        <form onSubmit={saveNewFaq}>
          <label className="lbl">Categoría</label>
          <AppleSelect value={faqCat} onChange={setFaqCat} options={kb.map(c => c.cat)} />

          <label className="lbl">Pregunta frecuente</label>
          <input className="inp" placeholder="Ej. ¿Atienden control de embarazo gemelar?" value={faqQ} onChange={e => setFaqQ(e.target.value)} required />

          <label className="lbl">Respuesta aprobada</label>
          <textarea className="inp" rows="3" placeholder="Texto exacto que usará la asistente…" value={faqA} onChange={e => setFaqA(e.target.value)} required />

          <button type="submit" className="btn primary-glow block" style={{ marginTop: 16 }}>
            Guardar respuesta
          </button>
        </form>
      </Modal>

      <Modal open={simOpen} onClose={() => setSimOpen(false)} title="Simulador de Base de Conocimiento" small>
        <div className="seg mb">
          <button className={simMode === 'dictado' ? 'on' : ''} onClick={() => { setSimMode('dictado'); setSimInput('1. metronida sol 500 mg cada 12 h y colpos copia de control'); setSimResult(null) }}>
            Corrector de dictado
          </button>
          <button className={simMode === 'chat' ? 'on' : ''} onClick={() => { setSimMode('chat'); setSimInput('¿Dónde está el consultorio?'); setSimResult(null) }}>
            Chatbot WhatsApp
          </button>
        </div>

        <label className="lbl">
          {simMode === 'dictado' ? 'Escriba un dictado con errores fonéticos' : 'Escriba una pregunta de paciente'}
        </label>
        <textarea className="inp" rows="2" value={simInput} onChange={e => setSimInput(e.target.value)} />
        <button className="btn primary-glow block" onClick={runSimulation}>Probar ahora</button>

        {simResult && (
          <div className="aibox" style={{ marginTop: 14, marginBottom: 0 }}>
            <span className="ai-tag"><Cpu size={12} weight="bold" /> Resultado verificado</span>
            <p>{simResult.text}</p>
            {simResult.matches?.length > 0 && (
              <div className="chips" style={{ marginTop: 8 }}>
                {simResult.matches.map(m => (
                  <span className="fix-chip" key={m.to}><s>{m.from}</s> → {m.to}</span>
                ))}
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  )
}

/* =========================================================
   3. EDITOR PAGINADO DE TEXTOS DE LA PRECONSULTA (SIN SCROLL)
   ========================================================= */
function AutoTextarea({ value, onChange, id }) {
  const ref = useRef(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = Math.max(48, el.scrollHeight) + 'px'
  }, [value])

  return (
    <textarea
      id={id}
      ref={ref}
      rows={1}
      className="inp pv-edit-ta"
      value={value}
      onChange={e => onChange(e.target.value)}
    />
  )
}

const STAGE_PILLS = [
  { num: 1, label: 'Bienvenida', firstPage: 0 },
  { num: 2, label: 'Seguridad', firstPage: 1 },
  { num: 3, label: 'Contacto', firstPage: 3 },
  { num: 4, label: 'Motivo', firstPage: 4 },
  { num: 5, label: 'Mapa 3D', firstPage: 6 },
  { num: 6, label: 'Antecedentes', firstPage: 7 },
  { num: 7, label: 'Cierre', firstPage: 8 },
]

export function PreconsultaTextEditor({ toast }) {
  const [texts, setTexts] = useState(() => loadPreevalTexts(DEFAULT_PREEVAL_TEXTS))
  const [pageIdx, setPageIdx] = useState(0)
  const [dirty, setDirty] = useState(false)

  const totalPages = PREEVAL_EDITOR_PAGES.length
  const current = PREEVAL_EDITOR_PAGES[pageIdx] || PREEVAL_EDITOR_PAGES[0]

  const updateKey = (key, val) => {
    setTexts(prev => ({ ...prev, [key]: val }))
    setDirty(true)
  }

  const saveAll = () => {
    savePreevalTexts(texts)
    setDirty(false)
    toast('Textos de la preconsulta guardados y activos en Vista Paciente')
  }

  const restoreCurrentPage = () => {
    const patch = {}
    current.fields.forEach(f => { patch[f.key] = DEFAULT_PREEVAL_TEXTS[f.key] })
    const next = { ...texts, ...patch }
    setTexts(next)
    savePreevalTexts(next)
    setDirty(false)
    toast(`Textos originales restaurados para ${current.stageName}`)
  }

  const restoreAll = () => {
    setTexts({ ...DEFAULT_PREEVAL_TEXTS })
    savePreevalTexts({ ...DEFAULT_PREEVAL_TEXTS })
    setDirty(false)
    toast('Se restauraron todos los textos originales de la preconsulta')
  }

  const pageHasCustom = pg => pg.fields.some(f => texts[f.key] !== DEFAULT_PREEVAL_TEXTS[f.key])

  return (
    <div className="pved-shell">
      {/* Mapa superior de las 7 etapas: chips en escritorio, dropdown único en móvil */}
      <div className="pved-stages-bar desktop-only-chips" role="tablist" aria-label="Etapas de la preconsulta">
        {STAGE_PILLS.map(st => {
          const active = current.stageNum === st.num
          const done = current.stageNum > st.num
          return (
            <button
              type="button"
              key={st.num}
              className={'pved-stage-pill' + (active ? ' on' : '') + (done ? ' done' : '')}
              onClick={() => setPageIdx(st.firstPage)}
            >
              <span className="pved-st-num">{st.num}</span>
              <span>{st.label}</span>
            </button>
          )
        })}
      </div>
      <div className="mobile-only-select">
        <AppleSelect
          value={String(current.stageNum)}
          onChange={v => {
            const st = STAGE_PILLS.find(x => String(x.num) === v)
            if (st) setPageIdx(st.firstPage)
          }}
          options={STAGE_PILLS.map(st => ({ value: String(st.num), label: `Etapa ${st.num} · ${st.label}` }))}
        />
      </div>

      {/* Tarjeta paginada cómoda: 2 a 4 campos completos, sin scroll ni texto cortado */}
      <div className="card pved-card">
        <div className="pved-stage-banner">
          <div className="pved-stage-meta">
            <span className="badge p">
              <PencilSimpleLine size={13} weight="bold" /> Etapa {current.stageNum} de {current.stageTotal}
            </span>
            <span className="badge n">Página {pageIdx + 1} de {totalPages}</span>
            {dirty && <span className="badge y">Cambios sin guardar</span>}
          </div>

          <h2>{current.stageName}</h2>
          <p>{current.stageContext}</p>

          <div className="pved-safe-note">
            <ShieldCheck size={15} weight="fill" style={{ color: '#0CBCAD', flex: 'none' }} />
            <span>Solo se editan los textos visibles para la paciente. El flujo clínico, alertas de urgencia y mapa 3D permanecen protegidos.</span>
          </div>
        </div>

        <div className="pved-fields">
          {current.fields.map(field => {
            const isModified = texts[field.key] !== DEFAULT_PREEVAL_TEXTS[field.key]
            return (
              <div className="pved-field" key={field.key}>
                <div className="pved-field-head">
                  <label className="lbl" htmlFor={'pvf-' + field.key} style={{ margin: 0 }}>
                    {field.label}
                  </label>
                  {isModified && <span className="badge g sm">Personalizado</span>}
                </div>
                <AutoTextarea
                  id={'pvf-' + field.key}
                  value={texts[field.key] ?? ''}
                  onChange={val => updateKey(field.key, val)}
                />
              </div>
            )
          })}
        </div>

        {/* Barra de Paginación + Acciones de Guardado */}
        <div className="pved-footer">
          <div className="pved-pager">
            <button
              type="button"
              className="btn glass sm"
              disabled={pageIdx === 0}
              onClick={() => setPageIdx(p => Math.max(0, p - 1))}
            >
              <CaretLeft size={15} weight="bold" /> Anterior
            </button>

            <div className="pved-page-nums">
              {PREEVAL_EDITOR_PAGES.map((pg, idx) => (
                <button
                  type="button"
                  key={pg.page}
                  className={'pved-pnum' + (idx === pageIdx ? ' on' : '') + (pageHasCustom(pg) ? ' edited' : '')}
                  onClick={() => setPageIdx(idx)}
                  title={pg.stageName}
                >
                  {pg.page}
                </button>
              ))}
            </div>

            <button
              type="button"
              className="btn glass sm"
              disabled={pageIdx === totalPages - 1}
              onClick={() => setPageIdx(p => Math.min(totalPages - 1, p + 1))}
            >
              Siguiente <CaretRight size={15} weight="bold" />
            </button>
          </div>

          <div className="pved-actions">
            <button type="button" className="btn glass sm" onClick={restoreCurrentPage} title="Restaurar solo esta página">
              <ArrowsClockwise size={14} weight="bold" /> Restaurar página
            </button>
            <button type="button" className="link sm" onClick={restoreAll} style={{ padding: '6px 8px' }}>
              Restaurar todo
            </button>
            <button type="button" className="btn primary-glow" onClick={saveAll}>
              <FloppyDisk size={16} weight="fill" /> Guardar textos
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
