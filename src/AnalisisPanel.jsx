import React, { useState, useMemo, useEffect } from 'react';
import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import {
  BarChart3, Download, ArrowUpDown, ArrowUp, ArrowDown, X, FileText,
  CheckCircle2, XCircle, MinusCircle, SlidersHorizontal, ExternalLink,
  Search, Eye, Save, ZoomIn, Table, AlertTriangle, ArrowRight, ArrowLeft, Check,
  Sparkles, FileCheck2, ChevronDown, ChevronRight, Building2
} from 'lucide-react';
import { supabase } from './supabaseClient';

function hexToRgb(hex) {
  const clean = String(hex || '#2563eb').replace('#', '');
  const full = clean.length === 3
    ? clean.split('').map((c) => c + c).join('')
    : clean.padEnd(6, '0');
  const num = parseInt(full, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function abreviarCurso(nombre = '') {
  const limpio = String(nombre || '').trim();
  const match = limpio.match(/^(\d+[°º]?\s*(?:medio|básico|basico)?)\s*([a-zA-Z])$/i);
  if (match) {
    const grado = match[1].replace(/básico|basico/gi, 'B').replace(/medio/gi, 'M').replace(/\s+/g, '');
    return `${grado}${match[2].toUpperCase()}`;
  }
  return limpio.length > 8 ? limpio.slice(0, 8) : limpio;
}

export default function AnalisisPanel({
  resultados = [],
  config = {},
  onActualizarRespuesta,
  puedeEditar = true,
  puedeRevisarIa,
  puedeRevisarDudas,
  puedeEditarRespuestas,
  esVistaNivelCompleto = false,
  colegiosComparativa = [],
  organizacionNombre = '',
  onSeleccionarColegio
}) {
  const permitirRevisarIa = puedeRevisarIa !== undefined ? Boolean(puedeRevisarIa) : Boolean(puedeEditar);
  const permitirRevisarDudas = puedeRevisarDudas !== undefined ? Boolean(puedeRevisarDudas) : Boolean(puedeEditar);
  const permitirEditarRespuestas = puedeEditarRespuestas !== undefined ? Boolean(puedeEditarRespuestas) : Boolean(puedeEditar);

  const [colegioFiltro, setColegioFiltro] = useState('TODOS');

  const [cortes, setCortes] = useState({
    muyBueno: 85,
    bueno: 72,
    aceptable: 60,
    insuficiente: 30
  });
  const [mostrarConfigCortes, setMostrarConfigCortes] = useState(false);

  const [seccionesAbiertas, setSeccionesAbiertas] = useState({
    colegios: true,
    oa: false,
    grupos: false,
    preguntas: false,
    nomina: false
  });

  const toggleSeccion = (clave) => {
    setSeccionesAbiertas((prev) => ({
      ...prev,
      [clave]: !prev[clave]
    }));
  };

  const [imagenesBajoDemanda, setImagenesBajoDemanda] = useState({});
  const [cargandoImagenModal, setCargandoImagenModal] = useState(false);

  const [modalGrupo, setModalGrupo] = useState(null);
  const [modalItemNum, setModalItemNum] = useState(null);
  const [opcionSeleccionadaItem, setOpcionSeleccionadaItem] = useState(null);
  const [modalAlumnoId, setModalAlumnoId] = useState(null);
  const [origenModalAlumno, setOrigenModalAlumno] = useState(null);
  const [modalTableroMaestro, setModalTableroMaestro] = useState(false);

  const [modalDudasAbierto, setModalDudasAbierto] = useState(false);
  const [claveDudaSeleccionada, setClaveDudaSeleccionada] = useState('');
  const [guardandoDuda, setGuardandoDuda] = useState(false);
  const [zoomDudaImagen, setZoomDudaImagen] = useState(false);

  const [modalIaAbierto, setModalIaAbierto] = useState(false);
  const [puntajeIaSeleccionado, setPuntajeIaSeleccionado] = useState(0);
  const [guardandoIa, setGuardandoIa] = useState(false);
  const [zoomIaImagen, setZoomIaImagen] = useState(false);

  const [editandoRespuestas, setEditandoRespuestas] = useState(false);
  const [respuestasEditadas, setRespuestasEditadas] = useState({});
  const [guardandoEdicion, setGuardandoEdicion] = useState(false);
  const [zoomImagen, setZoomImagen] = useState(false);

  const [pdfPruebaUrl, setPdfPruebaUrl] = useState(config.pdfPruebaUrl || null);
  const [pdfPruebaNombre, setPdfPruebaNombre] = useState(config.pdfPruebaNombre || '');

  const [busqueda, setBusqueda] = useState('');
  const [ordenTabla, setOrdenTabla] = useState({ col: 'nombre', dir: 'asc' });
  const [ordenItems, setOrdenItems] = useState('numero');

  const colegiosDisponibles = useMemo(() => {
    const mapa = new Map();
    if (Array.isArray(colegiosComparativa)) {
      colegiosComparativa.forEach((c) => {
        if (c && c.id) {
          mapa.set(c.id, c.nombre || c.id);
        }
      });
    }
    (resultados || []).forEach((r) => {
      const colId = r.colegio_id || r.colegioId || '';
      const colNom = r.colegio_nombre || r.colegio || colId;
      if (colId || colNom) {
        const clave = colId || colNom;
        if (!mapa.has(clave)) {
          mapa.set(clave, colNom);
        }
      }
    });
    return Array.from(mapa.entries()).map(([id, nombre]) => ({ id, nombre }));
  }, [colegiosComparativa, resultados]);

  const mostrarComparativoColegios = colegiosDisponibles.length > 1;

  const resultadosEfectivos = useMemo(() => {
    if (!mostrarComparativoColegios || colegioFiltro === 'TODOS') return resultados;
    return resultados.filter((r) => {
      const rId = r.colegio_id || r.colegioId || '';
      const rNom = r.colegio_nombre || r.colegio || '';
      return rId === colegioFiltro || rNom === colegioFiltro;
    });
  }, [resultados, mostrarComparativoColegios, colegioFiltro]);

  const totalAlumnos = resultadosEfectivos.length;
  const numPreguntas = Number(config.numPreguntas || 30);
  const notaAprob = Number(config.notaAprob || 4.0);
  const opciones = (config.alternativas || 'ABCD').split('');
  const pauta = config.pauta || {};

  const modalAlumno = useMemo(
    () => (modalAlumnoId ? resultadosEfectivos.find((r) => r.id === modalAlumnoId) || null : null),
    [resultadosEfectivos, modalAlumnoId]
  );

  const comparativoColegiosStats = useMemo(() => {
    if (!mostrarComparativoColegios) return [];
    return colegiosDisponibles
      .map((col) => {
        const filas = resultados.filter((r) => {
          const rId = r.colegio_id || r.colegioId || '';
          const rNom = r.colegio_nombre || r.colegio || '';
          return rId === col.id || rNom === col.nombre || rId === col.nombre;
        });
        if (filas.length === 0) {
          return {
            id: col.id,
            nombre: col.nombre,
            cantidad: 0,
            promedioNota: '0.0',
            promedioLogro: 0,
            aprobacion: 0
          };
        }
        const sumaNotas = filas.reduce((acc, r) => acc + Number(r.nota || 1.0), 0);
        const sumaLogro = filas.reduce((acc, r) => acc + Number(r.porcentaje || 0), 0);
        const aprobados = filas.filter((r) => Number(r.nota || 1.0) >= notaAprob).length;
        return {
          id: col.id,
          nombre: col.nombre,
          cantidad: filas.length,
          promedioNota: (sumaNotas / filas.length).toFixed(1),
          promedioLogro: Math.round(sumaLogro / filas.length),
          aprobacion: Math.round((aprobados / filas.length) * 100)
        };
      })
      .sort((a, b) => Number(b.promedioLogro) - Number(a.promedioLogro));
  }, [mostrarComparativoColegios, colegiosDisponibles, resultados, notaAprob]);

  const obtenerTipoItem = (item) => {
    if (typeof item === 'object' && item !== null && item.tipo) {
      return item.tipo;
    }
    return 'alternativa';
  };

  const obtenerClavesCorrectasItem = (item) => {
    if (!item) return [];
    if (typeof item === 'string') return item ? [item] : [];
    if (Array.isArray(item.correcta)) return item.correcta;
    return item.correcta ? [item.correcta] : [];
  };

  const obtenerPuntajeItem = (item) => {
    if (typeof item === 'object' && item !== null && item.puntaje !== undefined) {
      return Number(item.puntaje);
    }
    return 1;
  };

  const obtenerPuntosObtenidosEnPregunta = (numP, respMap) => {
    const item = pauta[numP];
    const tipo = obtenerTipoItem(item);
    const ptsMax = obtenerPuntajeItem(item);
    if (ptsMax <= 0) return 0;

    if (tipo === 'completacion' || tipo === 'desarrollo') {
      const evalIa = respMap?._ia?.[numP];
      if (evalIa && evalIa.puntajeFinal !== undefined && evalIa.puntajeFinal !== null) {
        return Math.max(0, Math.min(ptsMax, Number(evalIa.puntajeFinal)));
      }
      if (evalIa && evalIa.puntajeSugerido !== undefined && evalIa.puntajeSugerido !== null) {
        return Math.max(0, Math.min(ptsMax, Number(evalIa.puntajeSugerido)));
      }
      return 0;
    }

    const claves = obtenerClavesCorrectasItem(item);
    return claves.includes(respMap?.[numP]) ? ptsMax : 0;
  };

  const obtenerImagenHoja = (obj) => {
    if (!obj) return null;
    if (obj.imagenProcesada || obj.imagenUrl || obj.imagen_corregida) {
      return obj.imagenProcesada || obj.imagenUrl || obj.imagen_corregida;
    }
    if (obj.id && imagenesBajoDemanda[obj.id]) {
      return imagenesBajoDemanda[obj.id];
    }
    return null;
  };

  const asegurarImagenResultado = async (resultadoObj) => {
    if (!resultadoObj?.id) return null;
    const yaEnMemoria =
      resultadoObj.imagenProcesada ||
      resultadoObj.imagenUrl ||
      resultadoObj.imagen_corregida ||
      imagenesBajoDemanda[resultadoObj.id];

    if (yaEnMemoria) return yaEnMemoria;
    if (!supabase) return null;

    setCargandoImagenModal(true);
    try {
      const { data, error } = await supabase
        .from('resultados')
        .select('imagen_corregida')
        .eq('id', resultadoObj.id)
        .maybeSingle();

      if (!error && data?.imagen_corregida) {
        setImagenesBajoDemanda((prev) => ({
          ...prev,
          [resultadoObj.id]: data.imagen_corregida
        }));
        return data.imagen_corregida;
      }
      return null;
    } catch {
      return null;
    } finally {
      setCargandoImagenModal(false);
    }
  };

  const pendientesDoblesYBlancas = useMemo(() => {
    const lista = [];
    resultadosEfectivos.forEach((alumno) => {
      const respMap = alumno.respuestas || {};
      const revisadasArr = Array.isArray(respMap._revisadas) ? respMap._revisadas : [];
      const revisadasSet = new Set(revisadasArr.map(Number));

      for (let p = 1; p <= numPreguntas; p++) {
        if (obtenerTipoItem(pauta[p]) !== 'alternativa') continue;
        if (revisadasSet.has(p)) continue;
        const val = respMap[p];
        const esBlanco = val === '' || val === undefined || val === null || val === '-';
        const esDoble = val === 'DOBLE';
        const esDudosa = val === 'DUDOSA';

        if (esBlanco || esDoble || esDudosa) {
          lista.push({
            alumno,
            numeroPregunta: p,
            estadoActual: esDoble ? 'DOBLE' : esDudosa ? 'DUDOSA' : 'BLANCO',
            respuestaActual: val || ''
          });
        }
      }
    });
    return lista;
  }, [resultadosEfectivos, numPreguntas, pauta]);

  const pendientesRevisionIA = useMemo(() => {
    const lista = [];
    resultadosEfectivos.forEach((alumno) => {
      const respMap = alumno.respuestas || {};
      const iaMap = respMap._ia || {};

      for (let p = 1; p <= numPreguntas; p++) {
        const item = pauta[p];
        const tipo = obtenerTipoItem(item);
        if (tipo !== 'completacion' && tipo !== 'desarrollo') continue;
        if (obtenerPuntajeItem(item) <= 0) continue;

        const infoIa = iaMap[p] || {};
        if (infoIa.confirmado) continue;

        lista.push({
          alumno,
          numeroPregunta: p,
          tipo,
          itemPauta: item,
          infoIa
        });
      }
    });
    return lista;
  }, [resultadosEfectivos, numPreguntas, pauta]);

  const dudaActiva = pendientesDoblesYBlancas[0] || null;
  const revisionIaActiva = pendientesRevisionIA[0] || null;

  useEffect(() => {
    if (modalDudasAbierto && dudaActiva?.alumno?.id) {
      asegurarImagenResultado(dudaActiva.alumno);
    }
  }, [modalDudasAbierto, dudaActiva?.alumno?.id]);

  useEffect(() => {
    if (modalIaAbierto && revisionIaActiva) {
      const sug = revisionIaActiva.infoIa?.puntajeSugerido;
      setPuntajeIaSeleccionado(sug !== undefined && sug !== null ? Number(sug) : 0);
      if (!revisionIaActiva.infoIa?.imagenRecorte && revisionIaActiva.alumno?.id) {
        asegurarImagenResultado(revisionIaActiva.alumno);
      }
    }
  }, [modalIaAbierto, revisionIaActiva?.alumno?.id, revisionIaActiva?.numeroPregunta]);

  const abrirModalDudas = async () => {
    if (pendientesDoblesYBlancas.length === 0) return;
    const primera = pendientesDoblesYBlancas[0];
    setClaveDudaSeleccionada(primera.estadoActual === 'DOBLE' || primera.estadoActual === 'DUDOSA' ? '' : primera.respuestaActual);
    setZoomDudaImagen(false);
    setModalDudasAbierto(true);
    await asegurarImagenResultado(primera.alumno);
  };

  const abrirModalRevisionIA = async () => {
    if (pendientesRevisionIA.length === 0) return;
    const primera = pendientesRevisionIA[0];
    const sug = primera.infoIa?.puntajeSugerido;
    setPuntajeIaSeleccionado(sug !== undefined && sug !== null ? Number(sug) : 0);
    setZoomIaImagen(false);
    setModalIaAbierto(true);
    if (!primera.infoIa?.imagenRecorte) {
      await asegurarImagenResultado(primera.alumno);
    }
  };

  const confirmarYAvanzarIA = async () => {
    if (!revisionIaActiva || !onActualizarRespuesta) return;
    const { alumno, numeroPregunta, infoIa } = revisionIaActiva;
    const respActuales = { ...(alumno.respuestas || {}) };
    const iaActual = { ...(respActuales._ia || {}) };

    iaActual[numeroPregunta] = {
      ...infoIa,
      puntajeFinal: Number(puntajeIaSeleccionado),
      confirmado: true
    };

    const nuevasRespuestas = {
      ...respActuales,
      [numeroPregunta]: infoIa?.transcripcion || `${puntajeIaSeleccionado} pts`,
      _ia: iaActual
    };

    setGuardandoIa(true);
    try {
      setImagenesBajoDemanda((prev) => {
        const copia = { ...prev };
        delete copia[alumno.id];
        return copia;
      });
      await onActualizarRespuesta(alumno.id, nuevasRespuestas);
    } finally {
      setGuardandoIa(false);
    }
  };

  const confirmarYAvanzarDuda = async (forzarOmitida = false) => {
    if (!dudaActiva || !onActualizarRespuesta) return;
    const { alumno, numeroPregunta } = dudaActiva;
    const respActuales = { ...(alumno.respuestas || {}) };
    const revisadasPrevias = Array.isArray(respActuales._revisadas)
      ? respActuales._revisadas.map(Number)
      : [];

    const nuevaClave = forzarOmitida ? '' : claveDudaSeleccionada;
    const nuevasRespuestas = {
      ...respActuales,
      [numeroPregunta]: nuevaClave,
      _revisadas: Array.from(new Set([...revisadasPrevias, numeroPregunta]))
    };

    setGuardandoDuda(true);
    try {
      setImagenesBajoDemanda((prev) => {
        const copia = { ...prev };
        delete copia[alumno.id];
        return copia;
      });
      await onActualizarRespuesta(alumno.id, nuevasRespuestas);
      setClaveDudaSeleccionada('');
    } finally {
      setGuardandoDuda(false);
    }
  };

  const clasificarDesempeno = (pct) => {
    const val = Number(pct || 0);
    if (val >= cortes.muyBueno) {
      return { id: 'muy_bueno', label: 'Muy Bueno', rango: `${cortes.muyBueno}-100%`, color: '#10b981', bg: '#d1fae5', text: '#065f46' };
    }
    if (val >= cortes.bueno) {
      return { id: 'bueno', label: 'Bueno', rango: `${cortes.bueno}-${cortes.muyBueno - 1}%`, color: '#3b82f6', bg: '#dbeafe', text: '#1e40af' };
    }
    if (val >= cortes.aceptable) {
      return { id: 'aceptable', label: 'Aceptable', rango: `${cortes.aceptable}-${cortes.bueno - 1}%`, color: '#eab308', bg: '#fef9c3', text: '#854d0e' };
    }
    if (val >= cortes.insuficiente) {
      return { id: 'insuficiente', label: 'Insuficiente', rango: `${cortes.insuficiente}-${cortes.aceptable - 1}%`, color: '#f97316', bg: '#ffedd5', text: '#9a3412' };
    }
    return { id: 'muy_insuficiente', label: 'Muy Insuficiente', rango: `0-${cortes.insuficiente - 1}%`, color: '#ef4444', bg: '#fee2e2', text: '#991b1b' };
  };

  const promedioNota = totalAlumnos > 0
    ? (resultadosEfectivos.reduce((acc, r) => acc + Number(r.nota || 1.0), 0) / totalAlumnos).toFixed(1)
    : '0.0';

  const promedioLogro = totalAlumnos > 0
    ? Math.round(resultadosEfectivos.reduce((acc, r) => acc + Number(r.porcentaje || 0), 0) / totalAlumnos)
    : 0;

  const cursosUnicos = useMemo(() => {
    const setCursos = new Set();
    resultadosEfectivos.forEach((r) => {
      const c = (r.curso || '').trim();
      if (c) setCursos.add(c);
    });
    return Array.from(setCursos)
      .sort((a, b) => a.localeCompare(b, 'es', { numeric: true }))
      .map((nombre) => ({
        nombre,
        corto: abreviarCurso(nombre)
      }));
  }, [resultadosEfectivos]);

  const mostrarBarrasMultiplesPorCurso = esVistaNivelCompleto && cursosUnicos.length > 1;

  const gruposDesempeno = useMemo(() => {
    const definiciones = [
      { id: 'muy_insuficiente', label: 'Muy Insuficiente', rango: `0-${cortes.insuficiente - 1}%`, color: '#ef4444', bg: '#fee2e2', text: '#991b1b' },
      { id: 'insuficiente', label: 'Insuficiente', rango: `${cortes.insuficiente}-${cortes.aceptable - 1}%`, color: '#f97316', bg: '#ffedd5', text: '#9a3412' },
      { id: 'aceptable', label: 'Aceptable', rango: `${cortes.aceptable}-${cortes.bueno - 1}%`, color: '#eab308', bg: '#fef9c3', text: '#854d0e' },
      { id: 'bueno', label: 'Bueno', rango: `${cortes.bueno}-${cortes.muyBueno - 1}%`, color: '#3b82f6', bg: '#dbeafe', text: '#1e40af' },
      { id: 'muy_bueno', label: 'Muy Bueno', rango: `${cortes.muyBueno}-100%`, color: '#10b981', bg: '#d1fae5', text: '#065f46' }
    ];

    return definiciones.map((def) => {
      const estudiantesGrupo = resultadosEfectivos
        .filter((r) => clasificarDesempeno(r.porcentaje).id === def.id)
        .sort((a, b) => a.nombre.localeCompare(b.nombre));

      const porCurso = cursosUnicos.map((cObj) => {
        const totalDelCurso = resultadosEfectivos.filter((r) => (r.curso || '').trim() === cObj.nombre).length;
        const estDelCursoEnGrupo = estudiantesGrupo.filter((r) => (r.curso || '').trim() === cObj.nombre);
        const pctCurso = totalDelCurso > 0 ? Math.round((estDelCursoEnGrupo.length / totalDelCurso) * 100) : 0;
        return {
          curso: cObj.nombre,
          corto: cObj.corto,
          cantidad: estDelCursoEnGrupo.length,
          totalCurso: totalDelCurso,
          pctCurso,
          estudiantes: estDelCursoEnGrupo
        };
      });

      return {
        ...def,
        estudiantes: estudiantesGrupo,
        porCurso
      };
    });
  }, [resultadosEfectivos, cortes, cursosUnicos]);

  const maxAlumnosGrupo = Math.max(1, ...gruposDesempeno.map((g) => g.estudiantes.length));
  const maxAlumnosGrupoPorCurso = Math.max(
    1,
    ...gruposDesempeno.flatMap((g) => g.porCurso.map((c) => c.cantidad))
  );

  const { listaOAs, analisisPreguntas } = useMemo(() => {
    const mapaOA = {};
    const preguntasArr = [];

    for (let p = 1; p <= numPreguntas; p++) {
      const itemPauta = pauta[p];
      const tipoItem = obtenerTipoItem(itemPauta);
      const clavesCorrectas = obtenerClavesCorrectasItem(itemPauta);
      const puntajeItem = obtenerPuntajeItem(itemPauta);
      const esAnulada = puntajeItem === 0;
      const oaNombre = (typeof itemPauta === 'object' && itemPauta?.oa) ? itemPauta.oa.trim() : 'General';
      const oaDesc = (typeof itemPauta === 'object' && itemPauta?.habilidad) ? itemPauta.habilidad.trim() : '';

      let aciertos = 0;
      let sumaPtsObtenidosItem = 0;
      const porOpcion = {};
      opciones.forEach((op) => { porOpcion[op] = []; });
      const omitidasList = [];
      const doblesList = [];

      const mapaCursoItem = {};
      cursosUnicos.forEach((cObj) => {
        mapaCursoItem[cObj.nombre] = { sumaPts: 0, totalAlumnosCurso: 0, aciertosCurso: 0 };
      });

      resultadosEfectivos.forEach((r) => {
        const resp = (r.respuestas && r.respuestas[p]) || '';
        const cursoAl = (r.curso || '').trim();
        if (cursoAl && mapaCursoItem[cursoAl]) {
          mapaCursoItem[cursoAl].totalAlumnosCurso += 1;
        }

        if (tipoItem === 'completacion' || tipoItem === 'desarrollo') {
          const ptsAl = obtenerPuntosObtenidosEnPregunta(p, r.respuestas || {});
          sumaPtsObtenidosItem += ptsAl;
          if (ptsAl >= puntajeItem && puntajeItem > 0) aciertos++;

          if (cursoAl && mapaCursoItem[cursoAl]) {
            mapaCursoItem[cursoAl].sumaPts += ptsAl;
            if (ptsAl >= puntajeItem && puntajeItem > 0) {
              mapaCursoItem[cursoAl].aciertosCurso += 1;
            }
          }
        } else {
          if (!resp || resp === 'DUDOSA') {
            omitidasList.push(r);
          } else if (resp === 'DOBLE') {
            doblesList.push(r);
          } else {
            if (porOpcion[resp]) porOpcion[resp].push(r);
            if (!esAnulada && clavesCorrectas.includes(resp)) {
              aciertos++;
              sumaPtsObtenidosItem += puntajeItem;
              if (cursoAl && mapaCursoItem[cursoAl]) {
                mapaCursoItem[cursoAl].sumaPts += puntajeItem;
                mapaCursoItem[cursoAl].aciertosCurso += 1;
              }
            }
          }
        }
      });

      const pctLogro = !esAnulada && totalAlumnos > 0 && puntajeItem > 0
        ? Math.round((sumaPtsObtenidosItem / (totalAlumnos * puntajeItem)) * 100)
        : 0;
      const colorInfo = esAnulada
        ? { id: 'anulada', label: 'Anulada', rango: '0 pts', color: '#94a3b8', bg: '#f1f5f9', text: '#475569' }
        : clasificarDesempeno(pctLogro);

      const porCurso = cursosUnicos.map((cObj) => {
        const statsC = mapaCursoItem[cObj.nombre] || { sumaPts: 0, totalAlumnosCurso: 0, aciertosCurso: 0 };
        const pctC = !esAnulada && statsC.totalAlumnosCurso > 0 && puntajeItem > 0
          ? Math.round((statsC.sumaPts / (statsC.totalAlumnosCurso * puntajeItem)) * 100)
          : 0;
        const nivelCursoItem = esAnulada
          ? { id: 'anulada', label: 'Anulada', color: '#94a3b8' }
          : clasificarDesempeno(pctC);

        return {
          curso: cObj.nombre,
          corto: cObj.corto,
          colorDesempeno: nivelCursoItem.color,
          pctLogro: pctC,
          aciertos: statsC.aciertosCurso,
          total: statsC.totalAlumnosCurso
        };
      });

      const claveTexto = tipoItem === 'completacion'
        ? (itemPauta?.respuestaExacta || '-')
        : tipoItem === 'desarrollo'
        ? `Rúbrica (${puntajeItem} pts)`
        : (clavesCorrectas.length > 0 ? clavesCorrectas.join(' / ') : '-');

      preguntasArr.push({
        numero: p,
        tipo: tipoItem,
        clavesCorrectas,
        claveTexto,
        anulada: esAnulada,
        oa: oaNombre,
        descripcion: oaDesc,
        aciertos,
        pctLogro,
        colorInfo,
        porOpcion,
        omitidasList,
        doblesList,
        porCurso
      });

      if (!mapaOA[oaNombre]) {
        mapaOA[oaNombre] = {
          oa: oaNombre,
          descripcion: oaDesc,
          preguntas: [],
          preguntasValidas: 0,
          sumaLogros: 0
        };
      }
      mapaOA[oaNombre].preguntas.push(p);
      if (!esAnulada) {
        mapaOA[oaNombre].preguntasValidas++;
        mapaOA[oaNombre].sumaLogros += pctLogro;
      }
      if (oaDesc && !mapaOA[oaNombre].descripcion) {
        mapaOA[oaNombre].descripcion = oaDesc;
      }
    }

    const paletaOA = ['#4f46e5', '#06b6d4', '#8b5cf6', '#10b981', '#f59e0b', '#ec4899'];
    const oasCalculados = Object.values(mapaOA).map((g, idx) => ({
      ...g,
      promedioLogro: g.preguntasValidas > 0 ? Math.round(g.sumaLogros / g.preguntasValidas) : 0,
      color: paletaOA[idx % paletaOA.length]
    }));

    return { listaOAs: oasCalculados, analisisPreguntas: preguntasArr };
  }, [resultadosEfectivos, numPreguntas, pauta, opciones, totalAlumnos, cortes, cursosUnicos]);

  const preguntasOrdenadas = useMemo(() => {
    const copia = [...analisisPreguntas];
    if (ordenItems === 'asc') return copia.sort((a, b) => a.pctLogro - b.pctLogro);
    if (ordenItems === 'desc') return copia.sort((a, b) => b.pctLogro - a.pctLogro);
    return copia.sort((a, b) => a.numero - b.numero);
  }, [analisisPreguntas, ordenItems]);

  const preguntasTableroOrdenadas = useMemo(() => {
    return [...analisisPreguntas].sort((a, b) => {
      if (a.anulada !== b.anulada) return a.anulada ? 1 : -1;
      if (b.pctLogro !== a.pctLogro) return b.pctLogro - a.pctLogro;
      return a.numero - b.numero;
    });
  }, [analisisPreguntas]);

  const alumnosTableroOrdenados = useMemo(() => {
    return [...resultadosEfectivos].sort((a, b) => {
      const diffPct = Number(b.porcentaje || 0) - Number(a.porcentaje || 0);
      if (diffPct !== 0) return diffPct;
      return a.nombre.localeCompare(b.nombre);
    });
  }, [resultadosEfectivos]);

  const calcularLogroAlumnoEnOA = (alumno, oaObj, mapaRespuestasOverride = null) => {
    const mapa = mapaRespuestasOverride || alumno.respuestas || {};
    let ptsObtenidos = 0;
    let ptsTotales = 0;
    oaObj.preguntas.forEach((numP) => {
      const itemPauta = pauta[numP];
      const pts = obtenerPuntajeItem(itemPauta);
      if (pts > 0) {
        ptsTotales += pts;
        ptsObtenidos += obtenerPuntosObtenidosEnPregunta(numP, mapa);
      }
    });
    return ptsTotales > 0 ? Math.round((ptsObtenidos / ptsTotales) * 100) : 0;
  };

  const toggleOrdenTabla = (col) => {
    setOrdenTabla((prev) => ({
      col,
      dir: prev.col === col && prev.dir === 'asc' ? 'desc' : 'asc'
    }));
  };

  const alumnosFiltradosYOrdenados = useMemo(() => {
    return resultadosEfectivos
      .filter((r) =>
        r.nombre.toLowerCase().includes(busqueda.toLowerCase()) ||
        r.rut.toLowerCase().includes(busqueda.toLowerCase()) ||
        (r.curso || '').toLowerCase().includes(busqueda.toLowerCase()) ||
        (r.colegio_nombre || r.colegio || '').toLowerCase().includes(busqueda.toLowerCase())
      )
      .sort((a, b) => {
        let cmp = 0;
        if (ordenTabla.col === 'nombre') cmp = a.nombre.localeCompare(b.nombre);
        else if (ordenTabla.col === 'curso') cmp = (a.curso || '').localeCompare(b.curso || '');
        else if (ordenTabla.col === 'colegio') cmp = (a.colegio_nombre || a.colegio || '').localeCompare(b.colegio_nombre || b.colegio || '');
        else if (ordenTabla.col === 'puntaje') cmp = Number(a.puntaje) - Number(b.puntaje);
        else if (ordenTabla.col === 'porcentaje') cmp = Number(a.porcentaje) - Number(b.porcentaje);
        else if (ordenTabla.col === 'nota') cmp = Number(a.nota) - Number(b.nota);
        else if (ordenTabla.col.startsWith('oa_')) {
          const oaNombre = ordenTabla.col.replace('oa_', '');
          const oaObj = listaOAs.find((o) => o.oa === oaNombre);
          if (oaObj) {
            cmp = calcularLogroAlumnoEnOA(a, oaObj) - calcularLogroAlumnoEnOA(b, oaObj);
          }
        }
        return ordenTabla.dir === 'asc' ? cmp : -cmp;
      });
  }, [resultadosEfectivos, busqueda, ordenTabla, listaOAs]);

  const manejarSubirPdfPrueba = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (pdfPruebaUrl && pdfPruebaUrl.startsWith('blob:')) URL.revokeObjectURL(pdfPruebaUrl);
    const url = URL.createObjectURL(file);
    setPdfPruebaUrl(url);
    setPdfPruebaNombre(file.name);
  };

  const abrirModalAlumno = async (al, origen = null) => {
    setOrigenModalAlumno(origen);
    setModalAlumnoId(al.id);
    setRespuestasEditadas({ ...(al.respuestas || {}) });
    setEditandoRespuestas(false);
    setZoomImagen(false);
    await asegurarImagenResultado(al);
  };

  const cerrarModalAlumno = () => {
    setModalAlumnoId(null);
    setOrigenModalAlumno(null);
  };

  const volverDesdeModalAlumno = () => {
    const origen = origenModalAlumno;
    setModalAlumnoId(null);
    setOrigenModalAlumno(null);
    if (!origen) return;
    if (origen.tipo === 'tablero') {
      setModalTableroMaestro(true);
    } else if (origen.tipo === 'grupo' && origen.grupo) {
      setModalGrupo(origen.grupo);
    }
  };

  const guardarCambiosAlumno = async () => {
    if (!modalAlumno || !onActualizarRespuesta) return;
    setGuardandoEdicion(true);
    try {
      setImagenesBajoDemanda((prev) => {
        const copia = { ...prev };
        delete copia[modalAlumno.id];
        return copia;
      });
      const actualizado = await onActualizarRespuesta(modalAlumno.id, respuestasEditadas);
      if (actualizado) {
        setEditandoRespuestas(false);
      }
    } finally {
      setGuardandoEdicion(false);
    }
  };

  const exportarExcel = () => {
    if (resultadosEfectivos.length === 0) return;

    const hojaAlumnos = alumnosFiltradosYOrdenados.map((r) => {
      const des = clasificarDesempeno(r.porcentaje);
      const fila = {
        Estudiante: r.nombre,
        RUT: r.rut,
        Curso: r.curso || '-',
        ...(mostrarComparativoColegios ? { Colegio: r.colegio_nombre || r.colegio || r.colegio_id || '-' } : {}),
        Puntaje: `${r.puntaje}/${r.total}`,
        '% Logro': Number(r.porcentaje),
        Nota: Number(r.nota).toFixed(1),
        Desempeño: des.label
      };
      listaOAs.forEach((oa) => {
        fila[`% ${oa.oa}`] = calcularLogroAlumnoEnOA(r, oa);
      });
      for (let p = 1; p <= numPreguntas; p++) {
        const tipo = obtenerTipoItem(pauta[p]);
        if (tipo === 'completacion' || tipo === 'desarrollo') {
          fila[`P${p}`] = `${obtenerPuntosObtenidosEnPregunta(p, r.respuestas || {})} pts`;
        } else {
          fila[`P${p}`] = (r.respuestas && r.respuestas[p]) || '-';
        }
      }
      return fila;
    });

    const hojaItems = analisisPreguntas.map((it) => {
      const fila = {
        Pregunta: `P${it.numero}`,
        Tipo: it.tipo,
        'Clave / Pauta': it.anulada ? 'ANULADA' : it.claveTexto,
        OA: it.oa,
        '% Logro General': it.anulada ? 'ANULADA' : it.pctLogro,
        Aciertos: it.aciertos
      };
      if (mostrarBarrasMultiplesPorCurso) {
        it.porCurso.forEach((cStat) => {
          fila[`% Logro ${cStat.curso}`] = it.anulada ? 'ANULADA' : cStat.pctLogro;
        });
      }
      opciones.forEach((op) => {
        fila[`Alt ${op}`] = it.tipo === 'alternativa' ? (it.porOpcion[op]?.length || 0) : '-';
      });
      fila['Omitidas'] = it.tipo === 'alternativa' ? it.omitidasList.length : '-';
      fila['Dobles'] = it.tipo === 'alternativa' ? it.doblesList.length : '-';
      return fila;
    });

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(hojaAlumnos), 'Nomina_Resultados');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(hojaItems), 'Logro_Por_Pregunta');

    if (mostrarComparativoColegios && comparativoColegiosStats.length > 0) {
      const hojaColegios = comparativoColegiosStats.map((c) => ({
        Colegio: c.nombre,
        Evaluados: c.cantidad,
        'Promedio Nota': Number(c.promedioNota),
        '% Logro': c.promedioLogro,
        '% Aprobación': c.aprobacion
      }));
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(hojaColegios), 'Comparativo_Colegios');
    }

    XLSX.writeFile(wb, `Reporte_${(config.tituloPrueba || 'Evaluacion').replace(/\s+/g, '_')}.xlsx`);
  };

  const descargarInformeTecnicoUTP = () => {
    if (resultadosEfectivos.length === 0) return;

    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'letter' });
    const fechaHoy = new Date().toLocaleDateString('es-CL');
    const notasArr = resultadosEfectivos.map((r) => Number(r.nota || 1.0));
    const aprobadosCount = notasArr.filter((n) => n >= notaAprob).length;
    const tasaAprobacion = totalAlumnos > 0 ? Math.round((aprobadosCount / totalAlumnos) * 100) : 0;

    let y = 12;

    doc.setFillColor(30, 58, 138);
    doc.roundedRect(12, y, 192, 23, 3, 3, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.text('REPORTE VISUAL DE RESULTADOS Y COBERTURA CURRICULAR', 16, y + 6);

    doc.setFontSize(13);
    const tituloCorto = doc.splitTextToSize((config.tituloPrueba || 'Evaluación').toUpperCase(), 145)[0];
    doc.text(tituloCorto, 16, y + 13);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.text(
      `Asignatura: ${config.asignatura || '-'}  |  Evaluados: ${totalAlumnos}  |  Exigencia: ${config.exigencia || 60}%  |  Escala: ${Number(config.notaMin || 1).toFixed(1)} - ${Number(config.notaMax || 7).toFixed(1)}`,
      16,
      y + 19
    );
    doc.text(`Fecha: ${fechaHoy}`, 200, y + 6, { align: 'right' });

    y += 28;

    const kpis = [
      { label: 'RINDIERON', val: `${totalAlumnos}`, color: [15, 23, 42] },
      { label: 'PROMEDIO DE NOTAS', val: `${promedioNota}`, color: Number(promedioNota) >= notaAprob ? [22, 163, 74] : [220, 38, 38] },
      { label: 'PORCENTAJE DE LOGRO', val: `${promedioLogro}%`, color: [37, 99, 235] },
      { label: 'TASA APROBACIÓN', val: `${tasaAprobacion}%`, color: [79, 70, 229] }
    ];
    kpis.forEach((k, idx) => {
      const xK = 12 + idx * 48.5;
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(203, 213, 225);
      doc.roundedRect(xK, y, 46.5, 18, 2.5, 2.5, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.5);
      doc.setTextColor(100, 116, 139);
      doc.text(k.label, xK + 23.25, y + 5.5, { align: 'center' });

      doc.setFontSize(13.5);
      doc.setTextColor(...k.color);
      doc.text(k.val, xK + 23.25, y + 14, { align: 'center' });
    });

    y += 24;

    doc.setDrawColor(226, 232, 240);
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(12, y, 192, 84, 3, 3, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text('GRÁFICO 1: PORCENTAJE DE LOGRO POR OBJETIVO DE APRENDIZAJE (OA)', 16, y + 6.5);

    const chartOaX = 18;
    const chartOaY = y + 14;
    const chartOaW = 180;
    const chartOaH = 44;

    doc.setFillColor(248, 250, 252);
    doc.rect(chartOaX, chartOaY, chartOaW, chartOaH, 'F');
    doc.setDrawColor(203, 213, 225);
    doc.line(chartOaX, chartOaY + chartOaH, chartOaX + chartOaW, chartOaY + chartOaH);

    const nOas = Math.max(1, listaOAs.length);
    const slotOa = chartOaW / nOas;
    const barOaW = Math.min(26, slotOa * 0.55);

    listaOAs.forEach((oaObj, idx) => {
      const rgb = hexToRgb(oaObj.color);
      const pct = oaObj.promedioLogro;
      const barH = Math.max(2, (pct / 100) * (chartOaH - 8));
      const xCenter = chartOaX + idx * slotOa + slotOa / 2;
      const xBar = xCenter - barOaW / 2;
      const yBar = chartOaY + chartOaH - barH;

      doc.setFillColor(...rgb);
      doc.roundedRect(xBar, yBar, barOaW, barH, 1.5, 1.5, 'F');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(15, 23, 42);
      doc.text(`${pct}%`, xCenter, yBar - 1.8, { align: 'center' });

      doc.setFontSize(7.5);
      doc.setTextColor(51, 65, 85);
      const oaLbl = doc.splitTextToSize(oaObj.oa, slotOa - 2)[0];
      doc.text(oaLbl, xCenter, chartOaY + chartOaH + 4.5, { align: 'center' });
    });

    let yOaLey = chartOaY + chartOaH + 9;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(71, 85, 105);
    listaOAs.slice(0, 4).forEach((oaObj) => {
      const descShort = oaObj.descripcion ? `: ${oaObj.descripcion}` : '';
      const lineaTxt = doc.splitTextToSize(`• ${oaObj.oa} (Ítems: ${oaObj.preguntas.join(', ')})${descShort}`, 182)[0];
      doc.text(lineaTxt, 17, yOaLey);
      yOaLey += 3.6;
    });

    y += 90;

    doc.setDrawColor(226, 232, 240);
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(12, y, 192, 82, 3, 3, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text('GRÁFICO 2: GRUPOS DE DESEMPEÑO DEL CURSO / NIVEL', 16, y + 6.5);

    const chartGrpX = 18;
    const chartGrpY = y + 14;
    const chartGrpW = 180;
    const chartGrpH = 48;

    doc.setFillColor(248, 250, 252);
    doc.rect(chartGrpX, chartGrpY, chartGrpW, chartGrpH, 'F');
    doc.setDrawColor(203, 213, 225);
    doc.line(chartGrpX, chartGrpY + chartGrpH, chartGrpX + chartGrpW, chartGrpY + chartGrpH);

    const slotGrp = chartGrpW / 5;
    const barGrpW = 20;

    gruposDesempeno.forEach((g, idx) => {
      const cant = g.estudiantes.length;
      const pctG = totalAlumnos > 0 ? Math.round((cant / totalAlumnos) * 100) : 0;
      const hBar = Math.max(2, (cant / maxAlumnosGrupo) * (chartGrpH - 9));
      const xCenter = chartGrpX + idx * slotGrp + slotGrp / 2;
      const yBar = chartGrpY + chartGrpH - hBar;
      const rgb = hexToRgb(g.color);

      doc.setFillColor(...rgb);
      doc.roundedRect(xCenter - barGrpW / 2, yBar, barGrpW, hBar, 1.5, 1.5, 'F');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.8);
      doc.setTextColor(15, 23, 42);
      doc.text(`${cant} (${pctG}%)`, xCenter, yBar - 1.8, { align: 'center' });

      doc.setFontSize(7.2);
      doc.setTextColor(30, 41, 59);
      doc.text(g.label, xCenter, chartGrpY + chartGrpH + 4.5, { align: 'center' });

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.5);
      doc.setTextColor(100, 116, 139);
      doc.text(g.rango, xCenter, chartGrpY + chartGrpH + 8.5, { align: 'center' });
    });

    doc.addPage('letter', 'portrait');
    y = 12;

    const bloquesPreguntas = preguntasOrdenadas.length > 30
      ? [preguntasOrdenadas.slice(0, Math.ceil(preguntasOrdenadas.length / 2)), preguntasOrdenadas.slice(Math.ceil(preguntasOrdenadas.length / 2))]
      : [preguntasOrdenadas];

    const altoCardPreg = bloquesPreguntas.length === 2 ? 156 : 92;
    doc.setDrawColor(226, 232, 240);
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(12, y, 192, altoCardPreg, 3, 3, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text('GRÁFICO 3: PORCENTAJE DE LOGRO POR PREGUNTA', 16, y + 6.5);

    let yBloqueP = y + 14;
    bloquesPreguntas.forEach((subLista) => {
      const chPX = 16;
      const chPW = 184;
      const chPH = 52;

      doc.setFillColor(248, 250, 252);
      doc.rect(chPX, yBloqueP, chPW, chPH, 'F');
      doc.setDrawColor(203, 213, 225);
      doc.line(chPX, yBloqueP + chPH, chPX + chPW, yBloqueP + chPH);

      const nSub = Math.max(1, subLista.length);
      const slotP = chPW / nSub;
      const barPW = Math.min(8, Math.max(2.6, slotP * 0.68));

      subLista.forEach((it, idx) => {
        const xC = chPX + idx * slotP + slotP / 2;
        const pct = it.anulada ? 0 : it.pctLogro;
        const hP = Math.max(1.8, (pct / 100) * (chPH - 9));
        const yP = yBloqueP + chPH - hP;
        const rgb = hexToRgb(it.colorInfo.color);

        doc.setFillColor(...rgb);
        doc.rect(xC - barPW / 2, yP, barPW, hP, 'F');

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(nSub > 25 ? 4.8 : 6);
        doc.setTextColor(51, 65, 85);
        doc.text(it.anulada ? 'AN' : `${pct}%`, xC, yP - 1.3, { align: 'center' });

        doc.setFontSize(nSub > 25 ? 5 : 6.2);
        doc.text(`P${it.numero}`, xC, yBloqueP + chPH + 4, { align: 'center' });
      });

      yBloqueP += chPH + 14;
    });

    doc.addPage('letter', 'landscape');
    const pageW = 279.4;
    const pageH = 215.9;
    y = 12;

    doc.setFillColor(15, 23, 42);
    doc.roundedRect(10, y, pageW - 20, 14, 2.5, 2.5, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text(`TABLERO MAESTRO DE RESULTADOS — ${(config.tituloPrueba || 'Evaluación').toUpperCase()}`, 14, y + 6.5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.text('Ordenado de mayor a menor % de logro en ambos ejes (ítems arriba, estudiantes abajo)', 14, y + 11.2);

    y += 18;

    const colAlumnoW = 48;
    const colLogroW = 11;
    const colNotaW = 10;
    const nColsPreg = Math.max(1, preguntasTableroOrdenadas.length);
    const anchoDisponibleItems = pageW - 20 - colAlumnoW - colLogroW - colNotaW;
    const colPregW = anchoDisponibleItems / nColsPreg;
    const fontTabla = nColsPreg > 35 ? 4.5 : nColsPreg > 25 ? 5.2 : 6;

    const dibujarCabeceraTablero = (yPos) => {
      doc.setFillColor(15, 23, 42);
      doc.rect(10, yPos, pageW - 20, 9.5, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.5);
      doc.text('ESTUDIANTE', 12, yPos + 6);
      doc.text('LOGRO', 10 + colAlumnoW + colLogroW / 2, yPos + 6, { align: 'center' });
      doc.text('NOTA', 10 + colAlumnoW + colLogroW + colNotaW / 2, yPos + 6, { align: 'center' });

      preguntasTableroOrdenadas.forEach((it, idx) => {
        const xCell = 10 + colAlumnoW + colLogroW + colNotaW + idx * colPregW;
        if (it.anulada) {
          doc.setFillColor(71, 85, 105);
          doc.rect(xCell, yPos, colPregW, 9.5, 'F');
        }
        doc.setTextColor(255, 255, 255);
        doc.setFontSize(fontTabla);
        doc.text(`P${it.numero}`, xCell + colPregW / 2, yPos + 4, { align: 'center' });
        doc.setTextColor(147, 197, 253);
        doc.setFontSize(Math.max(4, fontTabla - 0.7));
        doc.text(it.anulada ? 'AN' : `${it.pctLogro}%`, xCell + colPregW / 2, yPos + 7.8, { align: 'center' });
      });
    };

    dibujarCabeceraTablero(y);
    y += 9.5;

    const rowH = 5.4;
    alumnosTableroOrdenados.forEach((al, idxAl) => {
      if (y + rowH > pageH - 14) {
        doc.addPage('letter', 'landscape');
        y = 12;
        dibujarCabeceraTablero(y);
        y += 9.5;
      }

      doc.setFillColor(idxAl % 2 === 0 ? 255 : 248, idxAl % 2 === 0 ? 255 : 250, idxAl % 2 === 0 ? 255 : 252);
      doc.setDrawColor(226, 232, 240);
      doc.rect(10, y, pageW - 20, rowH, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.2);
      doc.setTextColor(30, 58, 138);
      const nomCorto = doc.splitTextToSize(al.nombre || '', colAlumnoW - 3)[0];
      doc.text(nomCorto, 11.5, y + 3.8);

      doc.setTextColor(15, 23, 42);
      doc.text(`${al.porcentaje}%`, 10 + colAlumnoW + colLogroW / 2, y + 3.8, { align: 'center' });

      const notaVal = Number(al.nota || 1.0);
      doc.setTextColor(notaVal >= notaAprob ? 22 : 220, notaVal >= notaAprob ? 163 : 38, notaVal >= notaAprob ? 74 : 38);
      doc.text(notaVal.toFixed(1), 10 + colAlumnoW + colLogroW + colNotaW / 2, y + 3.8, { align: 'center' });

      preguntasTableroOrdenadas.forEach((it, idxP) => {
        const xCell = 10 + colAlumnoW + colLogroW + colNotaW + idxP * colPregW;
        let bg = [248, 250, 252];
        let fg = [148, 163, 184];
        let txtCell = '-';

        if (it.tipo === 'completacion' || it.tipo === 'desarrollo') {
          const ptsMax = obtenerPuntajeItem(pauta[it.numero]);
          const ptsAl = obtenerPuntosObtenidosEnPregunta(it.numero, al.respuestas || {});
          const pleno = !it.anulada && ptsAl >= ptsMax && ptsMax > 0;
          const parcial = !it.anulada && ptsAl > 0 && ptsAl < ptsMax;

          if (it.anulada) {
            bg = [241, 245, 249]; fg = [100, 116, 139]; txtCell = 'AN';
          } else if (pleno) {
            bg = [220, 252, 231]; fg = [22, 101, 52]; txtCell = `${ptsAl}/${ptsMax}`;
          } else if (parcial) {
            bg = [254, 249, 195]; fg = [133, 77, 14]; txtCell = `${ptsAl}/${ptsMax}`;
          } else {
            bg = [254, 226, 226]; fg = [153, 27, 27]; txtCell = `0/${ptsMax}`;
          }
        } else {
          const resp = al.respuestas?.[it.numero] || '';
          const ok = !it.anulada && it.clavesCorrectas.includes(resp);
          if (it.anulada) {
            bg = [241, 245, 249]; fg = [100, 116, 139]; txtCell = 'AN';
          } else if (ok) {
            bg = [220, 252, 231]; fg = [22, 101, 52]; txtCell = 'OK';
          } else if (!resp || resp === 'DUDOSA') {
            bg = [248, 250, 252]; fg = [148, 163, 184]; txtCell = resp === 'DUDOSA' ? '?' : '-';
          } else {
            bg = [254, 226, 226]; fg = [153, 27, 27]; txtCell = resp === 'DOBLE' ? 'DUP' : `X:${resp}`;
          }
        }

        doc.setFillColor(...bg);
        doc.setDrawColor(235, 240, 245);
        doc.rect(xCell, y, colPregW, rowH, 'FD');

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(fontTabla);
        doc.setTextColor(...fg);
        doc.text(txtCell, xCell + colPregW / 2, y + 3.8, { align: 'center' });
      });

      y += rowH;
    });

    const yFirma = Math.min(pageH - 10, y + 14);
    if (yFirma <= pageH - 8) {
      doc.setDrawColor(100, 116, 139);
      doc.setLineWidth(0.3);
      doc.line(45, yFirma, 115, yFirma);
      doc.line(165, yFirma, 235, yFirma);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(51, 65, 85);
      doc.text('Firma Docente Asignatura', 80, yFirma + 4, { align: 'center' });
      doc.text('V°B° Unidad Técnico Pedagógica (UTP)', 200, yFirma + 4, { align: 'center' });
    }

    doc.save(`Informe_Graficos_UTP_${(config.tituloPrueba || 'Evaluacion').replace(/\s+/g, '_')}.pdf`);
  };

  if (resultados.length === 0) {
    return (
      <div style={{ background: '#ffffff', padding: '44px 24px', borderRadius: '14px', border: '1px solid #e2e8f0', textAlign: 'center' }}>
        <BarChart3 size={44} color="#94a3b8" style={{ marginBottom: '12px' }} />
        <h3 style={{ margin: '0 0 8px 0', fontSize: '18px', color: '#0f172a' }}>Aún no hay resultados escaneados</h3>
        <p style={{ margin: 0, color: '#64748b', fontSize: '14px' }}>
          Sube las hojas de respuestas o el PDF escaneado en la pestaña Escanear Hojas para visualizar el panel interactivo.
        </p>
      </div>
    );
  }

  const itemActivoModal = modalItemNum ? analisisPreguntas.find((it) => it.numero === modalItemNum) : null;
  const imagenAlumnoModal = obtenerImagenHoja(modalAlumno);
  const imagenDudaModal = dudaActiva ? obtenerImagenHoja(dudaActiva.alumno) : null;
  const imagenIaModal = revisionIaActiva
    ? (revisionIaActiva.infoIa?.imagenRecorte || obtenerImagenHoja(revisionIaActiva.alumno))
    : null;

  const IconoOrden = ({ col }) => {
    if (ordenTabla.col !== col) return <ArrowUpDown size={12} color="#94a3b8" />;
    return ordenTabla.dir === 'asc' ? <ArrowUp size={12} color="#2563eb" /> : <ArrowDown size={12} color="#2563eb" />;
  };

  const estiloCabeceraDesplegable = {
    width: '100%',
    background: 'transparent',
    border: 'none',
    padding: 0,
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    cursor: 'pointer',
    textAlign: 'left',
    gap: '12px'
  };

  const anchoGrupoPregunta = mostrarBarrasMultiplesPorCurso
    ? Math.max(76, cursosUnicos.length * 36 + 18)
    : 32;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <div style={{ background: '#ffffff', padding: '24px', borderRadius: '14px', border: '1px solid #e2e8f0', boxShadow: '0 1px 3px rgba(0,0,0,0.04)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '14px', marginBottom: '20px' }}>
          <div>
            <h2 style={{ margin: 0, fontSize: '22px', fontWeight: '800', color: '#0f172a' }}>
              {config.tituloPrueba || 'Evaluación'}
            </h2>
            <p style={{ margin: '4px 0 0 0', fontSize: '13.5px', color: '#64748b' }}>
              {mostrarComparativoColegios && colegioFiltro === 'TODOS'
                ? `Consolidado Organización${organizacionNombre ? ` (${organizacionNombre})` : ''}`
                : 'Consolidado General'} — <strong>{totalAlumnos} alumnos evaluados</strong> &nbsp;|&nbsp; Exigencia: <strong>{config.exigencia || 60}%</strong> &nbsp;|&nbsp; Escala: <strong>{Number(config.notaMin || 1).toFixed(1)} - {Number(config.notaMax || 7).toFixed(1)}</strong>
            </p>
          </div>

          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
            {mostrarComparativoColegios && (
              <select
                value={colegioFiltro}
                onChange={(e) => setColegioFiltro(e.target.value)}
                style={{
                  padding: '8px 12px',
                  borderRadius: '8px',
                  border: '1px solid #93c5fd',
                  background: '#eff6ff',
                  color: '#1e3a8a',
                  fontSize: '12.5px',
                  fontWeight: '700',
                  cursor: 'pointer'
                }}
              >
                <option value="TODOS">Todos los colegios ({colegiosDisponibles.length})</option>
                {colegiosDisponibles.map((col) => (
                  <option key={col.id} value={col.id}>
                    {col.nombre}
                  </option>
                ))}
              </select>
            )}

            {permitirRevisarIa && pendientesRevisionIA.length > 0 && (
              <button
                type="button"
                onClick={abrirModalRevisionIA}
                style={{
                  background: '#ede9fe',
                  color: '#5b21b6',
                  border: '1px solid #8b5cf6',
                  borderRadius: '8px',
                  padding: '8px 12px',
                  fontSize: '12.5px',
                  fontWeight: '800',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px'
                }}
              >
                <Sparkles size={15} />
                Revisar desarrollo y completación IA ({pendientesRevisionIA.length})
              </button>
            )}

            {permitirRevisarDudas && (
              <button
                type="button"
                onClick={abrirModalDudas}
                disabled={pendientesDoblesYBlancas.length === 0}
                style={{
                  background: pendientesDoblesYBlancas.length > 0 ? '#fef3c7' : '#f8fafc',
                  color: pendientesDoblesYBlancas.length > 0 ? '#92400e' : '#94a3b8',
                  border: `1px solid ${pendientesDoblesYBlancas.length > 0 ? '#f59e0b' : '#cbd5e1'}`,
                  borderRadius: '8px',
                  padding: '8px 12px',
                  fontSize: '12.5px',
                  fontWeight: '700',
                  cursor: pendientesDoblesYBlancas.length > 0 ? 'pointer' : 'not-allowed',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px'
                }}
              >
                <AlertTriangle size={15} />
                Revisar preguntas dobles, dudosas y blancas ({pendientesDoblesYBlancas.length})
              </button>
            )}

            <label
              style={{
                background: pdfPruebaUrl ? '#eff6ff' : '#f8fafc',
                color: pdfPruebaUrl ? '#1d4ed8' : '#334155',
                border: `1px solid ${pdfPruebaUrl ? '#93c5fd' : '#cbd5e1'}`,
                borderRadius: '8px',
                padding: '8px 12px',
                fontSize: '12.5px',
                fontWeight: '600',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '6px'
              }}
            >
              <FileText size={15} />
              {pdfPruebaNombre ? `PDF: ${pdfPruebaNombre.slice(0, 18)}...` : 'Adjuntar PDF Prueba'}
              <input type="file" accept="application/pdf" onChange={manejarSubirPdfPrueba} style={{ display: 'none' }} />
            </label>

            <button
              onClick={() => setMostrarConfigCortes(!mostrarConfigCortes)}
              style={{
                background: '#f8fafc',
                color: '#334155',
                border: '1px solid #cbd5e1',
                borderRadius: '8px',
                padding: '8px 12px',
                fontSize: '12.5px',
                fontWeight: '600',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '6px'
              }}
            >
              <SlidersHorizontal size={15} />
              Límites de Logro
            </button>

            <button
              type="button"
              onClick={descargarInformeTecnicoUTP}
              style={{
                background: '#1e3a8a',
                color: '#ffffff',
                border: 'none',
                borderRadius: '8px',
                padding: '8px 14px',
                fontSize: '12.5px',
                fontWeight: '700',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '6px'
              }}
            >
              <FileCheck2 size={15} />
              Informe Gráficos UTP (PDF)
            </button>

            <button
              onClick={exportarExcel}
              style={{
                background: '#16a34a',
                color: '#ffffff',
                border: 'none',
                borderRadius: '8px',
                padding: '8px 14px',
                fontSize: '12.5px',
                fontWeight: '700',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '6px'
              }}
            >
              <Download size={15} />
              Exportar Excel
            </button>
          </div>
        </div>

        {mostrarConfigCortes && (
          <div style={{ background: '#f8fafc', padding: '14px', borderRadius: '10px', border: '1px solid #cbd5e1', marginBottom: '18px', display: 'flex', flexWrap: 'wrap', gap: '14px', alignItems: 'center', fontSize: '12.5px' }}>
            <strong style={{ color: '#0f172a' }}>Cortes mínimos (%):</strong>
            <label style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
              <span style={{ color: '#10b981', fontWeight: '700' }}>Muy Bueno ≥</span>
              <input type="number" value={cortes.muyBueno} onChange={(e) => setCortes({ ...cortes, muyBueno: Number(e.target.value) })} style={{ width: '50px', padding: '4px', borderRadius: '5px', border: '1px solid #cbd5e1' }} />%
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
              <span style={{ color: '#3b82f6', fontWeight: '700' }}>Bueno ≥</span>
              <input type="number" value={cortes.bueno} onChange={(e) => setCortes({ ...cortes, bueno: Number(e.target.value) })} style={{ width: '50px', padding: '4px', borderRadius: '5px', border: '1px solid #cbd5e1' }} />%
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
              <span style={{ color: '#eab308', fontWeight: '700' }}>Aceptable ≥</span>
              <input type="number" value={cortes.aceptable} onChange={(e) => setCortes({ ...cortes, aceptable: Number(e.target.value) })} style={{ width: '50px', padding: '4px', borderRadius: '5px', border: '1px solid #cbd5e1' }} />%
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
              <span style={{ color: '#f97316', fontWeight: '700' }}>Insuficiente ≥</span>
              <input type="number" value={cortes.insuficiente} onChange={(e) => setCortes({ ...cortes, insuficiente: Number(e.target.value) })} style={{ width: '50px', padding: '4px', borderRadius: '5px', border: '1px solid #cbd5e1' }} />%
            </label>
            <span style={{ color: '#ef4444', fontWeight: '700' }}>(Muy Insuficiente: 0 - {cortes.insuficiente - 1}%)</span>
          </div>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px' }}>
          <div style={{ background: '#f8fafc', padding: '18px', borderRadius: '12px', border: '1px solid #e2e8f0', textAlign: 'center' }}>
            <div style={{ fontSize: '12px', fontWeight: '800', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              RINDIERON
            </div>
            <div style={{ fontSize: '34px', fontWeight: '800', color: '#0f172a', marginTop: '4px' }}>
              {totalAlumnos}
            </div>
          </div>

          <div style={{ background: '#f8fafc', padding: '18px', borderRadius: '12px', border: '1px solid #e2e8f0', textAlign: 'center' }}>
            <div style={{ fontSize: '12px', fontWeight: '800', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              PROMEDIO DE NOTAS
            </div>
            <div style={{ fontSize: '34px', fontWeight: '800', color: Number(promedioNota) >= notaAprob ? '#16a34a' : '#dc2626', marginTop: '4px' }}>
              {promedioNota}
            </div>
          </div>

          <div style={{ background: '#f8fafc', padding: '18px', borderRadius: '12px', border: '1px solid #e2e8f0', textAlign: 'center' }}>
            <div style={{ fontSize: '12px', fontWeight: '800', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              PORCENTAJE DE LOGRO
            </div>
            <div style={{ fontSize: '34px', fontWeight: '800', color: '#2563eb', marginTop: '4px' }}>
              {promedioLogro}%
            </div>
          </div>
        </div>
      </div>

      {mostrarComparativoColegios && (
        <div style={{ background: '#ffffff', padding: '20px 24px', borderRadius: '14px', border: '1px solid #e2e8f0' }}>
          <button
            type="button"
            onClick={() => toggleSeccion('colegios')}
            style={estiloCabeceraDesplegable}
          >
            <div>
              <h3 style={{ margin: 0, fontSize: '15.5px', fontWeight: '800', color: '#0f172a', textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Building2 size={17} style={{ color: 'var(--color-colegio, #1e3a8a)' }} />
                Comparativo entre Colegios {organizacionNombre ? `— ${organizacionNombre}` : ''}
              </h3>
              <p style={{ margin: '3px 0 0 0', fontSize: '12.5px', color: '#64748b' }}>
                {comparativoColegiosStats.length} establecimiento(s) comparados • Haz clic en un colegio para filtrar o cambiar contexto
              </p>
            </div>
            <span style={{ background: '#eff6ff', color: '#1d4ed8', padding: '6px 10px', borderRadius: '8px', display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '12px', fontWeight: '700' }}>
              {seccionesAbiertas.colegios ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
              {seccionesAbiertas.colegios ? 'Ocultar' : 'Desplegar'}
            </span>
          </button>

          {seccionesAbiertas.colegios && (
            <div style={{ marginTop: '18px', borderTop: '1px solid #e2e8f0', paddingTop: '18px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {comparativoColegiosStats.map((col) => {
                const seleccionado = colegioFiltro === col.id;
                const colorBarra = col.promedioLogro >= cortes.bueno ? '#16a34a' : col.promedioLogro >= cortes.aceptable ? '#2563eb' : '#f59e0b';
                return (
                  <div
                    key={col.id}
                    onClick={() => {
                      setColegioFiltro((prev) => (prev === col.id ? 'TODOS' : col.id));
                      if (typeof onSeleccionarColegio === 'function') {
                        onSeleccionarColegio(col.id);
                      }
                    }}
                    style={{
                      padding: '12px 14px',
                      borderRadius: '10px',
                      border: seleccionado ? '1.5px solid var(--color-colegio, #1e3a8a)' : '1px solid #e2e8f0',
                      background: seleccionado ? '#eff6ff' : '#f8fafc',
                      cursor: 'pointer'
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', fontSize: '13.5px', marginBottom: '6px' }}>
                      <strong>
                        {col.nombre} <span style={{ color: '#64748b', fontWeight: '500' }}>({col.cantidad} evaluados)</span>
                      </strong>
                      <span>
                        Promedio: <strong>{col.promedioNota}</strong> | Logro: <strong>{col.promedioLogro}%</strong> | Aprobación: <strong>{col.aprobacion}%</strong>
                      </span>
                    </div>
                    <div style={{ width: '100%', height: '12px', background: '#e2e8f0', borderRadius: '999px', overflow: 'hidden' }}>
                      <div
                        style={{
                          width: `${Math.max(0, Math.min(100, col.promedioLogro))}%`,
                          height: '100%',
                          background: colorBarra,
                          borderRadius: '999px',
                          transition: 'width 0.25s ease'
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      <div style={{ background: '#ffffff', padding: '20px 24px', borderRadius: '14px', border: '1px solid #e2e8f0' }}>
        <button
          type="button"
          onClick={() => toggleSeccion('oa')}
          style={estiloCabeceraDesplegable}
        >
          <div>
            <h3 style={{ margin: 0, fontSize: '15.5px', fontWeight: '800', color: '#0f172a', textTransform: 'uppercase' }}>
              Porcentaje de Logro por Objetivo de Aprendizaje (OA)
            </h3>
            <p style={{ margin: '3px 0 0 0', fontSize: '12.5px', color: '#64748b' }}>
              {listaOAs.length} Objetivo(s) evaluado(s) • Haz clic para {seccionesAbiertas.oa ? 'contraer' : 'desplegar'}
            </p>
          </div>
          <span style={{ background: '#eff6ff', color: '#1d4ed8', padding: '6px 10px', borderRadius: '8px', display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '12px', fontWeight: '700' }}>
            {seccionesAbiertas.oa ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
            {seccionesAbiertas.oa ? 'Ocultar' : 'Desplegar'}
          </span>
        </button>

        {seccionesAbiertas.oa && (
          <div style={{ marginTop: '18px', borderTop: '1px solid #e2e8f0', paddingTop: '18px' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '14px', marginBottom: '24px' }}>
              {listaOAs.map((oaObj) => (
                <div key={oaObj.oa} style={{ padding: '16px', borderRadius: '12px', border: '1px solid #e2e8f0', background: '#f8fafc', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '10px' }}>
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                      <span style={{ background: oaObj.color, color: '#ffffff', padding: '3px 10px', borderRadius: '6px', fontSize: '12.5px', fontWeight: '800' }}>
                        {oaObj.oa}
                      </span>
                      <span style={{ fontSize: '22px', fontWeight: '800', color: oaObj.color }}>
                        {oaObj.promedioLogro}%
                      </span>
                    </div>
                    {oaObj.descripcion && (
                      <p style={{ margin: '6px 0', fontSize: '12.5px', color: '#334155', lineHeight: '1.45' }}>
                        {oaObj.descripcion}
                      </p>
                    )}
                  </div>
                  <div style={{ fontSize: '12px', color: '#64748b', borderTop: '1px solid #e2e8f0', paddingTop: '8px' }}>
                    Preguntas: <strong>{oaObj.preguntas.join(', ')}</strong> ({oaObj.preguntas.length} ítems)
                  </div>
                </div>
              ))}
            </div>

            <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: '18px' }}>
              <div style={{ fontSize: '13px', fontWeight: '800', color: '#475569', textTransform: 'uppercase', marginBottom: '12px' }}>
                Comparativo de Logro entre OAs
              </div>
              <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-around', height: '190px', padding: '20px 16px 0 16px', background: '#f8fafc', borderRadius: '10px', borderBottom: '2px solid #cbd5e1' }}>
                {listaOAs.map((oaObj) => (
                  <div key={oaObj.oa} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', flex: 1, maxWidth: '180px' }}>
                    <span style={{ fontSize: '13px', fontWeight: '800', color: '#0f172a', marginBottom: '6px' }}>
                      {oaObj.promedioLogro}%
                    </span>
                    <div
                      style={{
                        width: '70%',
                        height: `${Math.max(8, Math.round((oaObj.promedioLogro / 100) * 145))}px`,
                        background: oaObj.color,
                        borderRadius: '8px 8px 0 0',
                        transition: 'height 0.3s ease'
                      }}
                    />
                  </div>
                ))}
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-around', padding: '8px 16px 0 16px' }}>
                {listaOAs.map((oaObj) => (
                  <div key={oaObj.oa} style={{ flex: 1, maxWidth: '180px', textAlign: 'center', fontSize: '13px', fontWeight: '700', color: '#334155' }}>
                    {oaObj.oa}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      <div style={{ background: '#ffffff', padding: '20px 24px', borderRadius: '14px', border: '1px solid #e2e8f0' }}>
        <button
          type="button"
          onClick={() => toggleSeccion('grupos')}
          style={estiloCabeceraDesplegable}
        >
          <div>
            <h3 style={{ margin: 0, fontSize: '15.5px', fontWeight: '800', color: '#0f172a', textTransform: 'uppercase' }}>
              Grupos de Desempeño {mostrarBarrasMultiplesPorCurso ? '(Por Curso)' : ''}
            </h3>
            <p style={{ margin: '3px 0 0 0', fontSize: '12.5px', color: '#64748b' }}>
              Distribución de estudiantes en 5 tramos • Haz clic para {seccionesAbiertas.grupos ? 'contraer' : 'desplegar'}
            </p>
          </div>
          <span style={{ background: '#eff6ff', color: '#1d4ed8', padding: '6px 10px', borderRadius: '8px', display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '12px', fontWeight: '700' }}>
            {seccionesAbiertas.grupos ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
            {seccionesAbiertas.grupos ? 'Ocultar' : 'Desplegar'}
          </span>
        </button>

        {seccionesAbiertas.grupos && (
          <div style={{ marginTop: '18px', borderTop: '1px solid #e2e8f0', paddingTop: '18px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px', marginBottom: '16px' }}>
              <p style={{ margin: 0, fontSize: '13px', color: '#2563eb', fontWeight: '600' }}>
                Haz clic en una barra para ver la nómina de estudiantes
              </p>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', fontSize: '11.5px' }}>
                {gruposDesempeno.map((g) => (
                  <span key={g.id} style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontWeight: '600', color: '#334155' }}>
                    <span style={{ width: '10px', height: '10px', borderRadius: '999px', background: g.color }} />
                    {g.label} ({g.rango})
                  </span>
                ))}
              </div>
            </div>

            <div style={{ overflowX: 'auto', paddingBottom: '6px' }}>
              <div style={{ minWidth: mostrarBarrasMultiplesPorCurso ? `${Math.max(720, cursosUnicos.length * 190)}px` : 'auto' }}>
                <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-around', height: '240px', padding: '32px 12px 0 12px', background: '#f8fafc', borderRadius: '10px', borderBottom: '2px solid #cbd5e1', gap: mostrarBarrasMultiplesPorCurso ? '14px' : '0' }}>
                  {gruposDesempeno.map((g) => {
                    if (mostrarBarrasMultiplesPorCurso) {
                      return (
                        <div
                          key={g.id}
                          style={{
                            flex: 1,
                            display: 'flex',
                            alignItems: 'flex-end',
                            justifyContent: 'center',
                            gap: '6px',
                            borderRight: '1px dashed #e2e8f0',
                            paddingRight: '8px'
                          }}
                        >
                          {g.porCurso.map((cStat) => {
                            const hBar = Math.round((cStat.cantidad / maxAlumnosGrupoPorCurso) * 150);
                            return (
                              <div
                                key={cStat.curso}
                                onClick={() =>
                                  setModalGrupo({
                                    ...g,
                                    label: `${g.label} — ${cStat.curso}`,
                                    estudiantes: cStat.estudiantes
                                  })
                                }
                                style={{
                                  display: 'flex',
                                  flexDirection: 'column',
                                  alignItems: 'center',
                                  flex: 1,
                                  minWidth: '38px',
                                  cursor: 'pointer'
                                }}
                                title={`${cStat.curso} en ${g.label}: ${cStat.cantidad} est. (${cStat.pctCurso}%)`}
                              >
                                <div style={{ fontSize: '9.5px', fontWeight: '800', color: '#1e293b', marginBottom: '4px', textAlign: 'center', lineHeight: 1.15 }}>
                                  <div>{cStat.corto}</div>
                                  <div>{cStat.cantidad} ({cStat.pctCurso}%)</div>
                                </div>
                                <div
                                  style={{
                                    width: '80%',
                                    maxWidth: '34px',
                                    height: `${Math.max(6, hBar)}px`,
                                    background: g.color,
                                    borderRadius: '5px 5px 0 0',
                                    boxShadow: '0 2px 4px rgba(0,0,0,0.08)'
                                  }}
                                />
                              </div>
                            );
                          })}
                        </div>
                      );
                    }

                    const cant = g.estudiantes.length;
                    const pctGrupo = totalAlumnos > 0 ? Math.round((cant / totalAlumnos) * 100) : 0;
                    const alturaPx = Math.round((cant / maxAlumnosGrupo) * 155);

                    return (
                      <div
                        key={g.id}
                        onClick={() => setModalGrupo(g)}
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          width: '18%',
                          cursor: 'pointer'
                        }}
                        title={`Clic para ver los ${cant} estudiantes en ${g.label}`}
                      >
                        <span style={{ fontSize: '12.5px', fontWeight: '800', color: '#0f172a', marginBottom: '6px', textAlign: 'center' }}>
                          {cant} ({pctGrupo}%)
                        </span>
                        <div
                          style={{
                            width: '65%',
                            maxWidth: '90px',
                            height: `${Math.max(8, alturaPx)}px`,
                            background: g.color,
                            borderRadius: '8px 8px 0 0',
                            boxShadow: '0 2px 4px rgba(0,0,0,0.08)'
                          }}
                        />
                      </div>
                    );
                  })}
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-around', padding: '10px 12px 0 12px', gap: mostrarBarrasMultiplesPorCurso ? '14px' : '0' }}>
                  {gruposDesempeno.map((g) => (
                    <div
                      key={g.id}
                      onClick={() => setModalGrupo(g)}
                      style={{ flex: 1, textAlign: 'center', cursor: 'pointer' }}
                    >
                      <div style={{ fontSize: '12.5px', fontWeight: '800', color: '#1e293b' }}>{g.label}</div>
                      <div style={{ fontSize: '11px', color: '#64748b' }}>
                        {g.rango} {mostrarBarrasMultiplesPorCurso ? `• Total: ${g.estudiantes.length}` : ''}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      <div style={{ background: '#ffffff', padding: '20px 24px', borderRadius: '14px', border: '1px solid #e2e8f0' }}>
        <button
          type="button"
          onClick={() => toggleSeccion('preguntas')}
          style={estiloCabeceraDesplegable}
        >
          <div>
            <h3 style={{ margin: 0, fontSize: '15.5px', fontWeight: '800', color: '#0f172a', textTransform: 'uppercase' }}>
              Porcentaje de Logro por Pregunta {mostrarBarrasMultiplesPorCurso ? '(Por Curso)' : ''}
            </h3>
            <p style={{ margin: '3px 0 0 0', fontSize: '12.5px', color: '#64748b' }}>
              {numPreguntas} preguntas evaluadas • Haz clic para {seccionesAbiertas.preguntas ? 'contraer' : 'desplegar'}
            </p>
          </div>
          <span style={{ background: '#eff6ff', color: '#1d4ed8', padding: '6px 10px', borderRadius: '8px', display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '12px', fontWeight: '700' }}>
            {seccionesAbiertas.preguntas ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
            {seccionesAbiertas.preguntas ? 'Ocultar' : 'Desplegar'}
          </span>
        </button>

        {seccionesAbiertas.preguntas && (
          <div style={{ marginTop: '18px', borderTop: '1px solid #e2e8f0', paddingTop: '18px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '16px' }}>
              <p style={{ margin: 0, fontSize: '12.5px', color: '#64748b' }}>
                Coloreado por nivel de logro. <strong>Haz clic en cualquier barra</strong> para ver el detalle.
              </p>

              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={() => setModalTableroMaestro(true)}
                  style={{
                    background: '#1e3a8a',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '8px',
                    padding: '8px 14px',
                    fontSize: '12.5px',
                    fontWeight: '700',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px'
                  }}
                >
                  <Table size={15} />
                  Ver Tablero Maestro
                </button>

                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', background: '#f1f5f9', padding: '4px', borderRadius: '10px' }}>
                  <span style={{ fontSize: '12px', fontWeight: '600', color: '#64748b', padding: '0 8px' }}>Ordenar:</span>
                  {[
                    { id: 'numero', label: 'N° Pregunta' },
                    { id: 'asc', label: 'Menor a Mayor' },
                    { id: 'desc', label: 'Mayor a Menor' }
                  ].map((btn) => (
                    <button
                      key={btn.id}
                      onClick={() => setOrdenItems(btn.id)}
                      style={{
                        padding: '6px 12px',
                        borderRadius: '8px',
                        border: 'none',
                        cursor: 'pointer',
                        fontSize: '12.5px',
                        fontWeight: '700',
                        background: ordenItems === btn.id ? '#ffffff' : 'transparent',
                        color: ordenItems === btn.id ? '#2563eb' : '#475569',
                        boxShadow: ordenItems === btn.id ? '0 1px 3px rgba(0,0,0,0.1)' : 'none'
                      }}
                    >
                      {btn.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div style={{ overflowX: 'auto', paddingBottom: '8px' }}>
              <div style={{ minWidth: `${Math.max(650, numPreguntas * anchoGrupoPregunta)}px` }}>
                <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', height: '240px', padding: '32px 8px 0 8px', background: '#f8fafc', borderRadius: '10px', borderBottom: '2px solid #cbd5e1', gap: mostrarBarrasMultiplesPorCurso ? '12px' : '4px' }}>
                  {preguntasOrdenadas.map((it) => {
                    if (mostrarBarrasMultiplesPorCurso) {
                      return (
                        <div
                          key={it.numero}
                          onClick={() => {
                            setModalItemNum(it.numero);
                            setOpcionSeleccionadaItem(null);
                          }}
                          style={{
                            flex: 1,
                            display: 'flex',
                            alignItems: 'flex-end',
                            justifyContent: 'center',
                            gap: '4px',
                            cursor: 'pointer',
                            borderRight: '1px dashed #e2e8f0',
                            paddingRight: '8px'
                          }}
                          title={`P${it.numero}: ${it.porCurso.map((c) => `${c.curso}: ${c.pctLogro}%`).join(' | ')}`}
                        >
                          {it.porCurso.map((cStat) => (
                            <div
                              key={cStat.curso}
                              style={{
                                display: 'flex',
                                flexDirection: 'column',
                                alignItems: 'center',
                                flex: 1,
                                minWidth: '28px'
                              }}
                            >
                              <div style={{ fontSize: '9px', fontWeight: '800', color: '#1e293b', marginBottom: '4px', textAlign: 'center', lineHeight: 1.15 }}>
                                <div>{cStat.corto}</div>
                                <div>{it.anulada ? 'AN' : `${cStat.pctLogro}%`}</div>
                              </div>
                              <div
                                style={{
                                  width: '100%',
                                  maxWidth: '24px',
                                  height: `${Math.max(6, Math.round((cStat.pctLogro / 100) * 155))}px`,
                                  background: it.anulada ? '#94a3b8' : cStat.colorDesempeno,
                                  borderRadius: '4px 4px 0 0',
                                  transition: 'height 0.25s ease'
                                }}
                              />
                            </div>
                          ))}
                        </div>
                      );
                    }

                    return (
                      <div
                        key={it.numero}
                        onClick={() => {
                          setModalItemNum(it.numero);
                          setOpcionSeleccionadaItem(null);
                        }}
                        style={{
                          flex: 1,
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          cursor: 'pointer',
                          minWidth: '24px'
                        }}
                        title={`P${it.numero}: ${it.anulada ? 'ANULADA' : `${it.pctLogro}% logro`} (${it.claveTexto})`}
                      >
                        <span style={{ fontSize: '10px', fontWeight: '800', color: '#334155', marginBottom: '4px' }}>
                          {it.anulada ? 'ANUL' : `${it.pctLogro}%`}
                        </span>
                        <div
                          style={{
                            width: '78%',
                            maxWidth: '28px',
                            height: `${Math.max(6, Math.round((it.pctLogro / 100) * 160))}px`,
                            background: it.colorInfo.color,
                            borderRadius: '5px 5px 0 0',
                            transition: 'height 0.25s ease'
                          }}
                        />
                      </div>
                    );
                  })}
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 8px 0 8px', gap: mostrarBarrasMultiplesPorCurso ? '12px' : '4px' }}>
                  {preguntasOrdenadas.map((it) => (
                    <div
                      key={it.numero}
                      onClick={() => {
                        setModalItemNum(it.numero);
                        setOpcionSeleccionadaItem(null);
                      }}
                      style={{
                        flex: 1,
                        textAlign: 'center',
                        fontSize: '11.5px',
                        fontWeight: '800',
                        color: '#1e293b',
                        cursor: 'pointer',
                        minWidth: mostrarBarrasMultiplesPorCurso ? '52px' : '24px'
                      }}
                    >
                      P{it.numero}
                      {mostrarBarrasMultiplesPorCurso && (
                        <div style={{ fontSize: '9.5px', fontWeight: '600', color: '#64748b' }}>
                          Prom {it.pctLogro}%
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      <div style={{ background: '#ffffff', padding: '20px 24px', borderRadius: '14px', border: '1px solid #e2e8f0' }}>
        <button
          type="button"
          onClick={() => toggleSeccion('nomina')}
          style={estiloCabeceraDesplegable}
        >
          <div>
            <h3 style={{ margin: 0, fontSize: '15.5px', fontWeight: '800', color: '#0f172a', textTransform: 'uppercase' }}>
              Nómina de Resultados Individuales ({totalAlumnos} estudiantes)
            </h3>
            <p style={{ margin: '3px 0 0 0', fontSize: '12.5px', color: '#64748b' }}>
              Detalle de puntaje, logro por OA y hoja escaneada por alumno • Haz clic para {seccionesAbiertas.nomina ? 'contraer' : 'desplegar'}
            </p>
          </div>
          <span style={{ background: '#eff6ff', color: '#1d4ed8', padding: '6px 10px', borderRadius: '8px', display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '12px', fontWeight: '700' }}>
            {seccionesAbiertas.nomina ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
            {seccionesAbiertas.nomina ? 'Ocultar' : 'Desplegar'}
          </span>
        </button>

        {seccionesAbiertas.nomina && (
          <div style={{ marginTop: '18px', borderTop: '1px solid #e2e8f0', paddingTop: '18px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '16px' }}>
              <p style={{ margin: 0, fontSize: '12.5px', color: '#2563eb', fontWeight: '600' }}>
                Haz clic en el nombre de cualquier alumno para ver su hoja escaneada {permitirEditarRespuestas ? 'y editar sus respuestas' : ''}
              </p>

              <div style={{ position: 'relative' }}>
                <Search size={15} color="#94a3b8" style={{ position: 'absolute', left: '10px', top: '9px' }} />
                <input
                  type="text"
                  placeholder="Buscar estudiante o curso..."
                  value={busqueda}
                  onChange={(e) => setBusqueda(e.target.value)}
                  style={{ padding: '7px 12px 7px 32px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13px', minWidth: '230px' }}
                />
              </div>
            </div>

            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13.5px' }}>
                <thead style={{ background: '#f8fafc', borderBottom: '2px solid #e2e8f0' }}>
                  <tr>
                    <th onClick={() => toggleOrdenTabla('nombre')} style={{ padding: '10px', textAlign: 'left', cursor: 'pointer' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>ESTUDIANTE <IconoOrden col="nombre" /></div>
                    </th>
                    <th onClick={() => toggleOrdenTabla('curso')} style={{ padding: '10px', textAlign: 'center', cursor: 'pointer' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px' }}>CURSO <IconoOrden col="curso" /></div>
                    </th>
                    {mostrarComparativoColegios && (
                      <th onClick={() => toggleOrdenTabla('colegio')} style={{ padding: '10px', textAlign: 'center', cursor: 'pointer' }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px' }}>COLEGIO <IconoOrden col="colegio" /></div>
                      </th>
                    )}
                    <th onClick={() => toggleOrdenTabla('puntaje')} style={{ padding: '10px', textAlign: 'center', cursor: 'pointer' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px' }}>PUNTAJE <IconoOrden col="puntaje" /></div>
                    </th>
                    <th onClick={() => toggleOrdenTabla('porcentaje')} style={{ padding: '10px', textAlign: 'center', cursor: 'pointer' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px' }}>% LOGRO <IconoOrden col="porcentaje" /></div>
                    </th>
                    <th onClick={() => toggleOrdenTabla('nota')} style={{ padding: '10px', textAlign: 'center', cursor: 'pointer' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px' }}>NOTA <IconoOrden col="nota" /></div>
                    </th>
                    <th style={{ padding: '10px', textAlign: 'center' }}>DESEMPEÑO</th>
                    {listaOAs.map((oaObj) => (
                      <th
                        key={oaObj.oa}
                        onClick={() => toggleOrdenTabla(`oa_${oaObj.oa}`)}
                        style={{ padding: '10px', textAlign: 'center', cursor: 'pointer', whiteSpace: 'nowrap' }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px' }}>
                          % {oaObj.oa} <IconoOrden col={`oa_${oaObj.oa}`} />
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {alumnosFiltradosYOrdenados.map((al, idx) => {
                    const des = clasificarDesempeno(al.porcentaje);
                    const notaNum = Number(al.nota || 1.0);
                    return (
                      <tr key={al.id || idx} style={{ borderBottom: '1px solid #f1f5f9' }}>
                        <td style={{ padding: '10px', fontWeight: '700' }}>
                          <button
                            onClick={() => abrirModalAlumno(al)}
                            style={{
                              background: 'transparent',
                              border: 'none',
                              padding: 0,
                              color: '#1e3a8a',
                              fontWeight: '700',
                              fontSize: '13.5px',
                              cursor: 'pointer',
                              textAlign: 'left',
                              textDecoration: 'underline',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '6px'
                            }}
                          >
                            {al.nombre}
                            <Eye size={14} color="#64748b" />
                          </button>
                        </td>
                        <td style={{ padding: '10px', textAlign: 'center', color: '#475569' }}>{al.curso || '-'}</td>
                        {mostrarComparativoColegios && (
                          <td style={{ padding: '10px', textAlign: 'center', color: '#334155', fontSize: '12.5px' }}>
                            {al.colegio_nombre || al.colegio || al.colegio_id || '-'}
                          </td>
                        )}
                        <td style={{ padding: '10px', textAlign: 'center', fontWeight: '600' }}>{al.puntaje}/{al.total}</td>
                        <td style={{ padding: '10px', textAlign: 'center', fontWeight: '700' }}>{Number(al.porcentaje).toFixed(1)}%</td>
                        <td style={{ padding: '10px', textAlign: 'center', fontWeight: '800', fontSize: '14.5px', color: notaNum >= notaAprob ? '#16a34a' : '#dc2626' }}>
                          {notaNum.toFixed(1)}
                        </td>
                        <td style={{ padding: '10px', textAlign: 'center' }}>
                          <span style={{ background: des.bg, color: des.text, padding: '3px 10px', borderRadius: '999px', fontSize: '12px', fontWeight: '700', whiteSpace: 'nowrap' }}>
                            {des.label}
                          </span>
                        </td>
                        {listaOAs.map((oaObj) => {
                          const pctOA = calcularLogroAlumnoEnOA(al, oaObj);
                          return (
                            <td key={oaObj.oa} style={{ padding: '10px', textAlign: 'center', fontWeight: '700', color: '#334155' }}>
                              {pctOA}%
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {modalIaAbierto && revisionIaActiva && (
        <div
          onClick={() => setModalIaAbierto(false)}
          style={{
            position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.72)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1120, padding: '16px'
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: '#ffffff', borderRadius: '16px', width: '100%',
              maxWidth: '1140px', maxHeight: '92vh', display: 'flex', flexDirection: 'column',
              overflow: 'hidden', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.35)'
            }}
          >
            <div style={{ padding: '16px 22px', background: '#f5f3ff', borderBottom: '1px solid #ddd6fe', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
              <div>
                <div style={{ fontSize: '11.5px', fontWeight: '800', color: '#5b21b6', textTransform: 'uppercase' }}>
                  Revisión Asistida por IA • {pendientesRevisionIA.length} pendiente(s) por confirmar
                </div>
                <h3 style={{ margin: '3px 0 0 0', fontSize: '18px', fontWeight: '800', color: '#0f172a' }}>
                  {revisionIaActiva.alumno.nombre} — Pregunta {revisionIaActiva.numeroPregunta}{' '}
                  <span style={{
                    fontSize: '12px', padding: '2px 8px', borderRadius: '999px', marginLeft: '6px',
                    background: revisionIaActiva.tipo === 'completacion' ? '#fef3c7' : '#ede9fe',
                    color: revisionIaActiva.tipo === 'completacion' ? '#92400e' : '#5b21b6'
                  }}>
                    {revisionIaActiva.tipo === 'completacion' ? 'COMPLETACIÓN NUMÉRICA' : 'DESARROLLO'}
                  </span>
                </h3>
              </div>

              <button
                type="button"
                onClick={() => setModalIaAbierto(false)}
                style={{ background: '#ffffff', border: '1px solid #c4b5fd', borderRadius: '8px', padding: '7px 10px', cursor: 'pointer' }}
              >
                <X size={18} color="#5b21b6" />
              </button>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '0.95fr 1.05fr',
                gap: '20px',
                padding: '20px 22px',
                overflowY: 'auto',
                flex: 1
              }}
            >
              <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '14px' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '12px 14px', fontSize: '13px' }}>
                    <div><strong>RUT:</strong> {revisionIaActiva.alumno.rut} • <strong>Curso:</strong> {revisionIaActiva.alumno.curso || '-'}</div>
                    {revisionIaActiva.tipo === 'completacion' ? (
                      <div style={{ marginTop: '6px' }}>
                        <strong>Respuesta exacta esperada:</strong>{' '}
                        <span style={{ color: '#16a34a', fontWeight: '800', fontSize: '14px' }}>
                          {revisionIaActiva.itemPauta?.respuestaExacta || '-'}
                        </span>
                      </div>
                    ) : (
                      revisionIaActiva.itemPauta?.enunciado && (
                        <div style={{ marginTop: '6px', color: '#334155' }}>
                          <strong>Enunciado:</strong> {revisionIaActiva.itemPauta.enunciado}
                        </div>
                      )
                    )}
                  </div>

                  <div style={{ background: '#faf5ff', border: '1px solid #c4b5fd', borderRadius: '10px', padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <div style={{ fontSize: '12px', fontWeight: '800', color: '#5b21b6', display: 'flex', alignItems: 'center', gap: '5px' }}>
                      <Sparkles size={14} /> Lectura y análisis de la IA:
                    </div>
                    <div style={{ fontSize: '13.5px', color: '#0f172a', background: '#ffffff', padding: '8px 10px', borderRadius: '7px', border: '1px solid #e9d5ff' }}>
                      <strong>Transcripción:</strong> {revisionIaActiva.infoIa?.transcripcion || '(Sin lectura automática)'}
                    </div>
                    <div style={{ fontSize: '12.5px', color: '#4c1d95', lineHeight: '1.45' }}>
                      <strong>Justificación IA:</strong> {revisionIaActiva.infoIa?.justificacion || 'Revisa el recorte manuscrito y selecciona el puntaje.'}
                    </div>
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '13px', fontWeight: '800', color: '#0f172a', marginBottom: '8px' }}>
                      Confirma o ajusta el puntaje (Sugerido IA: <span style={{ color: '#7c3aed' }}>{revisionIaActiva.infoIa?.puntajeSugerido ?? 0} pts</span>):
                    </label>

                    {revisionIaActiva.tipo === 'desarrollo' && Array.isArray(revisionIaActiva.itemPauta?.rubrica) && revisionIaActiva.itemPauta.rubrica.length > 0 ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        {revisionIaActiva.itemPauta.rubrica.map((niv, idxNiv) => {
                          const activo = Number(puntajeIaSeleccionado) === Number(niv.puntaje);
                          return (
                            <button
                              key={idxNiv}
                              type="button"
                              onClick={() => setPuntajeIaSeleccionado(Number(niv.puntaje))}
                              style={{
                                textAlign: 'left',
                                padding: '9px 12px',
                                borderRadius: '9px',
                                border: activo ? '2px solid #7c3aed' : '1px solid #cbd5e1',
                                background: activo ? '#f3e8ff' : '#ffffff',
                                cursor: 'pointer',
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                gap: '10px'
                              }}
                            >
                              <div>
                                <div style={{ fontWeight: '800', fontSize: '13px', color: '#4c1d95' }}>{niv.nivel}</div>
                                {niv.descriptor && (
                                  <div style={{ fontSize: '11.5px', color: '#475569', marginTop: '2px' }}>{niv.descriptor}</div>
                                )}
                              </div>
                              <span style={{ background: activo ? '#7c3aed' : '#e2e8f0', color: activo ? '#ffffff' : '#0f172a', fontWeight: '800', fontSize: '12.5px', padding: '4px 9px', borderRadius: '7px', whiteSpace: 'nowrap' }}>
                                {niv.puntaje} pts
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                        {Array.from({ length: Math.max(1, obtenerPuntajeItem(revisionIaActiva.itemPauta)) + 1 }, (_, pts) => {
                          const activo = Number(puntajeIaSeleccionado) === pts;
                          return (
                            <button
                              key={pts}
                              type="button"
                              onClick={() => setPuntajeIaSeleccionado(pts)}
                              style={{
                                flex: 1,
                                minWidth: '56px',
                                padding: '11px 0',
                                borderRadius: '10px',
                                border: activo ? '2px solid #7c3aed' : '1px solid #cbd5e1',
                                background: activo ? '#7c3aed' : '#ffffff',
                                color: activo ? '#ffffff' : '#0f172a',
                                fontWeight: '800',
                                fontSize: '15px',
                                cursor: 'pointer'
                              }}
                            >
                              {pts} pt{pts === 1 ? '' : 's'}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>

                <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: '12px' }}>
                  <button
                    type="button"
                    disabled={guardandoIa}
                    onClick={confirmarYAvanzarIA}
                    style={{
                      width: '100%',
                      background: '#16a34a',
                      color: '#ffffff',
                      border: 'none',
                      borderRadius: '10px',
                      padding: '12px 16px',
                      fontSize: '14px',
                      fontWeight: '800',
                      cursor: guardandoIa ? 'wait' : 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '8px'
                    }}
                  >
                    <Check size={17} />
                    {guardandoIa ? 'Guardando...' : `Confirmar ${puntajeIaSeleccionado} pts y Siguiente`}
                    <ArrowRight size={17} />
                  </button>
                </div>
              </div>

              <div style={{ background: '#f8fafc', borderRadius: '12px', border: '1px solid #e2e8f0', padding: '12px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '260px' }}>
                {cargandoImagenModal ? (
                  <div style={{ fontSize: '13px', color: '#475569', fontWeight: '600' }}>Cargando recorte manuscrito...</div>
                ) : imagenIaModal ? (
                  <>
                    <div style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                      <span style={{ fontSize: '12px', fontWeight: '700', color: '#475569' }}>
                        Respuesta escrita por el estudiante (P{revisionIaActiva.numeroPregunta})
                      </span>
                      <button
                        type="button"
                        onClick={() => setZoomIaImagen(!zoomIaImagen)}
                        style={{ background: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '6px', padding: '4px 8px', fontSize: '11px', fontWeight: '600', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                      >
                        <ZoomIn size={13} /> {zoomIaImagen ? 'Ajustar' : 'Ampliar'}
                      </button>
                    </div>
                    <div style={{ width: '100%', maxHeight: '62vh', overflow: 'auto', textAlign: 'center' }}>
                      <img
                        src={imagenIaModal}
                        alt={`Respuesta P${revisionIaActiva.numeroPregunta}`}
                        style={{ width: zoomIaImagen ? '160%' : '100%', maxWidth: zoomIaImagen ? 'none' : '100%', borderRadius: '8px', border: '1px solid #cbd5e1' }}
                      />
                    </div>
                  </>
                ) : (
                  <div style={{ fontSize: '12.5px', color: '#64748b', textAlign: 'center' }}>
                    No hay recorte disponible para esta pregunta.
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {modalDudasAbierto && dudaActiva && (
        <div
          onClick={() => setModalDudasAbierto(false)}
          style={{
            position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.72)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1100, padding: '16px'
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: '#ffffff', borderRadius: '16px', width: '100%',
              maxWidth: '1140px',
              maxHeight: '92vh', display: 'flex', flexDirection: 'column',
              overflow: 'hidden', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.35)'
            }}
          >
            <div style={{ padding: '16px 22px', background: '#fffbeb', borderBottom: '1px solid #fde68a', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
              <div>
                <div style={{ fontSize: '11.5px', fontWeight: '800', color: '#92400e', textTransform: 'uppercase' }}>
                  Revisión de Dobles, Dudosas y Blancas • {pendientesDoblesYBlancas.length} pendiente(s) por confirmar
                </div>
                <h3 style={{ margin: '3px 0 0 0', fontSize: '18px', fontWeight: '800', color: '#0f172a' }}>
                  {dudaActiva.alumno.nombre} — Pregunta {dudaActiva.numeroPregunta}{' '}
                  <span style={{
                    fontSize: '12px', padding: '2px 8px', borderRadius: '999px', marginLeft: '6px',
                    background: dudaActiva.estadoActual === 'DOBLE' ? '#fef3c7' : dudaActiva.estadoActual === 'DUDOSA' ? '#ede9fe' : '#e2e8f0',
                    color: dudaActiva.estadoActual === 'DOBLE' ? '#b45309' : dudaActiva.estadoActual === 'DUDOSA' ? '#5b21b6' : '#334155'
                  }}>
                    Detectada: {dudaActiva.estadoActual === 'DOBLE' ? 'DOBLE MARCA' : dudaActiva.estadoActual === 'DUDOSA' ? 'DUDOSA' : 'BLANCO / OMITIDA'}
                  </span>
                </h3>
              </div>

              <button
                type="button"
                onClick={() => setModalDudasAbierto(false)}
                style={{ background: '#ffffff', border: '1px solid #fcd34d', borderRadius: '8px', padding: '7px 10px', cursor: 'pointer' }}
              >
                <X size={18} color="#92400e" />
              </button>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '0.95fr 1.05fr',
                gap: '20px',
                padding: '20px 22px',
                overflowY: 'auto',
                flex: 1
              }}
            >
              <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '16px' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '12px 14px', fontSize: '13px' }}>
                    <div><strong>RUT:</strong> {dudaActiva.alumno.rut} • <strong>Curso:</strong> {dudaActiva.alumno.curso || '-'}</div>
                    <div style={{ marginTop: '4px' }}>
                      <strong>Clave correcta en pauta (P{dudaActiva.numeroPregunta}):</strong>{' '}
                      <span style={{ color: '#16a34a', fontWeight: '800' }}>
                        {obtenerClavesCorrectasItem(pauta[dudaActiva.numeroPregunta]).join(' / ') || '-'}
                      </span>
                    </div>
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '13px', fontWeight: '800', color: '#0f172a', marginBottom: '8px' }}>
                      Selecciona o modifica la alternativa para P{dudaActiva.numeroPregunta}:
                    </label>

                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                      {opciones.map((op) => {
                        const activa = claveDudaSeleccionada === op;
                        return (
                          <button
                            key={op}
                            type="button"
                            onClick={() => setClaveDudaSeleccionada(activa ? '' : op)}
                            style={{
                              flex: 1,
                              minWidth: '52px',
                              padding: '11px 0',
                              borderRadius: '10px',
                              border: activa ? '2px solid #2563eb' : '1px solid #cbd5e1',
                              background: activa ? '#2563eb' : '#ffffff',
                              color: activa ? '#ffffff' : '#0f172a',
                              fontWeight: '800',
                              fontSize: '15px',
                              cursor: 'pointer'
                            }}
                          >
                            {op}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', borderTop: '1px solid #e2e8f0', paddingTop: '14px' }}>
                  <button
                    type="button"
                    disabled={guardandoDuda}
                    onClick={() => confirmarYAvanzarDuda(false)}
                    style={{
                      width: '100%',
                      background: '#16a34a',
                      color: '#ffffff',
                      border: 'none',
                      borderRadius: '10px',
                      padding: '12px 16px',
                      fontSize: '14px',
                      fontWeight: '800',
                      cursor: guardandoDuda ? 'wait' : 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '8px'
                    }}
                  >
                    <Check size={17} />
                    {guardandoDuda
                      ? 'Guardando...'
                      : claveDudaSeleccionada
                      ? `Confirmar "${claveDudaSeleccionada}" y Siguiente`
                      : 'Confirmar como BLANCO / Omitida y Siguiente'}
                    <ArrowRight size={17} />
                  </button>

                  {claveDudaSeleccionada && (
                    <button
                      type="button"
                      disabled={guardandoDuda}
                      onClick={() => confirmarYAvanzarDuda(true)}
                      style={{
                        width: '100%',
                        background: '#f1f5f9',
                        color: '#475569',
                        border: '1px solid #cbd5e1',
                        borderRadius: '9px',
                        padding: '9px 14px',
                        fontSize: '12.5px',
                        fontWeight: '700',
                        cursor: 'pointer'
                      }}
                    >
                      Dejar en BLANCO (sin respuesta) y marcar revisada
                    </button>
                  )}
                </div>
              </div>

              <div style={{ background: '#f8fafc', borderRadius: '12px', border: '1px solid #e2e8f0', padding: '12px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '260px' }}>
                {cargandoImagenModal ? (
                  <div style={{ fontSize: '13px', color: '#475569', fontWeight: '600' }}>Cargando hoja del estudiante...</div>
                ) : imagenDudaModal ? (
                  <>
                    <div style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                      <span style={{ fontSize: '12px', fontWeight: '700', color: '#475569' }}>
                        Hoja del estudiante (Pregunta {dudaActiva.numeroPregunta})
                      </span>
                      <button
                        type="button"
                        onClick={() => setZoomDudaImagen(!zoomDudaImagen)}
                        style={{ background: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '6px', padding: '4px 8px', fontSize: '11px', fontWeight: '600', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                      >
                        <ZoomIn size={13} /> {zoomDudaImagen ? 'Ajustar' : 'Ampliar'}
                      </button>
                    </div>
                    <div style={{ width: '100%', maxHeight: '62vh', overflow: 'auto', textAlign: 'center' }}>
                      <img
                        src={imagenDudaModal}
                        alt={`Hoja de ${dudaActiva.alumno.nombre}`}
                        style={{ width: zoomDudaImagen ? '160%' : '100%', maxWidth: zoomDudaImagen ? 'none' : '100%', borderRadius: '8px', border: '1px solid #cbd5e1' }}
                      />
                    </div>
                  </>
                ) : (
                  <div style={{ fontSize: '12.5px', color: '#64748b', textAlign: 'center' }}>
                    No hay imagen guardada para este registro.
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {modalTableroMaestro && (
        <div
          onClick={() => setModalTableroMaestro(false)}
          style={{
            position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.7)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1050, padding: '16px'
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: '#ffffff', borderRadius: '16px', width: '98vw', maxWidth: '1400px',
              maxHeight: '92vh', display: 'flex', flexDirection: 'column', overflow: 'hidden'
            }}
          >
            <div style={{ padding: '16px 22px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '18px', fontWeight: '800', color: '#0f172a' }}>
                  Tablero Maestro — {config.tituloPrueba}
                </h3>
                <p style={{ margin: '2px 0 0 0', fontSize: '12.5px', color: '#64748b' }}>
                  Ordenado de mayor a menor % de logro en ambos ejes (ítems arriba, estudiantes abajo)
                </p>
              </div>
              <button
                onClick={() => setModalTableroMaestro(false)}
                style={{ background: '#f1f5f9', border: 'none', borderRadius: '8px', padding: '7px 10px', cursor: 'pointer' }}
              >
                <X size={18} color="#475569" />
              </button>
            </div>

            <div style={{ overflow: 'auto', flex: 1, padding: '12px' }}>
              <table style={{ borderCollapse: 'collapse', fontSize: '11.5px', width: '100%' }}>
                <thead>
                  <tr style={{ background: '#0f172a', color: '#ffffff' }}>
                    <th style={{ padding: '8px 10px', textAlign: 'left', position: 'sticky', left: 0, background: '#0f172a', zIndex: 2, minWidth: '190px' }}>
                      Estudiante
                    </th>
                    <th style={{ padding: '8px 6px', textAlign: 'center', minWidth: '50px' }}>Logro</th>
                    <th style={{ padding: '8px 6px', textAlign: 'center', minWidth: '45px' }}>Nota</th>
                    {preguntasTableroOrdenadas.map((it) => (
                      <th
                        key={it.numero}
                        style={{
                          padding: '6px 4px',
                          textAlign: 'center',
                          minWidth: '38px',
                          borderLeft: '1px solid #334155',
                          background: it.anulada ? '#475569' : '#0f172a'
                        }}
                      >
                        <div>P{it.numero}</div>
                        <div style={{ fontSize: '10px', color: '#93c5fd', fontWeight: '600' }}>
                          {it.anulada ? 'ANUL' : `${it.pctLogro}%`}
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {alumnosTableroOrdenados.map((al, idx) => (
                    <tr key={al.id || idx} style={{ borderBottom: '1px solid #e2e8f0', background: idx % 2 === 0 ? '#ffffff' : '#f8fafc' }}>
                      <td
                        onClick={() => {
                          setModalTableroMaestro(false);
                          abrirModalAlumno(al, { tipo: 'tablero' });
                        }}
                        style={{
                          padding: '7px 10px',
                          fontWeight: '700',
                          color: '#1e3a8a',
                          cursor: 'pointer',
                          position: 'sticky',
                          left: 0,
                          background: idx % 2 === 0 ? '#ffffff' : '#f8fafc',
                          zIndex: 1,
                          whiteSpace: 'nowrap'
                        }}
                      >
                        {al.nombre}
                      </td>
                      <td style={{ padding: '7px 6px', textAlign: 'center', fontWeight: '700' }}>{al.porcentaje}%</td>
                      <td style={{ padding: '7px 6px', textAlign: 'center', fontWeight: '800', color: Number(al.nota) >= notaAprob ? '#16a34a' : '#dc2626' }}>
                        {Number(al.nota).toFixed(1)}
                      </td>
                      {preguntasTableroOrdenadas.map((it) => {
                        if (it.tipo === 'completacion' || it.tipo === 'desarrollo') {
                          const ptsMax = obtenerPuntajeItem(pauta[it.numero]);
                          const ptsAl = obtenerPuntosObtenidosEnPregunta(it.numero, al.respuestas || {});
                          const pleno = !it.anulada && ptsAl >= ptsMax && ptsMax > 0;
                          const parcial = !it.anulada && ptsAl > 0 && ptsAl < ptsMax;
                          return (
                            <td
                              key={it.numero}
                              style={{
                                padding: '6px 3px',
                                textAlign: 'center',
                                borderLeft: '1px solid #f1f5f9',
                                fontWeight: '800',
                                background: it.anulada ? '#f1f5f9' : pleno ? '#dcfce7' : parcial ? '#fef9c3' : '#fee2e2',
                                color: it.anulada ? '#64748b' : pleno ? '#166534' : parcial ? '#854d0e' : '#991b1b'
                              }}
                            >
                              {it.anulada ? 'ANUL' : `${ptsAl}/${ptsMax}`}
                            </td>
                          );
                        }

                        const resp = al.respuestas?.[it.numero] || '';
                        const ok = !it.anulada && it.clavesCorrectas.includes(resp);
                        const vacia = !resp || resp === 'DUDOSA';
                        return (
                          <td
                            key={it.numero}
                            style={{
                              padding: '6px 3px',
                              textAlign: 'center',
                              borderLeft: '1px solid #f1f5f9',
                              fontWeight: '800',
                              background: it.anulada ? '#f1f5f9' : ok ? '#dcfce7' : vacia ? '#f8fafc' : '#fee2e2',
                              color: it.anulada ? '#64748b' : ok ? '#166534' : vacia ? '#94a3b8' : '#991b1b'
                            }}
                          >
                            {it.anulada ? 'ANUL' : ok ? '✓' : resp === 'DUDOSA' ? '?' : vacia ? '-' : resp === 'DOBLE' ? 'DUP' : `✗${resp}`}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {modalGrupo && (
        <div
          onClick={() => setModalGrupo(null)}
          style={{
            position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.55)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50, padding: '16px'
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: '#ffffff', borderRadius: '16px', width: '100%', maxWidth: '520px',
              maxHeight: '82vh', display: 'flex', flexDirection: 'column',
              boxShadow: '0 20px 25px -5px rgba(0,0,0,0.2)', overflow: 'hidden'
            }}
          >
            <div style={{ padding: '18px 22px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '18px', fontWeight: '800', color: '#0f172a' }}>
                  Grupo: {modalGrupo.label}
                </h3>
                <p style={{ margin: '2px 0 0 0', fontSize: '13px', color: '#64748b' }}>
                  {modalGrupo.estudiantes.length} estudiante(s) en este nivel ({modalGrupo.rango})
                </p>
              </div>
              <button
                onClick={() => setModalGrupo(null)}
                style={{ background: '#f1f5f9', border: 'none', borderRadius: '8px', padding: '6px', cursor: 'pointer' }}
              >
                <X size={18} color="#475569" />
              </button>
            </div>

            <div style={{ padding: '12px 22px', overflowY: 'auto', flex: 1 }}>
              {modalGrupo.estudiantes.length === 0 ? (
                <p style={{ textAlign: 'center', color: '#64748b', padding: '20px 0' }}>
                  No hay estudiantes en este nivel de desempeño.
                </p>
              ) : (
                modalGrupo.estudiantes.map((est, i) => (
                  <div
                    key={est.id || i}
                    onClick={() => {
                      const grupoActual = modalGrupo;
                      setModalGrupo(null);
                      abrirModalAlumno(est, { tipo: 'grupo', grupo: grupoActual });
                    }}
                    style={{
                      display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                      padding: '12px 4px', borderBottom: '1px solid #f1f5f9', cursor: 'pointer'
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: '700', fontSize: '14px', color: '#0f172a' }}>{est.nombre}</div>
                      <div style={{ fontSize: '12px', color: '#64748b' }}>Curso: {est.curso || '-'}</div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontWeight: '800', fontSize: '15px', color: '#0f172a' }}>
                        {Number(est.nota).toFixed(1)}
                      </div>
                      <div style={{ fontSize: '11.5px', color: '#64748b' }}>
                        {Number(est.porcentaje).toFixed(1)}%
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {itemActivoModal && (
        <div
          onClick={() => {
            setModalItemNum(null);
            setOpcionSeleccionadaItem(null);
          }}
          style={{
            position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.6)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50, padding: '16px'
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: '#ffffff', borderRadius: '16px', width: '100%',
              maxWidth: pdfPruebaUrl ? '1020px' : '560px',
              maxHeight: '88vh', display: 'flex', flexDirection: 'column',
              boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)', overflow: 'hidden'
            }}
          >
            <div style={{ padding: '16px 22px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                {opcionSeleccionadaItem && (
                  <button
                    type="button"
                    onClick={() => setOpcionSeleccionadaItem(null)}
                    style={{
                      display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '6px 10px',
                      borderRadius: '8px', border: '1px solid #cbd5e1', background: '#f8fafc',
                      fontSize: '12px', fontWeight: '700', color: '#1e293b', cursor: 'pointer'
                    }}
                  >
                    <ArrowLeft size={14} /> Atrás
                  </button>
                )}
                <span style={{ background: '#2563eb', color: '#ffffff', padding: '5px 12px', borderRadius: '8px', fontWeight: '800', fontSize: '15px' }}>
                  P{itemActivoModal.numero}
                </span>
                <div>
                  <h3 style={{ margin: 0, fontSize: '17px', fontWeight: '800', color: '#0f172a' }}>
                    Detalle del Ítem P{itemActivoModal.numero}
                  </h3>
                  <div style={{ fontSize: '12px', color: '#64748b' }}>
                    {itemActivoModal.anulada ? 'Pregunta anulada (0 pts)' : 'Rendimiento en el curso / nivel evaluado'}
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                {pdfPruebaUrl && (
                  <a
                    href={pdfPruebaUrl}
                    target="_blank"
                    rel="noreferrer"
                    style={{
                      display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '6px 10px',
                      borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '12px',
                      fontWeight: '600', color: '#334155', textDecoration: 'none'
                    }}
                  >
                    <ExternalLink size={14} /> Abrir PDF
                  </a>
                )}
                <button
                  onClick={() => {
                    setModalItemNum(null);
                    setOpcionSeleccionadaItem(null);
                  }}
                  style={{ background: '#f1f5f9', border: 'none', borderRadius: '8px', padding: '6px', cursor: 'pointer' }}
                >
                  <X size={18} color="#475569" />
                </button>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: pdfPruebaUrl ? '1fr 1fr' : '1fr', overflowY: 'auto', flex: 1 }}>
              <div style={{ padding: '20px 22px', display: 'flex', flexDirection: 'column', gap: '16px', overflowY: 'auto' }}>
                <div style={{ background: '#f8fafc', padding: '14px 16px', borderRadius: '10px', border: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <div style={{ fontSize: '11.5px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase' }}>% Logro General</div>
                    <div style={{ fontSize: '13px', color: '#334155', marginTop: '2px' }}>
                      Logro completo: <strong>{itemActivoModal.aciertos} de {totalAlumnos}</strong> estudiantes
                    </div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: '26px', fontWeight: '800', color: '#0f172a' }}>
                      {itemActivoModal.anulada ? 'ANUL' : `${itemActivoModal.pctLogro}%`}
                    </div>
                    <div style={{ fontSize: '12px', color: '#64748b' }}>
                      Pauta: <strong style={{ color: '#16a34a' }}>{itemActivoModal.claveTexto}</strong>
                    </div>
                  </div>
                </div>

                {mostrarBarrasMultiplesPorCurso && !itemActivoModal.anulada && (
                  <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '12px 14px' }}>
                    <div style={{ fontSize: '11.5px', fontWeight: '800', color: '#475569', textTransform: 'uppercase', marginBottom: '8px' }}>
                      Logro desglosado por curso
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      {itemActivoModal.porCurso.map((cStat) => (
                        <div key={cStat.curso} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '13px' }}>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: '700', color: '#0f172a' }}>
                            <span style={{ width: '10px', height: '10px', borderRadius: '3px', background: cStat.colorDesempeno }} />
                            {cStat.curso}
                          </span>
                          <span style={{ fontWeight: '800', color: cStat.colorDesempeno }}>
                            {cStat.pctLogro}% ({cStat.aciertos}/{cStat.total})
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {itemActivoModal.tipo === 'alternativa' && !opcionSeleccionadaItem && (
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                      <span style={{ fontSize: '12px', fontWeight: '800', color: '#475569', textTransform: 'uppercase' }}>
                        Elección por Alternativa
                      </span>
                      <span style={{ fontSize: '11.5px', color: '#2563eb' }}>Haz clic en una opción para ver quién la marcó</span>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      {opciones.map((op) => {
                        const alumnosOp = itemActivoModal.porOpcion[op] || [];
                        const pctOp = totalAlumnos > 0 ? Math.round((alumnosOp.length / totalAlumnos) * 100) : 0;
                        const esCorrecta = !itemActivoModal.anulada && itemActivoModal.clavesCorrectas.includes(op);

                        return (
                          <div
                            key={op}
                            onClick={() => setOpcionSeleccionadaItem(op)}
                            style={{
                              padding: '10px 12px',
                              borderRadius: '10px',
                              border: esCorrecta ? '1px solid #86efac' : '1px solid #e2e8f0',
                              background: esCorrecta ? '#f0fdf4' : '#ffffff',
                              cursor: 'pointer'
                            }}
                          >
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '13px', marginBottom: '6px' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <span style={{ width: '22px', height: '22px', borderRadius: '6px', background: esCorrecta ? '#16a34a' : '#f1f5f9', color: esCorrecta ? '#fff' : '#334155', fontWeight: '800', fontSize: '12px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                                  {op}
                                </span>
                                <span style={{ fontWeight: '700', color: '#0f172a' }}>Alternativa {op}</span>
                                {esCorrecta && (
                                  <span style={{ background: '#dcfce7', color: '#166534', fontSize: '10.5px', fontWeight: '800', padding: '2px 7px', borderRadius: '4px' }}>
                                    CORRECTA
                                  </span>
                                )}
                              </div>
                              <div style={{ fontWeight: '700', color: '#334155' }}>
                                <span style={{ fontSize: '12px', color: '#64748b', marginRight: '8px' }}>{alumnosOp.length} alumnos</span>
                                {pctOp}%
                              </div>
                            </div>
                            <div style={{ width: '100%', height: '7px', background: '#e2e8f0', borderRadius: '999px', overflow: 'hidden' }}>
                              <div style={{ width: `${pctOp}%`, height: '100%', background: esCorrecta ? '#16a34a' : '#94a3b8' }} />
                            </div>
                          </div>
                        );
                      })}

                      <div
                        onClick={() => setOpcionSeleccionadaItem('OMITIDA')}
                        style={{
                          padding: '10px 12px',
                          borderRadius: '10px',
                          border: '1px solid #e2e8f0',
                          background: '#f8fafc',
                          cursor: 'pointer'
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '13px' }}>
                          <span style={{ fontWeight: '600', color: '#475569' }}>Omitida / Blanco / Doble</span>
                          <span style={{ fontWeight: '700', color: '#475569' }}>
                            {itemActivoModal.omitidasList.length + itemActivoModal.doblesList.length} alumno(s)
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {opcionSeleccionadaItem && itemActivoModal.tipo === 'alternativa' && (
                  <div style={{ background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: '10px', padding: '12px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                      <div style={{ fontSize: '12px', fontWeight: '800', color: '#1e40af' }}>
                        {opcionSeleccionadaItem === 'OMITIDA'
                          ? 'Estudiantes que omitieron o marcaron doble:'
                          : `Estudiantes que marcaron la alternativa ${opcionSeleccionadaItem}:`}
                      </div>
                      <button
                        type="button"
                        onClick={() => setOpcionSeleccionadaItem(null)}
                        style={{
                          display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '4px 8px',
                          borderRadius: '6px', border: '1px solid #93c5fd', background: '#ffffff',
                          fontSize: '11.5px', fontWeight: '700', color: '#1d4ed8', cursor: 'pointer'
                        }}
                      >
                        <ArrowLeft size={12} /> Atrás
                      </button>
                    </div>
                    <div style={{ maxHeight: '180px', overflowY: 'auto', fontSize: '12.5px', color: '#1e293b' }}>
                      {(opcionSeleccionadaItem === 'OMITIDA'
                        ? [...itemActivoModal.omitidasList, ...itemActivoModal.doblesList]
                        : itemActivoModal.porOpcion[opcionSeleccionadaItem] || []
                      ).map((st, idx) => (
                        <div key={idx} style={{ padding: '4px 0', borderBottom: '1px solid #dbeafe' }}>
                          - {st.nombre} ({st.curso || '-'})
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: '12px' }}>
                  <div style={{ fontSize: '11.5px', fontWeight: '800', color: '#64748b', textTransform: 'uppercase', marginBottom: '6px' }}>
                    Objetivo de Aprendizaje
                  </div>
                  <span style={{ background: '#dbeafe', color: '#1e40af', padding: '3px 9px', borderRadius: '6px', fontSize: '12px', fontWeight: '800' }}>
                    {itemActivoModal.oa}
                  </span>
                  {itemActivoModal.descripcion && (
                    <p style={{ margin: '6px 0 0 0', fontSize: '12.5px', color: '#334155' }}>
                      {itemActivoModal.descripcion}
                    </p>
                  )}
                </div>
              </div>

              {pdfPruebaUrl && (
                <div style={{ borderLeft: '1px solid #e2e8f0', background: '#f1f5f9', minHeight: '420px' }}>
                  <iframe
                    src={pdfPruebaUrl}
                    title="Vista previa de la evaluación"
                    style={{ width: '100%', height: '100%', minHeight: '480px', border: 'none' }}
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {modalAlumno && (
        <div
          onClick={cerrarModalAlumno}
          style={{
            position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.65)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '16px'
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: '#ffffff', borderRadius: '16px', width: '100%',
              maxWidth: '1180px',
              maxHeight: '92vh', display: 'flex', flexDirection: 'column',
              boxShadow: '0 25px 50px -12px rgba(0,0,0,0.3)', overflow: 'hidden'
            }}
          >
            <div style={{ padding: '18px 24px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                {origenModalAlumno && (
                  <button
                    type="button"
                    onClick={volverDesdeModalAlumno}
                    style={{
                      display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '7px 12px',
                      borderRadius: '8px', border: '1px solid #cbd5e1', background: '#f8fafc',
                      fontSize: '12.5px', fontWeight: '700', color: '#1e293b', cursor: 'pointer'
                    }}
                  >
                    <ArrowLeft size={15} /> Atrás
                  </button>
                )}
                <div>
                  <h3 style={{ margin: 0, fontSize: '18px', fontWeight: '800', color: '#0f172a' }}>
                    {modalAlumno.nombre}
                  </h3>
                  <div style={{ fontSize: '13px', color: '#64748b', marginTop: '3px' }}>
                    RUT: {modalAlumno.rut} &nbsp;|&nbsp; Curso: {modalAlumno.curso || '-'} &nbsp;|&nbsp; Puntaje: <strong>{modalAlumno.puntaje}/{modalAlumno.total}</strong> &nbsp;|&nbsp; Nota: <strong style={{ color: Number(modalAlumno.nota) >= notaAprob ? '#16a34a' : '#dc2626' }}>{Number(modalAlumno.nota).toFixed(1)}</strong>
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                {editandoRespuestas && (permitirEditarRespuestas || permitirRevisarIa) && (
                  <button
                    onClick={guardarCambiosAlumno}
                    disabled={guardandoEdicion}
                    style={{
                      background: '#16a34a', color: 'white', border: 'none',
                      padding: '9px 16px', borderRadius: '8px', fontWeight: '700',
                      cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px'
                    }}
                  >
                    <Save size={16} />
                    {guardandoEdicion ? 'Guardando...' : 'Guardar Cambios'}
                  </button>
                )}

                <button
                  onClick={cerrarModalAlumno}
                  style={{ background: '#f1f5f9', border: 'none', borderRadius: '8px', padding: '8px 12px', cursor: 'pointer' }}
                >
                  <X size={18} color="#475569" />
                </button>
              </div>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1.15fr 0.85fr',
                gap: '20px',
                padding: '20px 24px',
                overflowY: 'auto',
                flex: 1
              }}
            >
              <div>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '14px' }}>
                  {listaOAs.map((oaObj) => {
                    const pct = calcularLogroAlumnoEnOA(
                      modalAlumno,
                      oaObj,
                      editandoRespuestas ? respuestasEditadas : null
                    );
                    return (
                      <div key={oaObj.oa} style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '7px 11px', fontSize: '12.5px' }}>
                        <strong>{oaObj.oa}:</strong> <span style={{ color: oaObj.color, fontWeight: '800' }}>{pct}%</span>
                      </div>
                    );
                  })}
                </div>

                {(permitirEditarRespuestas || permitirRevisarIa) && (
                  <div style={{ fontSize: '12.5px', fontWeight: '700', color: '#334155', marginBottom: '10px' }}>
                    {permitirEditarRespuestas
                      ? 'Haz clic en una alternativa o puntaje para ajustar manualmente:'
                      : 'Solo revisión de desarrollo/completación habilitada (alternativas bloqueadas para tu perfil):'}
                  </div>
                )}

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(175px, 1fr))', gap: '8px' }}>
                  {Array.from({ length: numPreguntas }, (_, i) => i + 1).map((numP) => {
                    const itemPauta = pauta[numP];
                    const tipo = obtenerTipoItem(itemPauta);
                    const ptsMax = obtenerPuntajeItem(itemPauta);
                    const esAnulada = ptsMax === 0;

                    if (tipo === 'completacion' || tipo === 'desarrollo') {
                      const mapaRef = editandoRespuestas ? respuestasEditadas : (modalAlumno.respuestas || {});
                      const infoIa = mapaRef?._ia?.[numP] || {};
                      const ptsActual = obtenerPuntosObtenidosEnPregunta(numP, mapaRef);
                      const pleno = !esAnulada && ptsActual >= ptsMax && ptsMax > 0;
                      const parcial = !esAnulada && ptsActual > 0 && ptsActual < ptsMax;

                      return (
                        <div
                          key={numP}
                          style={{
                            padding: '8px 10px',
                            borderRadius: '10px',
                            border: `1px solid ${pleno ? '#86efac' : parcial ? '#fde047' : '#c4b5fd'}`,
                            background: pleno ? '#f0fdf4' : parcial ? '#fefce8' : '#faf5ff',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '6px'
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '12px', fontWeight: '800' }}>
                            <span>P{numP} ({tipo === 'completacion' ? 'Num.' : 'Des.'})</span>
                            <span style={{ color: '#5b21b6' }}>{ptsActual} / {ptsMax} pts</span>
                          </div>
                          {infoIa.transcripcion && (
                            <div style={{ fontSize: '11px', color: '#475569', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                              IA: {infoIa.transcripcion}
                            </div>
                          )}
                          <div style={{ display: 'flex', gap: '3px', flexWrap: 'wrap' }}>
                            {Array.from({ length: ptsMax + 1 }, (_, pVal) => (
                              <button
                                key={pVal}
                                type="button"
                                disabled={!permitirRevisarIa}
                                onClick={() => {
                                  const base = editandoRespuestas ? respuestasEditadas : { ...(modalAlumno.respuestas || {}) };
                                  const iaPrev = { ...(base._ia || {}) };
                                  iaPrev[numP] = { ...(iaPrev[numP] || {}), puntajeFinal: pVal, confirmado: true };
                                  setRespuestasEditadas({ ...base, _ia: iaPrev });
                                  setEditandoRespuestas(true);
                                }}
                                style={{
                                  flex: 1,
                                  padding: '3px 0',
                                  fontSize: '11px',
                                  fontWeight: '800',
                                  borderRadius: '5px',
                                  cursor: permitirRevisarIa ? 'pointer' : 'not-allowed',
                                  border: ptsActual === pVal ? '1px solid #6d28d9' : '1px solid #cbd5e1',
                                  background: ptsActual === pVal ? '#7c3aed' : '#ffffff',
                                  color: ptsActual === pVal ? '#ffffff' : '#334155'
                                }}
                              >
                                {pVal}
                              </button>
                            ))}
                          </div>
                        </div>
                      );
                    }

                    const actual = (editandoRespuestas ? respuestasEditadas[numP] : modalAlumno.respuestas?.[numP]) || '';
                    const claves = obtenerClavesCorrectasItem(itemPauta);
                    const esOk = !esAnulada && claves.includes(actual);

                    return (
                      <div
                        key={numP}
                        style={{
                          padding: '8px 10px',
                          borderRadius: '10px',
                          border: `1px solid ${esAnulada ? '#cbd5e1' : esOk ? '#86efac' : actual ? '#fecaca' : '#cbd5e1'}`,
                          background: esAnulada ? '#f1f5f9' : esOk ? '#f0fdf4' : actual ? '#fef2f2' : '#f8fafc',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '6px'
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '12px', fontWeight: '700' }}>
                          <span>
                            P{numP}{' '}
                            <small style={{ color: '#64748b', fontWeight: '500' }}>
                              ({esAnulada ? 'ANUL' : claves.join('/') || '-'})
                            </small>
                          </span>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', color: esAnulada ? '#64748b' : esOk ? '#16a34a' : actual ? '#dc2626' : '#64748b' }}>
                            {actual === 'DOBLE' ? 'DUP' : actual === 'DUDOSA' ? 'DUD' : actual || '-'}
                            {esOk ? <CheckCircle2 size={13} /> : actual ? <XCircle size={13} /> : <MinusCircle size={13} />}
                          </span>
                        </div>

                        <div style={{ display: 'flex', gap: '4px' }}>
                          {opciones.map((op) => {
                            const seleccionado = actual === op;
                            return (
                              <button
                                key={op}
                                type="button"
                                disabled={!permitirEditarRespuestas}
                                onClick={() => {
                                  const base = editandoRespuestas
                                    ? respuestasEditadas
                                    : { ...(modalAlumno.respuestas || {}) };
                                  const nuevo = { ...base, [numP]: seleccionado ? '' : op };
                                  setRespuestasEditadas(nuevo);
                                  setEditandoRespuestas(true);
                                }}
                                style={{
                                  flex: 1,
                                  padding: '3px 0',
                                  fontSize: '11px',
                                  fontWeight: '700',
                                  borderRadius: '5px',
                                  cursor: permitirEditarRespuestas ? 'pointer' : 'not-allowed',
                                  opacity: permitirEditarRespuestas ? 1 : 0.65,
                                  border: seleccionado ? '1px solid #1d4ed8' : '1px solid #cbd5e1',
                                  background: seleccionado ? '#2563eb' : '#ffffff',
                                  color: seleccionado ? '#ffffff' : '#334155'
                                }}
                              >
                                {op}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div style={{ background: '#f8fafc', borderRadius: '12px', border: '1px solid #e2e8f0', padding: '12px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '280px' }}>
                {cargandoImagenModal ? (
                  <div style={{ fontSize: '13px', color: '#475569', fontWeight: '600' }}>Cargando hoja escaneada...</div>
                ) : imagenAlumnoModal ? (
                  <>
                    <div style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                      <span style={{ fontSize: '12px', fontWeight: '700', color: '#475569' }}>
                        Hoja leída (Verde = Buena | Rojo = Mala | Azul = Clave)
                      </span>
                      <button
                        type="button"
                        onClick={() => setZoomImagen(!zoomImagen)}
                        style={{
                          background: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '6px',
                          padding: '4px 8px', fontSize: '11px', fontWeight: '600', cursor: 'pointer',
                          display: 'inline-flex', alignItems: 'center', gap: '4px'
                        }}
                      >
                        <ZoomIn size={13} /> {zoomImagen ? 'Ajustar' : 'Ampliar'}
                      </button>
                    </div>

                    <div style={{ width: '100%', maxHeight: '68vh', overflow: 'auto', textAlign: 'center' }}>
                      <img
                        src={imagenAlumnoModal}
                        alt={`Hoja de ${modalAlumno.nombre}`}
                        style={{
                          width: zoomImagen ? '160%' : '100%',
                          maxWidth: zoomImagen ? 'none' : '100%',
                          borderRadius: '8px',
                          border: '1px solid #cbd5e1'
                        }}
                      />
                    </div>
                  </>
                ) : (
                  <div style={{ fontSize: '12.5px', color: '#64748b', textAlign: 'center' }}>
                    No hay imagen corregida almacenada para este alumno.
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}