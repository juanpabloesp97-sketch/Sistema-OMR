import React, { useState, useEffect, useRef, useCallback } from 'react';
import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import {
  FileDown, User, CheckCircle2, Camera, CheckSquare, Square,
  Cloud, BarChart3, Printer, Clock, AlertCircle, Save, Trash2, UserPlus,
  UserX, UserCheck, Share2, GraduationCap, Users, FolderOpen, ArrowLeft,
  FilePlus2, Filter, Eye, EyeOff, Upload, ShieldAlert, RefreshCw, Search, ArrowRight, X,
  ChevronUp, ChevronDown, ChevronRight, Copy, KeyRound
} from 'lucide-react';
import Sidebar from './Sidebar';
import VisorCurso from './VisorCurso';
import PautaEditor from './PautaEditor';
import AnalisisPanel from './AnalisisPanel';
import Login from './Login';
import GestionUsuarios from './GestionUsuarios';
import CamaraOMR from './CamaraOMR';
import CentroAyudaSoporte from './CentroAyudaSoporte';
import { procesarHojaOMR, actualizarAnotacionesImagenOMR } from './omrEngine';
import { convertirPdfAImagenes } from './pdfToImages';
import { supabase } from './supabaseClient';
import {
  MATRIZ_DEFECTO,
  normalizarMatrizPermisos,
  obtenerPermisosRol
} from './permisosConfig';
import { obtenerAsignaturasPorNivel } from './catalogoCurricularMineduc';
import {
  normalizarColorHex,
  COLOR_PREDETERMINADO,
  aplicarTemaEnDocumento
} from './temasColegio';

const RANGO_PERFIL = {
  docente: 1,
  jefe_depto: 2,
  utp: 3,
  director: 4,
  admin: 5,
  superadmin: 6,
  megaadmin: 7
};

function obtenerRangoRol(rol = 'docente') {
  const clave = String(rol || 'docente').toLowerCase().trim();
  return RANGO_PERFIL[clave] || 1;
}

function parsearListaAsignaturas(raw = '') {
  if (!raw) return [];
  return String(raw)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function coincideAsignaturaUsuario(asignaturasRaw = '', asignaturaEval = '') {
  const evNorm = String(asignaturaEval || '').trim().toLowerCase();
  if (!evNorm) return false;
  const lista = parsearListaAsignaturas(asignaturasRaw).map((a) => a.toLowerCase());
  return lista.includes(evNorm);
}

function obtenerClavesCorrectas(item) {
  if (!item) return [];
  if (typeof item === 'string') return item ? [item] : [];
  if (Array.isArray(item.correcta)) return item.correcta;
  return item.correcta ? [item.correcta] : [];
}

function obtenerPuntajeItem(item) {
  if (typeof item === 'object' && item !== null && item.puntaje !== undefined) {
    return Number(item.puntaje);
  }
  return 1;
}

function normalizarRut(rut = '') {
  return String(rut).replace(/[^0-9kK]/g, '').toUpperCase();
}

function normalizarNombre(nombre = '') {
  return String(nombre)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function buscarCoincidenciaAlumnoPorNombreYRut(datosExtraidos, nomina = []) {
  if (!datosExtraidos || !Array.isArray(nomina) || nomina.length === 0) {
    return { tipo: 'ninguna', candidato: null, motivo: '' };
  }

  const rutExtraido = normalizarRut(datosExtraidos.rut || '');
  const nombreExtraido = normalizarNombre(datosExtraidos.nombre || '');
  const tokensExtraidos = nombreExtraido ? nombreExtraido.split(' ').filter((t) => t.length >= 2) : [];

  if (rutExtraido.length >= 6) {
    const porRut = nomina.find((est) => normalizarRut(est.rut) === rutExtraido);
    if (porRut) {
      return {
        tipo: 'segura',
        candidato: porRut,
        motivo: `Coincidencia exacta por RUT (${porRut.rut})`
      };
    }
  }

  let mejor = null;
  let segundoMejorScore = 0;

  for (const est of nomina) {
    const nomEst = normalizarNombre(est.nombre || '');
    if (!nomEst || tokensExtraidos.length === 0) continue;

    if (nomEst === nombreExtraido) {
      return {
        tipo: 'segura',
        candidato: est,
        motivo: `Coincidencia exacta de nombre (${est.nombre})`
      };
    }

    const tokensEst = nomEst.split(' ');
    const coincidencias = tokensExtraidos.filter((tk) => tokensEst.includes(tk)).length;
    const score = coincidencias / Math.max(tokensExtraidos.length, tokensEst.length);

    if (!mejor || score > mejor.score) {
      segundoMejorScore = mejor ? mejor.score : 0;
      mejor = { est, score, coincidencias };
    } else if (score > segundoMejorScore) {
      segundoMejorScore = score;
    }
  }

  if (mejor && mejor.score >= 0.75 && mejor.coincidencias >= 2 && mejor.score - segundoMejorScore >= 0.2) {
    return {
      tipo: 'segura',
      candidato: mejor.est,
      motivo: `Coincidencia alta de nombre (${mejor.est.nombre})`
    };
  }

  if (mejor && mejor.score >= 0.45 && mejor.coincidencias >= 1) {
    return {
      tipo: 'sugerencia',
      candidato: mejor.est,
      motivo: `Posible coincidencia: ${mejor.est.nombre} (${mejor.est.rut})`
    };
  }

  return { tipo: 'ninguna', candidato: null, motivo: '' };
}

function hexARgba(hex, alpha = 0.12) {
  const limpio = normalizarColorHex(hex, COLOR_PREDETERMINADO).replace('#', '');
  const num = parseInt(limpio, 16);
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function BarraProgresoAzul({ visible, titulo = 'Cargando...', porcentaje = 0, detalle = '' }) {
  if (!visible) return null;
  const pct = Math.max(5, Math.min(100, Math.round(porcentaje)));

  return (
    <div
      style={{
        position: 'fixed',
        bottom: '16px',
        left: '50%',
        transform: 'translateX(-50%)',
        width: 'min(640px, calc(100vw - 32px))',
        zIndex: 1300,
        background: '#ffffff',
        border: '2px solid var(--color-colegio)',
        borderRadius: '12px',
        padding: '12px 18px',
        boxShadow: '0 14px 32px rgba(15, 23, 42, 0.25)',
        display: 'flex',
        flexDirection: 'column',
        gap: '7px'
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '13.5px', fontWeight: '800', color: 'var(--color-colegio)' }}>
        <span>{titulo}</span>
        <span>{pct}%</span>
      </div>

      <div style={{ width: '100%', height: '10px', background: 'var(--color-colegio-suave)', borderRadius: '999px', overflow: 'hidden' }}>
        <div
          style={{
            width: `${pct}%`,
            height: '100%',
            background: 'var(--color-colegio)',
            borderRadius: '999px',
            transition: 'width 0.25s ease'
          }}
        />
      </div>

      {detalle && (
        <div style={{ fontSize: '12px', color: '#475569', fontWeight: '500' }}>
          {detalle}
        </div>
      )}
    </div>
  );
}

export default function App() {
  const [sesion, setSesion] = useState(null);
  const [modoRecuperacionClave, setModoRecuperacionClave] = useState(false);
  const [nuevaClave, setNuevaClave] = useState('');
  const [verNuevaClave, setVerNuevaClave] = useState(false);
  const [confirmarClave, setConfirmarClave] = useState('');
  const [verConfirmarClave, setVerConfirmarClave] = useState(false);
  const [guardandoClave, setGuardandoClave] = useState(false);
  const [cargandoSesion, setCargandoSesion] = useState(true);
  const [soporteAbierto, setSoporteAbierto] = useState(false);
  const usuarioCargadoIdRef = useRef(null);
  const ignorarPushHistoryRef = useRef(false);
  const ultimoHashHistoryRef = useRef('');

  const listaAnios = Array.from(
  new Set([
    2026,
    Number(anioEscolarActivo || 2027),
    ...(aniosDB || []).map((a) => Number(a.anio ?? a)).filter(Boolean)
  ])
).sort((a, b) => b - a);
setAniosDisponibles(listaAnios);
  const [anioEscolarActivo, setAnioEscolarActivo] = useState(2027);
  const [colegioActual, setColegioActual] = useState({
    id: 'default',
    nombre: 'Colegio / Liceo',
    max_usuarios: 50,
    activo: true,
    tema_id: 'azul_institucional',
    color_primario: COLOR_PREDETERMINADO,
    color_fondo_pastel: '#f8fafc',
    color_rectangulos_pastel: '#eff6ff',
    color_boton_pastel: '#dbeafe',
    color_sidebar_pastel: '#f1f5f9',
    logo_url: null,
    logo_hojas_url: null,
    logo_sidebar_url: null
  });
  const [organizacionActual, setOrganizacionActual] = useState(null);
  const [colegiosOrganizacion, setColegiosOrganizacion] = useState([]);
  const [aplicarTodosColegiosOrg, setAplicarTodosColegiosOrg] = useState(false);
  const [nivelNombreOrgDestino, setNivelNombreOrgDestino] = useState('');

  const [profesor, setProfesor] = useState({
    id: null,
    nombre: 'Docente',
    asignatura: 'Matemática',
    establecimiento: 'Colegio / Liceo',
    colegio_id: 'default',
    email: '',
    rol: 'docente',
    activo: true
  });
  const [permisosActivos, setPermisosActivos] = useState(() => obtenerPermisosRol(MATRIZ_DEFECTO, 'docente'));

  const [autorizacionesNivel, setAutorizacionesNivel] = useState({});
  const [docentesColegio, setDocentesColegio] = useState([]);
  const [modalAutorizacionNivelAbierto, setModalAutorizacionNivelAbierto] = useState(false);
  const [docenteAutorizarId, setDocenteAutorizarId] = useState('');
  const [funcionAutorizarClave, setFuncionAutorizarClave] = useState('corregir_alternativas');

  const [logoEscuela, setLogoEscuela] = useState(null);

  const [vistaActiva, setVistaActiva] = useState('inicio');
  const [nivelActivoId, setNivelActivoId] = useState('');
  const [cursoActivoId, setCursoActivoId] = useState('');
  const [modoResultadosNivel, setModoResultadosNivel] = useState(false);

  const [contextoAperturaEval, setContextoAperturaEval] = useState('curso');
  const [filtroCursoEnNivel, setFiltroCursoEnNivel] = useState('TODOS');

  const [niveles, setNiveles] = useState([]);
  const [cursos, setCursos] = useState([]);
  const [nivelesOrganizacion, setNivelesOrganizacion] = useState([]);
  const [cursosOrganizacion, setCursosOrganizacion] = useState([]);
  const [cursosAsignadosAula, setCursosAsignadosAula] = useState(new Set());

  const [evaluacionesVisibles, setEvaluacionesVisibles] = useState([]);
  const [evaluacionesCompartidas, setEvaluacionesCompartidas] = useState([]);

  const [config, setConfig] = useState({
    id: null,
    docenteId: null,
    docenteNombre: '',
    creadorRol: 'docente',
    compartida: false,
    cursoId: '',
    nivelId: '',
    tituloPrueba: '',
    asignatura: 'Matemática',
    numPreguntas: 0,
    alternativas: 'ABCD',
    notaMin: 1.0,
    notaMax: 7.0,
    notaAprob: 4.0,
    exigencia: 60,
    pauta: {},
    pdfPruebaUrl: '',
    pdfPruebaNombre: ''
  });

  const [subVistaEval, setSubVistaEval] = useState('avance');
  const [estudiantesCursoEval, setEstudiantesCursoEval] = useState([]);
  const [resultadosCurso, setResultadosCurso] = useState([]);
  const [ordenHojasCorregidas, setOrdenHojasCorregidas] = useState({ col: 'apellido', dir: 'asc' });
  const [hojasDevolucionAbierto, setHojasDevolucionAbierto] = useState(false);
  const [escaneosSeleccionados, setEscaneosSeleccionados] = useState([]);
  const [seleccionadosImprimir, setSeleccionadosImprimir] = useState([]);
  const [eximidosRuts, setEximidosRuts] = useState([]);
  const [mostrarPendientesDetalle, setMostrarPendientesDetalle] = useState(true);
  const [cantidadHojasBlancas, setCantidadHojasBlancas] = useState(1);

  const [procesando, setProcesando] = useState(false);
  const [recalculando, setRecalculando] = useState(false);
  const [progresoLote, setProgresoLote] = useState('');
  const [camaraAbierta, setCamaraAbierta] = useState(false);

  const [barraVisible, setBarraVisible] = useState(false);
  const [barraTitulo, setBarraTitulo] = useState('');
  const [barraPct, setBarraPct] = useState(0);
  const [barraDetalle, setBarraDetalle] = useState('');

  const [hojasSinQrPendientes, setHojasSinQrPendientes] = useState([]);
  const [indiceHojaSinQr, setIndiceHojaSinQr] = useState(0);
  const [busquedaAlumnoModal, setBusquedaAlumnoModal] = useState('');
  const [rutSeleccionadoModal, setRutSeleccionadoModal] = useState('');
  const [asignandoHoja, setAsignandoHoja] = useState(false);

  const [mostrarFormNuevoAlumnoModal, setMostrarFormNuevoAlumnoModal] = useState(false);
  const [nuevoRutModal, setNuevoRutModal] = useState('');
  const [nuevoNombreModal, setNuevoNombreModal] = useState('');
  const [cursoIdNuevoAlumnoModal, setCursoIdNuevoAlumnoModal] = useState('');
  const [creandoAlumnoYAsignando, setCreandoAlumnoYAsignando] = useState(false);

  const [rutExtra, setRutExtra] = useState('');
  const [nombreExtra, setNombreExtra] = useState('');

  const actualizarBarra = useCallback((visible, titulo = '', porcentaje = 0, detalle = '') => {
    setBarraVisible(visible);
    setBarraTitulo(titulo);
    setBarraPct(porcentaje);
    setBarraDetalle(detalle);
  }, []);

  useEffect(() => {
    const colorFinal = normalizarColorHex(
      colegioActual?.color_primario,
      COLOR_PREDETERMINADO
    );
    const root = document.documentElement;
    root.style.setProperty('--color-colegio', colorFinal);
    root.style.setProperty('--color-colegio-suave', colegioActual?.color_boton_pastel || hexARgba(colorFinal, 0.12));
    root.style.setProperty('--color-colegio-borde', hexARgba(colorFinal, 0.35));
    root.style.setProperty('--color-fondo-pastel', colegioActual?.color_fondo_pastel || '#f8fafc');
    root.style.setProperty('--color-rectangulos-pastel', colegioActual?.color_rectangulos_pastel || '#eff6ff');
    root.style.setProperty('--color-boton-pastel', colegioActual?.color_boton_pastel || '#dbeafe');
    root.style.setProperty('--color-sidebar-pastel', colegioActual?.color_sidebar_pastel || '#f1f5f9');

    if (typeof aplicarTemaEnDocumento === 'function') {
      try {
        aplicarTemaEnDocumento(colegioActual);
      } catch {
        // Fallback ya aplicado arriba
      }
    }
  }, [colegioActual]);
  
  useEffect(() => {
    const colId = profesor?.colegio_id || colegioActual?.id;
    if (!supabase || !colId || colId === 'default') return;

    const canal = supabase
      .channel(`colegio-tema-${colId}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'colegios',
          filter: `id=eq.${colId}`
        },
        (payload) => {
          const nuevoCol = payload?.new;
          if (!nuevoCol) return;
          setColegioActual((prev) => ({ ...prev, ...nuevoCol }));
          const nuevoLogo = nuevoCol.logo_hojas_url || nuevoCol.logo_url || null;
          if (nuevoLogo) setLogoEscuela(nuevoLogo);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(canal);
    };
  }, [profesor?.colegio_id, colegioActual?.id]);

  const estiloBotonOjo = {
    position: 'absolute',
    right: '10px',
    top: '50%',
    transform: 'translateY(-50%)',
    background: 'transparent',
    border: 'none',
    padding: '4px',
    color: '#64748b',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center'
  };

  const claveAutorizacionNivel = (colegioId, anio, nivelId, docenteId) =>
    `${colegioId || 'default'}_${anio || 2026}_${nivelId || 'global'}_${docenteId || ''}`;

  const cargarDatosColegioNube = async (colegioId = 'default') => {
    if (!supabase) return null;
    const { data: colData } = await supabase
      .from('colegios')
      .select('*')
      .eq('id', colegioId)
      .maybeSingle();

    if (colData) {
      setColegioActual(colData);
      const logoHojas = colData.logo_hojas_url || colData.logo_url || null;
      if (logoHojas) {
        setLogoEscuela(logoHojas);
      } else if (colegioId === 'default') {
        const { data: legacyLogo } = await supabase
          .from('configuracion_institucional')
          .select('logo_url')
          .eq('id', 'default')
          .maybeSingle();
        setLogoEscuela(legacyLogo?.logo_url || null);
      } else {
        setLogoEscuela(null);
      }
      return colData;
    }
    return null;
  };

  const cargarDocentesColegioNube = async (colegioId = 'default') => {
    if (!supabase) return [];
    const { data } = await supabase
      .from('perfiles')
      .select('id, nombre, email, rol, asignatura, activo')
      .eq('colegio_id', colegioId)
      .order('nombre');
    const lista = Array.isArray(data) ? data.filter((u) => u.activo !== false) : [];
    setDocentesColegio(lista);
    return lista;
  };

  const cargarAniosEscolaresNube = async (colegioId = profesor.colegio_id || 'default') => {
    if (!supabase) return { lista: [2026], vigente: 2026 };
    const { data, error } = await supabase
      .from('anios_escolares')
      .select('anio, activo')
      .eq('colegio_id', colegioId)
      .order('anio', { ascending: false });

    if (!error && Array.isArray(data) && data.length > 0) {
      const lista = data.map((d) => Number(d.anio));
      const activoRow = data.find((d) => d.activo === true);
      const vigente = activoRow ? Number(activoRow.anio) : (lista[0] || 2027);
      setAniosDisponibles(lista);
      return { lista, vigente };
    }
    setAniosDisponibles([2027]);
    return { lista: [2027], vigente: 2027 };
  };
  

  const cambiarAnioEscolarActivo = async (nuevoAnio) => {
    const anioNum = Number(nuevoAnio);
    const colId = profesor.colegio_id || 'default';
    setAnioEscolarActivo(anioNum);
    setCursoActivoId('');
    setModoResultadosNivel(false);
    if (vistaActiva === 'detalle-evaluacion' || vistaActiva === 'panel-curso') {
      setVistaActiva('inicio');
    }

    await cargarAniosEscolaresNube(colId);
    const { cursosVisibles, idsAula } = await cargarEstructuraEscolar(profesor, permisosActivos, anioNum, colId);
    await cargarEvaluacionesNube(profesor, permisosActivos, idsAula, cursosVisibles, anioNum, colId);
  };
  const seleccionarColegioEnApp = async (nuevoColegioId) => {
    if (!nuevoColegioId || !supabase) return;
    setCursoActivoId('');
    setModoResultadosNivel(false);
    const colInfo = await cargarDatosColegioNube(nuevoColegioId);
    await cargarDocentesColegioNube(nuevoColegioId);
    const { cursosVisibles, idsAula } = await cargarEstructuraEscolar(
      profesor,
      permisosActivos,
      anioEscolarActivo,
      nuevoColegioId
    );
    await cargarEvaluacionesNube(
      profesor,
      permisosActivos,
      idsAula,
      cursosVisibles,
      anioEscolarActivo,
      nuevoColegioId
    );
    setProfesor((prev) => ({
      ...prev,
      colegio_id: nuevoColegioId,
      establecimiento: colInfo?.nombre || prev.establecimiento
    }));
  };

  const alternarOrdenHojasCorregidas = (col) => {
    setOrdenHojasCorregidas((prev) => ({
      col,
      dir: prev.col === col && prev.dir === 'asc' ? 'desc' : 'asc'
    }));
  };

  const calcularNotaConEscala = (puntaje, total, cfg = config) => {
    const nMin = Number(cfg.notaMin ?? 1.0);
    const nMax = Number(cfg.notaMax ?? 7.0);
    const nAprob = Number(cfg.notaAprob ?? 4.0);
    const exig = Number(cfg.exigencia ?? 60);

    if (total <= 0) return nMin;
    const p = Math.max(0, Math.min(Number(puntaje), Number(total)));
    const pAprob = Number(total) * (exig / 100);

    let nota = nMin;
    if (p < pAprob) {
      nota = pAprob > 0 ? nMin + ((nAprob - nMin) * p) / pAprob : nMin;
    } else {
      const tramoSuperior = Number(total) - pAprob;
      nota = tramoSuperior > 0
        ? nAprob + ((nMax - nAprob) * (p - pAprob)) / tramoSuperior
        : nMax;
    }

    const redondeada = Math.round((nota + Number.EPSILON) * 10) / 10;
    return Math.min(nMax, Math.max(nMin, redondeada));
  };

  const evaluarRespuestasConPauta = (respuestasMap, cfg = config) => {
    const totalPreg = Number(cfg.numPreguntas || 0);
    const pautaActual = cfg.pauta || {};
    let puntosObtenidos = 0;
    let puntosTotales = 0;

    for (let i = 1; i <= totalPreg; i++) {
      const item = pautaActual[i];
      const tipo = typeof item === 'object' && item !== null && item.tipo ? item.tipo : 'alternativa';
      const puntajeItem = obtenerPuntajeItem(item);
      if (puntajeItem <= 0) continue;

      if (tipo === 'completacion' || tipo === 'desarrollo') {
        puntosTotales += puntajeItem;
        const evalIa = respuestasMap?._ia?.[i];
        if (evalIa && evalIa.puntajeFinal !== undefined && evalIa.puntajeFinal !== null) {
          puntosObtenidos += Math.max(0, Math.min(puntajeItem, Number(evalIa.puntajeFinal)));
        } else if (evalIa && evalIa.puntajeSugerido !== undefined && evalIa.puntajeSugerido !== null) {
          puntosObtenidos += Math.max(0, Math.min(puntajeItem, Number(evalIa.puntajeSugerido)));
        }
      } else {
        const clavesValidas = obtenerClavesCorrectas(item);
        if (clavesValidas.length > 0) {
          puntosTotales += puntajeItem;
          if (clavesValidas.includes(respuestasMap[i])) {
            puntosObtenidos += puntajeItem;
          }
        }
      }
    }

    if (puntosTotales === 0 && totalPreg > 0) {
      const todasAnuladas = Array.from({ length: totalPreg }, (_, idx) => obtenerPuntajeItem(pautaActual[idx + 1]) === 0).every(Boolean);
      if (!todasAnuladas) puntosTotales = totalPreg;
    }

    const porcentaje = puntosTotales > 0 ? Math.round((puntosObtenidos / puntosTotales) * 100) : 0;
    const nota = calcularNotaConEscala(puntosObtenidos, puntosTotales, cfg);

    return { puntosObtenidos, puntosTotales, porcentaje, nota };
  };

  const esEvaluacionDeSuAula = (
    ev,
    perfilUsuario = profesor,
    idsCursosProfe = cursosAsignadosAula,
    listaCursos = cursos
  ) => {
    if (!ev) return true;
    if (ev.docente_id === perfilUsuario?.id) return true;
    if (ev.curso_id && idsCursosProfe.has(ev.curso_id)) return true;

    if (!ev.curso_id && ev.nivel_id) {
      const tieneCursoEnNivel = listaCursos.some(
        (c) => c.nivel_id === ev.nivel_id && idsCursosProfe.has(c.id)
      );
      if (tieneCursoEnNivel) return true;
    }

    return false;
  };

  const obtenerFuncionesAutorizadasEnNivel = (
    nivelRefId,
    docenteRefId = profesor?.id,
    colegioRefId = colegioActual?.id || profesor?.colegio_id || 'default',
    anioRef = anioEscolarActivo
  ) => {
    if (!docenteRefId) return [];
    const kNivel = claveAutorizacionNivel(colegioRefId, anioRef, nivelRefId, docenteRefId);
    const kGlobal = claveAutorizacionNivel(colegioRefId, anioRef, 'global', docenteRefId);
    const setFuncs = new Set([
      ...(autorizacionesNivel[kNivel] || []),
      ...(autorizacionesNivel[kGlobal] || [])
    ]);
    return Array.from(setFuncs);
  };

  const asignarFuncionEnNivelADocente = () => {
    const nivelDestinoId = config.nivelId || nivelActivoId || 'global';
    if (!docenteAutorizarId || !funcionAutorizarClave) {
      alert('Selecciona un docente y una función para autorizar.');
      return;
    }
    const colId = colegioActual?.id || profesor?.colegio_id || 'default';
    const k = claveAutorizacionNivel(colId, anioEscolarActivo, nivelDestinoId, docenteAutorizarId);

    setAutorizacionesNivel((prev) => {
      const prevFuncs = Array.isArray(prev[k]) ? prev[k] : [];
      if (prevFuncs.includes(funcionAutorizarClave)) return prev;
      return {
        ...prev,
        [k]: [...prevFuncs, funcionAutorizarClave]
      };
    });

    alert('Función autorizada en el nivel completo para el docente seleccionado.');
  };

  const quitarFuncionEnNivelADocente = (docenteId, funcionClave) => {
    const nivelDestinoId = config.nivelId || nivelActivoId || 'global';
    const colId = colegioActual?.id || profesor?.colegio_id || 'default';
    const k = claveAutorizacionNivel(colId, anioEscolarActivo, nivelDestinoId, docenteId);

    setAutorizacionesNivel((prev) => {
      const prevFuncs = Array.isArray(prev[k]) ? prev[k] : [];
      const filtradas = prevFuncs.filter((f) => f !== funcionClave);
      const copia = { ...prev };
      if (filtradas.length === 0) delete copia[k];
      else copia[k] = filtradas;
      return copia;
    });
  };

  useEffect(() => {
    if (!profesor?.id) return;

    const estadoNav = {
      vistaActiva,
      nivelActivoId,
      cursoActivoId,
      evalId: config.id || '',
      subVistaEval,
      contextoAperturaEval,
      filtroCursoEnNivel
    };

    localStorage.setItem(`omr_nav_estado_${profesor.id}`, JSON.stringify(estadoNav));

    const hashActual = JSON.stringify({
      v: vistaActiva,
      n: nivelActivoId,
      c: cursoActivoId,
      e: config.id || '',
      s: subVistaEval
    });

    if (ignorarPushHistoryRef.current) {
      ignorarPushHistoryRef.current = false;
      ultimoHashHistoryRef.current = hashActual;
      return;
    }

    if (ultimoHashHistoryRef.current !== hashActual) {
      if (!ultimoHashHistoryRef.current) {
        window.history.replaceState(estadoNav, '');
      } else {
        window.history.pushState(estadoNav, '');
      }
      ultimoHashHistoryRef.current = hashActual;
    }
  }, [profesor?.id, vistaActiva, nivelActivoId, cursoActivoId, config.id, subVistaEval, contextoAperturaEval, filtroCursoEnNivel]);

  useEffect(() => {
    const manejarPopState = (event) => {
      const nav = event.state;
      if (!nav || !nav.vistaActiva) return;

      ignorarPushHistoryRef.current = true;

      if (nav.nivelActivoId !== undefined) setNivelActivoId(nav.nivelActivoId);
      if (nav.cursoActivoId !== undefined) setCursoActivoId(nav.cursoActivoId);
      if (nav.contextoAperturaEval) setContextoAperturaEval(nav.contextoAperturaEval);
      if (nav.filtroCursoEnNivel) setFiltroCursoEnNivel(nav.filtroCursoEnNivel);

      if (nav.vistaActiva === 'detalle-evaluacion' && nav.evalId) {
        const evEncontrada = evaluacionesVisibles.find((e) => String(e.id) === String(nav.evalId));
        if (evEncontrada) {
          abrirEvaluacion(evEncontrada, nav.cursoActivoId || '', nav.contextoAperturaEval || 'curso');
          if (nav.subVistaEval) setSubVistaEval(nav.subVistaEval);
          return;
        }
      }

      if (nav.subVistaEval) setSubVistaEval(nav.subVistaEval);
      setVistaActiva(nav.vistaActiva);
    };

    window.addEventListener('popstate', manejarPopState);
    return () => window.removeEventListener('popstate', manejarPopState);
  }, [evaluacionesVisibles, profesor, permisosActivos, cursosAsignadosAula, cursos]);

  useEffect(() => {
    if (!supabase) {
      setCargandoSesion(false);
      return;
    }

    supabase.auth.getSession().then(({ data: { session } }) => {
      setSesion(session);
      if (window.location.hash && window.location.hash.includes('type=recovery')) {
        setModoRecuperacionClave(true);
      }
      if (session?.user) {
        if (usuarioCargadoIdRef.current !== session.user.id) {
          usuarioCargadoIdRef.current = session.user.id;
          cargarPerfilUsuario(session.user);
        }
      } else {
        setCargandoSesion(false);
      }
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      setSesion(session);

      if (!session?.user) {
        usuarioCargadoIdRef.current = null;
        setCargandoSesion(false);
        return;
      }

      if (event === 'PASSWORD_RECOVERY') {
        setModoRecuperacionClave(true);
      }

      if (event === 'TOKEN_REFRESHED') return;
      if (usuarioCargadoIdRef.current === session.user.id) {
        setCargandoSesion(false);
        return;
      }

      usuarioCargadoIdRef.current = session.user.id;
      cargarPerfilUsuario(session.user);
    });

    return () => subscription.unsubscribe();
  }, []);

  const cargarPermisosDeRol = async (rolUsuario) => {
    let matrizActual = normalizarMatrizPermisos(MATRIZ_DEFECTO);
    if (supabase) {
      const { data } = await supabase
        .from('roles_permisos')
        .select('rol, permisos');
      if (Array.isArray(data) && data.length > 0) {
        const parcial = {};
        data.forEach((fila) => {
          if (fila?.rol && fila?.permisos) {
            parcial[fila.rol] = fila.permisos;
          }
        });
        matrizActual = normalizarMatrizPermisos(parcial);
      }
    }
    const finalPerms = obtenerPermisosRol(matrizActual, rolUsuario);
    setPermisosActivos(finalPerms);
    return finalPerms;
  };

  const cargarPerfilUsuario = async (user) => {
    actualizarBarra(true, 'Cargando perfil y datos...', 20, 'Verificando cuenta...');
    try {
      let { data: perfilDB } = await supabase
        .from('perfiles')
        .select('*')
        .or(`id.eq.${user.id},email.eq.${user.email}`)
        .maybeSingle();

      const esAdminPrincipal = user.email?.toLowerCase().trim() === 'juan.pabloesp97@gmail.com';
      const colegioIdUsuario = perfilDB?.colegio_id || user.user_metadata?.colegio_id || 'default';

      if (!perfilDB) {
        const nuevoPerfil = {
          id: user.id,
          email: user.email,
          nombre: esAdminPrincipal ? 'Juan Pablo Esparza' : (user.user_metadata?.nombre || user.email.split('@')[0]),
          asignatura: user.user_metadata?.asignatura || 'Matemática',
          rol: esAdminPrincipal ? 'megaadmin' : 'docente',
          colegio_id: colegioIdUsuario,
          activo: true
        };
        await supabase.from('perfiles').upsert([nuevoPerfil]);
        perfilDB = nuevoPerfil;
      }

      const colInfo = await cargarDatosColegioNube(colegioIdUsuario);
      const orgIdUsuario = perfilDB?.organizacion_id || user.user_metadata?.organizacion_id || colInfo?.organizacion_id || 'org-default';
      const { data: orgsData } = await supabase
        .from('organizaciones')
        .select('*')
        .order('created_at', { ascending: true });

      const listaOrgs = Array.isArray(orgsData) ? orgsData : [];
      const orgObj = listaOrgs.find((o) => o.id === orgIdUsuario) || {
        id: orgIdUsuario,
        nombre: orgIdUsuario === 'org-default' ? 'Organización Principal' : orgIdUsuario,
        activa: true
      };
      setOrganizacionActual(orgObj);

      const { data: colsOrgData } = await supabase
        .from('colegios')
        .select('*')
        .order('created_at', { ascending: true });

      const colsDeLaOrg = (Array.isArray(colsOrgData) ? colsOrgData : []).filter(
        (c) => (c.organizacion_id || 'org-default') === orgIdUsuario
      );
      setColegiosOrganizacion(colsDeLaOrg);
      await cargarDocentesColegioNube(colegioIdUsuario);

      if (colInfo && colInfo.activo === false && !esAdminPrincipal) {
        alert('La suscripción de tu establecimiento se encuentra temporalmente suspendida. Contacta a administración.');
        usuarioCargadoIdRef.current = null;
        await supabase.auth.signOut();
        setCargandoSesion(false);
        return;
      }

      const rolDB = String(perfilDB?.rol || '').toLowerCase().trim();
      const rolFinal = rolDB || (esAdminPrincipal ? 'megaadmin' : 'docente');
      const asignaturasUsuario = parsearListaAsignaturas(perfilDB?.asignatura || 'Matemática');

      const perfilFinal = {
        id: user.id,
        email: user.email,
        nombre: perfilDB?.nombre || (esAdminPrincipal ? 'Juan Pablo Esparza' : user.email.split('@')[0]),
        asignatura: perfilDB?.asignatura || 'Matemática',
        establecimiento: colInfo?.nombre || 'Colegio / Liceo',
        colegio_id: colegioIdUsuario,
        rol: rolFinal,
        activo: perfilDB?.activo !== false
      };

      if (!perfilFinal.activo) {
        alert('Tu cuenta ha sido suspendida por el administrador del establecimiento.');
        usuarioCargadoIdRef.current = null;
        await supabase.auth.signOut();
        setCargandoSesion(false);
        return;
      }

      setProfesor(perfilFinal);
      setProfesor((prev) => ({ ...prev, organizacion_id: orgIdUsuario }));
      const permsUsuario = await cargarPermisosDeRol(rolFinal);
      const { vigente } = await cargarAniosEscolaresNube(colegioIdUsuario);
      setAnioEscolarActivo(vigente);

      actualizarBarra(true, 'Cargando estructura escolar...', 55, `${perfilFinal.establecimiento} • ${vigente}...`);

      setConfig((prev) => ({
        ...prev,
        docenteId: perfilFinal.id,
        docenteNombre: perfilFinal.nombre,
        creadorRol: rolFinal,
        asignatura: asignaturasUsuario[0] || 'Matemática'
      }));
      setCargandoSesion(false);

      const { nivelesVisibles, cursosVisibles, idsAula } = await cargarEstructuraEscolar(
        perfilFinal,
        permsUsuario,
        vigente,
        colegioIdUsuario
      );
      const rolCheck = String(rolFinal || '').toLowerCase().trim();
      if ((rolCheck === 'superadmin' || rolCheck === 'megaadmin') && colsDeLaOrg.length > 0) {
        await cargarEstructuraOrganizacion(colsDeLaOrg, vigente);
      }

      actualizarBarra(true, 'Cargando evaluaciones...', 85, 'Sincronizando panel...');
      const { visibles } = await cargarEvaluacionesNube(
        perfilFinal,
        permsUsuario,
        idsAula,
        cursosVisibles,
        vigente,
        colegioIdUsuario
      );

      let restaurado = false;
      try {
        const guardadoRaw = localStorage.getItem(`omr_nav_estado_${user.id}`);
        if (guardadoRaw) {
          const nav = JSON.parse(guardadoRaw);
          if (nav.nivelActivoId && nivelesVisibles.some((n) => n.id === nav.nivelActivoId)) {
            setNivelActivoId(nav.nivelActivoId);
          } else if (nivelesVisibles.length > 0) {
            setNivelActivoId(nivelesVisibles[0].id);
          }

          if (nav.cursoActivoId && cursosVisibles.some((c) => c.id === nav.cursoActivoId)) {
            setCursoActivoId(nav.cursoActivoId);
          }

          if (nav.vistaActiva === 'detalle-evaluacion' && nav.evalId) {
            const evEncontrada = (visibles || []).find((e) => String(e.id) === String(nav.evalId));
            if (evEncontrada) {
              abrirEvaluacion(
                evEncontrada,
                nav.cursoActivoId || '',
                nav.contextoAperturaEval || 'curso',
                perfilFinal,
                permsUsuario,
                idsAula,
                cursosVisibles
              );
              if (nav.subVistaEval) setSubVistaEval(nav.subVistaEval);
              if (nav.filtroCursoEnNivel) setFiltroCursoEnNivel(nav.filtroCursoEnNivel);
              restaurado = true;
            }
          } else if (nav.vistaActiva && nav.vistaActiva !== 'crear-evaluacion') {
            setVistaActiva(nav.vistaActiva);
            restaurado = true;
          }
        }
      } catch (err) {
        console.warn('No se pudo restaurar navegación:', err);
      }

      if (!restaurado) {
        if (nivelesVisibles && nivelesVisibles.length > 0) {
          setNivelActivoId(nivelesVisibles[0].id);
        }
        setVistaActiva('inicio');
      }

      actualizarBarra(true, 'Carga completada', 100, 'Panel listo.');
      setTimeout(() => actualizarBarra(false), 600);
    } catch {
      actualizarBarra(false);
    }
  };

  useEffect(() => {
    if (!sesion?.user || vistaActiva !== 'detalle-evaluacion') return;
    setEscaneosSeleccionados([]);

    const cargarDetalle = async () => {
      actualizarBarra(true, 'Cargando avance y resultados...', 30, 'Consultando registros del curso...');
      try {
        if (config.id) {
          await cargarResultadosNube(config.id);
        } else {
          setResultadosCurso([]);
          setEximidosRuts([]);
        }

        actualizarBarra(true, 'Cargando nómina de estudiantes...', 70, 'Calculando porcentaje de completación...');
        if (contextoAperturaEval === 'curso' && cursoActivoId) {
          await cargarEstudiantesParaEval(cursoActivoId, null);
        } else if (config.cursoId) {
          await cargarEstudiantesParaEval(config.cursoId, null);
        } else if (config.nivelId) {
          await cargarEstudiantesParaEval(null, config.nivelId);
        } else {
          setEstudiantesCursoEval([]);
          setSeleccionadosImprimir([]);
        }
        actualizarBarra(true, 'Carga completada', 100, 'Datos actualizados.');
        setTimeout(() => actualizarBarra(false), 500);
      } catch {
        actualizarBarra(false);
      }
    };

    cargarDetalle();
  }, [config.id, config.cursoId, config.nivelId, vistaActiva, contextoAperturaEval, cursoActivoId, cursos]);

  const cerrarSesion = async () => {
    if (profesor?.id) {
      localStorage.removeItem(`omr_nav_estado_${profesor.id}`);
    }
    usuarioCargadoIdRef.current = null;
    if (supabase) await supabase.auth.signOut();
    setSesion(null);
  };

  const manejarActualizarContrasena = async (e) => {
    e.preventDefault();
    if (!nuevaClave || nuevaClave.length < 6) {
      alert('La nueva contraseña debe tener al menos 6 caracteres.');
      return;
    }
    if (nuevaClave !== confirmarClave) {
      alert('Las contraseñas no coinciden.');
      return;
    }
    setGuardandoClave(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: nuevaClave });
      if (error) {
        alert('Error al actualizar la contraseña: ' + error.message);
        return;
      }
      setNuevaClave('');
      setConfirmarClave('');
      setModoRecuperacionClave(false);
      if (window.location.hash) {
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
      }
      alert('Contraseña actualizada correctamente.');
    } finally {
      setGuardandoClave(false);
    }
  };

  const obtenerNombreNivelActivo = () => {
    if (config.cursoId) {
      const c = cursos.find((cur) => cur.id === config.cursoId);
      if (c) {
        const n = niveles.find((niv) => niv.id === c.nivel_id);
        if (n) return n.nombre;
      }
    }
    if (config.nivelId) {
      const n = niveles.find((niv) => niv.id === config.nivelId);
      if (n) return n.nombre;
    }
    return '';
  };

  const manejarCambioDestinoEvaluacion = (valorSelect) => {
    if (!valorSelect) {
      setAplicarTodosColegiosOrg(false);
      setNivelNombreOrgDestino('');
      setConfig((prev) => ({ ...prev, cursoId: '', nivelId: '' }));
      return;
    }

    if (valorSelect.startsWith('orgnivel:')) {
      const nomNivelOrg = valorSelect.replace('orgnivel:', '');
      const nivCoincidente = niveles.find(
        (n) => String(n?.nombre || '').trim().toLowerCase() === nomNivelOrg.trim().toLowerCase()
      );
      const asigsNivel = obtenerAsignaturasPorNivel(nomNivelOrg);
      const asigsDocente = parsearListaAsignaturas(profesor.asignatura);
      const coincidencias = asigsNivel.filter((a) => asigsDocente.includes(a));

      setAplicarTodosColegiosOrg(true);
      setNivelNombreOrgDestino(nomNivelOrg);
      setConfig((prev) => {
        const asigActualValida = asigsNivel.includes(prev.asignatura);
        const asigSugerida = asigActualValida
          ? prev.asignatura
          : coincidencias[0] || asigsDocente[0] || asigsNivel[0] || 'Matemática';
        return {
          ...prev,
          cursoId: '',
          nivelId: nivCoincidente ? nivCoincidente.id : '',
          asignatura: asigSugerida
        };
      });
      return;
    }

    setAplicarTodosColegiosOrg(false);
    setNivelNombreOrgDestino('');
    let nuevoNivelId = '';
    let nuevoCursoId = '';
    if (valorSelect.startsWith('nivel:')) {
      nuevoNivelId = valorSelect.replace('nivel:', '');
    } else {
      nuevoCursoId = valorSelect;
      const cObj = cursos.find((c) => c.id === valorSelect);
      nuevoNivelId = cObj ? cObj.nivel_id : '';
    }

    const nivObj = niveles.find((n) => n.id === nuevoNivelId);
    const asigsNivel = obtenerAsignaturasPorNivel(nivObj?.nombre || '');
    const asigsDocente = parsearListaAsignaturas(profesor.asignatura);
    const coincidencias = asigsNivel.filter((a) => asigsDocente.includes(a));

    setConfig((prev) => {
      const asigActualValida = asigsNivel.includes(prev.asignatura);
      const asigSugerida = asigActualValida
        ? prev.asignatura
        : coincidencias[0] || asigsDocente[0] || asigsNivel[0] || 'Matemática';
      return {
        ...prev,
        cursoId: nuevoCursoId,
        nivelId: nuevoNivelId,
        asignatura: asigSugerida
      };
    });
  };

  const valorSelectDestino = aplicarTodosColegiosOrg && nivelNombreOrgDestino
    ? `orgnivel:${nivelNombreOrgDestino}`
    : config.cursoId
      ? config.cursoId
      : config.nivelId
        ? `nivel:${config.nivelId}`
        : '';

  const toggleEximirEstudiante = async (rut) => {
    const rutNorm = rut.trim().toLowerCase();
    const existe = eximidosRuts.includes(rutNorm);
    const actualizada = existe
      ? eximidosRuts.filter((r) => r !== rutNorm)
      : [...(Array.isArray(eximidosRuts) ? eximidosRuts : []), rutNorm];
    setEximidosRuts(actualizada);

    if (config.id && supabase) {
      await supabase
        .from('evaluaciones')
        .update({ eximidos: actualizada })
        .eq('id', config.id);
    }
  };
  const cargarEstructuraOrganizacion = async (listaColsOrg = [], anioFiltro = anioEscolarActivo) => {
    if (!supabase || !Array.isArray(listaColsOrg) || listaColsOrg.length === 0) return;
    const idsCols = listaColsOrg.map((c) => c.id).filter(Boolean);
    if (idsCols.length === 0) return;

    const [{ data: nivOrg }, { data: curOrg }] = await Promise.all([
      supabase
        .from('niveles')
        .select('*')
        .in('colegio_id', idsCols)
        .order('orden', { ascending: true })
        .order('nombre'),
      supabase
        .from('cursos')
        .select('*')
        .in('colegio_id', idsCols)
        .eq('anio_escolar', anioFiltro)
        .order('nombre')
    ]);

    if (Array.isArray(nivOrg)) setNivelesOrganizacion(nivOrg);
    if (Array.isArray(curOrg)) setCursosOrganizacion(curOrg);
  };

  const cargarEstructuraEscolar = async (
    perfilUsuario = profesor,
    permsUsuario = permisosActivos,
    anioFiltro = anioEscolarActivo,
    colegioId = profesor.colegio_id || 'default'
  ) => {
    if (!supabase) return { nivelesVisibles: [], cursosVisibles: [], idsAula: new Set() };
    const [{ data: niv }, { data: cur }, { data: asig }] = await Promise.all([
      supabase.from('niveles').select('*').eq('colegio_id', colegioId).order('orden', { ascending: true }).order('nombre'),
      supabase.from('cursos').select('*').eq('colegio_id', colegioId).eq('anio_escolar', anioFiltro).order('nombre'),
      perfilUsuario?.id
        ? supabase.from('docente_cursos').select('curso_id').eq('docente_id', perfilUsuario.id)
        : Promise.resolve({ data: [] })
    ]);

    const idsAula = new Set((asig || []).map((a) => a.curso_id));
    setCursosAsignadosAula(idsAula);

    let cursosVisibles = cur || [];
    let nivelesVisibles = niv || [];

    const veTodo = obtenerRangoRol(perfilUsuario?.rol) >= 3 || Boolean(permsUsuario?.ver_todos_cursos);

    if (!veTodo && perfilUsuario?.id) {
      cursosVisibles = cursosVisibles.filter((c) => idsAula.has(c.id));
      const nivelesConCurso = new Set(cursosVisibles.map((c) => c.nivel_id));
      nivelesVisibles = nivelesVisibles.filter((n) => nivelesConCurso.has(n.id));
    }

    setNiveles(nivelesVisibles);
    setCursos(cursosVisibles);
    return { nivelesVisibles, cursosVisibles, idsAula };
  };

  const cargarEvaluacionesNube = async (
    perfilUsuario = profesor,
    permsUsuario = permisosActivos,
    idsCursosProfe = cursosAsignadosAula,
    listaCursos = cursos,
    anioFiltro = anioEscolarActivo,
    colegioId = profesor.colegio_id || 'default'
  ) => {
    if (!supabase || !perfilUsuario?.id) return { visibles: [], compartidas: [] };

    const [{ data: todasEvals }, { data: compartidas }] = await Promise.all([
      supabase
        .from('evaluaciones')
        .select('*')
        .eq('colegio_id', colegioId)
        .eq('anio_escolar', anioFiltro)
        .order('created_at', { ascending: false }),
      supabase
        .from('evaluaciones')
        .select('*')
        .eq('colegio_id', colegioId)
        .eq('compartida', true)
        .neq('docente_id', perfilUsuario.id)
        .order('created_at', { ascending: false })
    ]);

    const filtradas = (todasEvals || []).filter((ev) => {
      if (esEvaluacionDeSuAula(ev, perfilUsuario, idsCursosProfe, listaCursos)) return true;
      if (obtenerRangoRol(perfilUsuario.rol) >= 3 || permsUsuario?.ver_evals_colegio) return true;
      if (permsUsuario?.ver_evals_depto) {
        return coincideAsignaturaUsuario(perfilUsuario.asignatura, ev.asignatura);
      }
      return false;
    });

    setEvaluacionesVisibles(filtradas);
    setEvaluacionesCompartidas(compartidas || []);
    return { visibles: filtradas, compartidas: compartidas || [] };
  };

  const cargarEstudiantesParaEval = async (cursoId, nivelId) => {
    if (!supabase) return;

    if (cursoId) {
      const cObj = cursos.find((c) => c.id === cursoId);
      const { data, error } = await supabase
        .from('estudiantes')
        .select('*')
        .eq('curso_id', cursoId)
        .order('nombre');

      if (!error && data) {
        const conCurso = data.map((e) => ({
          ...e,
          curso_nombre: cObj ? cObj.nombre : ''
        }));
        setEstudiantesCursoEval(conCurso);
        setSeleccionadosImprimir((prev) => {
          const nuevosRuts = conCurso.map((e) => e.rut);
          return Array.from(new Set([...prev, ...nuevosRuts]));
        });
      }
    } else if (nivelId) {
      const cursosDelNivel = cursos.filter((c) => c.nivel_id === nivelId);
      const idsCursos = cursosDelNivel.map((c) => c.id);
      if (idsCursos.length === 0) {
        setEstudiantesCursoEval([]);
        setSeleccionadosImprimir([]);
        return;
      }

      const { data, error } = await supabase
        .from('estudiantes')
        .select('*')
        .in('curso_id', idsCursos)
        .order('nombre');

      if (!error && data) {
        const conCurso = data.map((e) => {
          const cObj = cursosDelNivel.find((c) => c.id === e.curso_id);
          return {
            ...e,
            curso_nombre: cObj ? cObj.nombre : ''
          };
        });
        setEstudiantesCursoEval(conCurso);
        setSeleccionadosImprimir((prev) => {
          const nuevosRuts = conCurso.map((e) => e.rut);
          return Array.from(new Set([...prev, ...nuevosRuts]));
        });
      }
    }
  };

  const cargarResultadosNube = async (evaluacionId) => {
    if (!supabase || !evaluacionId) return [];
    const { data, error } = await supabase
      .from('resultados')
      .select('id, rut_estudiante, nombre_estudiante, curso, puntaje_obtenido, puntaje_total, porcentaje, nota, respuestas_alumno')
      .eq('evaluacion_id', evaluacionId)
      .order('created_at', { ascending: false });

    if (!error && data) {
      const formateados = data.map((r) => ({
        id: r.id,
        rut: r.rut_estudiante || 'Sin RUT',
        nombre: r.nombre_estudiante || 'Estudiante',
        curso: r.curso || '',
        puntaje: Number(r.puntaje_obtenido ?? 0),
        total: Number(r.puntaje_total ?? 0),
        porcentaje: Number(r.porcentaje ?? 0),
        nota: Number(r.nota ?? 1.0),
        respuestas: r.respuestas_alumno || {},
        imagenProcesada: null
      }));
      setResultadosCurso(formateados);
      return formateados;
    }
    return [];
  };

  const abrirEvaluacion = (
    ev,
    cursoFiltradoId = '',
    contexto = 'curso',
    perfilUsuario = profesor,
    permsUsuario = permisosActivos,
    idsCursosProfe = cursosAsignadosAula,
    listaCursos = cursos
  ) => {
    const creadorDoc = docentesColegio.find((d) => d.id === ev.docente_id);
    const rolCreadorEv = ev.creador_rol || creadorDoc?.rol || 'docente';

    setConfig({
      id: ev.id,
      docenteId: ev.docente_id || null,
      docenteNombre: ev.docente_nombre || creadorDoc?.nombre || '',
      creadorRol: rolCreadorEv,
      compartida: Boolean(ev.compartida),
      cursoId: ev.curso_id || '',
      nivelId: ev.nivel_id || '',
      tituloPrueba: ev.titulo,
      asignatura: ev.asignatura || 'Matemática',
      numPreguntas: ev.num_preguntas || 30,
      alternativas: ev.alternativas || 'ABCD',
      notaMin: ev.nota_min ?? 1.0,
      notaMax: ev.nota_max ?? 7.0,
      notaAprob: ev.nota_aprob ?? 4.0,
      exigencia: ev.exigencia ?? 60,
      pauta: ev.pauta || {},
      pdfPruebaUrl: ev.pdf_prueba_url || '',
      pdfPruebaNombre: ev.pdf_prueba_nombre || ''
    });

    setContextoAperturaEval(contexto);
    setFiltroCursoEnNivel('TODOS');
    setEscaneosSeleccionados([]);
    setHojasDevolucionAbierto(false);
    if (cursoFiltradoId) {
      setCursoActivoId(cursoFiltradoId);
    } else if (contexto === 'nivel') {
      setCursoActivoId('');
    }
    setEximidosRuts(Array.isArray(ev.eximidos) ? ev.eximidos : []);

    const esCreadorEv = Boolean(perfilUsuario?.id && ev.docente_id === perfilUsuario.id);
    const tieneCursoEnVista =
      (cursoFiltradoId && idsCursosProfe.has(cursoFiltradoId)) ||
      (ev.curso_id && idsCursosProfe.has(ev.curso_id)) ||
      (ev.nivel_id && listaCursos.some((c) => c.nivel_id === ev.nivel_id && idsCursosProfe.has(c.id)));

    const deSuAula = esEvaluacionDeSuAula(ev, perfilUsuario, idsCursosProfe, listaCursos) || tieneCursoEnVista;
    const mismaAsig = coincideAsignaturaUsuario(perfilUsuario?.asignatura, ev?.asignatura);
    const bloqueadoPorSuperior = !esCreadorEv && obtenerRangoRol(rolCreadorEv) > obtenerRangoRol(perfilUsuario?.rol);

    const puedeEditar =
      !bloqueadoPorSuperior &&
      (obtenerRangoRol(perfilUsuario?.rol) >= 4 ||
        esCreadorEv ||
        (deSuAula && Boolean(permsUsuario?.editar_evals_propias)) ||
        (!deSuAula && mismaAsig && Boolean(permsUsuario?.editar_evals_depto)) ||
        (!deSuAula && Boolean(permsUsuario?.editar_evals_colegio)));

    const puedeEscanear =
      obtenerRangoRol(perfilUsuario?.rol) >= 4 ||
      (deSuAula && Boolean(permsUsuario?.escanear_hojas_propias)) ||
      (!deSuAula && mismaAsig && Boolean(permsUsuario?.escanear_hojas_depto)) ||
      (!deSuAula && Boolean(permsUsuario?.escanear_hojas_colegio));

    setSubVistaEval(puedeEditar || puedeEscanear ? 'avance' : 'analisis');
    setVistaActiva('detalle-evaluacion');
  };

  const iniciarNuevaEvaluacion = (cursoPreseleccionado = '', nivelPreseleccionado = '') => {
    const cObj = cursos.find((c) => c.id === cursoPreseleccionado);
    const nivelDestId = cObj ? cObj.nivel_id : (nivelPreseleccionado || '');
    const nivObj = niveles.find((n) => n.id === nivelDestId);
    const asigsNivel = obtenerAsignaturasPorNivel(nivObj?.nombre || '');
    const asigsDocente = parsearListaAsignaturas(profesor.asignatura);
    const coincidencias = asigsNivel.filter((a) => asigsDocente.includes(a));
    const asigInicial = coincidencias[0] || asigsDocente[0] || asigsNivel[0] || 'Matemática';

    setConfig({
      id: null,
      docenteId: profesor.id,
      docenteNombre: profesor.nombre,
      creadorRol: profesor.rol || 'docente',
      compartida: false,
      cursoId: cursoPreseleccionado || '',
      nivelId: nivelDestId,
      tituloPrueba: '',
      asignatura: asigInicial,
      numPreguntas: 0,
      alternativas: 'ABCD',
      notaMin: 1.0,
      notaMax: 7.0,
      notaAprob: 4.0,
      exigencia: 60,
      pauta: {},
      pdfPruebaUrl: '',
      pdfPruebaNombre: ''
    });
    setVistaActiva('crear-evaluacion');
  };

  const duplicarEvaluacionAlAnioActivo = () => {
    setConfig((prev) => ({
      ...prev,
      id: null,
      docenteId: profesor.id,
      docenteNombre: profesor.nombre,
      creadorRol: profesor.rol || 'docente',
      compartida: false,
      cursoId: '',
      tituloPrueba: `${prev.tituloPrueba} (${anioEscolarActivo})`
    }));
    setVistaActiva('crear-evaluacion');
    alert(`Plantilla cargada para el Año Escolar ${anioEscolarActivo}. Elige el curso o nivel destino y presiona Guardar.`);
  };

  const esSuperAdminOrgOMega = obtenerRangoRol(profesor?.rol) >= 6;
  const nombresNivelesOrganizacion = Array.from(
    new Set(
      (niveles || [])
        .map((n) => String(n?.nombre || '').trim())
        .filter(Boolean)
    )
  );

  const guardarEvaluacionNube = async (recalcularNotasExistentes = false) => {
    if (!supabase) return;
    if (!config.tituloPrueba.trim()) {
      alert('Escribe un título para la evaluación.');
      return;
    }
    if (Number(config.numPreguntas) < 1) {
      alert('Agrega al menos 1 pregunta a la evaluación antes de guardar.');
      return;
    }

    const colId = profesor.colegio_id || 'default';
    const cursoObj = cursos.find((c) => c.id === config.cursoId);
    const nivelFinalId = cursoObj ? cursoObj.nivel_id : (config.nivelId || null);

    if (!config.id && aplicarTodosColegiosOrg && esSuperAdminOrgOMega && colegiosOrganizacion.length > 0 && nivelNombreOrgDestino) {
      try {
        const idsColsOrg = colegiosOrganizacion.map((c) => c.id).filter(Boolean);
        const { data: nivelesTodosCols } = await supabase
          .from('niveles')
          .select('id, nombre, colegio_id')
          .in('colegio_id', idsColsOrg);

        const mapaNivelPorColegio = new Map();
        (nivelesTodosCols || []).forEach((nv) => {
          if (String(nv?.nombre || '').trim().toLowerCase() === nivelNombreOrgDestino.trim().toLowerCase()) {
            mapaNivelPorColegio.set(nv.colegio_id, nv.id);
          }
        });

        const filasOrg = colegiosOrganizacion.map((colItem) => ({
          titulo: config.tituloPrueba.trim(),
          asignatura: config.asignatura,
          curso_id: null,
          nivel_id: mapaNivelPorColegio.get(colItem.id) || null,
          colegio_id: colItem.id,
          anio_escolar: anioEscolarActivo,
          num_preguntas: Number(config.numPreguntas),
          alternativas: config.alternativas,
          nota_min: Number(config.notaMin),
          nota_max: Number(config.notaMax),
          nota_aprob: Number(config.notaAprob),
          exigencia: Number(config.exigencia),
          pauta: config.pauta,
          eximidos: eximidosRuts,
          compartida: Boolean(config.compartida),
          pdf_prueba_url: config.pdfPruebaUrl || null,
          pdf_prueba_nombre: config.pdfPruebaNombre || null,
          docente_id: profesor.id,
          docente_nombre: profesor.nombre
        }));

        const { error: errOrg } = await supabase.from('evaluaciones').insert(filasOrg);
        if (errOrg) {
          actualizarBarra(false);
          alert('Error al crear evaluación en los colegios de la organización: ' + errOrg.message);
          return;
        }

        setAplicarTodosColegiosOrg(false);
        setNivelNombreOrgDestino('');
        await cargarEvaluacionesNube(profesor, permisosActivos);
        actualizarBarra(true, 'Evaluaciones creadas', 100, `Creada en ${filasOrg.length} colegio(s).`);
        setTimeout(() => actualizarBarra(false), 800);
        alert(`Evaluación "${config.tituloPrueba.trim()}" creada para ${nivelNombreOrgDestino} en ${filasOrg.length} colegio(s) de la organización.`);
        setVistaActiva('inicio');
        return;
      } catch (errCatchOrg) {
        actualizarBarra(false);
        alert('Error al crear evaluación en la organización: ' + (errCatchOrg?.message || 'Error inesperado'));
        return;
      }
    }

    const payload = {
      titulo: config.tituloPrueba.trim(),
      asignatura: config.asignatura,
      curso_id: config.cursoId || null,
      nivel_id: nivelFinalId,
      colegio_id: colId,
      anio_escolar: anioEscolarActivo,
      num_preguntas: Number(config.numPreguntas),
      alternativas: config.alternativas,
      nota_min: Number(config.notaMin),
      nota_max: Number(config.notaMax),
      nota_aprob: Number(config.notaAprob),
      exigencia: Number(config.exigencia),
      pauta: config.pauta,
      eximidos: eximidosRuts,
      compartida: Boolean(config.compartida),
      pdf_prueba_url: config.pdfPruebaUrl || null,
      pdf_prueba_nombre: config.pdfPruebaNombre || null
    };

    if (config.id) {
      if (recalcularNotasExistentes) setRecalculando(true);
      try {
        const { error } = await supabase
          .from('evaluaciones')
          .update(payload)
          .eq('id', config.id);

        if (error) {
          actualizarBarra(false);
          alert('Error al guardar cambios: ' + error.message);
          return;
        }

        if (recalcularNotasExistentes && resultadosCurso.length > 0) {
          for (let i = 0; i < resultadosCurso.length; i++) {
            const res = resultadosCurso[i];
            const evalNueva = evaluarRespuestasConPauta(res.respuestas || {}, config);
            actualizarBarra(
              true,
              'Recalculando notas...',
              35 + Math.round(((i + 1) / resultadosCurso.length) * 60),
              `Actualizando ${res.nombre} (${i + 1}/${resultadosCurso.length})`
            );
            await supabase
              .from('resultados')
              .update({
                puntaje_obtenido: evalNueva.puntosObtenidos,
                puntaje_total: evalNueva.puntosTotales,
                porcentaje: evalNueva.porcentaje,
                nota: evalNueva.nota
              })
              .eq('id', res.id);
          }
          await cargarResultadosNube(config.id);
          await cargarEvaluacionesNube(profesor, permisosActivos);
          actualizarBarra(true, 'Recálculo completado', 100, 'Notas actualizadas.');
          setTimeout(() => actualizarBarra(false), 700);
          alert(`Pauta guardada y ${resultadosCurso.length} nota(s) recalculadas automáticamente.`);
        } else {
          await cargarEvaluacionesNube(profesor, permisosActivos);
          actualizarBarra(true, 'Cambios guardados', 100, 'Evaluación actualizada en la nube.');
          setTimeout(() => actualizarBarra(false), 700);
          alert('Cambios guardados en la nube.');
        }
      } finally {
        setRecalculando(false);
      }
    } else {
      try {
        const { data, error } = await supabase
          .from('evaluaciones')
          .insert([
            {
              ...payload,
              docente_id: profesor.id,
              docente_nombre: profesor.nombre
            }
          ])
          .select()
          .single();

        if (error) {
          actualizarBarra(false);
          alert('Error al crear evaluación: ' + error.message);
        } else if (data) {
          await cargarEvaluacionesNube(profesor, permisosActivos);
          actualizarBarra(true, 'Evaluación creada', 100, 'Lista para usar.');
          setTimeout(() => actualizarBarra(false), 700);
          alert('Evaluación creada correctamente.');
          if (data.curso_id) {
            abrirEvaluacion(data, data.curso_id, 'curso');
          } else {
            abrirEvaluacion(data, '', 'nivel');
          }
        }
      } catch {
        actualizarBarra(false);
      }
    }
  };

  const toggleCompartirEvaluacion = async () => {
    if (!supabase || !config.id) return;
    const nuevoEstado = !config.compartida;
    const { error } = await supabase
      .from('evaluaciones')
      .update({ compartida: nuevoEstado })
      .eq('id', config.id);

    if (!error) {
      setConfig((prev) => ({ ...prev, compartida: nuevoEstado }));
      cargarEvaluacionesNube(profesor, permisosActivos);
    }
  };

  const importarPautaCompartida = (evCompartida) => {
    const asigsDocente = parsearListaAsignaturas(profesor.asignatura);
    setConfig({
      id: null,
      docenteId: profesor.id,
      docenteNombre: profesor.nombre,
      creadorRol: profesor.rol || 'docente',
      compartida: false,
      cursoId: '',
      nivelId: evCompartida.nivel_id || '',
      tituloPrueba: `${evCompartida.titulo} (Copia)`,
      asignatura: evCompartida.asignatura || asigsDocente[0] || 'Matemática',
      numPreguntas: evCompartida.num_preguntas || 30,
      alternativas: evCompartida.alternativas || 'ABCD',
      notaMin: evCompartida.nota_min ?? 1.0,
      notaMax: evCompartida.nota_max ?? 7.0,
      notaAprob: evCompartida.nota_aprob ?? 4.0,
      exigencia: evCompartida.exigencia ?? 60,
      pauta: evCompartida.pauta || {},
      pdfPruebaUrl: evCompartida.pdf_prueba_url || '',
      pdfPruebaNombre: evCompartida.pdf_prueba_nombre || ''
    });
    alert(`Pauta "${evCompartida.titulo}" cargada. Elige tu curso o nivel y presiona Guardar Evaluación.`);
  };

  const eliminarEvaluacion = async () => {
    if (!supabase || !config.id) return;
    if (!confirm(`¿Eliminar definitivamente "${config.tituloPrueba}" y todos sus resultados escaneados?`)) {
      return;
    }

    const { error } = await supabase
      .from('evaluaciones')
      .delete()
      .eq('id', config.id);

    if (error) {
      alert('Error al eliminar: ' + error.message);
      return;
    }

    await cargarEvaluacionesNube(profesor, permisosActivos);
    if (cursoActivoId) setVistaActiva('panel-curso');
    else if (nivelActivoId) setVistaActiva('panel-nivel');
    else setVistaActiva('inicio');
  };

  const eliminarResultadoEscaneo = async (resultadoObj) => {
    if (!confirm(`¿Eliminar el escaneo de "${resultadoObj.nombre}" (${resultadoObj.rut})?`)) return;
    if (supabase && resultadoObj.id) {
      const { error } = await supabase.from('resultados').delete().eq('id', resultadoObj.id);
      if (!error) {
        setEscaneosSeleccionados((prev) => prev.filter((id) => id !== resultadoObj.id));
        await cargarResultadosNube(config.id);
      }
    }
  };

  const toggleSeleccionEscaneo = (id) => {
    setEscaneosSeleccionados((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleSeleccionarTodosEscaneos = (listaVisible) => {
    const idsVisibles = listaVisible.map((r) => r.id).filter(Boolean);
    const todosMarcados = idsVisibles.length > 0 && idsVisibles.every((id) => escaneosSeleccionados.includes(id));
    if (todosMarcados) {
      setEscaneosSeleccionados((prev) => prev.filter((id) => !idsVisibles.includes(id)));
    } else {
      setEscaneosSeleccionados((prev) => Array.from(new Set([...prev, ...idsVisibles])));
    }
  };

  const eliminarEscaneosSeleccionados = async () => {
    if (escaneosSeleccionados.length === 0) return;
    if (!confirm(`¿Eliminar los ${escaneosSeleccionados.length} escaneo(s) seleccionados? Esta acción no se puede deshacer.`)) return;

    if (supabase) {
      const { error } = await supabase
        .from('resultados')
        .delete()
        .in('id', escaneosSeleccionados);

      if (error) {
        alert('Error al eliminar escaneos seleccionados: ' + error.message);
        return;
      }
    }

    setEscaneosSeleccionados([]);
    await cargarResultadosNube(config.id);
  };

  const eliminarTodosLosEscaneos = async (listaVisible) => {
    if (!listaVisible || listaVisible.length === 0) return;
    if (!confirm(`¿Eliminar TODOS (${listaVisible.length}) los escaneos cargados en esta vista? Esta acción no se puede deshacer.`)) return;

    const idsABorrar = listaVisible.map((r) => r.id).filter(Boolean);
    if (supabase && idsABorrar.length > 0) {
      const { error } = await supabase
        .from('resultados')
        .delete()
        .in('id', idsABorrar);

      if (error) {
        alert('Error al eliminar todos los escaneos: ' + error.message);
        return;
      }
    }

    setEscaneosSeleccionados([]);
    await cargarResultadosNube(config.id);
  };

  const agregarEstudianteAEvaluacion = async (e) => {
    e.preventDefault();
    if (!rutExtra.trim() || !nombreExtra.trim()) return;
    const nuevo = { id: 'local-' + Date.now(), rut: rutExtra.trim(), nombre: nombreExtra.trim() };
    const cursoDestinoId = (contextoAperturaEval === 'curso' && cursoActivoId)
      ? cursoActivoId
      : (config.cursoId || (config.nivelId ? cursos.find((c) => c.nivel_id === config.nivelId)?.id : null));

    if (cursoDestinoId && supabase) {
      const { error } = await supabase
        .from('estudiantes')
        .upsert([{ curso_id: cursoDestinoId, rut: nuevo.rut, nombre: nuevo.nombre }], { onConflict: 'curso_id,rut' });
      if (error) {
        alert('Error al agregar estudiante: ' + error.message);
        return;
      }
      if (contextoAperturaEval === 'curso' && cursoActivoId) {
        await cargarEstudiantesParaEval(cursoActivoId, null);
      } else {
        await cargarEstudiantesParaEval(config.cursoId, config.nivelId);
      }
    }
    setRutExtra('');
    setNombreExtra('');
  };

  const quitarEstudianteDeEvaluacion = (rut) => {
    setEstudiantesCursoEval((prev) => prev.filter((e) => e.rut !== rut));
    setSeleccionadosImprimir((prev) => prev.filter((r) => r !== rut));
  };

  const obtenerSeccionesPauta = (cfg = config) => {
    const total = Number(cfg.numPreguntas || 0);
    const pautaMap = cfg.pauta || {};
    const alternativas = [];
    const completacion = [];
    const desarrollo = [];

    for (let p = 1; p <= total; p++) {
      const it = pautaMap[p] || { tipo: 'alternativa' };
      const tipo = typeof it === 'object' && it !== null && it.tipo ? it.tipo : 'alternativa';
      if (tipo === 'completacion') completacion.push({ p, item: it });
      else if (tipo === 'desarrollo') desarrollo.push({ p, item: it });
      else alternativas.push({ p, item: it });
    }
    return { alternativas, completacion, desarrollo };
  };

  const construirMapaPagina2 = (secciones) => {
    const { alternativas, completacion, desarrollo } = secciones;
    const tieneSoloAlt = completacion.length === 0 && desarrollo.length === 0;
    if (tieneSoloAlt) {
      return {
        usaPagina2: false,
        seccionesP1: secciones,
        seccionesP2: { alternativas: [], completacion: [], desarrollo: [] }
      };
    }

    let yCursor = 54;
    if (alternativas.length > 0) {
      const filasAlt = Math.ceil(alternativas.length / 2);
      const bloquesAlt = Math.floor(Math.max(0, filasAlt - 1) / 10);
      yCursor += 8.2 + filasAlt * 7.8 + bloquesAlt * 3.8 + 3;
    }

    const compP1 = [];
    const compP2 = [];
    if (completacion.length > 0) {
      yCursor += 6.8;
      const filasComp = Math.ceil(completacion.length / 2);
      const altoComp = filasComp * 13;
      if (yCursor + altoComp <= 253) {
        compP1.push(...completacion);
        yCursor += altoComp + 3;
      } else {
        compP2.push(...completacion);
      }
    }

    const desP1 = [];
    const desP2 = [];
    if (desarrollo.length > 0) {
      let ySim = yCursor + 6.5;
      desarrollo.forEach((d) => {
        const lineas = Math.max(3, Number(d.item?.lineas || 5));
        const altoCaja = 5.5 + lineas * 7.5;
        if (desP2.length === 0 && ySim + altoCaja <= 253) {
          desP1.push(d);
          ySim += altoCaja + 4;
        } else {
          desP2.push(d);
        }
      });
    }

    const usaPagina2 = compP2.length > 0 || desP2.length > 0;
    return {
      usaPagina2,
      seccionesP1: { alternativas, completacion: compP1, desarrollo: desP1 },
      seccionesP2: { alternativas: [], completacion: compP2, desarrollo: desP2 }
    };
  };

  const dibujarCabeceraHojaOMR = (doc, {
    tituloPrueba,
    asignatura,
    totalPreg,
    nombreEstudiante,
    rutEstudiante,
    cursoEstudiante,
    qrDataUrl = null,
    esHojaBlanca = false,
    paginaActual = 1,
    totalPaginas = 1
  }) => {
    doc.setFillColor(0, 0, 0);
    doc.rect(12, 12, 8, 8, 'F');
    doc.rect(195, 12, 8, 8, 'F');
    doc.rect(12, 258, 8, 8, 'F');
    doc.rect(195, 258, 8, 8, 'F');

    const topY = 12;
    const boxH = 31;
    doc.setDrawColor(0, 0, 0);
    doc.setTextColor(0, 0, 0);
    doc.setLineWidth(0.35);

    doc.rect(23, topY, 27, boxH);
    const nombreColegioPdf = (colegioActual?.nombre || profesor?.establecimiento || '').toUpperCase();
    if (logoEscuela) {
      doc.addImage(logoEscuela, 'PNG', 27.5, topY + 1.8, 18, 18, undefined, 'FAST');
      if (nombreColegioPdf && nombreColegioPdf !== 'ESTABLECIMIENTO PRINCIPAL') {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(4.7);
        doc.setTextColor(20, 20, 20);
        const colLineas = doc.splitTextToSize(nombreColegioPdf, 25);
        doc.text(colLineas.slice(0, 2), 36.5, topY + 23.2, { align: 'center' });
      }
    } else {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(5.5);
      doc.setTextColor(60, 60, 60);
      const colLineas = doc.splitTextToSize(nombreColegioPdf || 'INSTITUCIÓN', 24);
      doc.text(colLineas.slice(0, 3), 36.5, topY + 13.5, { align: 'center' });
      doc.setTextColor(0, 0, 0);
    }

    doc.rect(52, topY, 54, boxH);
    doc.setFillColor(235, 235, 235);
    doc.rect(52, topY, 54, 5.2, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.text('DATOS DE LA EVALUACIÓN', 54, topY + 3.6);

    doc.setFontSize(8);
    const tituloLineas = doc.splitTextToSize((tituloPrueba || 'EVALUACIÓN').toUpperCase(), 50);
    doc.text(tituloLineas.slice(0, 2), 54, topY + 9.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    const asigLineas = doc.splitTextToSize(`Asignatura: ${asignatura || '-'}`, 50);
    doc.text(asigLineas[0], 54, topY + 20.5);
    doc.text(`Ítems: ${totalPreg}   |   Pág. ${paginaActual} / ${totalPaginas}`, 54, topY + 26.5);

    doc.rect(108, topY, 53, boxH);
    doc.setFillColor(235, 235, 235);
    doc.rect(108, topY, 53, 5.2, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.text('DATOS DEL ESTUDIANTE', 110, topY + 3.6);

    if (esHojaBlanca) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.3);
      doc.text('Nombre:', 110, topY + 10);
      doc.line(122, topY + 10.3, 159, topY + 10.3);
      doc.line(110, topY + 15.8, 159, topY + 15.8);

      doc.text('RUT:', 110, topY + 22.3);
      doc.line(118, topY + 22.6, 159, topY + 22.6);

      doc.text('Curso:', 110, topY + 27.8);
      if (cursoEstudiante) {
        doc.setFont('helvetica', 'bold');
        doc.text(cursoEstudiante, 120, topY + 27.8);
        doc.setFont('helvetica', 'normal');
      } else {
        doc.line(120, topY + 28.1, 159, topY + 28.1);
      }
    } else {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      doc.text('Nombre:', 110, topY + 9.2);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      const nombreLineas = doc.splitTextToSize(nombreEstudiante || '', 49);
      doc.text(nombreLineas.slice(0, 2), 110, topY + 13.5);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.text(`RUT: ${rutEstudiante || '-'}`, 110, topY + 22.8);
      doc.text(`Curso: ${cursoEstudiante || '-'}`, 110, topY + 27.8);
    }

    doc.rect(163, topY, 29, boxH);
    if (qrDataUrl) {
      doc.addImage(qrDataUrl, 'PNG', 166.5, topY + 1, 22, 22);
      doc.setLineWidth(0.25);
      doc.line(163, topY + 23.8, 192, topY + 23.8);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(5.1);
      doc.text(`PÁGINA ${paginaActual} DE ${totalPaginas}`, 177.5, topY + 26.6, { align: 'center' });
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(4.9);
      doc.text('No rayes este código QR', 177.5, topY + 29.4, { align: 'center' });
    } else {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.5);
      doc.setTextColor(90, 90, 90);
      doc.text('HOJA EN BLANCO', 177.5, topY + 12, { align: 'center' });
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6);
      doc.text(`PÁG. ${paginaActual}/${totalPaginas} (SIN QR)`, 177.5, topY + 16.5, { align: 'center' });
      doc.setTextColor(0, 0, 0);
      doc.setLineWidth(0.25);
      doc.line(163, topY + 23.8, 192, topY + 23.8);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(5.1);
      doc.text('PRECAUCIÓN:', 177.5, topY + 26.6, { align: 'center' });
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(4.9);
      doc.text('No rayes este recuadro', 177.5, topY + 29.4, { align: 'center' });
    }

    doc.setLineWidth(0.25);
    doc.rect(23, 45, 169, 5.2);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.text(
      'INSTRUCCIONES: Rellena completamente el círculo y escribe con letra/números claros dentro de cada recuadro sin salirte de los bordes.',
      107.5,
      48.5,
      { align: 'center' }
    );
  };

  const dibujarCuerpoSeccionesHoja = (doc, seccionesPagina, opciones) => {
    const { alternativas, completacion, desarrollo } = seccionesPagina;
    const soloAlternativas = completacion.length === 0 && desarrollo.length === 0;
    let yCursor = 54;

    if (alternativas.length > 0) {
      if (!soloAlternativas) {
        doc.setFillColor(238, 238, 238);
        doc.setDrawColor(0, 0, 0);
        doc.setLineWidth(0.25);
        doc.rect(23, yCursor, 169, 4.8, 'FD');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.2);
        doc.setTextColor(0, 0, 0);
        doc.text('SECCIÓN I: SELECCIÓN MÚLTIPLE', 25.5, yCursor + 3.4);
        yCursor += 9.5;
      } else {
        yCursor = 58;
      }

      const mitad = soloAlternativas ? 25 : Math.ceil(alternativas.length / 2);

      alternativas.forEach(({ p }, idx) => {
        const col = idx < mitad ? 0 : 1;
        const fila = idx < mitad ? idx : idx - mitad;
        const baseX = col === 0 ? 32 : 122;
        const bloquesDeDiez = Math.floor(fila / 10);
        const baseY = yCursor + fila * 7.8 + bloquesDeDiez * 3.8;

        if (fila % 10 === 0) {
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(7.5);
          doc.setTextColor(70, 70, 70);
          opciones.forEach((letra, idxOpt) => {
            const cx = baseX + idxOpt * 11;
            doc.text(letra, cx - 1.2, baseY - 4.2);
          });
        }

        doc.setFontSize(9);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(0, 0, 0);
        doc.text(`${p}.`, baseX - 8, baseY + 1.5);

        doc.setDrawColor(60, 60, 60);
        doc.setLineWidth(0.32);
        opciones.forEach((_, idxOpt) => {
          const cx = baseX + idxOpt * 11;
          doc.circle(cx, baseY, 2.7, 'S');
        });
      });

      const filasUsadas = Math.min(mitad, alternativas.length);
      const bloquesTotales = Math.floor(Math.max(0, filasUsadas - 1) / 10);
      yCursor += filasUsadas * 7.8 + bloquesTotales * 3.8 + 3;
    }

    if (completacion.length > 0) {
      doc.setFillColor(238, 238, 238);
      doc.setDrawColor(0, 0, 0);
      doc.setLineWidth(0.25);
      doc.rect(23, yCursor, 169, 4.8, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.2);
      doc.setTextColor(0, 0, 0);
      doc.text('SECCIÓN II: COMPLETACIÓN NUMÉRICA (ESCRIBE EL RESULTADO EXACTO DENTRO DEL RECUADRO)', 25.5, yCursor + 3.4);
      yCursor += 6.8;

      const mitadComp = Math.ceil(completacion.length / 2);
      completacion.forEach(({ p }, idx) => {
        const col = idx < mitadComp ? 0 : 1;
        const fila = idx < mitadComp ? idx : idx - mitadComp;
        const xNum = col === 0 ? 25 : 113;
        const xBox = col === 0 ? 34 : 122;
        const yRow = yCursor + fila * 13;

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9.5);
        doc.setTextColor(0, 0, 0);
        doc.text(`${p}.`, xNum, yRow + 6.5);

        doc.setDrawColor(0, 0, 0);
        doc.setLineWidth(0.45);
        doc.rect(xBox, yRow, 66, 10.5);
      });

      yCursor += mitadComp * 13 + 3;
    }

    if (desarrollo.length > 0) {
      doc.setFillColor(238, 238, 238);
      doc.setDrawColor(0, 0, 0);
      doc.setLineWidth(0.25);
      doc.rect(23, yCursor, 169, 4.8, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.2);
      doc.setTextColor(0, 0, 0);
      doc.text('SECCIÓN III: PREGUNTAS DE DESARROLLO (RESPONDE CON LETRA CLARA DENTRO DEL RECUADRO)', 25.5, yCursor + 3.4);
      yCursor += 6.5;

      desarrollo.forEach(({ p, item }) => {
        const numLineas = Math.max(3, Number(item?.lineas || 5));
        const interlineado = 7.5;
        const altoCaja = 5.5 + numLineas * interlineado;

        doc.setDrawColor(0, 0, 0);
        doc.setLineWidth(0.45);
        doc.rect(23, yCursor, 169, altoCaja);

        doc.setFillColor(245, 245, 245);
        doc.rect(23, yCursor, 169, 5, 'FD');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8);
        doc.setTextColor(0, 0, 0);
        doc.text(`Pregunta ${p}:`, 25.5, yCursor + 3.6);

        doc.setDrawColor(190, 190, 190);
        doc.setLineWidth(0.2);
        for (let l = 1; l <= numLineas; l++) {
          const yLinea = yCursor + 5 + l * interlineado;
          if (yLinea < yCursor + altoCaja - 1) {
            doc.line(26, yLinea, 189, yLinea);
          }
        }

        yCursor += altoCaja + 4;
      });
    }
  };

  const imprimirHojasPDF = async (listaEstudiantesAImprimir, sufijoArchivo = '') => {
    if (!listaEstudiantesAImprimir || listaEstudiantesAImprimir.length === 0) {
      alert('No hay estudiantes seleccionados para imprimir.');
      return;
    }

    const cursoGlobalObj = cursos.find((c) => c.id === (cursoActivoId || config.cursoId));

    const listaOrdenada = [...listaEstudiantesAImprimir].sort((a, b) => {
      const cursoA = (a.curso_nombre || (cursoGlobalObj ? cursoGlobalObj.nombre : '')).trim();
      const cursoB = (b.curso_nombre || (cursoGlobalObj ? cursoGlobalObj.nombre : '')).trim();
      const cmpCurso = cursoA.localeCompare(cursoB, 'es', { numeric: true, sensitivity: 'base' });
      if (cmpCurso !== 0) return cmpCurso;
      return (a.nombre || '').trim().localeCompare((b.nombre || '').trim(), 'es', { sensitivity: 'base' });
    });

    actualizarBarra(true, 'Completando descarga de PDF...', 10, `Preparando ${listaOrdenada.length} hoja(s)...`);

    try {
      const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'letter' });
      const opciones = config.alternativas.split('');
      const totalPreg = Number(config.numPreguntas);
      const secciones = obtenerSeccionesPauta(config);
      const { usaPagina2, seccionesP1, seccionesP2 } = construirMapaPagina2(secciones);
      const totalPaginasPorAlumno = usaPagina2 ? 2 : 1;

      for (let i = 0; i < listaOrdenada.length; i++) {
        if (i > 0) doc.addPage();
        const est = listaOrdenada[i];
        const nombreCursoEst = est.curso_nombre || (cursoGlobalObj ? cursoGlobalObj.nombre : '');

        actualizarBarra(
          true,
          'Completando descarga de PDF...',
          10 + Math.round(((i + 1) / listaOrdenada.length) * 85),
          `Generando hoja ${i + 1} de ${listaOrdenada.length} (${est.nombre})...`
        );

        const qrPayloadP1 = JSON.stringify({
          r: est.rut,
          n: est.nombre,
          c: nombreCursoEst,
          e: config.id || '',
          p: 1,
          tp: totalPaginasPorAlumno
        });
        const qrDataUrlP1 = await QRCode.toDataURL(qrPayloadP1, { margin: 1, width: 120 });

        dibujarCabeceraHojaOMR(doc, {
          tituloPrueba: config.tituloPrueba,
          asignatura: config.asignatura,
          totalPreg,
          nombreEstudiante: est.nombre,
          rutEstudiante: est.rut,
          cursoEstudiante: nombreCursoEst,
          qrDataUrl: qrDataUrlP1,
          esHojaBlanca: false,
          paginaActual: 1,
          totalPaginas: totalPaginasPorAlumno
        });
        dibujarCuerpoSeccionesHoja(doc, seccionesP1, opciones);

        if (usaPagina2) {
          doc.addPage();
          const qrPayloadP2 = JSON.stringify({
            r: est.rut,
            n: est.nombre,
            c: nombreCursoEst,
            e: config.id || '',
            p: 2,
            tp: 2
          });
          const qrDataUrlP2 = await QRCode.toDataURL(qrPayloadP2, { margin: 1, width: 120 });

          dibujarCabeceraHojaOMR(doc, {
            tituloPrueba: config.tituloPrueba,
            asignatura: config.asignatura,
            totalPreg,
            nombreEstudiante: est.nombre,
            rutEstudiante: est.rut,
            cursoEstudiante: nombreCursoEst,
            qrDataUrl: qrDataUrlP2,
            esHojaBlanca: false,
            paginaActual: 2,
            totalPaginas: 2
          });
          dibujarCuerpoSeccionesHoja(doc, seccionesP2, opciones);
        }
      }

      doc.save(`Hojas_${config.tituloPrueba.replace(/\s+/g, '_')}${sufijoArchivo}.pdf`);
      actualizarBarra(true, 'Descarga completada', 100, 'Archivo PDF descargado correctamente.');
      setTimeout(() => actualizarBarra(false), 900);
    } catch {
      actualizarBarra(false);
    }
  };

  const imprimirHojasBlancasPDF = async (cantidad = 1) => {
    const cant = Math.max(1, Math.min(6, Number(cantidad || 1)));
    const cursoGlobalObj = cursos.find((c) => c.id === (cursoActivoId || config.cursoId || (filtroCursoEnNivel !== 'TODOS' ? filtroCursoEnNivel : '')));
    const nombreCursoRef = cursoGlobalObj ? cursoGlobalObj.nombre : '';

    actualizarBarra(true, 'Completando descarga de PDF...', 15, `Generando ${cant} hoja(s) en blanco...`);

    try {
      const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'letter' });
      const opciones = config.alternativas.split('');
      const totalPreg = Number(config.numPreguntas || 30);
      const secciones = obtenerSeccionesPauta(config);
      const { usaPagina2, seccionesP1, seccionesP2 } = construirMapaPagina2(secciones);
      const totalPaginasPorAlumno = usaPagina2 ? 2 : 1;

      for (let i = 0; i < cant; i++) {
        if (i > 0) doc.addPage();

        actualizarBarra(
          true,
          'Completando descarga de PDF...',
          15 + Math.round(((i + 1) / cant) * 80),
          `Generando hoja en blanco ${i + 1} de ${cant}...`
        );

        dibujarCabeceraHojaOMR(doc, {
          tituloPrueba: config.tituloPrueba || 'Evaluación',
          asignatura: config.asignatura,
          totalPreg,
          nombreEstudiante: '',
          rutEstudiante: '',
          cursoEstudiante: nombreCursoRef,
          qrDataUrl: null,
          esHojaBlanca: true,
          paginaActual: 1,
          totalPaginas: totalPaginasPorAlumno
        });
        dibujarCuerpoSeccionesHoja(doc, seccionesP1, opciones);

        if (usaPagina2) {
          doc.addPage();
          dibujarCabeceraHojaOMR(doc, {
            tituloPrueba: config.tituloPrueba || 'Evaluación',
            asignatura: config.asignatura,
            totalPreg,
            nombreEstudiante: '',
            rutEstudiante: '',
            cursoEstudiante: nombreCursoRef,
            qrDataUrl: null,
            esHojaBlanca: true,
            paginaActual: 2,
            totalPaginas: 2
          });
          dibujarCuerpoSeccionesHoja(doc, seccionesP2, opciones);
        }
      }

      doc.save(`Hojas_En_Blanco_${config.tituloPrueba.replace(/\s+/g, '_')}_x${cant}.pdf`);
      actualizarBarra(true, 'Descarga completada', 100, `${cant} hoja(s) en blanco descargada(s).`);
      setTimeout(() => actualizarBarra(false), 900);
    } catch {
      actualizarBarra(false);
    }
  };

  const descargarHojasCorregidasPDF = async (listaResultadosAExportar, sufijoArchivo = '', respetarOrden = false) => {
    if (!listaResultadosAExportar || listaResultadosAExportar.length === 0) {
      alert('No hay resultados corregidos para descargar.');
      return;
    }

    const listaOrdenada = respetarOrden
      ? [...listaResultadosAExportar]
      : [...listaResultadosAExportar].sort((a, b) => {
        const cursoA = (a.curso || '').trim();
        const cursoB = (b.curso || '').trim();
        const cmpCurso = cursoA.localeCompare(cursoB, 'es', { numeric: true, sensitivity: 'base' });
        if (cmpCurso !== 0) return cmpCurso;
        return (a.nombre || '').trim().localeCompare((b.nombre || '').trim(), 'es', { sensitivity: 'base' });
      });

    actualizarBarra(true, 'Completando descarga de PDF...', 10, `Armando ${listaOrdenada.length} hoja(s) corregida(s)...`);

    try {
      const mapaImagenes = new Map();
      listaOrdenada.forEach((r) => {
        if (r.id && r.imagenProcesada) {
          mapaImagenes.set(r.id, r.imagenProcesada);
        }
      });

      const idsFaltantes = listaOrdenada
        .map((r) => r.id)
        .filter((id) => id && !mapaImagenes.has(id));

      if (supabase && idsFaltantes.length > 0) {
        const tamLoteImg = 15;
        for (let k = 0; k < idsFaltantes.length; k += tamLoteImg) {
          const bloqueIds = idsFaltantes.slice(k, k + tamLoteImg);
          actualizarBarra(
            true,
            'Completando descarga de PDF...',
            10 + Math.round(((k + bloqueIds.length) / idsFaltantes.length) * 35),
            `Recuperando hojas corregidas (${Math.min(k + tamLoteImg, idsFaltantes.length)}/${idsFaltantes.length})...`
          );
          const { data: imgsDB } = await supabase
            .from('resultados')
            .select('id, imagen_corregida')
            .in('id', bloqueIds);

          (imgsDB || []).forEach((fila) => {
            if (fila.id && fila.imagen_corregida) {
              mapaImagenes.set(fila.id, fila.imagen_corregida);
            }
          });
        }
      }

      const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'letter' });
      const opciones = config.alternativas.split('');
      const totalPreg = Number(config.numPreguntas);
      const secciones = obtenerSeccionesPauta(config);

      for (let i = 0; i < listaOrdenada.length; i++) {
        if (i > 0) doc.addPage();
        const res = listaOrdenada[i];
        const respuestasAl = res.respuestas || {};
        const iaMapAl = respuestasAl._ia || {};
        const imgHojaRes = (res.id && mapaImagenes.get(res.id)) || res.imagenProcesada || null;

        actualizarBarra(
          true,
          'Completando descarga de PDF...',
          45 + Math.round(((i + 1) / listaOrdenada.length) * 50),
          `Procesando hoja ${i + 1} de ${listaOrdenada.length} (${res.nombre})...`
        );

        doc.setDrawColor(200, 210, 225);
        doc.setFillColor(248, 250, 252);
        doc.roundedRect(14, 10, 188, 28, 3, 3, 'FD');

        doc.setTextColor(15, 23, 42);
        doc.setFontSize(12);
        doc.setFont('helvetica', 'bold');
        doc.text(`${config.tituloPrueba} - Revision OMR`, 18, 17);

        doc.setFontSize(9);
        doc.setFont('helvetica', 'normal');
        doc.text(`Estudiante: ${res.nombre}`, 18, 23);
        doc.text(`RUT: ${res.rut}   |   Curso: ${res.curso || '-'}   |   Asignatura: ${config.asignatura}`, 18, 28.5);
        doc.text(`Puntaje: ${res.puntaje} / ${res.total} pts (${res.porcentaje}%)   |   Exigencia: ${config.exigencia}%`, 18, 34);

        const aprobado = Number(res.nota) >= Number(config.notaAprob || 4.0);
        doc.setFillColor(aprobado ? 22 : 220, aprobado ? 163 : 38, aprobado ? 74 : 38);
        doc.roundedRect(167, 12.5, 31, 23, 2.5, 2.5, 'F');
        doc.setTextColor(255, 255, 255);
        doc.setFontSize(8);
        doc.setFont('helvetica', 'bold');
        doc.text('NOTA FINAL', 182.5, 18.5, { align: 'center' });
        doc.setFontSize(15);
        doc.text(Number(res.nota).toFixed(1), 182.5, 30, { align: 'center' });

        if (imgHojaRes) {
          doc.addImage(imgHojaRes, 'JPEG', 18, 41, 180, 228);
        } else {
          doc.setTextColor(71, 85, 105);
          doc.setFontSize(8);
          doc.text('Leyenda: [Verde] Correcta | [Rojo] Incorrecta | [Azul] Clave | [Gris] Anulada | BLANCO / DOBLE', 18, 44);

          for (let p = 1; p <= totalPreg; p++) {
            const col = p <= 25 ? 0 : 1;
            const fila = p <= 25 ? p - 1 : p - 26;
            const baseX = col === 0 ? 24 : 116;
            const baseY = 52 + fila * 7.8;

            const respMarcada = respuestasAl[p] || '';
            const itemPauta = (config.pauta || {})[p];
            const clavesValidas = obtenerClavesCorrectas(itemPauta);
            const puntajeItem = obtenerPuntajeItem(itemPauta);
            const esAnulada = puntajeItem === 0;
            const esCorrecta = !esAnulada && clavesValidas.length > 0 && clavesValidas.includes(respMarcada);

            doc.setTextColor(15, 23, 42);
            doc.setFontSize(9);
            doc.setFont('helvetica', 'bold');
            doc.text(`${p}.`, baseX - 7, baseY + 1.2);

            opciones.forEach((letra, idx) => {
              const cx = baseX + idx * 10;

              if (esAnulada) {
                doc.setDrawColor(148, 163, 184);
                doc.setLineWidth(0.3);
                doc.circle(cx, baseY, 2.7, 'S');
                doc.setTextColor(148, 163, 184);
              } else if (respMarcada === letra) {
                doc.setFillColor(esCorrecta ? 22 : 220, esCorrecta ? 163 : 38, esCorrecta ? 74 : 38);
                doc.circle(cx, baseY, 2.7, 'F');
                doc.setTextColor(255, 255, 255);
              } else if (clavesValidas.includes(letra) && !esCorrecta) {
                doc.setDrawColor(37, 99, 235);
                doc.setLineWidth(0.6);
                doc.circle(cx, baseY, 2.7, 'S');
                doc.setTextColor(37, 99, 235);
              } else {
                doc.setDrawColor(160, 170, 185);
                doc.setLineWidth(0.25);
                doc.circle(cx, baseY, 2.7, 'S');
                doc.setTextColor(100, 116, 139);
              }

              doc.setFontSize(7.5);
              doc.setFont('helvetica', 'bold');
              doc.text(letra, cx - 1.2, baseY + 0.9);
            });

            const estadoX = baseX + opciones.length * 10 + 1;
            doc.setFontSize(7.5);
            doc.setFont('helvetica', 'bold');

            if (esAnulada) {
              doc.setTextColor(100, 116, 139);
              doc.text('ANULADA', estadoX, baseY + 1);
            } else if (respMarcada === '') {
              doc.setTextColor(100, 116, 139);
              doc.text('X  BLANCO', estadoX, baseY + 1);
            } else if (respMarcada === 'DOBLE') {
              doc.setTextColor(217, 119, 6);
              doc.text('X  DOBLE', estadoX, baseY + 1);
            } else if (esCorrecta) {
              doc.setTextColor(22, 163, 74);
              doc.text('OK', estadoX, baseY + 1);
            } else if (clavesValidas.length > 0) {
              doc.setTextColor(220, 38, 38);
              doc.text(`X (${clavesValidas.join('/')})`, estadoX, baseY + 1);
            }
          }
        }

        if (secciones.desarrollo.length > 0) {
          doc.addPage();
          let yRub = 14;

          doc.setFillColor(245, 243, 255);
          doc.setDrawColor(196, 181, 253);
          doc.roundedRect(14, yRub, 188, 16, 2.5, 2.5, 'FD');
          doc.setTextColor(76, 29, 149);
          doc.setFontSize(11);
          doc.setFont('helvetica', 'bold');
          doc.text(`RÚBRICA DE EVALUACIÓN — ${res.nombre}`, 18, yRub + 6.5);
          doc.setFontSize(8.5);
          doc.setFont('helvetica', 'normal');
          doc.setTextColor(51, 65, 85);
          doc.text(`${config.tituloPrueba}   |   RUT: ${res.rut}   |   Curso: ${res.curso || '-'}`, 18, yRub + 12.5);
          yRub += 22;

          secciones.desarrollo.forEach(({ p, item }) => {
            const ptsMax = obtenerPuntajeItem(item);
            const infoIa = iaMapAl[p] || {};
            const ptsObtenidos = infoIa.puntajeFinal !== undefined && infoIa.puntajeFinal !== null
              ? Number(infoIa.puntajeFinal)
              : infoIa.puntajeSugerido !== undefined && infoIa.puntajeSugerido !== null
                ? Number(infoIa.puntajeSugerido)
                : 0;

            const rubrica = Array.isArray(item?.rubrica) ? item.rubrica : [];
            let idxAlcanzado = 0;
            if (rubrica.length > 0) {
              let minDiff = Math.abs(Number(rubrica[0].puntaje || 0) - ptsObtenidos);
              rubrica.forEach((niv, idxN) => {
                const diff = Math.abs(Number(niv.puntaje || 0) - ptsObtenidos);
                if (diff < minDiff) {
                  minDiff = diff;
                  idxAlcanzado = idxN;
                }
              });
            }

            const altoBloqueBase = 16 + Math.max(1, rubrica.length) * 11;
            if (yRub + altoBloqueBase > 265) {
              doc.addPage();
              yRub = 14;
            }

            doc.setDrawColor(203, 213, 225);
            doc.setFillColor(248, 250, 252);
            doc.rect(14, yRub, 188, 7.5, 'FD');
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(9);
            doc.setTextColor(15, 23, 42);
            doc.text(`Pregunta ${p} ${item?.oa ? `(${item.oa})` : ''}`, 17, yRub + 5);
            doc.setTextColor(109, 40, 217);
            doc.text(`Puntaje: ${ptsObtenidos} / ${ptsMax} pts`, 199, yRub + 5, { align: 'right' });
            yRub += 9;

            if (item?.enunciado) {
              const enunLineas = doc.splitTextToSize(`Enunciado: ${item.enunciado}`, 182);
              doc.setFont('helvetica', 'normal');
              doc.setFontSize(8);
              doc.setTextColor(51, 65, 85);
              doc.text(enunLineas.slice(0, 2), 17, yRub + 3.5);
              yRub += enunLineas.slice(0, 2).length * 4 + 2;
            }

            rubrica.forEach((niv, idxN) => {
              const esAlcanzado = idxN === idxAlcanzado;
              const descLineas = doc.splitTextToSize(niv.descriptor || '-', 126).slice(0, 2);
              const hFila = Math.max(8.5, descLineas.length * 3.8 + 3);

              if (yRub + hFila > 266) {
                doc.addPage();
                yRub = 14;
              }

              doc.setDrawColor(esAlcanzado ? 22 : 226, esAlcanzado ? 163 : 232, esAlcanzado ? 74 : 240);
              doc.setFillColor(esAlcanzado ? 240 : 255, esAlcanzado ? 253 : 255, esAlcanzado ? 244 : 255);
              doc.rect(14, yRub, 188, hFila, 'FD');

              doc.setFont('helvetica', 'bold');
              doc.setFontSize(8);
              doc.setTextColor(esAlcanzado ? 22 : 71, esAlcanzado ? 163 : 85, esAlcanzado ? 74 : 105);
              doc.text(`${esAlcanzado ? '✓ ' : ''}${niv.nivel} (${niv.puntaje} pts)`, 17, yRub + 4.5);

              doc.setFont('helvetica', 'normal');
              doc.setFontSize(7.6);
              doc.setTextColor(30, 41, 59);
              doc.text(descLineas, 70, yRub + 4.2);

              yRub += hFila + 1.5;
            });

            yRub += 5;
          });
        }
      }

      doc.save(`Corregidas_${config.tituloPrueba.replace(/\s+/g, '_')}${sufijoArchivo}.pdf`);
      actualizarBarra(true, 'Descarga completada', 100, 'PDF de devolución listo.');
      setTimeout(() => actualizarBarra(false), 900);
    } catch {
      actualizarBarra(false);
    }
  };

  const abrirAsistenteHojasSinQr = async (listaResultadosActualizados) => {
    const sinQr = (listaResultadosActualizados || []).filter((r) => {
      const rutNorm = (r.rut || '').trim().toLowerCase();
      return !rutNorm || rutNorm === 'sin qr' || rutNorm === 'sin rut';
    });

    if (sinQr.length > 0) {
      let enriquecidas = sinQr;
      if (supabase) {
        const idsSinImg = sinQr.filter((x) => x.id && !x.imagenProcesada).map((x) => x.id);
        if (idsSinImg.length > 0) {
          const { data: imgs } = await supabase
            .from('resultados')
            .select('id, imagen_corregida')
            .in('id', idsSinImg);
          const mapImg = new Map((imgs || []).map((f) => [f.id, f.imagen_corregida]));
          enriquecidas = sinQr.map((item) => ({
            ...item,
            imagenProcesada: item.imagenProcesada || mapImg.get(item.id) || null
          }));
        }
      }

      const cursoDefault =
        (contextoAperturaEval === 'curso' && cursoActivoId) ||
        cursoFiltroObj?.id ||
        config.cursoId ||
        (cursosDelNivelActivo[0]?.id || '');

      const primeraHoja = enriquecidas[0];
      const matchInicial = buscarCoincidenciaAlumnoPorNombreYRut(
        primeraHoja?.datosExtraidosIA || { nombre: primeraHoja?.nombre, rut: '' },
        estudiantesVisiblesEval
      );

      setHojasSinQrPendientes(enriquecidas);
      setIndiceHojaSinQr(0);
      setBusquedaAlumnoModal(matchInicial.tipo === 'sugerencia' && matchInicial.candidato ? matchInicial.candidato.nombre : '');
      setRutSeleccionadoModal(matchInicial.tipo === 'sugerencia' && matchInicial.candidato ? matchInicial.candidato.rut : '');
      setMostrarFormNuevoAlumnoModal(false);
      setNuevoRutModal(primeraHoja?.datosExtraidosIA?.rut || '');
      setNuevoNombreModal(primeraHoja?.datosExtraidosIA?.nombre || '');
      setCursoIdNuevoAlumnoModal(cursoDefault);
    }
  };

  const asignarEstudianteAHojaSinQr = async () => {
    const hojaActual = hojasSinQrPendientes[indiceHojaSinQr];
    if (!hojaActual || !rutSeleccionadoModal) {
      alert('Selecciona un estudiante de la lista antes de continuar.');
      return;
    }

    const estElegido = estudiantesCursoEval.find((e) => e.rut === rutSeleccionadoModal);
    if (!estElegido) return;

    setAsignandoHoja(true);
    try {
      const cursoNombreFinal =
        estElegido.curso_nombre ||
        (contextoAperturaEval === 'curso' && cursoActualObj?.nombre) ||
        cursoFiltroObj?.nombre ||
        '';

      const calificacion = evaluarRespuestasConPauta(hojaActual.respuestas || {}, config);

      if (supabase && config.id && hojaActual.id) {
        await supabase
          .from('resultados')
          .delete()
          .eq('evaluacion_id', config.id)
          .eq('rut_estudiante', estElegido.rut)
          .neq('id', hojaActual.id);

        const { error } = await supabase
          .from('resultados')
          .update({
            rut_estudiante: estElegido.rut,
            nombre_estudiante: estElegido.nombre,
            curso: cursoNombreFinal,
            puntaje_obtenido: calificacion.puntosObtenidos,
            puntaje_total: calificacion.puntosTotales,
            porcentaje: calificacion.porcentaje,
            nota: calificacion.nota
          })
          .eq('id', hojaActual.id);

        if (error) {
          alert('Error al asignar estudiante: ' + error.message);
          return;
        }
      }

      const nuevosRes = await cargarResultadosNube(config.id);
      const restantes = nuevosRes.filter((r) => {
        const rutNorm = (r.rut || '').trim().toLowerCase();
        return !rutNorm || rutNorm === 'sin qr' || rutNorm === 'sin rut';
      });

      if (restantes.length === 0) {
        setHojasSinQrPendientes([]);
        setIndiceHojaSinQr(0);
        setRutSeleccionadoModal('');
        setBusquedaAlumnoModal('');
        setMostrarFormNuevoAlumnoModal(false);
        alert('Todas las hojas han sido asignadas a sus estudiantes.');
      } else {
        await abrirAsistenteHojasSinQr(restantes);
      }
    } finally {
      setAsignandoHoja(false);
    }
  };

  const crearEstudianteNuevoYAsignarHoja = async (e) => {
    e.preventDefault();
    const hojaActual = hojasSinQrPendientes[indiceHojaSinQr];
    if (!hojaActual) return;

    const rutLimpio = nuevoRutModal.trim();
    const nombreLimpio = nuevoNombreModal.trim();
    const destinoCursoId = cursoIdNuevoAlumnoModal || cursoFiltroEfectivo || config.cursoId || (cursosDelNivelActivo[0]?.id || '');

    if (!rutLimpio || !nombreLimpio) {
      alert('Ingresa el RUT y el nombre completo del estudiante nuevo.');
      return;
    }

    if (!destinoCursoId) {
      alert('Selecciona el curso al que pertenece el estudiante nuevo.');
      return;
    }

    setCreandoAlumnoYAsignando(true);
    try {
      const cursoElegidoObj = cursos.find((c) => c.id === destinoCursoId);
      const nombreCursoFinal = cursoElegidoObj?.nombre || '';

      if (supabase) {
        const { error: estError } = await supabase
          .from('estudiantes')
          .upsert(
            [{ curso_id: destinoCursoId, rut: rutLimpio, nombre: nombreLimpio }],
            { onConflict: 'curso_id,rut' }
          );

        if (estError) {
          alert('Error al guardar el estudiante en la nómina: ' + estError.message);
          return;
        }
      }

      if (contextoAperturaEval === 'curso' && cursoActivoId) {
        await cargarEstudiantesParaEval(cursoActivoId, null);
      } else if (config.cursoId) {
        await cargarEstudiantesParaEval(config.cursoId, null);
      } else if (config.nivelId) {
        await cargarEstudiantesParaEval(null, config.nivelId);
      }

      const calificacion = evaluarRespuestasConPauta(hojaActual.respuestas || {}, config);

      if (supabase && config.id && hojaActual.id) {
        await supabase
          .from('resultados')
          .delete()
          .eq('evaluacion_id', config.id)
          .eq('rut_estudiante', rutLimpio)
          .neq('id', hojaActual.id);

        const { error: resError } = await supabase
          .from('resultados')
          .update({
            rut_estudiante: rutLimpio,
            nombre_estudiante: nombreLimpio,
            curso: nombreCursoFinal,
            puntaje_obtenido: calificacion.puntosObtenidos,
            puntaje_total: calificacion.puntosTotales,
            porcentaje: calificacion.porcentaje,
            nota: calificacion.nota
          })
          .eq('id', hojaActual.id);

        if (resError) {
          alert('El estudiante se guardó en la nómina, pero hubo un error al asignar la hoja: ' + resError.message);
          return;
        }
      }

      const nuevosRes = await cargarResultadosNube(config.id);
      const restantes = nuevosRes.filter((r) => {
        const rutNorm = (r.rut || '').trim().toLowerCase();
        return !rutNorm || rutNorm === 'sin qr' || rutNorm === 'sin rut';
      });

      setNuevoRutModal('');
      setNuevoNombreModal('');
      setMostrarFormNuevoAlumnoModal(false);

      if (restantes.length === 0) {
        setHojasSinQrPendientes([]);
        setIndiceHojaSinQr(0);
        setRutSeleccionadoModal('');
        setBusquedaAlumnoModal('');
        alert(`Estudiante "${nombreLimpio}" agregado a la nómina y calificado (Nota ${calificacion.nota.toFixed(1)}).`);
      } else {
        await abrirAsistenteHojasSinQr(restantes);
      }
    } finally {
      setCreandoAlumnoYAsignando(false);
    }
  };

  const omitirHojaSinQrActual = () => {
    setMostrarFormNuevoAlumnoModal(false);
    setNuevoRutModal('');
    setNuevoNombreModal('');
    if (indiceHojaSinQr + 1 < hojasSinQrPendientes.length) {
      const nextIdx = indiceHojaSinQr + 1;
      const nextHoja = hojasSinQrPendientes[nextIdx];
      const matchNext = buscarCoincidenciaAlumnoPorNombreYRut(
        nextHoja?.datosExtraidosIA || { nombre: nextHoja?.nombre, rut: '' },
        estudiantesVisiblesEval
      );
      setIndiceHojaSinQr(nextIdx);
      setRutSeleccionadoModal(matchNext.tipo === 'sugerencia' && matchNext.candidato ? matchNext.candidato.rut : '');
      setBusquedaAlumnoModal(matchNext.tipo === 'sugerencia' && matchNext.candidato ? matchNext.candidato.nombre : '');
      setNuevoRutModal(nextHoja?.datosExtraidosIA?.rut || '');
      setNuevoNombreModal(nextHoja?.datosExtraidosIA?.nombre || '');
    } else {
      setHojasSinQrPendientes([]);
      setIndiceHojaSinQr(0);
      setRutSeleccionadoModal('');
      setBusquedaAlumnoModal('');
    }
  };

  const intentarIdentificarConIA = async (regSinQr) => {
    if (!supabase || !regSinQr?.imagenProcesada) return null;
    try {
      const { data } = await supabase.functions.invoke('ia-evaluacion', {
        body: {
          accion: 'identificar_estudiante_hoja',
          imagenBase64: regSinQr.imagenProcesada
        }
      });
      if (data && (data.nombre || data.rut)) {
        return {
          nombre: String(data.nombre || '').trim(),
          rut: String(data.rut || '').trim()
        };
      }
    } catch {
      return null;
    }
    return null;
  };

  const manejarEscaneo = async (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0 || !config.id) return;

    setProcesando(true);
    setProgresoLote('Preparando archivos...');
    actualizarBarra(true, 'Completando lectura de archivos...', 5, 'Preparando lote...');

    try {
      let colaImagenes = [];
      for (const file of files) {
        if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
          const paginasImg = await convertirPdfAImagenes(file, (actual, total) => {
            const msg = `Extrayendo página ${actual} de ${total} del PDF...`;
            setProgresoLote(msg);
            actualizarBarra(true, 'Completando extracción de PDF...', Math.round((actual / total) * 30), msg);
          });
          colaImagenes = colaImagenes.concat(paginasImg);
        } else {
          colaImagenes.push(file);
        }
      }

      const cursoPorDefecto =
        (contextoAperturaEval === 'curso' && cursoActualObj?.nombre) ||
        cursoFiltroObj?.nombre ||
        '';

      const mapaEstudiantesLote = new Map();
      const sinQrLista = [];

      for (let idx = 0; idx < colaImagenes.length; idx++) {
        const msgCorr = `Leyendo hoja ${idx + 1} de ${colaImagenes.length}...`;
        setProgresoLote(msgCorr);
        actualizarBarra(
          true,
          'Completando lectura OMR...',
          30 + Math.round(((idx + 1) / colaImagenes.length) * 35),
          msgCorr
        );
        const imgFile = colaImagenes[idx];

        try {
          const resultadoOMR = await procesarHojaOMR(imgFile, {
            numPreguntas: Number(config.numPreguntas),
            alternativas: config.alternativas,
            pauta: config.pauta
          });

          const alumnoInfo = imgFile.qrPreDetectado || resultadoOMR.qrData || {
            r: 'Sin QR',
            n: `Hoja ${idx + 1} (Sin QR)`,
            c: cursoPorDefecto,
            p: 1
          };

          if (!alumnoInfo.c && cursoPorDefecto) alumnoInfo.c = cursoPorDefecto;

          const rutClave = (alumnoInfo.r || '').trim().toLowerCase();
          const esSinQr = !rutClave || rutClave === 'sin qr' || rutClave === 'sin rut';

          if (esSinQr) {
            sinQrLista.push({
              rut: 'Sin QR',
              nombre: alumnoInfo.n || `Hoja ${idx + 1} (Sin QR)`,
              curso: alumnoInfo.c || cursoPorDefecto,
              respuestas: resultadoOMR.respuestas || {},
              recortesIA: resultadoOMR.recortesIA || {},
              imagenProcesada: resultadoOMR.imagenProcesada
            });
          } else {
            const existente = mapaEstudiantesLote.get(rutClave) || {
              rut: alumnoInfo.r,
              nombre: alumnoInfo.n,
              curso: alumnoInfo.c || cursoPorDefecto,
              respuestas: {},
              recortesIA: {},
              imagenProcesada: null
            };

            existente.respuestas = { ...existente.respuestas, ...(resultadoOMR.respuestas || {}) };
            existente.recortesIA = { ...existente.recortesIA, ...(resultadoOMR.recortesIA || {}) };
            if (Number(resultadoOMR.paginaHoja || 1) === 1 || !existente.imagenProcesada) {
              existente.imagenProcesada = resultadoOMR.imagenProcesada;
            }
            mapaEstudiantesLote.set(rutClave, existente);
          }
        } catch (pageErr) {
          console.warn(`Error en hoja ${idx + 1}:`, pageErr);
        }
      }

      for (let s = 0; s < sinQrLista.length; s++) {
        const hojaSinQr = sinQrLista[s];
        const datosIa = await intentarIdentificarConIA(hojaSinQr);
        if (datosIa) {
          hojaSinQr.datosExtraidosIA = datosIa;
          const match = buscarCoincidenciaAlumnoPorNombreYRut(datosIa, estudiantesVisiblesEval);
          hojaSinQr.matchIA = match;

          if (match.tipo === 'segura' && match.candidato) {
            const estMatch = match.candidato;
            const rutClaveMatch = estMatch.rut.trim().toLowerCase();
            const existente = mapaEstudiantesLote.get(rutClaveMatch) || {
              rut: estMatch.rut,
              nombre: estMatch.nombre,
              curso: estMatch.curso_nombre || hojaSinQr.curso || cursoPorDefecto,
              respuestas: {},
              recortesIA: {},
              imagenProcesada: null
            };
            existente.respuestas = { ...existente.respuestas, ...(hojaSinQr.respuestas || {}) };
            existente.recortesIA = { ...existente.recortesIA, ...(hojaSinQr.recortesIA || {}) };
            if (!existente.imagenProcesada) {
              existente.imagenProcesada = hojaSinQr.imagenProcesada;
            }
            mapaEstudiantesLote.set(rutClaveMatch, existente);
            sinQrLista[s] = null;
          }
        }
      }

      const sinQrRestantes = sinQrLista.filter(Boolean);
      const registrosCrudos = [...Array.from(mapaEstudiantesLote.values()), ...sinQrRestantes];
      const nuevosResultados = [];

      for (let i = 0; i < registrosCrudos.length; i++) {
        const reg = registrosCrudos[i];
        const numsRecortes = Object.keys(reg.recortesIA || {}).map(Number);
        const iaMap = {};

        if (numsRecortes.length > 0 && supabase) {
          actualizarBarra(
            true,
            'Analizando respuestas escritas con IA...',
            65 + Math.round(((i + 1) / registrosCrudos.length) * 15),
            `Evaluando escritura de ${reg.nombre} (${i + 1}/${registrosCrudos.length})...`
          );

          const itemsParaIA = numsRecortes.map((numP) => {
            const itemP = (config.pauta || {})[numP] || {};
            return {
              numero: numP,
              tipo: itemP.tipo || 'desarrollo',
              imagenBase64: reg.recortesIA[numP].imagen,
              respuestaExacta: itemP.respuestaExacta || '',
              puntajeMax: obtenerPuntajeItem(itemP),
              enunciado: itemP.enunciado || '',
              rubrica: itemP.rubrica || []
            };
          });

          try {
            const { data: iaData } = await supabase.functions.invoke('ia-evaluacion', {
              body: {
                accion: 'evaluar_respuestas_abiertas',
                items: itemsParaIA
              }
            });

            const listaResIa = Array.isArray(iaData?.resultados) ? iaData.resultados : [];
            numsRecortes.forEach((numP) => {
              const hallado = listaResIa.find((x) => Number(x.numero) === numP);
              iaMap[numP] = {
                imagenRecorte: reg.recortesIA[numP].imagen,
                transcripcion: hallado?.transcripcion || '',
                puntajeSugerido: hallado?.puntajeSugerido ?? 0,
                justificacion: hallado?.justificacion || 'Pendiente de revisión docente.',
                confirmado: false
              };
            });
          } catch {
            numsRecortes.forEach((numP) => {
              iaMap[numP] = {
                imagenRecorte: reg.recortesIA[numP].imagen,
                transcripcion: '',
                puntajeSugerido: 0,
                justificacion: 'Revisión manual requerida.',
                confirmado: false
              };
            });
          }
        }

        const respuestasFinales = { ...reg.respuestas };
        if (Object.keys(iaMap).length > 0) {
          respuestasFinales._ia = iaMap;
        }

        const calificacion = evaluarRespuestasConPauta(respuestasFinales, config);
        nuevosResultados.push({
          rut: reg.rut,
          nombre: reg.nombre,
          curso: reg.curso,
          puntaje: calificacion.puntosObtenidos,
          total: calificacion.puntosTotales,
          porcentaje: calificacion.porcentaje,
          nota: calificacion.nota,
          respuestas: respuestasFinales,
          imagenProcesada: reg.imagenProcesada,
          datosExtraidosIA: reg.datosExtraidosIA || null,
          matchIA: reg.matchIA || null
        });
      }

      if (nuevosResultados.length > 0) {
        const rutsExistentesMap = new Map();
        resultadosCurso.forEach((r) => {
          const clave = r.rut.trim().toLowerCase();
          if (clave && clave !== 'sin qr' && clave !== 'sin rut') rutsExistentesMap.set(clave, r);
        });

        const duplicados = nuevosResultados.filter((n) => rutsExistentesMap.has(n.rut.trim().toLowerCase()));
        let sobreescribir = true;
        if (duplicados.length > 0) {
          const nombresDup = duplicados.slice(0, 5).map((d) => `• ${d.nombre} (${d.rut})`).join('\n');
          sobreescribir = confirm(
            `Se detectaron ${duplicados.length} estudiante(s) ya escaneados:\n\n${nombresDup}\n\n¿Deseas SOBREESCRIBIR sus resultados anteriores?`
          );
        }

        const resultadosAGuardar = sobreescribir
          ? nuevosResultados
          : nuevosResultados.filter((n) => !rutsExistentesMap.has(n.rut.trim().toLowerCase()));

        if (resultadosAGuardar.length > 0) {
          if (supabase && config.id) {
            setProgresoLote('Guardando resultados en la nube...');
            actualizarBarra(true, 'Completando guardado en la nube...', 82, 'Preparando registros...');
            if (sobreescribir && duplicados.length > 0) {
              const rutsABorrar = duplicados.map((d) => d.rut);
              await supabase.from('resultados').delete().eq('evaluacion_id', config.id).in('rut_estudiante', rutsABorrar);
            }

            const filasSupabase = resultadosAGuardar.map((reg) => ({
              evaluacion_id: config.id,
              rut_estudiante: reg.rut,
              nombre_estudiante: reg.nombre,
              curso: reg.curso,
              puntaje_obtenido: Number(reg.puntaje),
              puntaje_total: Number(reg.total),
              porcentaje: Number(reg.porcentaje),
              nota: Number(reg.nota),
              respuestas_alumno: reg.respuestas,
              imagen_corregida: reg.imagenProcesada || null
            }));

            let insertError = null;
            const tamanoLote = 10;
            for (let i = 0; i < filasSupabase.length; i += tamanoLote) {
              const bloque = filasSupabase.slice(i, i + tamanoLote);
              const finLote = Math.min(i + tamanoLote, filasSupabase.length);
              const msgSave = `Guardando en la nube (${finLote}/${filasSupabase.length})...`;
              setProgresoLote(msgSave);
              actualizarBarra(
                true,
                'Completando guardado en la nube...',
                82 + Math.round((finLote / filasSupabase.length) * 18),
                msgSave
              );
              const { error } = await supabase.from('resultados').insert(bloque);
              if (error) {
                insertError = error;
                break;
              }
            }

            if (insertError) {
              actualizarBarra(false);
              alert('Error al guardar en la nube: ' + insertError.message);
            } else {
              const listaActualizada = await cargarResultadosNube(config.id);
              actualizarBarra(true, 'Proceso completado', 100, 'Resultados guardados.');
              setTimeout(() => actualizarBarra(false), 800);

              const sinQrCount = listaActualizada.filter((r) => {
                const rn = (r.rut || '').trim().toLowerCase();
                return !rn || rn === 'sin qr' || rn === 'sin rut';
              }).length;

              if (sinQrCount > 0) {
                const metaPorIdx = new Map();
                resultadosAGuardar.forEach((nReg, idxN) => {
                  metaPorIdx.set(idxN, {
                    datosExtraidosIA: nReg.datosExtraidosIA || null,
                    matchIA: nReg.matchIA || null
                  });
                });
                const listaConMeta = listaActualizada.map((r, idxR) => ({
                  ...r,
                  ...(metaPorIdx.get(idxR) || {})
                }));
                await abrirAsistenteHojasSinQr(listaConMeta);
              } else {
                alert(`${resultadosAGuardar.length} resultado(s) guardado(s) correctamente.`);
              }
            }
          }
        }
      } else {
        actualizarBarra(false);
      }
    } catch (err) {
      actualizarBarra(false);
      alert('Error al procesar el archivo: ' + err.message);
    } finally {
      setProcesando(false);
      setProgresoLote('');
      e.target.value = '';
    }
  };

  if (cargandoSesion) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'system-ui', color: '#475569' }}>
        Verificando credenciales...
      </div>
    );
  }

  if (!sesion) {
    return <Login />;
  }

  if (modoRecuperacionClave) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#f8fafc', fontFamily: 'system-ui, -apple-system, sans-serif', padding: '16px' }}>
        <form
          onSubmit={manejarActualizarContrasena}
          style={{ background: '#ffffff', padding: '28px', borderRadius: '14px', border: '1px solid #cbd5e1', width: '100%', maxWidth: '420px', display: 'flex', flexDirection: 'column', gap: '14px', boxShadow: '0 10px 25px rgba(15, 23, 42, 0.08)' }}
        >
          <h2 style={{ margin: 0, fontSize: '20px', color: '#0f172a' }}>
            Cambia tu contraseña antes de continuar
          </h2>
          <p style={{ margin: 0, fontSize: '13.5px', color: '#64748b' }}>
            Ingresa tu nueva contraseña para asegurar el acceso a tu cuenta ({profesor.email || sesion.user?.email}).
          </p>

          <div>
            <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '6px' }}>Nueva contraseña (mínimo 6 caracteres)</label>
            <div style={{ position: 'relative' }}>
              <input
                type={verNuevaClave ? 'text' : 'password'}
                required
                minLength={6}
                value={nuevaClave}
                onChange={(e) => setNuevaClave(e.target.value)}
                placeholder="••••••••"
                style={{ width: '100%', padding: '10px 38px 10px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }}
              />
              <button
                type="button"
                onClick={() => setVerNuevaClave((prev) => !prev)}
                title={verNuevaClave ? 'Ocultar contraseña' : 'Ver contraseña'}
                style={estiloBotonOjo}
              >
                {verNuevaClave ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '6px' }}>Confirmar nueva contraseña</label>
            <div style={{ position: 'relative' }}>
              <input
                type={verConfirmarClave ? 'text' : 'password'}
                required
                minLength={6}
                value={confirmarClave}
                onChange={(e) => setConfirmarClave(e.target.value)}
                placeholder="••••••••"
                style={{ width: '100%', padding: '10px 38px 10px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }}
              />
              <button
                type="button"
                onClick={() => setVerConfirmarClave((prev) => !prev)}
                title={verConfirmarClave ? 'Ocultar contraseña' : 'Ver contraseña'}
                style={estiloBotonOjo}
              >
                {verConfirmarClave ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={guardandoClave}
            className="btn-colegio"
            style={{ marginTop: '6px', padding: '12px', fontWeight: '700', fontSize: '14px', cursor: guardandoClave ? 'wait' : 'pointer' }}
          >
            {guardandoClave ? 'Guardando...' : 'Guardar Nueva Contraseña y Continuar'}
          </button>
        </form>
      </div>
    );
  }

  const nivelEfectivoId = config.nivelId || nivelActivoId || '';
  const funcionesAutorizadasNivelActual = obtenerFuncionesAutorizadasEnNivel(nivelEfectivoId, profesor?.id);

  const tieneAutorizacionNivel = (claveFunc) => funcionesAutorizadasNivelActual.includes(claveFunc);

  const tieneCursoAsignadoEnVista =
    (cursoActivoId && cursosAsignadosAula.has(cursoActivoId)) ||
    (config.cursoId && cursosAsignadosAula.has(config.cursoId)) ||
    (config.nivelId &&
      cursos.some((c) => c.nivel_id === config.nivelId && cursosAsignadosAula.has(c.id)));

  const esCreadorEvaluacion = Boolean(profesor?.id && config.docenteId === profesor.id);
  const esEvaluacionPropia =
    esCreadorEvaluacion ||
    esEvaluacionDeSuAula(config, profesor, cursosAsignadosAula, cursos) ||
    tieneCursoAsignadoEnVista;

  const rangoUsuario = obtenerRangoRol(profesor.rol);
  const rangoCreadorEval = obtenerRangoRol(config.creadorRol || 'docente');
  const creadorEsRangoSuperior = !esCreadorEvaluacion && rangoCreadorEval > rangoUsuario;

  const esMegaAdmin = rangoUsuario >= 7;
  const esSuperAdmin = rangoUsuario >= 5;
  const esJefeDeptoHaciaArriba = rangoUsuario >= 2;
  const esUtpHaciaArriba = rangoUsuario >= 3;
  const esMismaAsignaturaEval = coincideAsignaturaUsuario(profesor?.asignatura, config?.asignatura);

  const puedeEditarEvalActual =
    !creadorEsRangoSuperior &&
    (esSuperAdmin ||
      esCreadorEvaluacion ||
      (esEvaluacionPropia && Boolean(permisosActivos?.editar_evals_propias)) ||
      (!esEvaluacionPropia && esMismaAsignaturaEval && Boolean(permisosActivos?.editar_evals_depto)) ||
      (!esEvaluacionPropia && Boolean(permisosActivos?.editar_evals_colegio)) ||
      tieneAutorizacionNivel('editar_evaluacion'));

  const puedeCambiarEscalaActual =
    !creadorEsRangoSuperior &&
    (esUtpHaciaArriba ||
      esCreadorEvaluacion ||
      tieneAutorizacionNivel('cambiar_escala'));

  const puedeBorrarEvalActual =
    !creadorEsRangoSuperior &&
    (esSuperAdmin ||
      esCreadorEvaluacion ||
      (esEvaluacionPropia && Boolean(permisosActivos?.borrar_evals_propias)) ||
      (!esEvaluacionPropia && esMismaAsignaturaEval && Boolean(permisosActivos?.borrar_evals_depto)) ||
      (!esEvaluacionPropia && Boolean(permisosActivos?.borrar_evals_colegio)) ||
      tieneAutorizacionNivel('eliminar_evaluacion'));

  const puedeRecalcularNotasActual =
    !creadorEsRangoSuperior &&
    (esSuperAdmin ||
      esCreadorEvaluacion ||
      esUtpHaciaArriba ||
      (esEvaluacionPropia && Boolean(permisosActivos?.recalcular_notas_propias)) ||
      (!esEvaluacionPropia && esMismaAsignaturaEval && Boolean(permisosActivos?.recalcular_notas_depto)) ||
      (!esEvaluacionPropia && Boolean(permisosActivos?.recalcular_notas_colegio)) ||
      tieneAutorizacionNivel('recalcular_notas'));

  const puedeEscanearEvalActual =
    esSuperAdmin ||
    esEvaluacionPropia ||
    (esMismaAsignaturaEval && Boolean(permisosActivos?.escanear_hojas_depto)) ||
    Boolean(permisosActivos?.escanear_hojas_colegio) ||
    tieneAutorizacionNivel('subir_pdf_escanear');

  const puedeEliminarEscaneosActual =
    esSuperAdmin ||
    esEvaluacionPropia ||
    (esMismaAsignaturaEval && Boolean(permisosActivos?.eliminar_escaneos_depto)) ||
    Boolean(permisosActivos?.eliminar_escaneos_colegio) ||
    tieneAutorizacionNivel('eliminar_escaneos');

  const puedeCorregirAlternativasActual =
    esCreadorEvaluacion ||
    esJefeDeptoHaciaArriba ||
    Boolean(permisosActivos?.corregir_alternativas) ||
    tieneAutorizacionNivel('corregir_alternativas');

  const puedeRevisarDudasActual =
    esSuperAdmin ||
    esEvaluacionPropia ||
    (esMismaAsignaturaEval && Boolean(permisosActivos?.editar_respuestas_depto)) ||
    Boolean(permisosActivos?.editar_respuestas_colegio) ||
    tieneAutorizacionNivel('revisar_blancas_dobles');

  const puedeRevisarIaActual =
    esSuperAdmin ||
    esEvaluacionPropia ||
    (esMismaAsignaturaEval && Boolean(permisosActivos?.editar_respuestas_depto)) ||
    Boolean(permisosActivos?.editar_respuestas_colegio) ||
    tieneAutorizacionNivel('revisar_desarrollo');

  const puedeCorregirManualActual =
    esSuperAdmin ||
    esCreadorEvaluacion ||
    (esEvaluacionPropia && (Boolean(permisosActivos?.editar_respuestas_propias) || puedeCorregirAlternativasActual)) ||
    (!esEvaluacionPropia && esMismaAsignaturaEval && Boolean(permisosActivos?.editar_respuestas_depto)) ||
    (!esEvaluacionPropia && Boolean(permisosActivos?.editar_respuestas_colegio)) ||
    tieneAutorizacionNivel('corregir_alternativas');

  const puedeAutorizarEnNivelActual =
    esJefeDeptoHaciaArriba || Boolean(permisosActivos?.autorizar_nivel);

  const puedeEximirActual =
    esSuperAdmin ||
    (esEvaluacionPropia && Boolean(permisosActivos?.eximir_estudiantes_propias)) ||
    (!esEvaluacionPropia && Boolean(permisosActivos?.eximir_estudiantes_otros));

  const puedeAgregarEstudiantesActual = esSuperAdmin || Boolean(permisosActivos?.agregar_estudiantes_asignados);
  const puedeEliminarEstudiantesActual = esSuperAdmin || Boolean(permisosActivos?.eliminar_estudiantes_asignados);
  const puedeCrearPerfilesActual = esSuperAdmin || Boolean(permisosActivos?.crear_perfiles_docentes);
  const puedeEditarPerfilesActual = esSuperAdmin || Boolean(permisosActivos?.editar_perfiles_docentes);
  const puedeConfigurarMatrizActual = esSuperAdmin || Boolean(permisosActivos?.configurar_matriz_permisos);
  const puedeGestionarUsuarios =
    puedeCrearPerfilesActual || puedeEditarPerfilesActual || puedeConfigurarMatrizActual;
  const puedeCrearEvaluaciones = esSuperAdmin || Boolean(permisosActivos?.crear_evaluaciones);

  const nivelActualObj = niveles.find((n) => n.id === nivelActivoId);
  const cursoActualObj = cursos.find((c) => c.id === cursoActivoId);
  const cursosDelNivelActivo = cursos.filter((c) => c.nivel_id === (config.nivelId || nivelActivoId));

  const cursoFiltroEfectivo =
    contextoAperturaEval === 'curso' && cursoActivoId
      ? cursoActivoId
      : filtroCursoEnNivel !== 'TODOS'
        ? filtroCursoEnNivel
        : '';

  const cursoFiltroObj = cursos.find((c) => c.id === cursoFiltroEfectivo);

  const estudiantesVisiblesEval = cursoFiltroEfectivo
    ? estudiantesCursoEval.filter((e) => e.curso_id === cursoFiltroEfectivo || e.curso_nombre === cursoFiltroObj?.nombre)
    : estudiantesCursoEval;

  const rutsPermitidosFiltro = new Set(estudiantesVisiblesEval.map((e) => e.rut.trim().toLowerCase()));

  const resultadosVisiblesEval = cursoFiltroEfectivo
    ? resultadosCurso.filter((r) => {
      const rutNorm = (r.rut || '').trim().toLowerCase();
      const esSinQr = !rutNorm || rutNorm === 'sin qr' || rutNorm === 'sin rut';
      return (
        esSinQr ||
        (cursoFiltroObj && r.curso === cursoFiltroObj.nombre) ||
        rutsPermitidosFiltro.has(rutNorm)
      );
    })
    : resultadosCurso;

  const resultadosHojasOrdenados = [...resultadosVisiblesEval].sort((a, b) => {
    let cmp = 0;
    if (ordenHojasCorregidas.col === 'nota') {
      cmp = Number(a.nota || 0) - Number(b.nota || 0);
      if (cmp === 0) {
        cmp = (a.nombre || '').trim().localeCompare((b.nombre || '').trim(), 'es', { sensitivity: 'base' });
      }
    } else {
      cmp = (a.nombre || '').trim().localeCompare((b.nombre || '').trim(), 'es', { sensitivity: 'base' });
    }
    return ordenHojasCorregidas.dir === 'asc' ? cmp : -cmp;
  });

  const rutsRendidos = new Set(resultadosVisiblesEval.map((r) => r.rut.trim().toLowerCase()));
  const eximidosSet = new Set(eximidosRuts);
  const estudiantesActivos = estudiantesVisiblesEval.filter((e) => !eximidosSet.has(e.rut.trim().toLowerCase()));
  const estudiantesEximidos = estudiantesVisiblesEval.filter((e) => eximidosSet.has(e.rut.trim().toLowerCase()));
  const totalActivos = estudiantesActivos.length;
  const estudiantesRendidos = estudiantesActivos.filter((e) => rutsRendidos.has(e.rut.trim().toLowerCase()));
  const estudiantesPendientes = estudiantesActivos.filter((e) => !rutsRendidos.has(e.rut.trim().toLowerCase()));
  const porcentajeAvance = totalActivos > 0 ? Math.round((estudiantesRendidos.length / totalActivos) * 100) : 0;

  const radio = 46;
  const circunferencia = 2 * Math.PI * radio;
  const trazoCompletado = circunferencia - (porcentajeAvance / 100) * circunferencia;

  const nivelActivoNombre = obtenerNombreNivelActivo();
  const tieneDestinoAsignado = Boolean(config.cursoId || config.nivelId);

  const asignaturasDisponiblesCrear = obtenerAsignaturasPorNivel(nivelActivoNombre);
  const asignaturasPerfilUsuario = parsearListaAsignaturas(profesor.asignatura);

  const pestanasEvalDisponibles = [
    { id: 'avance', label: 'Avance y Pendientes', icon: Clock, visible: true },
    { id: 'imprimir', label: 'Imprimir / Nómina Alumnos', icon: Printer, visible: true },
    { id: 'escanear', label: `Escanear Hojas (${resultadosVisiblesEval.length})`, icon: Camera, visible: puedeEscanearEvalActual },
    { id: 'pauta', label: 'Editar Pauta y Escala', icon: CheckSquare, visible: puedeEditarEvalActual || puedeCambiarEscalaActual },
    { id: 'analisis', label: 'Análisis y Reportes', icon: BarChart3, visible: true }
  ].filter((t) => t.visible);

  const idsVisiblesEscaneos = resultadosHojasOrdenados.map((r) => r.id).filter(Boolean);
  const todosEscaneosMarcados =
    idsVisiblesEscaneos.length > 0 &&
    idsVisiblesEscaneos.every((id) => escaneosSeleccionados.includes(id));

  const hojasSinQrEnVista = resultadosVisiblesEval.filter((r) => {
    const rn = (r.rut || '').trim().toLowerCase();
    return !rn || rn === 'sin qr' || rn === 'sin rut';
  });

  const hojaSinQrActual = hojasSinQrPendientes[indiceHojaSinQr] || null;
  const matchHojaActual = hojaSinQrActual
    ? buscarCoincidenciaAlumnoPorNombreYRut(
      hojaSinQrActual.datosExtraidosIA || { nombre: hojaSinQrActual.nombre, rut: '' },
      estudiantesVisiblesEval
    )
    : { tipo: 'ninguna', candidato: null, motivo: '' };

  const alumnosFiltradosModal = estudiantesVisiblesEval
    .filter((est) => {
      const q = busquedaAlumnoModal.trim().toLowerCase();
      if (!q) return true;
      return (
        (est.nombre || '').toLowerCase().includes(q) ||
        (est.rut || '').toLowerCase().includes(q)
      );
    })
    .sort((a, b) => {
      const aPend = !rutsRendidos.has(a.rut.trim().toLowerCase());
      const bPend = !rutsRendidos.has(b.rut.trim().toLowerCase());
      if (aPend !== bPend) return aPend ? -1 : 1;
      return (a.nombre || '').localeCompare(b.nombre || '', 'es');
    });

  const cursosDisponiblesNuevoAlumno =
    cursosDelNivelActivo.length > 0 ? cursosDelNivelActivo : cursos;

  const prefijoNivelActual = `${colegioActual?.id || profesor?.colegio_id || 'default'}_${anioEscolarActivo}_${nivelEfectivoId || 'global'}_`;
  const autorizacionesDelNivelActual = Object.entries(autorizacionesNivel)
    .filter(([k]) => k.startsWith(prefijoNivelActual))
    .map(([k, funcs]) => {
      const docId = k.replace(prefijoNivelActual, '');
      const docObj = docentesColegio.find((d) => String(d.id) === String(docId));
      return {
        docenteId: docId,
        docenteNombre: docObj?.nombre || docId,
        docenteRol: docObj?.rol || 'docente',
        funciones: Array.isArray(funcs) ? funcs : []
      };
    });

  const etiquetasFuncionesNivel = {
    corregir_alternativas: 'Corregir alternativas',
    cambiar_escala: 'Cambiar escala',
    revisar_blancas_dobles: 'Revisar blancas y dobles',
    revisar_desarrollo: 'Revisar desarrollo / IA',
    subir_pdf_escanear: 'Subir PDF / escanear',
    eliminar_escaneos: 'Eliminar escaneos',
    recalcular_notas: 'Recalcular notas'
  };

  return (
    <div style={{ display: 'flex', minHeight: '100vh', background: 'var(--color-fondo-pastel, #f8fafc)', fontFamily: 'system-ui, -apple-system, sans-serif', color: '#1e293b' }}>
      <Sidebar
        vistaActiva={vistaActiva}
        setVistaActiva={(v) => {
          setModoResultadosNivel(false);
          if (v === 'crear-evaluacion') iniciarNuevaEvaluacion();
          else setVistaActiva(v);
        }}
        niveles={esSuperAdminOrgOMega && nivelesOrganizacion.length > 0 ? nivelesOrganizacion : niveles}
        cursos={esSuperAdminOrgOMega && cursosOrganizacion.length > 0 ? cursosOrganizacion : cursos}
        evaluaciones={evaluacionesVisibles}
        nivelActivoId={nivelActivoId}
        setNivelActivoId={(id) => {
          setNivelActivoId(id);
          setModoResultadosNivel(false);
        }}
        cursoActivoId={cursoActivoId}
        setCursoActivoId={(id) => {
          setCursoActivoId(id);
          setModoResultadosNivel(false);
        }}
        onAbrirEvaluacion={(ev, cId) => abrirEvaluacion(ev, cId, cId ? 'curso' : 'nivel')}
        onAbrirSoporte={() => setSoporteAbierto((prev) => !prev)}
        profesor={profesor}
        colegioActual={colegioActual}
        logoEscuela={colegioActual?.logo_sidebar_url || logoEscuela}
        logoColorColegio={colegioActual?.logo_sidebar_url || colegioActual?.logo_color_url || colegioActual?.logo_url}
        colegiosOrganizacion={colegiosOrganizacion}
        organizacionActual={organizacionActual}
        onSeleccionarColegio={seleccionarColegioEnApp}
        permisos={permisosActivos}
        onCerrarSesion={cerrarSesion}
        aniosDisponibles={aniosDisponibles}
        anioEscolarActivo={anioEscolarActivo}
        onCambiarAnioEscolar={cambiarAnioEscolarActivo}
      />

      <main style={{ flex: 1, padding: '24px', maxWidth: '1100px', margin: '0 auto', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: '16px' }}>
        {vistaActiva === 'inicio' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
            <div
              style={{
                background: 'var(--color-colegio)',
                color: '#ffffff',
                padding: '26px 28px',
                borderRadius: '16px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '16px'
              }}
            >
              <div>
                <div style={{ fontSize: '12px', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.5px', opacity: 0.85 }}>
                  {colegioActual?.nombre || profesor.establecimiento} • Año Escolar {anioEscolarActivo}
                </div>
                <h1 style={{ margin: '4px 0 6px 0', fontSize: '26px', fontWeight: '800' }}>
                  Hola, {profesor.nombre}
                </h1>
                <p style={{ margin: 0, fontSize: '14px', opacity: 0.9 }}>
                  Tienes {cursos.length} curso(s) y {evaluacionesVisibles.length} evaluación(es) en el año escolar {anioEscolarActivo}.
                </p>
              </div>

              {puedeCrearEvaluaciones && (
                <button
                  onClick={() => iniciarNuevaEvaluacion()}
                  style={{
                    background: '#ffffff',
                    color: 'var(--color-colegio)',
                    border: 'none',
                    borderRadius: '10px',
                    padding: '12px 18px',
                    fontWeight: '800',
                    fontSize: '14px',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    boxShadow: '0 4px 12px rgba(0,0,0,0.12)'
                  }}
                >
                  <FilePlus2 size={18} /> Crear Nueva Evaluación
                </button>
              )}
            </div>

            <div>
              <h2 style={{ margin: '0 0 12px 0', fontSize: '17px', color: '#0f172a', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <GraduationCap size={20} style={{ color: 'var(--color-colegio)' }} /> Niveles y Cursos Disponibles ({anioEscolarActivo})
              </h2>

              {niveles.length === 0 ? (
                <div style={{ background: '#ffffff', padding: '20px', borderRadius: '12px', border: '1px solid #cbd5e1', fontSize: '14px', color: '#64748b' }}>
                  Aún no tienes cursos asignados en el año escolar {anioEscolarActivo}.
                </div>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: '14px' }}>
                  {niveles.map((niv) => {
                    const cursosNiv = cursos.filter((c) => c.nivel_id === niv.id);
                    return (
                      <div
                        key={niv.id}
                        onClick={() => {
                          setNivelActivoId(niv.id);
                          setCursoActivoId('');
                          setVistaActiva('panel-nivel');
                        }}
                        className="card-curso-colegio"
                        style={{
                          background: '#ffffff',
                          padding: '18px 20px',
                          borderRadius: '13px',
                          border: '1px solid #cbd5e1',
                          cursor: 'pointer',
                          display: 'flex',
                          flexDirection: 'column',
                          justifyContent: 'space-between',
                          gap: '10px',
                          boxShadow: '0 2px 5px rgba(0,0,0,0.02)'
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span style={{ fontWeight: '800', fontSize: '17px', color: '#0f172a' }}>{niv.nombre}</span>
                          <span className="badge-curso-colegio" style={{ fontSize: '12px', fontWeight: '700', padding: '3px 9px', borderRadius: '999px' }}>
                            {cursosNiv.length} curso{cursosNiv.length === 1 ? '' : 's'}
                          </span>
                        </div>
                        <div style={{ fontSize: '12.5px', color: '#64748b' }}>
                          {cursosNiv.length > 0
                            ? cursosNiv.map((c) => c.nombre).join(' • ')
                            : `Sin cursos en ${anioEscolarActivo}`}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div style={{ background: '#ffffff', padding: '20px', borderRadius: '14px', border: '1px solid #cbd5e1' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
                <h2 style={{ margin: 0, fontSize: '17px', color: '#0f172a', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <FolderOpen size={20} color="#16a34a" /> Evaluaciones Recientes ({anioEscolarActivo})
                </h2>
              </div>

              {evaluacionesVisibles.length === 0 ? (
                <div style={{ padding: '16px', background: '#f8fafc', borderRadius: '9px', fontSize: '14px', color: '#64748b', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                  <span>Aún no hay evaluaciones registradas en el año {anioEscolarActivo}.</span>
                  {puedeCrearEvaluaciones && (
                    <button
                      onClick={() => iniciarNuevaEvaluacion()}
                      className="btn-colegio"
                      style={{ padding: '8px 14px', fontWeight: '700', fontSize: '13px' }}
                    >
                      + Crear evaluación
                    </button>
                  )}
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {evaluacionesVisibles.slice(0, 8).map((ev) => {
                    const cObj = cursos.find((c) => c.id === ev.curso_id);
                    const nObj = niveles.find((n) => n.id === ev.nivel_id);
                    const etiquetaDestino = cObj
                      ? cObj.nombre
                      : nObj
                        ? `Nivel Completo: ${nObj.nombre}`
                        : 'Sin asignar';
                    const deSuAula = esEvaluacionDeSuAula(ev);

                    return (
                      <div
                        key={ev.id}
                        onClick={() =>
                          abrirEvaluacion(
                            ev,
                            ev.curso_id || '',
                            ev.curso_id ? 'curso' : 'nivel'
                          )
                        }
                        style={{
                          padding: '14px 16px',
                          borderRadius: '10px',
                          border: '1px solid #e2e8f0',
                          background: '#f8fafc',
                          cursor: 'pointer',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          flexWrap: 'wrap',
                          gap: '10px'
                        }}
                      >
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                            <strong style={{ fontSize: '15px', color: '#0f172a' }}>{ev.titulo}</strong>
                            {!deSuAula && (
                              <span style={{ background: '#fef3c7', color: '#92400e', fontSize: '11px', fontWeight: '700', padding: '2px 8px', borderRadius: '999px' }}>
                                Supervisión • Prof. {ev.docente_nombre || 'Docente'}
                              </span>
                            )}
                          </div>
                          <div style={{ fontSize: '12.5px', color: '#64748b', marginTop: '2px' }}>
                            {etiquetaDestino} • {ev.asignatura} • {ev.num_preguntas} preguntas
                          </div>
                        </div>
                        <span className="badge-curso-colegio" style={{ padding: '6px 12px', borderRadius: '8px', fontWeight: '700', fontSize: '12.5px' }}>
                          {deSuAula || puedeEditarEvalActual ? 'Gestionar →' : 'Ver Resultados →'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {vistaActiva === 'panel-nivel' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
              <div>
                <div style={{ fontSize: '12px', fontWeight: '700', color: 'var(--color-colegio)', textTransform: 'uppercase' }}>
                  Nivel Escolar • Año {anioEscolarActivo}
                </div>
                <h1 style={{ margin: '2px 0 0 0', fontSize: '24px', color: '#0f172a' }}>
                  {nivelActualObj ? nivelActualObj.nombre : 'Selecciona un Nivel'}
                </h1>
              </div>

              {puedeCrearEvaluaciones && (
                <button
                  onClick={() => iniciarNuevaEvaluacion('', nivelActivoId)}
                  className="btn-colegio"
                  style={{
                    padding: '10px 16px', fontWeight: '700', fontSize: '13.5px',
                    display: 'flex', alignItems: 'center', gap: '7px'
                  }}
                >
                  <FilePlus2 size={17} /> Nueva Evaluación de Nivel ({nivelActualObj?.nombre})
                </button>
              )}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: '16px' }}>
              {cursos
                .filter(
                  (c) =>
                    c.nivel_id === nivelActivoId &&
                    String(c.nombre || '').trim().toLowerCase() !== String(nivelActualObj?.nombre || '').trim().toLowerCase()
                )
                .map((curso) => {
                  const cantEvalsCurso = evaluacionesVisibles.filter(
                    (ev) => ev.curso_id === curso.id || (!ev.curso_id && ev.nivel_id === nivelActivoId)
                  ).length;

                  return (
                    <div
                      key={curso.id}
                      onClick={() => {
                        setCursoActivoId(curso.id);
                        setModoResultadosNivel(false);
                        setVistaActiva('panel-curso');
                      }}
                      className="card-curso-colegio"
                      style={{
                        background: '#ffffff',
                        padding: '22px',
                        borderRadius: '14px',
                        border: '1px solid #cbd5e1',
                        cursor: 'pointer',
                        boxShadow: '0 2px 6px rgba(0,0,0,0.03)',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                        gap: '12px'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <div style={{ width: '42px', height: '42px', borderRadius: '10px', background: 'var(--color-colegio-suave)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                          <GraduationCap size={22} style={{ color: 'var(--color-colegio)' }} />
                        </div>
                        <span className="badge-curso-colegio" style={{ fontSize: '12px', fontWeight: '700', padding: '4px 10px', borderRadius: '999px' }}>
                          {cantEvalsCurso} eval.
                        </span>
                      </div>
                      <div>
                        <h3 style={{ margin: '0 0 4px 0', fontSize: '18px', color: '#0f172a' }}>{curso.nombre}</h3>
                        <p style={{ margin: 0, fontSize: '13px', color: '#64748b' }}>
                          Lista de curso y evaluaciones ({anioEscolarActivo})
                        </p>
                      </div>
                    </div>
                  );
                })}

              {(esSuperAdmin || Boolean(permisosActivos?.crear_cursos) || Boolean(permisosActivos?.gestionar_estructura)) && (
                <div
                  onClick={() => {
                    setCursoActivoId('');
                    setVistaActiva('visor-curso');
                  }}
                  className="card-curso-colegio"
                  style={{
                    background: '#f8fafc',
                    padding: '22px',
                    borderRadius: '14px',
                    border: '2px dashed #94a3b8',
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: '12px'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div style={{ width: '42px', height: '42px', borderRadius: '10px', background: 'var(--color-colegio-suave)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <FilePlus2 size={22} style={{ color: 'var(--color-colegio)' }} />
                    </div>
                    <span className="badge-curso-colegio" style={{ fontSize: '11.5px', fontWeight: '700', padding: '4px 10px', borderRadius: '999px' }}>
                      {cursos.filter(
                        (c) =>
                          c.nivel_id === nivelActivoId &&
                          String(c.nombre || '').trim().toLowerCase() !== String(nivelActualObj?.nombre || '').trim().toLowerCase()
                      ).length === 0 ? 'Sin cursos' : 'Agregar'}
                    </span>
                  </div>
                  <div>
                    <h3 style={{ margin: '0 0 4px 0', fontSize: '18px', color: '#0f172a' }}>Crear curso</h3>
                    <p style={{ margin: 0, fontSize: '13px', color: '#64748b' }}>
                      {cursos.filter(
                        (c) =>
                          c.nivel_id === nivelActivoId &&
                          String(c.nombre || '').trim().toLowerCase() !== String(nivelActualObj?.nombre || '').trim().toLowerCase()
                      ).length === 0
                        ? `Aún no hay cursos en ${nivelActualObj?.nombre || 'este nivel'}. Haz clic para crear uno.`
                        : `Crear otro curso en ${nivelActualObj?.nombre || 'este nivel'}.`}
                    </p>
                  </div>
                </div>
              )}

              <div
                onClick={() => setModoResultadosNivel(!modoResultadosNivel)}
                className="card-curso-colegio"
                style={{
                  background: modoResultadosNivel ? 'var(--color-colegio)' : '#ffffff',
                  color: modoResultadosNivel ? '#ffffff' : '#0f172a',
                  padding: '22px',
                  borderRadius: '14px',
                  cursor: 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: '12px'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div style={{ width: '42px', height: '42px', borderRadius: '10px', background: modoResultadosNivel ? 'rgba(255,255,255,0.2)' : 'var(--color-colegio)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <BarChart3 size={22} color="#ffffff" />
                  </div>
                  <span className="badge-curso-colegio" style={{ fontSize: '11.5px', fontWeight: '700', padding: '4px 10px', borderRadius: '999px' }}>
                    Nivel Completo
                  </span>
                </div>
                <div>
                  <h3 style={{ margin: '0 0 4px 0', fontSize: '18px' }}>Evaluaciones del Nivel</h3>
                  <p style={{ margin: 0, fontSize: '13px', opacity: 0.85 }}>
                    Resultados consolidados y filtro por curso
                  </p>
                </div>
              </div>
            </div>

            {modoResultadosNivel && (
              <div className="acordeon-colegio" style={{ background: '#ffffff', padding: '20px', borderRadius: '12px', border: '1px solid #cbd5e1', marginTop: '6px' }}>
                <h3 style={{ margin: '0 0 12px 0', fontSize: '16px', color: '#0f172a' }}>
                  Evaluaciones Aplicadas a {nivelActualObj?.nombre} ({anioEscolarActivo})
                </h3>
                {(() => {
                  const idsCursosNivel = new Set(cursos.filter((c) => c.nivel_id === nivelActivoId).map((c) => c.id));
                  const evalsNivel = evaluacionesVisibles.filter(
                    (ev) => ev.nivel_id === nivelActivoId || idsCursosNivel.has(ev.curso_id)
                  );
                  if (evalsNivel.length === 0) {
                    return <p style={{ margin: 0, fontSize: '14px', color: '#64748b' }}>Aún no hay evaluaciones registradas en este nivel.</p>;
                  }
                  return (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      {evalsNivel.map((ev) => {
                        const deSuAula = esEvaluacionDeSuAula(ev);
                        return (
                          <div
                            key={ev.id}
                            onClick={() => abrirEvaluacion(ev, '', 'nivel')}
                            style={{
                              padding: '12px 16px', borderRadius: '9px', border: '1px solid #e2e8f0',
                              background: '#f8fafc', cursor: 'pointer', display: 'flex',
                              justifyContent: 'space-between', alignItems: 'center'
                            }}
                          >
                            <div>
                              <strong style={{ fontSize: '15px', color: '#0f172a' }}>{ev.titulo}</strong>
                              <div style={{ fontSize: '12.5px', color: '#64748b' }}>
                                {ev.asignatura} • {ev.num_preguntas} preguntas {!deSuAula && `• Prof. ${ev.docente_nombre || 'Docente'}`}
                              </div>
                            </div>
                            <span style={{ color: 'var(--color-colegio)', fontWeight: '700', fontSize: '13px' }}>
                              Ver Resultados del Nivel →
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>
            )}
          </div>
        )}

        {vistaActiva === 'panel-curso' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <button
                  onClick={() => setVistaActiva('panel-nivel')}
                  style={{
                    background: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '8px',
                    padding: '8px 12px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px',
                    fontWeight: '600', fontSize: '13px', color: '#334155'
                  }}
                >
                  <ArrowLeft size={16} /> Volver a {nivelActualObj?.nombre || 'Nivel'}
                </button>
                <div>
                  <div style={{ fontSize: '12px', fontWeight: '700', color: 'var(--color-colegio)', textTransform: 'uppercase' }}>
                    {nivelActualObj?.nombre} • Año {anioEscolarActivo}
                  </div>
                  <h1 style={{ margin: 0, fontSize: '24px', color: '#0f172a' }}>
                    {cursoActualObj ? cursoActualObj.nombre : 'Curso'}
                  </h1>
                </div>
              </div>

              {cursoActivoId && (esSuperAdmin || Boolean(permisosActivos?.crear_cursos) || Boolean(permisosActivos?.gestionar_estructura)) && (
                <button
                  type="button"
                  onClick={async () => {
                    if (!supabase) return;
                    if (!confirm(`¿Eliminar definitivamente el curso "${cursoActualObj?.nombre || 'este curso'}" y todos sus estudiantes?`)) return;
                    const { error } = await supabase.from('cursos').delete().eq('id', cursoActivoId);
                    if (error) {
                      alert('Error al eliminar curso: ' + error.message);
                      return;
                    }
                    setCursoActivoId('');
                    await cargarEstructuraEscolar(profesor, permisosActivos, anioEscolarActivo, profesor.colegio_id || 'default');
                    setVistaActiva('panel-nivel');
                  }}
                  style={{
                    background: '#fef2f2',
                    color: '#dc2626',
                    border: '1px solid #fecaca',
                    borderRadius: '8px',
                    padding: '8px 14px',
                    cursor: 'pointer',
                    fontWeight: '700',
                    fontSize: '13px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px'
                  }}
                >
                  <Trash2 size={15} /> Eliminar Curso
                </button>
              )}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '20px' }}>
              <div
                onClick={() => setVistaActiva('visor-curso')}
                className="card-curso-colegio"
                style={{
                  background: '#ffffff', padding: '24px', borderRadius: '14px',
                  border: '1px solid #cbd5e1', cursor: 'pointer',
                  display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '16px'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <div style={{ width: '46px', height: '46px', borderRadius: '12px', background: '#f0fdf4', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <Users size={24} color="#16a34a" />
                  </div>
                  <div>
                    <h2 style={{ margin: 0, fontSize: '19px', color: '#0f172a' }}>Lista de Curso</h2>
                    <p style={{ margin: '2px 0 0 0', fontSize: '13px', color: '#64748b' }}>
                      Nómina de estudiantes de {cursoActualObj?.nombre}
                    </p>
                  </div>
                </div>

                <div style={{ padding: '12px 14px', background: '#f0fdf4', borderRadius: '9px', color: '#166534', fontWeight: '700', fontSize: '13.5px', textAlign: 'right' }}>
                  Abrir Nómina de {cursoActualObj?.nombre} →
                </div>
              </div>

              <div className="card-curso-colegio" style={{ background: '#ffffff', padding: '24px', borderRadius: '14px', border: '1px solid #cbd5e1', display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <div style={{ width: '46px', height: '46px', borderRadius: '12px', background: 'var(--color-colegio-suave)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <FolderOpen size={24} style={{ color: 'var(--color-colegio)' }} />
                    </div>
                    <div>
                      <h2 style={{ margin: 0, fontSize: '19px', color: '#0f172a' }}>Evaluaciones</h2>
                      <p style={{ margin: '2px 0 0 0', fontSize: '13px', color: '#64748b' }}>
                        Resultados y gestión solo para {cursoActualObj?.nombre}
                      </p>
                    </div>
                  </div>
                  {puedeCrearEvaluaciones && (
                    <button
                      onClick={() => iniciarNuevaEvaluacion(cursoActivoId, nivelActivoId)}
                      className="btn-colegio"
                      style={{
                        padding: '8px 12px', fontSize: '12.5px', fontWeight: '700',
                        display: 'flex', alignItems: 'center', gap: '5px'
                      }}
                    >
                      <FilePlus2 size={15} /> Crear
                    </button>
                  )}
                </div>

                {(() => {
                  const evalsCurso = evaluacionesVisibles.filter(
                    (ev) => ev.curso_id === cursoActivoId || (!ev.curso_id && ev.nivel_id === nivelActivoId)
                  );
                  if (evalsCurso.length === 0) {
                    return (
                      <div style={{ padding: '16px', background: '#f8fafc', borderRadius: '8px', fontSize: '13.5px', color: '#64748b' }}>
                        Aún no hay evaluaciones registradas para {cursoActualObj?.nombre}.
                      </div>
                    );
                  }
                  return (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      {evalsCurso.map((ev) => {
                        const deSuAula = esEvaluacionDeSuAula(ev);
                        return (
                          <div
                            key={ev.id}
                            onClick={() => abrirEvaluacion(ev, cursoActivoId, 'curso')}
                            style={{
                              padding: '12px 14px', borderRadius: '9px', border: '1px solid #e2e8f0',
                              background: '#f8fafc', cursor: 'pointer', display: 'flex',
                              justifyContent: 'space-between', alignItems: 'center'
                            }}
                          >
                            <div>
                              <div style={{ fontWeight: '700', fontSize: '14.5px', color: '#0f172a' }}>{ev.titulo}</div>
                              <div style={{ fontSize: '12px', color: '#64748b' }}>
                                {ev.asignatura} • {ev.num_preguntas} preg. {!deSuAula && `• Prof. ${ev.docente_nombre || 'Docente'}`}
                              </div>
                            </div>
                            <span style={{ color: 'var(--color-colegio)', fontWeight: '700', fontSize: '13px' }}>Entrar →</span>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>
            </div>
          </div>
        )}

        {vistaActiva === 'perfil' && (
          <div style={{ background: '#ffffff', padding: '24px', borderRadius: '12px', border: '1px solid #e2e8f0', maxWidth: '600px' }}>
            <h2 style={{ margin: '0 0 16px 0', fontSize: '20px', display: 'flex', alignItems: 'center', gap: '10px' }}>
              <User size={24} style={{ color: 'var(--color-colegio)' }} />
              Mi Perfil
            </h2>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '6px' }}>Establecimiento</label>
                <input type="text" disabled value={colegioActual?.nombre || profesor.establecimiento} style={{ width: '100%', padding: '10px', borderRadius: '8px', border: '1px solid #e2e8f0', background: '#f8fafc', color: '#0f172a', fontWeight: '700', boxSizing: 'border-box' }} />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '6px' }}>Correo Institucional</label>
                <input type="text" disabled value={profesor.email} style={{ width: '100%', padding: '10px', borderRadius: '8px', border: '1px solid #e2e8f0', background: '#f8fafc', color: '#64748b', boxSizing: 'border-box' }} />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '6px' }}>Nombre Completo</label>
                <input type="text" value={profesor.nombre} onChange={(e) => setProfesor({ ...profesor, nombre: e.target.value })} style={{ width: '100%', padding: '10px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }} />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '6px' }}>
                  Asignaturas Asignadas (definidas por UTP / Administración)
                </label>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', padding: '10px', borderRadius: '8px', border: '1px solid #e2e8f0', background: '#f8fafc' }}>
                  {asignaturasPerfilUsuario.length > 0 ? (
                    asignaturasPerfilUsuario.map((asig) => (
                      <span
                        key={asig}
                        className="badge-curso-colegio"
                        style={{
                          borderRadius: '999px',
                          padding: '4px 10px',
                          fontSize: '12px',
                          fontWeight: '700'
                        }}
                      >
                        {asig}
                      </span>
                    ))
                  ) : (
                    <span style={{ fontSize: '12.5px', color: '#64748b' }}>Sin asignaturas registradas</span>
                  )}
                </div>
              </div>

              <button
                onClick={async () => {
                  if (supabase && profesor.id) {
                    await supabase
                      .from('perfiles')
                      .update({ nombre: profesor.nombre })
                      .eq('id', profesor.id);
                    await cargarEvaluacionesNube(profesor, permisosActivos);
                    alert('Perfil actualizado correctamente.');
                  }
                }}
                className="btn-colegio"
                style={{
                  marginTop: '8px', padding: '12px', fontWeight: '700',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px'
                }}
              >
                <Save size={18} /> Guardar Cambios de Perfil
              </button>
            </div>

            <form onSubmit={manejarActualizarContrasena} style={{ marginTop: '24px', paddingTop: '20px', borderTop: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <h3 style={{ margin: 0, fontSize: '16px', color: '#0f172a' }}>Cambiar Contraseña</h3>
              <div>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '6px' }}>Nueva contraseña</label>
                <div style={{ position: 'relative' }}>
                  <input
                    type={verNuevaClave ? 'text' : 'password'}
                    minLength={6}
                    value={nuevaClave}
                    onChange={(e) => setNuevaClave(e.target.value)}
                    placeholder="Mínimo 6 caracteres"
                    style={{ width: '100%', padding: '10px 38px 10px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }}
                  />
                  <button
                    type="button"
                    onClick={() => setVerNuevaClave((prev) => !prev)}
                    title={verNuevaClave ? 'Ocultar contraseña' : 'Ver contraseña'}
                    style={estiloBotonOjo}
                  >
                    {verNuevaClave ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '6px' }}>Confirmar nueva contraseña</label>
                <div style={{ position: 'relative' }}>
                  <input
                    type={verConfirmarClave ? 'text' : 'password'}
                    minLength={6}
                    value={confirmarClave}
                    onChange={(e) => setConfirmarClave(e.target.value)}
                    placeholder="Repite la nueva contraseña"
                    style={{ width: '100%', padding: '10px 38px 10px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }}
                  />
                  <button
                    type="button"
                    onClick={() => setVerConfirmarClave((prev) => !prev)}
                    title={verConfirmarClave ? 'Ocultar contraseña' : 'Ver contraseña'}
                    style={estiloBotonOjo}
                  >
                    {verConfirmarClave ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
              </div>
              <button
                type="submit"
                disabled={guardandoClave}
                style={{ background: '#0f172a', color: '#ffffff', border: 'none', borderRadius: '8px', padding: '11px', fontWeight: '700', cursor: guardandoClave ? 'wait' : 'pointer' }}
              >
                {guardandoClave ? 'Actualizando...' : 'Actualizar Contraseña'}
              </button>
            </form>
          </div>
        )}

        {vistaActiva === 'usuarios' && puedeGestionarUsuarios && (
          <GestionUsuarios
            perfilActual={profesor}
            colegioActual={colegioActual}
            anioEscolarActivo={anioEscolarActivo}
            onCambiarAnioEscolar={cambiarAnioEscolarActivo}
            onRecargarColegio={() => cargarDatosColegioNube(profesor.colegio_id || 'default')}
            onColegioActualizado={(colActualizado) => {
              if (colActualizado) {
                setColegioActual((prev) => ({ ...prev, ...colActualizado }));
                const nuevoLogo = colActualizado.logo_hojas_url || colActualizado.logo_url;
                if (nuevoLogo !== undefined) setLogoEscuela(nuevoLogo);
              }
            }}
            permisos={permisosActivos}
            onPermisosActualizados={(nuevaMatriz) => {
              const normalizada = normalizarMatrizPermisos(nuevaMatriz);
              setPermisosActivos(obtenerPermisosRol(normalizada, profesor.rol));
            }}
          />
        )}

        {vistaActiva === 'visor-curso' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {cursoActivoId && (
              <div>
                <button
                  onClick={() => setVistaActiva('panel-curso')}
                  style={{
                    background: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '8px',
                    padding: '8px 12px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px',
                    fontWeight: '600', fontSize: '13px', color: '#334155'
                  }}
                >
                  <ArrowLeft size={16} /> Volver a {cursoActualObj?.nombre || 'Curso'}
                </button>
              </div>
            )}
            <VisorCurso
              niveles={niveles}
              cursos={cursos}
              cursoActivoId={cursoActivoId}
              setCursoActivoId={setCursoActivoId}
              permisos={permisosActivos}
              esAdmin={esSuperAdmin}
              anioEscolarActivo={anioEscolarActivo}
              colegioId={profesor.colegio_id || 'default'}
              onCambiarAnioEscolar={cambiarAnioEscolarActivo}
              onRecargarEstructura={() => cargarEstructuraEscolar(profesor, permisosActivos, anioEscolarActivo, profesor.colegio_id || 'default')}
            />
          </div>
        )}

        {vistaActiva === 'crear-evaluacion' && puedeCrearEvaluaciones && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            <div style={{ background: '#ffffff', padding: '24px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '16px' }}>
                <h2 style={{ margin: 0, fontSize: '20px' }}>
                  Crear Nueva Evaluación (Año {anioEscolarActivo})
                </h2>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '6px' }}>Título de la Evaluación</label>
                  <input
                    type="text"
                    placeholder="Ej: Prueba Unidad 2 - Álgebra"
                    value={config.tituloPrueba}
                    onChange={(e) => setConfig({ ...config, tituloPrueba: e.target.value })}
                    style={{ width: '100%', padding: '10px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '6px' }}>
                    Nivel completo o Curso ({anioEscolarActivo})
                  </label>
                  <select
                    value={valorSelectDestino}
                    onChange={(e) => manejarCambioDestinoEvaluacion(e.target.value)}
                    style={{ width: '100%', padding: '10px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box', fontWeight: '600' }}
                  >
                    <option value="">-- Seleccionar nivel o curso --</option>
                    {esSuperAdminOrgOMega && colegiosOrganizacion.length > 1 && nombresNivelesOrganizacion.length > 0 && (
                      <optgroup label={`Organización (${organizacionActual?.nombre || 'Red'}) — Todos los colegios`}>
                        {nombresNivelesOrganizacion.map((nomNiv) => (
                          <option key={`orgniv-${nomNiv}`} value={`orgnivel:${nomNiv}`}>
                            Todos los colegios — Nivel {nomNiv} ({colegiosOrganizacion.length} colegios)
                          </option>
                        ))}
                      </optgroup>
                    )}
                    <optgroup label="Aplicar a Nivel Completo (todos sus cursos)">
                      {niveles.map((n) => {
                        const cantCursos = cursos.filter((c) => c.nivel_id === n.id).length;
                        return (
                          <option key={`niv-${n.id}`} value={`nivel:${n.id}`}>
                            Nivel Completo: {n.nombre} ({cantCursos} curso{cantCursos === 1 ? '' : 's'})
                          </option>
                        );
                      })}
                    </optgroup>
                    <optgroup label={`Aplicar a un Curso Específico (${anioEscolarActivo})`}>
                      {cursos.map((c) => {
                        const niv = niveles.find((n) => n.id === c.nivel_id);
                        return (
                          <option key={c.id} value={c.id}>
                            {niv ? `${niv.nombre} — ` : ''}{c.nombre}
                          </option>
                        );
                      })}
                    </optgroup>
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '6px' }}>Asignatura (Currículo MINEDUC)</label>
                  <select
                    value={config.asignatura}
                    onChange={(e) => setConfig({ ...config, asignatura: e.target.value })}
                    style={{ width: '100%', padding: '10px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box', fontWeight: '600', background: '#ffffff' }}
                  >
                    {asignaturasPerfilUsuario.length > 0 && (
                      <optgroup label="Mis Asignaturas Asignadas">
                        {asignaturasPerfilUsuario.map((asig) => (
                          <option key={`mia-${asig}`} value={asig}>
                            {asig}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    <optgroup label={`Asignaturas del Nivel ${nivelActivoNombre || ''}`}>
                      {asignaturasDisponiblesCrear
                        .filter((a) => !asignaturasPerfilUsuario.includes(a))
                        .map((asig) => (
                          <option key={`niv-${asig}`} value={asig}>
                            {asig}
                          </option>
                        ))}
                    </optgroup>
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '6px' }}>Alternativas por Ítem</label>
                  <select
                    value={config.alternativas}
                    onChange={(e) => setConfig({ ...config, alternativas: e.target.value })}
                    style={{ width: '100%', padding: '10px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }}
                  >
                    <option value="ABCD">4 opciones (A - B - C - D)</option>
                    <option value="ABCDE">5 opciones (A - B - C - D - E)</option>
                    <option value="ABC">3 opciones (A - B - C)</option>
                  </select>
                </div>
              </div>
            </div>

            <PautaEditor
              config={config}
              setConfig={setConfig}
              nivelNombre={nivelActivoNombre}
              asignaturaNombre={config.asignatura}
            />

            <button
              onClick={() => guardarEvaluacionNube(false)}
              className="btn-colegio"
              style={{
                width: '100%', padding: '14px', fontSize: '16px', fontWeight: '700',
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px'
              }}
            >
              <Cloud size={20} />
              Guardar Evaluación ({anioEscolarActivo})
            </button>
          </div>
        )}

        {vistaActiva === 'detalle-evaluacion' && config.id && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            {creadorEsRangoSuperior && (
              <div style={{ background: '#fffbeb', border: '1px solid #fcd34d', color: '#92400e', padding: '12px 16px', borderRadius: '10px', display: 'flex', alignItems: 'center', gap: '10px', fontSize: '13.5px' }}>
                <ShieldAlert size={18} color="#d97706" />
                <span>
                  <strong>Evaluación de rango superior:</strong> Creada por <strong>{config.docenteNombre || 'superior'}</strong>. No puedes editar ni eliminar la evaluación o pauta salvo autorización puntual en el nivel.
                </span>
              </div>
            )}

            {hojasSinQrEnVista.length > 0 && puedeCorregirManualActual && (
              <div
                style={{
                  background: '#fef2f2',
                  border: '1px solid #fecaca',
                  color: '#991b1b',
                  padding: '12px 16px',
                  borderRadius: '10px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '10px',
                  fontSize: '13.5px'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <AlertCircle size={18} color="#dc2626" />
                  <span>
                    Hay <strong>{hojasSinQrEnVista.length} hoja(s) escaneada(s) sin QR</strong> pendientes de asignar a un estudiante.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => abrirAsistenteHojasSinQr(resultadosVisiblesEval)}
                  style={{
                    background: '#dc2626',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '8px',
                    padding: '7px 14px',
                    fontSize: '12.5px',
                    fontWeight: '700',
                    cursor: 'pointer'
                  }}
                >
                  Asignar Hojas Ahora ({hojasSinQrEnVista.length})
                </button>
              </div>
            )}

            <div style={{ background: '#ffffff', padding: '18px 20px', borderRadius: '12px', border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <button
                    onClick={() => {
                      if (contextoAperturaEval === 'curso' && cursoActivoId) setVistaActiva('panel-curso');
                      else if (nivelActivoId) setVistaActiva('panel-nivel');
                      else setVistaActiva('inicio');
                    }}
                    style={{
                      background: '#f1f5f9', border: 'none', borderRadius: '8px',
                      padding: '8px 12px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '5px',
                      fontWeight: '600', fontSize: '13px', color: '#334155'
                    }}
                  >
                    <ArrowLeft size={15} /> Volver
                  </button>
                  <div>
                    <div style={{ fontSize: '11.5px', fontWeight: '700', color: 'var(--color-colegio)', textTransform: 'uppercase' }}>
                      {contextoAperturaEval === 'curso' && cursoActualObj
                        ? `Vista Exclusiva Curso: ${cursoActualObj.nombre}`
                        : `Vista Nivel Completo: ${nivelActivoNombre}`} • {config.asignatura} • Año {anioEscolarActivo}
                    </div>
                    <h2 style={{ margin: 0, fontSize: '19px', color: '#0f172a' }}>{config.tituloPrueba}</h2>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                  {contextoAperturaEval === 'nivel' && cursosDelNivelActivo.length > 0 && (
                    <div className="badge-curso-colegio" style={{ display: 'flex', alignItems: 'center', gap: '6px', borderRadius: '8px', padding: '5px 10px' }}>
                      <Filter size={14} />
                      <select
                        value={filtroCursoEnNivel}
                        onChange={(e) => {
                          setFiltroCursoEnNivel(e.target.value);
                          setEscaneosSeleccionados([]);
                        }}
                        style={{ border: 'none', background: 'transparent', fontSize: '13px', fontWeight: '700', color: 'inherit', cursor: 'pointer', outline: 'none' }}
                      >
                        <option value="TODOS">Todos los cursos ({nivelActivoNombre})</option>
                        {cursosDelNivelActivo.map((c) => (
                          <option key={c.id} value={c.id}>
                            Solo {c.nombre}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {puedeAutorizarEnNivelActual && (
                    <button
                      type="button"
                      onClick={() => {
                        if (!docenteAutorizarId && docentesColegio.length > 0) {
                          const primerDoc = docentesColegio.find((d) => d.id !== profesor.id) || docentesColegio[0];
                          setDocenteAutorizarId(primerDoc?.id || '');
                        }
                        setModalAutorizacionNivelAbierto(true);
                      }}
                      style={{
                        display: 'flex', alignItems: 'center', gap: '6px',
                        padding: '8px 12px', borderRadius: '8px', border: '1px solid #c4b5fd',
                        background: '#f5f3ff', color: '#5b21b6', fontWeight: '700', cursor: 'pointer', fontSize: '12.5px'
                      }}
                    >
                      <KeyRound size={15} /> Autorizar Nivel
                    </button>
                  )}

                  <button
                    onClick={() => imprimirHojasPDF(estudiantesActivos, cursoFiltroObj ? `_${cursoFiltroObj.nombre.replace(/\s+/g, '_')}` : '')}
                    className="btn-colegio"
                    style={{
                      display: 'flex', alignItems: 'center', gap: '6px',
                      padding: '8px 12px', fontWeight: '700', fontSize: '13px'
                    }}
                  >
                    <Printer size={15} />
                    Imprimir ({estudiantesActivos.length})
                  </button>

                  {puedeCrearEvaluaciones && (
                    <button
                      type="button"
                      onClick={duplicarEvaluacionAlAnioActivo}
                      title="Clonar esta evaluación como plantilla limpia"
                      style={{
                        display: 'flex', alignItems: 'center', gap: '5px',
                        padding: '8px 12px', borderRadius: '8px', border: '1px solid #cbd5e1',
                        background: '#f8fafc', color: '#334155', fontWeight: '700', cursor: 'pointer', fontSize: '13px'
                      }}
                    >
                      <Copy size={14} /> Duplicar Pauta
                    </button>
                  )}

                 {puedeBorrarEvalActual && (
                    <button
                      onClick={eliminarEvaluacion}
                      style={{
                        display: 'flex', alignItems: 'center', gap: '6px',
                        padding: '8px 10px', borderRadius: '8px', border: '1px solid #fecaca',
                        background: '#fef2f2', color: '#dc2626', fontWeight: '700', cursor: 'pointer', fontSize: '13px'
                      }}
                    >
                      <Trash2 size={15} />
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              {pestanasEvalDisponibles.map((tab) => {
                const Icono = tab.icon;
                const activo = subVistaEval === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setSubVistaEval(tab.id)}
                    style={{
                      display: 'flex', alignItems: 'center', gap: '6px', padding: '9px 14px',
                      borderRadius: '8px', border: 'none', cursor: 'pointer', fontWeight: '600', fontSize: '13px',
                      background: activo ? 'var(--color-colegio)' : '#e2e8f0',
                      color: activo ? '#ffffff' : '#334155'
                    }}
                  >
                    <Icono size={16} />
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {subVistaEval === 'avance' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                {!tieneDestinoAsignado ? (
                  <div style={{ background: '#fffbeb', border: '1px solid #fde68a', color: '#92400e', padding: '16px', borderRadius: '12px', fontSize: '14px' }}>
                    <strong>Esta evaluación aún no tiene un curso o nivel asignado.</strong>
                  </div>
                ) : (
                  <>
                    <div
                      onClick={() => setMostrarPendientesDetalle(!mostrarPendientesDetalle)}
                      className="card-curso-colegio"
                      style={{
                        background: '#ffffff', padding: '24px', borderRadius: '14px',
                        border: '2px solid #cbd5e1', cursor: 'pointer',
                        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                        flexWrap: 'wrap', gap: '20px'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '24px', flexWrap: 'wrap' }}>
                        <div style={{ position: 'relative', width: '112px', height: '112px' }}>
                          <svg width="112" height="112" style={{ transform: 'rotate(-90deg)' }}>
                            <circle cx="56" cy="56" r={radio} stroke="#e2e8f0" strokeWidth="12" fill="transparent" />
                            <circle
                              cx="56"
                              cy="56"
                              r={radio}
                              stroke={porcentajeAvance === 100 ? '#16a34a' : 'var(--color-colegio)'}
                              strokeWidth="12"
                              strokeDasharray={circunferencia}
                              strokeDashoffset={trazoCompletado}
                              strokeLinecap="round"
                              fill="transparent"
                            />
                          </svg>
                          <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: '800', fontSize: '20px', color: '#0f172a' }}>
                            {porcentajeAvance}%
                          </div>
                        </div>

                        <div>
                          <div style={{ fontSize: '12px', fontWeight: '700', color: 'var(--color-colegio)', textTransform: 'uppercase' }}>
                            Cobertura {cursoFiltroObj ? `(${cursoFiltroObj.nombre})` : `(Nivel ${nivelActivoNombre})`}
                          </div>
                          <h3 style={{ margin: '4px 0', fontSize: '20px', color: '#0f172a' }}>
                            {estudiantesRendidos.length} de {totalActivos} estudiantes ya rindieron
                          </h3>
                          <p style={{ margin: 0, fontSize: '14px', color: '#64748b' }}>
                            {estudiantesPendientes.length === 0
                              ? '¡Completo! Todos los estudiantes activos tienen su hoja escaneada.'
                              : `Faltan ${estudiantesPendientes.length} estudiante(s) por rendir.`}
                            {estudiantesEximidos.length > 0 && ` (${estudiantesEximidos.length} eximido(s)).`}
                          </p>
                        </div>
                      </div>

                      {estudiantesPendientes.length > 0 && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            imprimirHojasPDF(estudiantesPendientes, '_Pendientes');
                          }}
                          style={{
                            background: '#ea580c', color: 'white', border: 'none', borderRadius: '10px',
                            padding: '12px 18px', fontWeight: '700', cursor: 'pointer',
                            display: 'flex', alignItems: 'center', gap: '8px', fontSize: '14px'
                          }}
                        >
                          <Printer size={18} />
                          Imprimir Pendientes ({estudiantesPendientes.length})
                        </button>
                      )}
                    </div>

                    {mostrarPendientesDetalle && (
                      <div className="acordeon-colegio" style={{ background: '#ffffff', padding: '20px', borderRadius: '12px', border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: '20px' }}>
                        <div>
                          <h4 style={{ margin: '0 0 12px 0', fontSize: '16px', display: 'flex', alignItems: 'center', gap: '8px', color: '#c2410c' }}>
                            <AlertCircle size={18} />
                            Estudiantes Pendientes / Ausentes ({estudiantesPendientes.length})
                          </h4>

                          {estudiantesPendientes.length === 0 ? (
                            <div style={{ padding: '14px', background: '#f0fdf4', color: '#166534', borderRadius: '8px', fontSize: '14px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <CheckCircle2 size={18} /> No hay estudiantes pendientes.
                            </div>
                          ) : (
                            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '14px' }}>
                              <thead style={{ background: '#fff7ed' }}>
                                <tr>
                                  <th style={{ padding: '10px', textAlign: 'left', borderBottom: '1px solid #fed7aa' }}>RUT</th>
                                  <th style={{ padding: '10px', textAlign: 'left', borderBottom: '1px solid #fed7aa' }}>Nombre Estudiante</th>
                                  <th style={{ padding: '10px', textAlign: 'left', borderBottom: '1px solid #fed7aa' }}>Curso</th>
                                  <th style={{ padding: '10px', textAlign: 'right', borderBottom: '1px solid #fed7aa' }}>Acciones</th>
                                </tr>
                              </thead>
                              <tbody>
                                {estudiantesPendientes.map((est) => (
                                  <tr key={est.rut} style={{ borderBottom: '1px solid #f1f5f9' }}>
                                    <td style={{ padding: '9px 10px', fontFamily: 'monospace' }}>{est.rut}</td>
                                    <td style={{ padding: '9px 10px', fontWeight: '600' }}>{est.nombre}</td>
                                    <td style={{ padding: '9px 10px', color: '#64748b' }}>{est.curso_nombre || '-'}</td>
                                    <td style={{ padding: '9px 10px', textAlign: 'right', display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                                      {puedeEximirActual && (
                                        <button
                                          onClick={() => toggleEximirEstudiante(est.rut)}
                                          style={{ background: '#f1f5f9', color: '#475569', border: '1px solid #cbd5e1', borderRadius: '6px', padding: '5px 10px', cursor: 'pointer', fontSize: '12px', fontWeight: '600', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                                        >
                                          <UserX size={14} /> Eximir
                                        </button>
                                      )}
                                      <button
                                        onClick={() => imprimirHojasPDF([est], `_${est.rut}`)}
                                        className="badge-curso-colegio"
                                        style={{ borderRadius: '6px', padding: '5px 10px', cursor: 'pointer', fontSize: '12px', fontWeight: '600', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                                      >
                                        <FileDown size={14} /> Hoja
                                      </button>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          )}
                        </div>

                        {estudiantesEximidos.length > 0 && (
                          <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: '16px' }}>
                            <h4 style={{ margin: '0 0 10px 0', fontSize: '15px', display: 'flex', alignItems: 'center', gap: '8px', color: '#475569' }}>
                              <UserX size={17} /> Estudiantes Eximidos ({estudiantesEximidos.length})
                            </h4>
                            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '14px' }}>
                              <tbody>
                                {estudiantesEximidos.map((est) => (
                                  <tr key={est.rut} style={{ borderBottom: '1px solid #f1f5f9', background: '#f8fafc' }}>
                                    <td style={{ padding: '8px 10px', fontFamily: 'monospace', color: '#64748b' }}>{est.rut}</td>
                                    <td style={{ padding: '8px 10px', color: '#64748b', textDecoration: 'line-through' }}>{est.nombre}</td>
                                    <td style={{ padding: '8px 10px', textAlign: 'right' }}>
                                      {puedeEximirActual && (
                                        <button
                                          onClick={() => toggleEximirEstudiante(est.rut)}
                                          style={{ background: '#ecfdf5', color: '#047857', border: '1px solid #a7f3d0', borderRadius: '6px', padding: '5px 10px', cursor: 'pointer', fontSize: '12px', fontWeight: '600', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                                        >
                                          <UserCheck size={14} /> Deseximir
                                        </button>
                                      )}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {subVistaEval === 'imprimir' && (
              <div style={{ background: '#ffffff', padding: '20px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '16px' }}>
                  <div>
                    <h3 style={{ margin: 0, fontSize: '17px' }}>Nómina de Impresión de Hojas de Respuestas</h3>
                    <div style={{ fontSize: '12.5px', color: '#64748b', marginTop: '3px' }}>
                      Logo institucional: <strong>{logoEscuela ? 'Activo (Compartido)' : 'Sin logo'}</strong>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                    <button
                      onClick={() => {
                        const lista = estudiantesVisiblesEval.filter((e) => seleccionadosImprimir.includes(e.rut));
                        imprimirHojasPDF(lista);
                      }}
                      style={{ background: '#16a34a', color: 'white', border: 'none', borderRadius: '8px', padding: '10px 18px', fontWeight: '700', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px' }}
                    >
                      <FileDown size={18} /> Descargar PDF ({estudiantesVisiblesEval.filter((e) => seleccionadosImprimir.includes(e.rut)).length})
                    </button>

                    <div className="badge-curso-colegio" style={{ display: 'inline-flex', alignItems: 'center', borderRadius: '8px', overflow: 'hidden' }}>
                      <button
                        type="button"
                        onClick={() => imprimirHojasBlancasPDF(cantidadHojasBlancas)}
                        style={{
                          background: 'transparent',
                          color: 'inherit',
                          border: 'none',
                          padding: '10px 14px',
                          fontWeight: '700',
                          fontSize: '13.5px',
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '7px'
                        }}
                      >
                        <FileDown size={17} />
                        Descargar hoja en blanco ({cantidadHojasBlancas})
                      </button>

                      <div style={{ display: 'flex', alignItems: 'center', borderLeft: '1px solid var(--color-colegio-borde)', background: '#ffffff', padding: '0 6px', gap: '4px' }}>
                        <span style={{ fontSize: '13px', fontWeight: '800', color: '#0f172a', minWidth: '16px', textAlign: 'center' }}>
                          {cantidadHojasBlancas}
                        </span>
                        <div style={{ display: 'flex', flexDirection: 'column' }}>
                          <button
                            type="button"
                            onClick={() => setCantidadHojasBlancas((prev) => Math.min(6, prev + 1))}
                            title="Aumentar cantidad (máx. 6)"
                            style={{ background: 'transparent', border: 'none', padding: '1px 2px', cursor: 'pointer', color: 'var(--color-colegio)', display: 'flex', alignItems: 'center' }}
                          >
                            <ChevronUp size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setCantidadHojasBlancas((prev) => Math.max(1, prev - 1))}
                            title="Disminuir cantidad (mín. 1)"
                            style={{ background: 'transparent', border: 'none', padding: '1px 2px', cursor: 'pointer', color: 'var(--color-colegio)', display: 'flex', alignItems: 'center' }}
                          >
                            <ChevronDown size={13} />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {puedeAgregarEstudiantesActual && (
                  <form onSubmit={agregarEstudianteAEvaluacion} style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '16px' }}>
                    <input type="text" placeholder="RUT alumno nuevo" value={rutExtra} onChange={(e) => setRutExtra(e.target.value)} style={{ width: '170px', padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1' }} />
                    <input type="text" placeholder="Nombre completo" value={nombreExtra} onChange={(e) => setNombreExtra(e.target.value)} style={{ flex: 1, minWidth: '200px', padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1' }} />
                    <button type="submit" className="btn-colegio" style={{ padding: '8px 14px', fontWeight: '600', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <UserPlus size={16} /> Agregar al Curso
                    </button>
                  </form>
                )}

                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '14px' }}>
                  <thead style={{ background: '#f1f5f9' }}>
                    <tr>
                      <th style={{ padding: '10px', width: '40px', textAlign: 'center' }}>
                        <button
                          onClick={() => {
                            const rutsVisibles = estudiantesVisiblesEval.map((e) => e.rut);
                            const todosMarcados = rutsVisibles.every((r) => seleccionadosImprimir.includes(r));
                            if (todosMarcados) setSeleccionadosImprimir((prev) => prev.filter((r) => !rutsVisibles.includes(r)));
                            else setSeleccionadosImprimir((prev) => Array.from(new Set([...prev, ...rutsVisibles])));
                          }}
                          style={{ background: 'transparent', border: 'none', cursor: 'pointer' }}
                        >
                          {estudiantesVisiblesEval.length > 0 && estudiantesVisiblesEval.every((e) => seleccionadosImprimir.includes(e.rut))
                            ? <CheckSquare size={18} style={{ color: 'var(--color-colegio)' }} />
                            : <Square size={18} color="#64748b" />}
                        </button>
                      </th>
                      <th style={{ padding: '10px', textAlign: 'left' }}>RUT</th>
                      <th style={{ padding: '10px', textAlign: 'left' }}>Estudiante</th>
                      <th style={{ padding: '10px', textAlign: 'left' }}>Curso</th>
                      <th style={{ padding: '10px', textAlign: 'center' }}>Estado</th>
                      {puedeEximirActual && <th style={{ padding: '10px', textAlign: 'center' }}>Eximir</th>}
                      {puedeEliminarEstudiantesActual && <th style={{ padding: '10px', textAlign: 'center' }}>Quitar</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {estudiantesVisiblesEval.map((est) => {
                      const marcado = seleccionadosImprimir.includes(est.rut);
                      const yaRindio = rutsRendidos.has(est.rut.trim().toLowerCase());
                      const esEximido = eximidosSet.has(est.rut.trim().toLowerCase());
                      return (
                        <tr key={est.rut} style={{ borderBottom: '1px solid #f1f5f9', opacity: esEximido ? 0.65 : 1 }}>
                          <td style={{ padding: '8px 10px', textAlign: 'center' }}>
                            <button onClick={() => setSeleccionadosImprimir((prev) => prev.includes(est.rut) ? prev.filter((r) => r !== est.rut) : [...prev, est.rut])} style={{ background: 'transparent', border: 'none', cursor: 'pointer' }}>
                              {marcado ? <CheckSquare size={17} style={{ color: 'var(--color-colegio)' }} /> : <Square size={17} color="#94a3b8" />}
                            </button>
                          </td>
                          <td style={{ padding: '8px 10px', fontFamily: 'monospace' }}>{est.rut}</td>
                          <td style={{ padding: '8px 10px', fontWeight: '500' }}>{est.nombre}</td>
                          <td style={{ padding: '8px 10px', color: '#64748b' }}>{est.curso_nombre || '-'}</td>
                          <td style={{ padding: '8px 10px', textAlign: 'center' }}>
                            <span style={{ padding: '3px 8px', borderRadius: '999px', fontSize: '12px', fontWeight: '600', background: esEximido ? '#e2e8f0' : yaRindio ? '#dcfce7' : '#ffedd5', color: esEximido ? '#475569' : yaRindio ? '#166534' : '#9a3412' }}>
                              {esEximido ? 'Eximido' : yaRindio ? 'Rindió' : 'Pendiente'}
                            </span>
                          </td>
                          {puedeEximirActual && (
                            <td style={{ padding: '8px 10px', textAlign: 'center' }}>
                              <button onClick={() => toggleEximirEstudiante(est.rut)} style={{ background: 'transparent', border: '1px solid #cbd5e1', borderRadius: '6px', padding: '3px 8px', fontSize: '11px', fontWeight: '600', cursor: 'pointer' }}>
                                {esEximido ? 'Deseximir' : 'Eximir'}
                              </button>
                            </td>
                          )}
                          {puedeEliminarEstudiantesActual && (
                            <td style={{ padding: '8px 10px', textAlign: 'center' }}>
                              <button onClick={() => quitarEstudianteDeEvaluacion(est.rut)} style={{ background: 'transparent', border: 'none', color: '#ef4444', cursor: 'pointer' }}>
                                <Trash2 size={15} />
                              </button>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {subVistaEval === 'escanear' && puedeEscanearEvalActual && (
              <div style={{ background: '#ffffff', padding: '20px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '16px' }}>
                  <h3 style={{ margin: 0, fontSize: '18px' }}>Escanear Hoja de Respuestas o Subir PDF</h3>

                  {resultadosVisiblesEval.length > 0 && (
                    <button
                      onClick={() => descargarHojasCorregidasPDF(resultadosHojasOrdenados, cursoFiltroObj ? `_${cursoFiltroObj.nombre.replace(/\s+/g, '_')}` : '', true)}
                      style={{
                        background: '#0f172a', color: '#ffffff', border: 'none', borderRadius: '8px',
                        padding: '9px 14px', fontSize: '13px', fontWeight: '700', cursor: 'pointer',
                        display: 'flex', alignItems: 'center', gap: '6px'
                      }}
                    >
                      <FileDown size={16} /> Descargar Todas las Corregidas ({resultadosVisiblesEval.length})
                    </button>
                  )}
                </div>

                <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
                  <button
                    type="button"
                    disabled={true}
                    title="Estamos preparando el nuevo motor de escaneo móvil"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '9px',
                      background: '#e2e8f0',
                      color: '#64748b',
                      border: '1px solid #cbd5e1',
                      padding: '12px 18px',
                      borderRadius: '10px',
                      cursor: 'not-allowed',
                      fontWeight: '700',
                      fontSize: '14.5px'
                    }}
                  >
                    <Camera size={19} />
                    Escanear con Cámara (Celular) — Próximamente
                  </button>

                  <label
                    className="btn-colegio"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '9px',
                      background: procesando ? '#94a3b8' : 'var(--color-colegio)',
                      padding: '12px 18px',
                      borderRadius: '10px',
                      cursor: procesando ? 'wait' : 'pointer',
                      fontWeight: '700',
                      fontSize: '14.5px'
                    }}
                  >
                    <Upload size={19} />
                    {procesando ? (progresoLote || 'Procesando...') : 'Subir Foto o PDF Escaneado'}
                    <input
                      type="file"
                      accept="image/*,application/pdf"
                      multiple
                      onChange={manejarEscaneo}
                      disabled={procesando}
                      style={{ display: 'none' }}
                    />
                  </label>
                </div>

                {camaraAbierta && (
                  <CamaraOMR
                    tituloPrueba={config.tituloPrueba}
                    onCerrar={() => setCamaraAbierta(false)}
                    onCapturarImagen={(fileCapturado) => {
                      setCamaraAbierta(false);
                      manejarEscaneo({ target: { files: [fileCapturado], value: '' } });
                    }}
                  />
                )}
              </div>
            )}

            {subVistaEval === 'pauta' && (puedeEditarEvalActual || puedeCambiarEscalaActual) && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <PautaEditor
                  config={config}
                  setConfig={setConfig}
                  nivelNombre={nivelActivoNombre}
                  asignaturaNombre={config.asignatura}
                  puedeEditarPauta={puedeEditarEvalActual}
                  puedeEditarEscala={puedeCambiarEscalaActual}
                />
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '12px' }}>
                  {(puedeEditarEvalActual || puedeCambiarEscalaActual) && (
                    <button
                      onClick={() => guardarEvaluacionNube(false)}
                      disabled={recalculando}
                      className="btn-colegio"
                      style={{
                        padding: '12px', fontWeight: '700',
                        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px'
                      }}
                    >
                      <Save size={18} /> Solo Guardar Pauta
                    </button>
                  )}

                  {puedeRecalcularNotasActual && (
                    <button
                      onClick={() => guardarEvaluacionNube(true)}
                      disabled={recalculando}
                      style={{
                        background: '#16a34a', color: 'white', border: 'none', borderRadius: '8px',
                        padding: '12px', fontWeight: '700', cursor: recalculando ? 'wait' : 'pointer',
                        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px',
                        boxShadow: '0 2px 6px rgba(22,163,74,0.25)'
                      }}
                    >
                      <RefreshCw size={18} />
                      {recalculando
                        ? 'Recalculando notas...'
                        : `Guardar y Recalcular Notas (${resultadosCurso.length} alumnos)`}
                    </button>
                  )}
                </div>
              </div>
            )}

            {subVistaEval === 'analisis' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <AnalisisPanel
                  resultados={resultadosVisiblesEval}
                  config={config}
                  puedeEditar={puedeCorregirManualActual}
                  puedeEditarRespuestas={puedeCorregirManualActual}
                  puedeRevisarDudas={puedeRevisarDudasActual}
                  puedeRevisarIa={puedeRevisarIaActual}
                  esVistaNivelCompleto={!cursoFiltroEfectivo}
                  colegiosComparativa={
                    Boolean(permisosActivos?.ver_grafico_comparativo_colegios) || esJefeDeptoHaciaArriba
                      ? colegiosOrganizacion
                      : []
                  }
                  organizacionNombre={organizacionActual?.nombre || ''}
                  onSeleccionarColegio={seleccionarColegioEnApp}
                  onActualizarRespuesta={async (resultadoId, nuevasRespuestas) => {
                    const calificacion = evaluarRespuestasConPauta(nuevasRespuestas, config);
                    let imagenBaseActual = resultadosCurso.find((r) => r.id === resultadoId)?.imagenProcesada || null;

                    if (!imagenBaseActual && supabase && resultadoId) {
                      const { data: filaImg } = await supabase
                        .from('resultados')
                        .select('imagen_corregida')
                        .eq('id', resultadoId)
                        .maybeSingle();
                      imagenBaseActual = filaImg?.imagen_corregida || null;
                    }

                    const nuevaImagenProcesada = imagenBaseActual
                      ? await actualizarAnotacionesImagenOMR(
                        imagenBaseActual,
                        nuevasRespuestas,
                        config
                      )
                      : null;

                    if (supabase && resultadoId) {
                      const updatePayload = {
                        respuestas_alumno: nuevasRespuestas,
                        puntaje_obtenido: calificacion.puntosObtenidos,
                        puntaje_total: calificacion.puntosTotales,
                        porcentaje: calificacion.porcentaje,
                        nota: calificacion.nota
                      };
                      if (nuevaImagenProcesada) {
                        updatePayload.imagen_corregida = nuevaImagenProcesada;
                      }

                      const { error } = await supabase
                        .from('resultados')
                        .update(updatePayload)
                        .eq('id', resultadoId);

                      if (error) {
                        alert('Error al guardar cambio: ' + error.message);
                        return null;
                      }
                    }

                    setResultadosCurso((prev) =>
                      prev.map((r) =>
                        r.id === resultadoId
                          ? {
                            ...r,
                            respuestas: nuevasRespuestas,
                            puntaje: calificacion.puntosObtenidos,
                            total: calificacion.puntosTotales,
                            porcentaje: calificacion.porcentaje,
                            nota: calificacion.nota,
                            imagenProcesada: nuevaImagenProcesada || r.imagenProcesada
                          }
                          : r
                      )
                    );

                    return {
                      puntaje: calificacion.puntosObtenidos,
                      total: calificacion.puntosTotales,
                      porcentaje: calificacion.porcentaje,
                      nota: calificacion.nota
                    };
                  }}
                />

                <div className="acordeon-colegio" style={{ background: '#ffffff', padding: '20px 24px', borderRadius: '14px', border: '1px solid #e2e8f0' }}>
                  <button
                    type="button"
                    onClick={() => setHojasDevolucionAbierto((prev) => !prev)}
                    className={hojasDevolucionAbierto ? 'acordeon-colegio-header-abierto' : ''}
                    style={{
                      width: '100%',
                      background: 'transparent',
                      border: 'none',
                      borderRadius: '10px',
                      padding: hojasDevolucionAbierto ? '10px 12px' : 0,
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      cursor: 'pointer',
                      textAlign: 'left',
                      gap: '12px'
                    }}
                  >
                    <div>
                      <h3 style={{ margin: 0, fontSize: '15.5px', fontWeight: '800', color: '#0f172a', textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <Eye size={18} style={{ color: 'var(--color-colegio)' }} />
                        Hojas Corregidas para Devolución a Estudiantes ({resultadosVisiblesEval.length})
                      </h3>
                      <p style={{ margin: '3px 0 0 0', fontSize: '12.5px', color: '#64748b' }}>
                        Descarga individual o masiva en PDF y gestión de escaneos • Haz clic para {hojasDevolucionAbierto ? 'contraer' : 'desplegar'}
                      </p>
                    </div>
                    <span className="acordeon-colegio-badge" style={{ padding: '6px 10px', borderRadius: '8px', display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '12px', fontWeight: '700' }}>
                      {hojasDevolucionAbierto ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
                      {hojasDevolucionAbierto ? 'Ocultar' : 'Desplegar'}
                    </span>
                  </button>

                  {hojasDevolucionAbierto && (
                    <div style={{ marginTop: '18px', borderTop: '1px solid #e2e8f0', paddingTop: '18px' }}>
                      <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '14px' }}>
                        <button
                          type="button"
                          onClick={() => alternarOrdenHojasCorregidas('apellido')}
                          className={ordenHojasCorregidas.col === 'apellido' ? 'badge-curso-colegio' : ''}
                          style={{
                            background: ordenHojasCorregidas.col === 'apellido' ? undefined : '#ffffff',
                            color: ordenHojasCorregidas.col === 'apellido' ? undefined : '#334155',
                            border: ordenHojasCorregidas.col === 'apellido' ? undefined : '1px solid #cbd5e1',
                            borderRadius: '8px',
                            padding: '8px 12px',
                            fontSize: '12.5px',
                            fontWeight: '700',
                            cursor: 'pointer'
                          }}
                        >
                          Ordenar por Apellido {ordenHojasCorregidas.col === 'apellido' ? (ordenHojasCorregidas.dir === 'asc' ? 'A-Z' : 'Z-A') : ''}
                        </button>

                        <button
                          type="button"
                          onClick={() => alternarOrdenHojasCorregidas('nota')}
                          className={ordenHojasCorregidas.col === 'nota' ? 'badge-curso-colegio' : ''}
                          style={{
                            background: ordenHojasCorregidas.col === 'nota' ? undefined : '#ffffff',
                            color: ordenHojasCorregidas.col === 'nota' ? undefined : '#334155',
                            border: ordenHojasCorregidas.col === 'nota' ? undefined : '1px solid #cbd5e1',
                            borderRadius: '8px',
                            padding: '8px 12px',
                            fontSize: '12.5px',
                            fontWeight: '700',
                            cursor: 'pointer'
                          }}
                        >
                          Ordenar por Nota {ordenHojasCorregidas.col === 'nota' ? (ordenHojasCorregidas.dir === 'asc' ? '↑' : '↓') : ''}
                        </button>

                        {resultadosVisiblesEval.length > 0 && (
                          <button
                            onClick={() => descargarHojasCorregidasPDF(resultadosHojasOrdenados, cursoFiltroObj ? `_${cursoFiltroObj.nombre.replace(/\s+/g, '_')}` : '', true)}
                            style={{
                              background: '#16a34a', color: '#ffffff', border: 'none', borderRadius: '8px',
                              padding: '9px 14px', fontSize: '13px', fontWeight: '700', cursor: 'pointer',
                              display: 'flex', alignItems: 'center', gap: '6px'
                            }}
                          >
                            <FileDown size={16} /> Descargar PDF Todas ({resultadosVisiblesEval.length})
                          </button>
                        )}
                      </div>

                      {resultadosVisiblesEval.length > 0 && puedeEliminarEscaneosActual && (
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            flexWrap: 'wrap',
                            gap: '10px',
                            background: '#f8fafc',
                            border: '1px solid #e2e8f0',
                            borderRadius: '10px',
                            padding: '10px 14px',
                            marginBottom: '12px'
                          }}
                        >
                          <div style={{ fontSize: '13px', color: '#334155', fontWeight: '600' }}>
                            {escaneosSeleccionados.length > 0
                              ? `${escaneosSeleccionados.length} escaneo(s) seleccionado(s)`
                              : 'Marca casillas para eliminar varios a la vez o limpia toda la lista:'}
                          </div>

                          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                            {escaneosSeleccionados.length > 0 && (
                              <button
                                type="button"
                                onClick={eliminarEscaneosSeleccionados}
                                style={{
                                  background: '#dc2626',
                                  color: '#ffffff',
                                  border: 'none',
                                  borderRadius: '8px',
                                  padding: '7px 12px',
                                  fontSize: '12.5px',
                                  fontWeight: '700',
                                  cursor: 'pointer',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '5px'
                                }}
                              >
                                <Trash2 size={14} />
                                Eliminar seleccionados ({escaneosSeleccionados.length})
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => eliminarTodosLosEscaneos(resultadosVisiblesEval)}
                              style={{
                                background: '#fee2e2',
                                color: '#b91c1c',
                                border: '1px solid #fecaca',
                                borderRadius: '8px',
                                padding: '7px 12px',
                                fontSize: '12.5px',
                                fontWeight: '700',
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '5px'
                              }}
                            >
                              <Trash2 size={14} />
                              Eliminar todos ({resultadosVisiblesEval.length})
                            </button>
                          </div>
                        </div>
                      )}

                      {resultadosVisiblesEval.length === 0 ? (
                        <div style={{ padding: '14px', background: '#f8fafc', borderRadius: '8px', color: '#64748b', fontSize: '14px' }}>No hay hojas escaneadas registradas en esta vista.</div>
                      ) : (
                        <div style={{ overflowX: 'auto' }}>
                          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '14px' }}>
                            <thead style={{ background: '#f1f5f9' }}>
                              <tr>
                                {puedeEliminarEscaneosActual && (
                                  <th style={{ padding: '10px', width: '36px', textAlign: 'center' }}>
                                    <input
                                      type="checkbox"
                                      checked={todosEscaneosMarcados}
                                      onChange={() => toggleSeleccionarTodosEscaneos(resultadosHojasOrdenados)}
                                      title="Seleccionar todos"
                                      style={{ width: '16px', height: '16px', cursor: 'pointer' }}
                                    />
                                  </th>
                                )}
                                <th style={{ padding: '10px', textAlign: 'left' }}>Estudiante</th>
                                <th style={{ padding: '10px', textAlign: 'left' }}>RUT</th>
                                <th style={{ padding: '10px', textAlign: 'left' }}>Curso</th>
                                <th style={{ padding: '10px', textAlign: 'center' }}>Puntaje</th>
                                <th style={{ padding: '10px', textAlign: 'center' }}>Logro</th>
                                <th style={{ padding: '10px', textAlign: 'center' }}>Nota</th>
                                <th style={{ padding: '10px', textAlign: 'right' }}>Acciones</th>
                              </tr>
                            </thead>
                            <tbody>
                              {resultadosHojasOrdenados.map((res, idx) => {
                                const seleccionado = res.id && escaneosSeleccionados.includes(res.id);
                                const rutNorm = (res.rut || '').trim().toLowerCase();
                                const esSinQr = !rutNorm || rutNorm === 'sin qr' || rutNorm === 'sin rut';
                                return (
                                  <tr
                                    key={res.id || idx}
                                    style={{
                                      borderBottom: '1px solid #f1f5f9',
                                      background: seleccionado ? '#fef2f2' : esSinQr ? '#fffbeb' : 'transparent'
                                    }}
                                  >
                                    {puedeEliminarEscaneosActual && (
                                      <td style={{ padding: '9px 10px', textAlign: 'center' }}>
                                        <input
                                          type="checkbox"
                                          checked={Boolean(seleccionado)}
                                          onChange={() => res.id && toggleSeleccionEscaneo(res.id)}
                                          style={{ width: '16px', height: '16px', cursor: 'pointer' }}
                                        />
                                      </td>
                                    )}
                                    <td style={{ padding: '9px 10px', fontWeight: '600' }}>
                                      {res.nombre}
                                      {esSinQr && puedeCorregirManualActual && (
                                        <button
                                          type="button"
                                          onClick={() => abrirAsistenteHojasSinQr([res])}
                                          style={{
                                            marginLeft: '8px',
                                            background: '#fef3c7',
                                            color: '#92400e',
                                            border: '1px solid #fcd34d',
                                            borderRadius: '6px',
                                            padding: '2px 8px',
                                            fontSize: '11px',
                                            fontWeight: '700',
                                            cursor: 'pointer'
                                          }}
                                        >
                                          Asignar Alumno
                                        </button>
                                      )}
                                    </td>
                                    <td style={{ padding: '9px 10px', fontFamily: 'monospace' }}>{res.rut}</td>
                                    <td style={{ padding: '9px 10px', color: '#64748b' }}>{res.curso || '-'}</td>
                                    <td style={{ padding: '9px 10px', textAlign: 'center' }}>{res.puntaje} / {res.total}</td>
                                    <td style={{ padding: '9px 10px', textAlign: 'center' }}>{res.porcentaje}%</td>
                                    <td style={{ padding: '9px 10px', textAlign: 'center', fontWeight: '800', color: Number(res.nota) >= Number(config.notaAprob || 4.0) ? '#16a34a' : '#dc2626' }}>{Number(res.nota).toFixed(1)}</td>
                                    <td style={{ padding: '9px 10px', textAlign: 'right', display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                                      <button
                                        onClick={() => descargarHojasCorregidasPDF([res], `_${res.rut}`)}
                                        className="badge-curso-colegio"
                                        style={{ borderRadius: '6px', padding: '5px 10px', cursor: 'pointer', fontSize: '12px', fontWeight: '600', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                                      >
                                        <FileDown size={14} /> PDF Alumno
                                      </button>
                                      {puedeEliminarEscaneosActual && (
                                        <button onClick={() => eliminarResultadoEscaneo(res)} style={{ background: '#fef2f2', color: '#dc2626', border: '1px solid #fecaca', borderRadius: '6px', padding: '5px 10px', cursor: 'pointer', fontSize: '12px', fontWeight: '600', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                          <Trash2 size={14} />
                                        </button>
                                      )}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {modalAutorizacionNivelAbierto && (
          <div
            onClick={() => setModalAutorizacionNivelAbierto(false)}
            style={{
              position: 'fixed',
              inset: 0,
              background: 'rgba(15, 23, 42, 0.65)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              zIndex: 1250,
              padding: '16px'
            }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              style={{
                background: '#ffffff',
                borderRadius: '16px',
                width: '100%',
                maxWidth: '580px',
                maxHeight: '88vh',
                display: 'flex',
                flexDirection: 'column',
                overflow: 'hidden',
                boxShadow: '0 25px 50px -12px rgba(0,0,0,0.3)'
              }}
            >
              <div style={{ padding: '16px 22px', background: '#f5f3ff', borderBottom: '1px solid #ddd6fe', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div style={{ fontSize: '11.5px', fontWeight: '800', color: '#5b21b6', textTransform: 'uppercase' }}>
                    Autorización Puntual por Nivel
                  </div>
                  <h3 style={{ margin: '2px 0 0 0', fontSize: '18px', fontWeight: '800', color: '#0f172a' }}>
                    Nivel: {nivelActivoNombre || 'General'} ({anioEscolarActivo})
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setModalAutorizacionNivelAbierto(false)}
                  style={{ background: '#ffffff', border: '1px solid #c4b5fd', borderRadius: '8px', padding: '6px 10px', cursor: 'pointer' }}
                >
                  <X size={18} color="#5b21b6" />
                </button>
              </div>

              <div style={{ padding: '20px 22px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <p style={{ margin: 0, fontSize: '13px', color: '#475569' }}>
                  La función asignada se <strong>suma</strong> a lo que ya tiene el docente por su rol y aplica a <strong>todo el nivel</strong>.
                </p>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr auto', gap: '10px', alignItems: 'end' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#334155', marginBottom: '4px' }}>
                      Docente / Usuario
                    </label>
                    <select
                      value={docenteAutorizarId}
                      onChange={(e) => setDocenteAutorizarId(e.target.value)}
                      style={{ width: '100%', padding: '9px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13px' }}
                    >
                      <option value="">-- Seleccionar --</option>
                      {docentesColegio.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.nombre} ({d.rol})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#334155', marginBottom: '4px' }}>
                      Función a Autorizar
                    </label>
                    <select
                      value={funcionAutorizarClave}
                      onChange={(e) => setFuncionAutorizarClave(e.target.value)}
                      style={{ width: '100%', padding: '9px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13px' }}
                    >
                      {Object.entries(etiquetasFuncionesNivel).map(([clave, etiqueta]) => (
                        <option key={clave} value={clave}>{etiqueta}</option>
                      ))}
                    </select>
                  </div>

                  <button
                    type="button"
                    onClick={asignarFuncionEnNivelADocente}
                    className="btn-colegio"
                    style={{ padding: '9px 14px', fontWeight: '700', fontSize: '13px', whiteSpace: 'nowrap' }}
                  >
                    Asignar
                  </button>
                </div>

                <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: '12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <div style={{ fontSize: '12px', fontWeight: '800', color: '#475569', textTransform: 'uppercase' }}>
                    Autorizaciones activas en este nivel ({autorizacionesDelNivelActual.length})
                  </div>

                  {autorizacionesDelNivelActual.length === 0 ? (
                    <div style={{ fontSize: '13px', color: '#64748b', background: '#f8fafc', padding: '12px', borderRadius: '8px' }}>
                      No hay autorizaciones adicionales registradas para este nivel.
                    </div>
                  ) : (
                    autorizacionesDelNivelActual.map((item) => (
                      <div
                        key={item.docenteId}
                        style={{
                          padding: '10px 12px',
                          borderRadius: '10px',
                          border: '1px solid #e2e8f0',
                          background: '#f8fafc',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          flexWrap: 'wrap',
                          gap: '8px'
                        }}
                      >
                        <div>
                          <div style={{ fontWeight: '700', fontSize: '13.5px', color: '#0f172a' }}>
                            {item.docenteNombre} <small style={{ color: '#64748b' }}>({item.docenteRol})</small>
                          </div>
                          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '6px' }}>
                            {item.funciones.map((fn) => (
                              <span
                                key={fn}
                                style={{
                                  background: '#ede9fe',
                                  color: '#5b21b6',
                                  fontSize: '11.5px',
                                  fontWeight: '700',
                                  padding: '3px 8px',
                                  borderRadius: '999px',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '5px'
                                }}
                              >
                                {etiquetasFuncionesNivel[fn] || fn}
                                <button
                                  type="button"
                                  onClick={() => quitarFuncionEnNivelADocente(item.docenteId, fn)}
                                  title="Quitar autorización"
                                  style={{ background: 'transparent', border: 'none', color: '#5b21b6', cursor: 'pointer', padding: 0, fontWeight: '800' }}
                                >
                                  ×
                                </button>
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {hojaSinQrActual && (
          <div
            style={{
              position: 'fixed',
              inset: 0,
              background: 'rgba(15, 23, 42, 0.72)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              zIndex: 1200,
              padding: '16px'
            }}
          >
            <div
              style={{
                background: '#ffffff',
                borderRadius: '16px',
                width: '100%',
                maxWidth: '980px',
                maxHeight: '92vh',
                display: 'flex',
                flexDirection: 'column',
                overflow: 'hidden',
                boxShadow: '0 25px 50px -12px rgba(0,0,0,0.35)'
              }}
            >
              <div
                style={{
                  background: '#fef2f2',
                  borderBottom: '1px solid #fecaca',
                  padding: '16px 22px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '12px'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <div style={{ width: '40px', height: '40px', borderRadius: '10px', background: '#fee2e2', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <AlertCircle size={22} color="#dc2626" />
                  </div>
                  <div>
                    <h3 style={{ margin: 0, fontSize: '17px', fontWeight: '800', color: '#991b1b' }}>
                      Lo siento, no pude asignar estas hojas automáticamente
                    </h3>
                    <p style={{ margin: '2px 0 0 0', fontSize: '13px', color: '#7f1d1d' }}>
                      Hoja <strong>{indiceHojaSinQr + 1} de {hojasSinQrPendientes.length}</strong> sin lectura de QR • Puntaje leído: <strong>{hojaSinQrActual.puntaje}/{hojaSinQrActual.total} pts</strong> (Nota {Number(hojaSinQrActual.nota).toFixed(1)})
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setHojasSinQrPendientes([])}
                  title="Cerrar asistente"
                  style={{ background: '#ffffff', border: '1px solid #fecaca', borderRadius: '8px', padding: '6px 10px', cursor: 'pointer', color: '#991b1b', fontWeight: '700' }}
                >
                  <X size={18} />
                </button>
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: hojaSinQrActual.imagenProcesada ? '1.1fr 0.9fr' : '1fr',
                  gap: '20px',
                  padding: '20px 22px',
                  overflowY: 'auto',
                  flex: 1
                }}
              >
                {hojaSinQrActual.imagenProcesada && (
                  <div style={{ background: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: '12px', padding: '12px', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                    <div style={{ fontSize: '12px', fontWeight: '700', color: '#334155', marginBottom: '8px', textAlign: 'center' }}>
                      Revisa los datos escritos o impresos en la hoja:
                    </div>
                    <div style={{ width: '100%', maxHeight: '62vh', overflow: 'auto', textAlign: 'center' }}>
                      <img
                        src={hojaSinQrActual.imagenProcesada}
                        alt={hojaSinQrActual.nombre}
                        style={{ width: '100%', borderRadius: '8px', border: '1px solid #cbd5e1' }}
                      />
                    </div>
                  </div>
                )}

                <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', justifyContent: 'space-between' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    {(matchHojaActual.tipo === 'sugerencia' && matchHojaActual.motivo) && (
                      <div style={{ background: '#eff6ff', border: '1px solid #bfdbfe', color: '#1e40af', borderRadius: '9px', padding: '9px 12px', fontSize: '12.5px', fontWeight: '600' }}>
                        IA: {matchHojaActual.motivo}. Revísalo y confirma abajo.
                      </div>
                    )}

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <div style={{ fontSize: '13.5px', fontWeight: '700', color: '#0f172a' }}>
                        Selecciona un estudiante existente o crea uno nuevo:
                      </div>

                      {puedeAgregarEstudiantesActual && (
                        <button
                          type="button"
                          onClick={() => setMostrarFormNuevoAlumnoModal((prev) => !prev)}
                          className="badge-curso-colegio"
                          style={{
                            borderRadius: '8px',
                            padding: '6px 11px',
                            fontSize: '12px',
                            fontWeight: '700',
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px'
                          }}
                        >
                          <UserPlus size={14} />
                          {mostrarFormNuevoAlumnoModal ? 'Volver a buscar alumno' : 'Crear estudiante nuevo'}
                        </button>
                      )}
                    </div>

                    {mostrarFormNuevoAlumnoModal ? (
                      <form
                        onSubmit={crearEstudianteNuevoYAsignarHoja}
                        style={{
                          background: '#f8fafc',
                          border: '1px solid #cbd5e1',
                          borderRadius: '10px',
                          padding: '14px',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '10px'
                        }}
                      >
                        <div style={{ fontSize: '12.5px', fontWeight: '800', color: 'var(--color-colegio)' }}>
                          Nuevo Estudiante (se agregará a la nómina y al cálculo de notas)
                        </div>

                        {cursosDisponiblesNuevoAlumno.length > 0 && (
                          <div>
                            <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#475569', marginBottom: '4px' }}>
                              Curso
                            </label>
                            <select
                              value={cursoIdNuevoAlumnoModal}
                              onChange={(e) => setCursoIdNuevoAlumnoModal(e.target.value)}
                              style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13px', background: '#ffffff' }}
                            >
                              {cursosDisponiblesNuevoAlumno.map((c) => (
                                <option key={c.id} value={c.id}>{c.nombre}</option>
                              ))}
                            </select>
                          </div>
                        )}

                        <div>
                          <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#475569', marginBottom: '4px' }}>
                            RUT del Estudiante
                          </label>
                          <input
                            type="text"
                            required
                            placeholder="Ej: 22.456.789-0"
                            value={nuevoRutModal}
                            onChange={(e) => setNuevoRutModal(e.target.value)}
                            style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13.5px', boxSizing: 'border-box' }}
                          />
                        </div>

                        <div>
                          <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#475569', marginBottom: '4px' }}>
                            Nombre Completo (Apellido Paterno Materno Nombres)
                          </label>
                          <input
                            type="text"
                            required
                            placeholder="Ej: Soto Pérez Camila Paz"
                            value={nuevoNombreModal}
                            onChange={(e) => setNuevoNombreModal(e.target.value)}
                            style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13.5px', boxSizing: 'border-box' }}
                          />
                        </div>

                        <button
                          type="submit"
                          disabled={creandoAlumnoYAsignando}
                          className="btn-colegio"
                          style={{
                            width: '100%',
                            padding: '10px 14px',
                            fontSize: '13.5px',
                            fontWeight: '700',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '7px'
                          }}
                        >
                          <UserPlus size={16} />
                          {creandoAlumnoYAsignando ? 'Guardando estudiante...' : 'Guardar Estudiante y Asignar Hoja'}
                        </button>
                      </form>
                    ) : (
                      <>
                        <div style={{ position: 'relative' }}>
                          <Search size={16} color="#64748b" style={{ position: 'absolute', left: '12px', top: '11px' }} />
                          <input
                            type="text"
                            placeholder="Buscar por nombre o RUT..."
                            value={busquedaAlumnoModal}
                            onChange={(e) => {
                              setBusquedaAlumnoModal(e.target.value);
                              const q = e.target.value.trim().toLowerCase();
                              if (q) {
                                const coincidencia = estudiantesVisiblesEval.find(
                                  (est) =>
                                    (est.nombre || '').toLowerCase().includes(q) ||
                                    (est.rut || '').toLowerCase().includes(q)
                                );
                                if (coincidencia) setRutSeleccionadoModal(coincidencia.rut);
                              }
                            }}
                            style={{
                              width: '100%',
                              padding: '9px 12px 9px 36px',
                              borderRadius: '9px',
                              border: '1px solid #cbd5e1',
                              fontSize: '14px',
                              boxSizing: 'border-box'
                            }}
                          />
                        </div>

                        <div>
                          <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#475569', marginBottom: '5px' }}>
                            Estudiante del curso ({alumnosFiltradosModal.length} disponibles):
                          </label>
                          <select
                            size={8}
                            value={rutSeleccionadoModal}
                            onChange={(e) => setRutSeleccionadoModal(e.target.value)}
                            style={{
                              width: '100%',
                              padding: '6px',
                              borderRadius: '9px',
                              border: '1px solid #cbd5e1',
                              fontSize: '13.5px',
                              boxSizing: 'border-box',
                              background: '#ffffff'
                            }}
                          >
                            {alumnosFiltradosModal.map((est) => {
                              const yaTieneNota = rutsRendidos.has(est.rut.trim().toLowerCase());
                              return (
                                <option
                                  key={est.rut}
                                  value={est.rut}
                                  style={{
                                    padding: '6px 8px',
                                    fontWeight: yaTieneNota ? '400' : '700',
                                    color: yaTieneNota ? '#64748b' : '#0f172a'
                                  }}
                                >
                                  {yaTieneNota ? '✓ ' : '• '}
                                  {est.nombre} ({est.rut}) {yaTieneNota ? '[Ya tiene nota]' : '[Pendiente]'}
                                </option>
                              );
                            })}
                          </select>
                        </div>
                      </>
                    )}
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', borderTop: '1px solid #e2e8f0', paddingTop: '14px' }}>
                    {!mostrarFormNuevoAlumnoModal && (
                      <button
                        type="button"
                        onClick={asignarEstudianteAHojaSinQr}
                        disabled={!rutSeleccionadoModal || asignandoHoja}
                        style={{
                          width: '100%',
                          background: !rutSeleccionadoModal ? '#94a3b8' : '#16a34a',
                          color: '#ffffff',
                          border: 'none',
                          borderRadius: '10px',
                          padding: '12px 16px',
                          fontSize: '14.5px',
                          fontWeight: '700',
                          cursor: !rutSeleccionadoModal || asignandoHoja ? 'not-allowed' : 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '8px'
                        }}
                      >
                        {asignandoHoja
                          ? 'Asignando...'
                          : indiceHojaSinQr + 1 < hojasSinQrPendientes.length
                            ? <>Asignar y Siguiente <ArrowRight size={18} /></>
                            : <>Asignar y Finalizar <CheckCircle2 size={18} /></>}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={omitirHojaSinQrActual}
                      style={{
                        width: '100%',
                        background: '#f1f5f9',
                        color: '#475569',
                        border: '1px solid #cbd5e1',
                        borderRadius: '9px',
                        padding: '9px 14px',
                        fontSize: '13px',
                        fontWeight: '600',
                        cursor: 'pointer'
                      }}
                    >
                      Omitir esta hoja por ahora
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      <BarraProgresoAzul
        visible={barraVisible}
        titulo={barraTitulo}
        porcentaje={barraPct}
        detalle={barraDetalle}
      />

      <CentroAyudaSoporte
        profesor={profesor}
        colegioActual={colegioActual}
        abierto={soporteAbierto}
        onCerrar={() => setSoporteAbierto(false)}
      />
    </div>
  );
}