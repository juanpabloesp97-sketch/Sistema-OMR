import React, { useState, useEffect, useCallback } from 'react';
import { createClient } from '@supabase/supabase-js';
import {
  UserPlus, Users, BookOpen, CheckCircle2, XCircle, GraduationCap,
  RefreshCw, ShieldCheck, Save, RotateCcw, Eye, EyeOff, Copy,
  KeyRound, Mail, Trash2, ChevronDown, ChevronRight, X, Building2, Palette,
  Image as ImageIcon, Upload, ArrowLeft, CalendarPlus
} from 'lucide-react';
import { supabase } from './supabaseClient';
import {
  ROLES_META,
  FILAS_PERMISOS,
  MATRIZ_DEFECTO,
  normalizarMatrizPermisos
} from './permisosConfig';
import { TODAS_ASIGNATURAS_ESCRITAS } from './catalogoCurricularMineduc';
import {
  PALETAS_COLEGIO,
  COLOR_PREDETERMINADO,
  normalizarColorHex
} from './temasColegio';

const NIVELES_ESTANDAR_CHILE = [
  '1° Básico',
  '2° Básico',
  '3° Básico',
  '4° Básico',
  '5° Básico',
  '6° Básico',
  '7° Básico',
  '8° Básico',
  '1° Medio',
  '2° Medio',
  '3° Medio',
  '4° Medio'
];

const RANGO_ROL = {
  docente: 1,
  jefe_depto: 2,
  utp: 3,
  director: 4,
  admin: 5,
  superadmin: 6,
  megaadmin: 7
};

function obtenerRangoRol(rol = 'docente') {
  return RANGO_ROL[String(rol || 'docente').toLowerCase().trim()] || 1;
}

function esRolDocente(rol = '') {
  return String(rol || '').toLowerCase().trim() === 'docente';
}

function parsearAsignaturas(raw = '') {
  if (!raw) return [];
  return String(raw)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function leerArchivoComoDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('No se pudo leer la imagen'));
    reader.readAsDataURL(file);
  });
}

function mezclarConBlancoHex(hexColor, pesoBlanco = 0.88) {
  const limpio = normalizarColorHex(hexColor, COLOR_PREDETERMINADO).replace('#', '');
  const r = parseInt(limpio.slice(0, 2), 16);
  const g = parseInt(limpio.slice(2, 4), 16);
  const b = parseInt(limpio.slice(4, 6), 16);

  const mix = (canal) => {
    const val = Math.round(canal + (255 - canal) * pesoBlanco);
    return Math.max(0, Math.min(255, val)).toString(16).padStart(2, '0');
  };

  return `#${mix(r)}${mix(g)}${mix(b)}`;
}

function generarTonosPastelDesdeColor(hexPrimario) {
  const base = normalizarColorHex(hexPrimario, COLOR_PREDETERMINADO);
  return {
    colorFondo: mezclarConBlancoHex(base, 0.95),
    colorRectangulos: mezclarConBlancoHex(base, 0.90),
    colorBoton: mezclarConBlancoHex(base, 0.82),
    colorSidebar: mezclarConBlancoHex(base, 0.92)
  };
}

function SeccionDesplegable({
  titulo,
  subtitulo,
  icono: Icono,
  abierta,
  onToggle,
  badge,
  children
}) {
  return (
    <div
      style={{
        background: '#ffffff',
        border: '1px solid #e2e8f0',
        borderRadius: '14px',
        boxShadow: '0 2px 8px rgba(15,23,42,0.04)',
        overflow: 'visible'
      }}
    >
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={abierta}
        style={{
          width: '100%',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '12px',
          padding: '16px 20px',
          background: abierta ? '#f8fafc' : '#ffffff',
          border: 'none',
          borderRadius: abierta ? '14px 14px 0 0' : '14px',
          borderBottom: abierta ? '1px solid #e2e8f0' : 'none',
          cursor: 'pointer',
          textAlign: 'left'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          {Icono && <Icono size={20} color="#143a82" />}
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '16px', fontWeight: '800', color: '#0f172a' }}>
                {titulo}
              </span>
              {badge && (
                <span
                  style={{
                    fontSize: '11.5px',
                    fontWeight: '700',
                    color: '#1e3a8a',
                    background: '#eff6ff',
                    border: '1px solid #bfdbfe',
                    padding: '2px 8px',
                    borderRadius: '999px'
                  }}
                >
                  {badge}
                </span>
              )}
            </div>
            {subtitulo && (
              <div style={{ fontSize: '12.5px', color: '#64748b', marginTop: '2px' }}>
                {subtitulo}
              </div>
            )}
          </div>
        </div>

        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: '28px',
            height: '28px',
            borderRadius: '8px',
            background: '#f1f5f9',
            color: '#334155',
            flexShrink: 0
          }}
        >
          {abierta ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
        </span>
      </button>

      {abierta && <div style={{ padding: '20px' }}>{children}</div>}
    </div>
  );
}

export default function GestionUsuarios({
  perfilActual,
  onPermisosActualizados,
  colegioActual,
  onRecargarColegio,
  anioEscolarActivo = 2027,
  onCambiarAnioEscolar
}) {
  const rangoActual = obtenerRangoRol(perfilActual?.rol);
  const esMegaAdminGlobal =
    perfilActual?.email?.toLowerCase().trim() === 'juan.pabloesp97@gmail.com' ||
    rangoActual >= 7;
  const esSuperAdminRed = rangoActual >= 6;
  const esCuentaPrincipal =
    perfilActual?.email?.toLowerCase().trim() === 'juan.pabloesp97@gmail.com';
  const puedeGestionarOrganizaciones =
    esCuentaPrincipal || esSuperAdminRed || rangoActual >= 5;

  const [pestanasAbiertas, setPestanasAbiertas] = useState({
    global: false,
    apariencia: false,
    permisos: false,
    crear: false,
    cuentas: false
  });

  const togglePestana = (clave) => {
    setPestanasAbiertas((prev) => ({ ...prev, [clave]: !prev[clave] }));
  };

  const [organizacionesLista, setOrganizacionesLista] = useState([]);
  const [organizacionActivaId, setOrganizacionActivaId] = useState(
    perfilActual?.organizacion_id || 'org-default'
  );
  const [nuevaOrgId, setNuevaOrgId] = useState('');
  const [nuevaOrgNombre, setNuevaOrgNombre] = useState('');
  const [creandoOrg, setCreandoOrg] = useState(false);
  const [nombreOrgEdicion, setNombreOrgEdicion] = useState('');
  const [guardandoNombreOrg, setGuardandoNombreOrg] = useState(false);
  const [cuposColegioEdicion, setCuposColegioEdicion] = useState(30);
  const [guardandoCuposColegio, setGuardandoCuposColegio] = useState(false);

  const [nuevoAnioEscolarAdmin, setNuevoAnioEscolarAdmin] = useState(
    Number(anioEscolarActivo || 2027) + 1
  );
  const [creandoAnioAdmin, setCreandoAnioAdmin] = useState(false);

  useEffect(() => {
    setNuevoAnioEscolarAdmin(Number(anioEscolarActivo || 2027) + 1);
  }, [anioEscolarActivo]);

  const [colegiosLista, setColegiosLista] = useState([]);
  const [colegioGestionId, setColegioGestionId] = useState(
    perfilActual?.colegio_id || 'default'
  );
  const [nuevoColegioId, setNuevoColegioId] = useState('');
  const [nuevoColegioNombre, setNuevoColegioNombre] = useState('');
  const [nuevoColegioMaxUsuarios, setNuevoColegioMaxUsuarios] = useState(30);
  const [creandoColegio, setCreandoColegio] = useState(false);
  const [eliminandoColegio, setEliminandoColegio] = useState(false);
  const [ticketsSoporte, setTicketsSoporte] = useState([]);
  const [cargandoTickets, setCargandoTickets] = useState(false);

  const [modalTemaAbierto, setModalTemaAbierto] = useState(false);
  const [pasoSubModalTema, setPasoSubModalTema] = useState(null);
  const [temaSeleccionadoId, setTemaSeleccionadoId] = useState('azul_institucional');
  const [colorPersonalizado, setColorPersonalizado] = useState(COLOR_PREDETERMINADO);
  const [nombreTemaPersonalizado, setNombreTemaPersonalizado] = useState('Tema Personalizado');
  const [temaPastel, setTemaPastel] = useState({
    colorFondo: '#f8fafc',
    colorRectangulos: '#eff6ff',
    colorBoton: '#dbeafe',
    colorSidebar: '#f1f5f9'
  });
  const [logoHojasUrl, setLogoHojasUrl] = useState('');
  const [logoSidebarUrl, setLogoSidebarUrl] = useState('');
  const [guardandoLogoTipo, setGuardandoLogoTipo] = useState(null);
  const [guardandoApariencia, setGuardandoApariencia] = useState(false);

  const [listaUsuarios, setListaUsuarios] = useState([]);
  const [niveles, setNiveles] = useState([]);
  const [cursos, setCursos] = useState([]);
  const [asignaciones, setAsignaciones] = useState([]);
  const [cargandoLista, setCargandoLista] = useState(false);

  const [matrizPermisos, setMatrizPermisos] = useState(() =>
    normalizarMatrizPermisos(MATRIZ_DEFECTO)
  );
  const [guardandoPermisos, setGuardandoPermisos] = useState(false);

  const [nombre, setNombre] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [asignaturasSeleccionadasForm, setAsignaturasSeleccionadasForm] = useState([
    'Matemática'
  ]);
  const [cursosSeleccionadosForm, setCursosSeleccionadosForm] = useState([]);
  const [desplegableAsigFormAbierto, setDesplegableAsigFormAbierto] = useState(false);
  const [desplegableCursosFormAbierto, setDesplegableCursosFormAbierto] =
    useState(false);
  const [rol, setRol] = useState('docente');
  const [creando, setCreando] = useState(false);

  const [desplegableAsigUserId, setDesplegableAsigUserId] = useState(null);
  const [desplegableCursosUserId, setDesplegableCursosUserId] = useState(null);

  const [clavesVisibles, setClavesVisibles] = useState({});
  const [editandoClaveUserId, setEditandoClaveUserId] = useState(null);
  const [nuevaClaveUsuario, setNuevaClaveUsuario] = useState('');
  const [guardandoClaveUserId, setGuardandoClaveUserId] = useState(null);
  const [enviandoResetUserId, setEnviandoResetUserId] = useState(null);
  const [eliminandoUserId, setEliminandoUserId] = useState(null);

  useEffect(() => {
    setColegioGestionId(perfilActual?.colegio_id || 'default');
  }, [perfilActual?.colegio_id]);

  useEffect(() => {
    if (perfilActual?.organizacion_id && !esMegaAdminGlobal) {
      setOrganizacionActivaId(perfilActual.organizacion_id);
    }
  }, [perfilActual?.organizacion_id, esMegaAdminGlobal]);

  const sincronizarEstadoApariencia = useCallback((colObj) => {
    const temaId = colObj?.tema_id || 'azul_institucional';
    const colorNorm = normalizarColorHex(colObj?.color_primario, COLOR_PREDETERMINADO);
    const tonosBase = generarTonosPastelDesdeColor(colorNorm);
    setTemaSeleccionadoId(temaId);
    setColorPersonalizado(colorNorm);
    setNombreTemaPersonalizado(colObj?.nombre_tema_pastel || 'Tema Personalizado');
    setLogoHojasUrl(colObj?.logo_url || '');
    setLogoSidebarUrl(colObj?.logo_sidebar_url || colObj?.logo_url || '');
    setTemaPastel({
      colorFondo: colObj?.color_fondo_pastel
        ? normalizarColorHex(colObj.color_fondo_pastel, tonosBase.colorFondo)
        : tonosBase.colorFondo,
      colorRectangulos: colObj?.color_rectangulos_pastel
        ? normalizarColorHex(colObj.color_rectangulos_pastel, tonosBase.colorRectangulos)
        : tonosBase.colorRectangulos,
      colorBoton: colObj?.color_boton_pastel
        ? normalizarColorHex(colObj.color_boton_pastel, tonosBase.colorBoton)
        : tonosBase.colorBoton,
      colorSidebar: colObj?.color_sidebar_pastel
        ? normalizarColorHex(colObj.color_sidebar_pastel, tonosBase.colorSidebar)
        : tonosBase.colorSidebar
    });
  }, []);

  const sembrarEstructuraBaseColegio = async (colegioId, anioTarget = Number(anioEscolarActivo || 2027)) => {
    if (!supabase || !colegioId) return;

    await supabase
      .from('anios_escolares')
      .upsert([{ colegio_id: colegioId, anio: anioTarget, activo: true }], {
        onConflict: 'colegio_id,anio'
      });

    const [{ data: nivExist }, { data: curExist }] = await Promise.all([
      supabase.from('niveles').select('id, nombre').eq('colegio_id', colegioId),
      supabase
        .from('cursos')
        .select('id, nombre')
        .eq('colegio_id', colegioId)
        .eq('anio_escolar', anioTarget)
    ]);

    const mapaNiv = new Map();
    (nivExist || []).forEach((n) => {
      mapaNiv.set(String(n.nombre || '').trim().toLowerCase(), n);
    });

    const faltantesNiv = [];
    NIVELES_ESTANDAR_CHILE.forEach((nom, idx) => {
      const k = nom.toLowerCase();
      if (!mapaNiv.has(k)) {
        faltantesNiv.push({ colegio_id: colegioId, nombre: nom, orden: idx + 1 });
      }
    });

    if (faltantesNiv.length > 0) {
      const { data: creadosNiv } = await supabase
        .from('niveles')
        .insert(faltantesNiv)
        .select('id, nombre');
      (creadosNiv || []).forEach((n) => {
        mapaNiv.set(String(n.nombre || '').trim().toLowerCase(), n);
      });
    }

    const setCur = new Set((curExist || []).map((c) => String(c.nombre || '').trim().toLowerCase()));
    const faltantesCur = [];
    NIVELES_ESTANDAR_CHILE.forEach((nom) => {
      const k = nom.toLowerCase();
      if (!setCur.has(k)) {
        const nv = mapaNiv.get(k);
        faltantesCur.push({
          colegio_id: colegioId,
          nivel_id: nv?.id || null,
          nombre: nom,
          anio_escolar: anioTarget
        });
      }
    });

    if (faltantesCur.length > 0) {
      await supabase.from('cursos').insert(faltantesCur);
    }
  };

  const cargarTodo = useCallback(
    async (targetColegioId = colegioGestionId, targetOrgId = organizacionActivaId) => {
      if (!supabase) return;
      setCargandoLista(true);
      try {
        let colObjetivo = null;
        let orgSeleccionadaId = targetOrgId || 'org-default';

        if (puedeGestionarOrganizaciones) {
          const { data: orgs } = await supabase
            .from('organizaciones')
            .select('*')
            .order('created_at', { ascending: true });

          let listaOrgs = Array.isArray(orgs) ? orgs : [];
          if (!esMegaAdminGlobal && perfilActual?.organizacion_id) {
            listaOrgs = listaOrgs.filter((o) => o.id === perfilActual.organizacion_id);
          }

          if (listaOrgs.length > 0) {
            setOrganizacionesLista(listaOrgs);
            if (!listaOrgs.some((o) => o.id === orgSeleccionadaId)) {
              orgSeleccionadaId = listaOrgs[0].id;
              setOrganizacionActivaId(orgSeleccionadaId);
            }
          } else {
            const fallbackOrg = {
              id: orgSeleccionadaId,
              nombre: orgSeleccionadaId === 'org-default' ? 'Organización Principal' : orgSeleccionadaId,
              activa: true
            };
            setOrganizacionesLista([fallbackOrg]);
          }

          const { data: cols } = await supabase
            .from('colegios')
            .select('*')
            .order('created_at', { ascending: true });

          const todosCols = Array.isArray(cols) ? cols : [];
          const colsDeOrg = todosCols.filter(
            (c) => (c.organizacion_id || 'org-default') === orgSeleccionadaId
          );

          setColegiosLista(colsDeOrg);

          let colResuelto = colsDeOrg.find((c) => c.id === targetColegioId) || null;
          if (!colResuelto && colsDeOrg.length > 0) {
            colResuelto = colsDeOrg[0];
            if (colResuelto.id !== targetColegioId) {
              setColegioGestionId(colResuelto.id);
            }
          }
          colObjetivo = colResuelto || todosCols.find((c) => c.id === targetColegioId) || null;

          if (esMegaAdminGlobal) {
            setCargandoTickets(true);
            const { data: tks } = await supabase
              .from('soporte_tickets')
              .select('*')
              .order('created_at', { ascending: false })
              .limit(30);
            if (tks) setTicketsSoporte(tks);
            setCargandoTickets(false);
          }
        }

        const idColegioConsulta = colObjetivo?.id || targetColegioId;

        if (!colObjetivo) {
          const { data: colSingle } = await supabase
            .from('colegios')
            .select('*')
            .eq('id', idColegioConsulta)
            .maybeSingle();
          colObjetivo = colSingle || (colegioActual?.id === idColegioConsulta ? colegioActual : null);
        }

        sincronizarEstadoApariencia(colObjetivo);

        const [
          { data: users, error: errUsers },
          { data: niv },
          { data: cur },
          { data: asig },
          { data: permsDB }
        ] = await Promise.all([
          supabase
            .from('perfiles')
            .select('*')
            .eq('colegio_id', idColegioConsulta)
            .order('nombre'),
          supabase
            .from('niveles')
            .select('*')
            .eq('colegio_id', idColegioConsulta)
            .order('orden', { ascending: true }),
          supabase
            .from('cursos')
            .select('*')
            .eq('colegio_id', idColegioConsulta)
            .order('nombre'),
          supabase
            .from('docente_cursos')
            .select('*')
            .eq('colegio_id', idColegioConsulta),
          supabase
            .from('roles_permisos')
            .select('*')
            .eq('colegio_id', idColegioConsulta)
        ]);

        if (errUsers) {
          console.error('Error cargando perfiles:', errUsers);
        } else if (users) {
          setListaUsuarios(users);
        }

        if (niv) setNiveles(niv);
        if (cur) setCursos(cur);
        if (asig) setAsignaciones(asig);

        if (Array.isArray(permsDB) && permsDB.length > 0) {
          const parcial = {};
          permsDB.forEach((row) => {
            if (row?.rol && row?.permisos) {
              parcial[row.rol] = row.permisos;
            }
          });
          setMatrizPermisos(normalizarMatrizPermisos(parcial));
        } else {
          setMatrizPermisos(normalizarMatrizPermisos(MATRIZ_DEFECTO));
        }
      } finally {
        setCargandoLista(false);
      }
    },
    [
      colegioGestionId,
      organizacionActivaId,
      puedeGestionarOrganizaciones,
      esMegaAdminGlobal,
      perfilActual?.organizacion_id,
      colegioActual,
      sincronizarEstadoApariencia
    ]
  );

  useEffect(() => {
    cargarTodo(colegioGestionId, organizacionActivaId);
  }, [colegioGestionId, organizacionActivaId, cargarTodo]);

  const organizacionActivaObj =
    organizacionesLista.find((o) => o.id === organizacionActivaId) || {
      id: organizacionActivaId || 'org-default',
      nombre:
        organizacionActivaId === 'org-default'
          ? 'Organización Principal'
          : organizacionActivaId || 'Organización',
      activa: true
    };

  useEffect(() => {
    setNombreOrgEdicion(organizacionActivaObj.nombre || '');
  }, [organizacionActivaObj.id, organizacionActivaObj.nombre]);

  useEffect(() => {
    const colSel =
      colegiosLista.find((c) => c.id === colegioGestionId) ||
      (colegioActual?.id === colegioGestionId ? colegioActual : null);
    setCuposColegioEdicion(Number(colSel?.max_usuarios || 30));
  }, [colegiosLista, colegioGestionId, colegioActual]);

  const crearAnioEscolarDesdeAdmin = async (e) => {
    e.preventDefault();
    if (!puedeGestionarOrganizaciones || !supabase) return;
    const anioNum = Number(nuevoAnioEscolarAdmin);
    if (!Number.isInteger(anioNum) || anioNum < 2027 || anioNum > 2100) {
      alert('Ingresa un año escolar válido (ej: 2028).');
      return;
    }

    setCreandoAnioAdmin(true);
    try {
      const { data: colsDB } = await supabase.from('colegios').select('id');
      const idsCols = Array.from(
        new Set([
          ...(colsDB || []).map((c) => c.id),
          ...colegiosLista.map((c) => c.id),
          colegioGestionId || 'default'
        ].filter(Boolean))
      );

      for (const colId of idsCols) {
        await sembrarEstructuraBaseColegio(colId, anioNum);
      }

      if (typeof onCambiarAnioEscolar === 'function') {
        await onCambiarAnioEscolar(anioNum);
      }
      await cargarTodo(colegioGestionId, organizacionActivaId);
      alert(`Año escolar ${anioNum} creado con 1° Básico a 4° Medio en ${idsCols.length} colegio(s) y activado por defecto.`);
    } finally {
      setCreandoAnioAdmin(false);
    }
  };

  const guardarCuposColegioActivo = async (e) => {
    e.preventDefault();
    if (!puedeGestionarOrganizaciones || !supabase || !colegioGestionId) return;

    const nuevoCupo = Math.max(1, Number(cuposColegioEdicion) || 1);
    setGuardandoCuposColegio(true);
    try {
      const { error } = await supabase
        .from('colegios')
        .update({ max_usuarios: nuevoCupo })
        .eq('id', colegioGestionId);

      if (error) {
        alert('Error al actualizar cupos del colegio: ' + error.message);
        return;
      }

      if (onRecargarColegio) {
        await onRecargarColegio();
      }
      await cargarTodo(colegioGestionId, organizacionActivaId);
      alert(`Cupos actualizados a ${nuevoCupo}.`);
    } finally {
      setGuardandoCuposColegio(false);
    }
  };

  const crearNuevaOrganizacion = async (e) => {
    e.preventDefault();
    if (!puedeGestionarOrganizaciones || !supabase) return;

    const nombreLimpio = nuevaOrgNombre.trim();
    if (!nombreLimpio) {
      alert('Escribe el nombre de la organización (fundación, corporación o red).');
      return;
    }

    const baseId = (nuevaOrgId.trim() || nombreLimpio)
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9_-]/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '');

    if (!baseId) {
      alert('Ingresa un identificador válido para la organización.');
      return;
    }

    setCreandoOrg(true);
    try {
      const { error } = await supabase.from('organizaciones').insert({
        id: baseId,
        nombre: nombreLimpio,
        activa: true
      });

      if (error) {
        alert('Error al crear organización: ' + error.message);
        return;
      }

      setNuevaOrgId('');
      setNuevaOrgNombre('');
      setOrganizacionActivaId(baseId);
      await cargarTodo(colegioGestionId, baseId);
      alert(`Organización "${nombreLimpio}" creada correctamente.`);
    } finally {
      setCreandoOrg(false);
    }
  };

  const renombrarOrganizacionActiva = async (e) => {
    e.preventDefault();
    if (!puedeGestionarOrganizaciones || !supabase || !organizacionActivaId) return;

    const nombreLimpio = nombreOrgEdicion.trim();
    if (!nombreLimpio) {
      alert('El nombre de la organización no puede quedar vacío.');
      return;
    }

    setGuardandoNombreOrg(true);
    try {
      const { error } = await supabase
        .from('organizaciones')
        .update({ nombre: nombreLimpio })
        .eq('id', organizacionActivaId);

      if (error) {
        alert('Error al renombrar organización: ' + error.message);
        return;
      }

      await cargarTodo(colegioGestionId, organizacionActivaId);
      alert(`Nombre de organización actualizado a "${nombreLimpio}".`);
    } finally {
      setGuardandoNombreOrg(false);
    }
  };

  const manejarSubidaLogoTipo = async (e, tipo = 'hojas') => {
    const file = e.target.files?.[0];
    if (!file || !supabase || !colegioGestionId) return;
    setGuardandoLogoTipo(tipo);
    try {
      const dataUrl = await leerArchivoComoDataUrl(file);
      const campoUpdate = tipo === 'sidebar'
        ? { logo_sidebar_url: dataUrl }
        : { logo_url: dataUrl };

      const { error } = await supabase
        .from('colegios')
        .update(campoUpdate)
        .eq('id', colegioGestionId);

      if (error) {
        alert('Error al guardar el logo: ' + error.message);
        return;
      }

      if (tipo === 'sidebar') {
        setLogoSidebarUrl(dataUrl);
      } else {
        setLogoHojasUrl(dataUrl);
      }

      if (onRecargarColegio) await onRecargarColegio();
      alert(
        tipo === 'sidebar'
          ? 'Logo para barra lateral guardado correctamente.'
          : 'Logo para hojas de respuestas guardado correctamente.'
      );
    } catch {
      alert('No se pudo procesar la imagen seleccionada.');
    } finally {
      setGuardandoLogoTipo(null);
      e.target.value = '';
    }
  };

  const seleccionarPaleta = (paleta) => {
    const colorBase = normalizarColorHex(paleta.color, COLOR_PREDETERMINADO);
    setTemaSeleccionadoId(paleta.id);
    if (paleta.id !== 'personalizado') {
      setColorPersonalizado(colorBase);
      setTemaPastel(generarTonosPastelDesdeColor(colorBase));
    }
  };

  const colorActivoPreview =
    temaSeleccionadoId === 'personalizado'
      ? normalizarColorHex(colorPersonalizado, COLOR_PREDETERMINADO)
      : normalizarColorHex(
        PALETAS_COLEGIO.find((p) => p.id === temaSeleccionadoId)?.color,
        COLOR_PREDETERMINADO
      );

  const guardarAparienciaColegio = async () => {
    if (!supabase || !colegioGestionId) return;
    const colorFinal = normalizarColorHex(colorActivoPreview, COLOR_PREDETERMINADO);
    const nombreTemaFinal = (nombreTemaPersonalizado || '').trim() || 'Tema Personalizado';

    setGuardandoApariencia(true);
    try {
      const payloadBase = {
        tema_id: temaSeleccionadoId,
        color_primario: colorFinal,
        color_fondo_pastel: temaPastel.colorFondo,
        color_rectangulos_pastel: temaPastel.colorRectangulos,
        color_boton_pastel: temaPastel.colorBoton,
        color_sidebar_pastel: temaPastel.colorSidebar
      };

      let { error } = await supabase
        .from('colegios')
        .update({
          ...payloadBase,
          nombre_tema_pastel: nombreTemaFinal
        })
        .eq('id', colegioGestionId);

      if (error && /nombre_tema_pastel/i.test(error.message || '')) {
        const resRetry = await supabase
          .from('colegios')
          .update(payloadBase)
          .eq('id', colegioGestionId);
        error = resRetry.error;
      }

      if (error) {
        alert('Error al guardar apariencia del colegio: ' + error.message);
        return;
      }

      if (colegioGestionId === (perfilActual?.colegio_id || 'default')) {
        document.documentElement.style.setProperty('--color-colegio', colorFinal);
        document.documentElement.style.setProperty('--color-fondo-pastel', temaPastel.colorFondo);
        document.documentElement.style.setProperty('--color-rectangulos-pastel', temaPastel.colorRectangulos);
        document.documentElement.style.setProperty('--color-boton-pastel', temaPastel.colorBoton);
        document.documentElement.style.setProperty('--color-sidebar-pastel', temaPastel.colorSidebar);
      }

      if (onRecargarColegio) {
        await onRecargarColegio();
      }
      await cargarTodo(colegioGestionId, organizacionActivaId);
      setModalTemaAbierto(false);
      setPasoSubModalTema(null);
      alert('Tema guardado correctamente.');
    } finally {
      setGuardandoApariencia(false);
    }
  };

  const togglePermiso = (rolId, permisoKey) => {
    const rangoR = obtenerRangoRol(rolId);
    if (rangoR >= 5 && permisoKey === 'gestionar_usuarios') return;
    setMatrizPermisos((prev) => ({
      ...prev,
      [rolId]: {
        ...(prev?.[rolId] || {}),
        [permisoKey]: !prev?.[rolId]?.[permisoKey]
      }
    }));
  };

  const guardarMatrizPermisos = async () => {
    if (!supabase) return;
    setGuardandoPermisos(true);
    try {
      const filasUpsert = ROLES_META.map((r) => ({
        rol: r.id,
        colegio_id: colegioGestionId,
        nombre_mostrar: r.label,
        permisos: matrizPermisos[r.id] || {},
        updated_at: new Date().toISOString()
      }));

      let { error } = await supabase
        .from('roles_permisos')
        .upsert(filasUpsert, { onConflict: 'colegio_id,rol' });

      if (error && /on conflict|unique|constraint|colegio_id/i.test(error.message || '')) {
        const filasSinColegio = ROLES_META.map((r) => ({
          rol: r.id,
          nombre_mostrar: r.label,
          permisos: matrizPermisos[r.id] || {},
          updated_at: new Date().toISOString()
        }));
        const resRetry = await supabase
          .from('roles_permisos')
          .upsert(filasSinColegio, { onConflict: 'rol' });
        error = resRetry.error;
      }

      if (error) {
        alert('Error al guardar permisos: ' + error.message);
        return;
      }

      if (onPermisosActualizados && colegioGestionId === (perfilActual?.colegio_id || 'default')) {
        onPermisosActualizados(matrizPermisos);
      }
      alert('Matriz de permisos por rol actualizada en la nube.');
    } finally {
      setGuardandoPermisos(false);
    }
  };

  const restaurarPermisosDefault = () => {
    if (!confirm('¿Restaurar las casillas de los roles a la configuración recomendada inicial?')) return;
    setMatrizPermisos(normalizarMatrizPermisos(MATRIZ_DEFECTO));
  };

  const crearNuevoColegio = async (e) => {
    e.preventDefault();
    if (!puedeGestionarOrganizaciones) return;
    const idLimpio = nuevoColegioId
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9_-]/g, '-');
    const nombreLimpio = nuevoColegioNombre.trim();
    if (!idLimpio || !nombreLimpio) {
      alert('Completa el identificador (ID) y el nombre del colegio.');
      return;
    }

    setCreandoColegio(true);
    try {
      const { error } = await supabase.from('colegios').insert({
        id: idLimpio,
        nombre: nombreLimpio,
        organizacion_id: organizacionActivaId || 'org-default',
        max_usuarios: Number(nuevoColegioMaxUsuarios) || 30,
        activo: true,
        tema_id: 'azul_institucional',
        color_primario: COLOR_PREDETERMINADO
      });
      if (error) {
        alert('Error al crear colegio: ' + error.message);
        return;
      }

      await sembrarEstructuraBaseColegio(idLimpio, Number(anioEscolarActivo || 2027));

      setNuevoColegioId('');
      setNuevoColegioNombre('');
      setNuevoColegioMaxUsuarios(30);
      if (onRecargarColegio) await onRecargarColegio();
      setColegioGestionId(idLimpio);
      await cargarTodo(idLimpio, organizacionActivaId);
      alert(`Colegio "${nombreLimpio}" creado con 1° Básico a 4° Medio en ${organizacionActivaObj.nombre}.`);
    } finally {
      setCreandoColegio(false);
    }
  };

  const eliminarColegio = async (col) => {
    if (!puedeGestionarOrganizaciones || !col?.id) return;
    if (col.id === 'default') {
      alert('No se puede eliminar el colegio base "default".');
      return;
    }
    const ok = confirm(
      `¿Eliminar definitivamente el colegio "${col.nombre}" (${col.id})? Esto borrará sus cursos, niveles y asignaciones asociadas.`
    );
    if (!ok) return;

    setEliminandoColegio(true);
    try {
      await supabase.from('docente_cursos').delete().eq('colegio_id', col.id);
      await supabase.from('cursos').delete().eq('colegio_id', col.id);
      await supabase.from('niveles').delete().eq('colegio_id', col.id);
      await supabase.from('roles_permisos').delete().eq('colegio_id', col.id);
      const { error } = await supabase.from('colegios').delete().eq('id', col.id);
      if (error) {
        alert('Error al eliminar colegio: ' + error.message);
        return;
      }
      const destino = perfilActual?.colegio_id || 'default';
      setColegioGestionId(destino);
      if (onRecargarColegio) await onRecargarColegio();
      await cargarTodo(destino, organizacionActivaId);
      alert(`Colegio "${col.nombre}" eliminado.`);
    } finally {
      setEliminandoColegio(false);
    }
  };

  const cambiarEstadoTicket = async (ticketId, nuevoEstado) => {
    if (!esMegaAdminGlobal) return;
    const { error } = await supabase
      .from('soporte_tickets')
      .update({ estado: nuevoEstado })
      .eq('id', ticketId);
    if (error) {
      alert('Error al actualizar ticket: ' + error.message);
      return;
    }
    setTicketsSoporte((prev) =>
      prev.map((t) => (t.id === ticketId ? { ...t, estado: nuevoEstado } : t))
    );
  };

  const colegioObjetivoObj =
    colegiosLista.find((c) => c.id === colegioGestionId) ||
    (colegioActual?.id === colegioGestionId ? colegioActual : null) || {
      id: colegioGestionId,
      nombre: perfilActual?.establecimiento || 'Establecimiento',
      max_usuarios: 30
    };

  const crearNuevaCuenta = async (e) => {
    e.preventDefault();
    const nombreLimpio = nombre.trim();
    const emailLimpio = email.trim();
    const claveLimpia = password.trim();

    if (!nombreLimpio || !emailLimpio || !claveLimpia) {
      alert('Completa nombre, correo y contraseña inicial.');
      return;
    }
    if (claveLimpia.length < 6) {
      alert('La contraseña debe tener al menos 6 caracteres.');
      return;
    }

    const limiteMax = Number(colegioObjetivoObj?.max_usuarios || 30);
    if (listaUsuarios.length >= limiteMax) {
      alert(
        `Se alcanzó el límite de ${limiteMax} cuentas para "${colegioObjetivoObj.nombre}".`
      );
      return;
    }

    setCreando(true);
    try {
      const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
      const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

      const tempClient = createClient(supabaseUrl, supabaseAnonKey, {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false
        }
      });

      const asignaturasTexto =
        asignaturasSeleccionadasForm.length > 0
          ? asignaturasSeleccionadasForm.join(', ')
          : 'General';

      const { data, error } = await tempClient.auth.signUp({
        email: emailLimpio,
        password: claveLimpia,
        options: {
          data: {
            nombre: nombreLimpio,
            asignatura: asignaturasTexto,
            establecimiento: colegioObjetivoObj.nombre,
            colegio_id: colegioGestionId,
            organizacion_id: organizacionActivaId || 'org-default',
            rol
          }
        }
      });

      if (error) {
        alert('Error al crear cuenta: ' + error.message);
        return;
      }

      if (data?.user?.id) {
        const { error: errPerfil } = await supabase.from('perfiles').upsert(
          {
            id: data.user.id,
            email: emailLimpio,
            nombre: nombreLimpio,
            asignatura: asignaturasTexto,
            establecimiento: colegioObjetivoObj.nombre,
            colegio_id: colegioGestionId,
            organizacion_id: organizacionActivaId || 'org-default',
            rol,
            activo: true,
            clave_referencia: claveLimpia
          },
          { onConflict: 'id' }
        );

        if (errPerfil) {
          console.error('Error sincronizando perfil:', errPerfil);
        }

        if (esRolDocente(rol) && cursosSeleccionadosForm.length > 0) {
          const filasCursos = cursosSeleccionadosForm.map((cursoId) => ({
            docente_id: data.user.id,
            curso_id: cursoId,
            colegio_id: colegioGestionId
          }));
          await supabase
            .from('docente_cursos')
            .upsert(filasCursos, { onConflict: 'docente_id,curso_id' });
        }
      }

      if (data?.user?.id) {
        try {
          const { data: resMail, error: errMail } = await supabase.functions.invoke('enviar-bienvenida', {
            body: {
              email: emailLimpio,
              nombre: nombreLimpio,
              password: claveLimpia,
              rol,
              colegioNombre: colegioObjetivoObj.nombre
            }
          });
          if (errMail || resMail?.error) {
            alert(
              'Cuenta creada, pero no se pudo enviar el correo de bienvenida: ' +
              (resMail?.error || errMail?.message || 'Revisa Resend y enviar-bienvenida')
            );
          }
        } catch {
          alert('Cuenta creada, pero falló el envío del correo de bienvenida.');
        }
      }
      alert(
        `Cuenta creada correctamente para ${nombreLimpio} en ${colegioObjetivoObj.nombre}.`
      );

      setNombre('');
      setEmail('');
      setPassword('');
      setCursosSeleccionadosForm([]);
      await cargarTodo(colegioGestionId, organizacionActivaId);
    } finally {
      setCreando(false);
    }
  };

  const cambiarRolUsuario = async (userId, nuevoRol) => {
    const rolLimpio = String(nuevoRol || 'docente').toLowerCase().trim();
    const { error } = await supabase
      .from('perfiles')
      .update({ rol: rolLimpio })
      .eq('id', userId);
    if (error) {
      alert('Error al cambiar rol: ' + error.message);
      return;
    }
    setListaUsuarios((prev) =>
      prev.map((u) => (u.id === userId ? { ...u, rol: rolLimpio } : u))
    );
  };

  const cambiarEstadoUsuario = async (userId, nuevoEstado) => {
    const { error } = await supabase
      .from('perfiles')
      .update({ activo: nuevoEstado })
      .eq('id', userId);
    if (error) {
      alert('Error al cambiar estado: ' + error.message);
      return;
    }
    setListaUsuarios((prev) =>
      prev.map((u) => (u.id === userId ? { ...u, activo: nuevoEstado } : u))
    );
  };

  const toggleAsignaturaUsuario = async (userId, asignaturaActualRaw, asigItem) => {
    const actuales = parsearAsignaturas(asignaturaActualRaw);
    const existe = actuales.includes(asigItem);
    const siguientes = existe
      ? actuales.filter((x) => x !== asigItem)
      : [...actuales, asigItem];
    const nuevoTexto = siguientes.length > 0 ? siguientes.join(', ') : 'General';

    const { error } = await supabase
      .from('perfiles')
      .update({ asignatura: nuevoTexto })
      .eq('id', userId);

    if (error) {
      alert('Error al actualizar asignaturas: ' + error.message);
      return;
    }

    setListaUsuarios((prev) =>
      prev.map((u) => (u.id === userId ? { ...u, asignatura: nuevoTexto } : u))
    );
  };

  const toggleCursoUsuario = async (userId, cursoId, rolUsuario = 'docente') => {
    if (!esRolDocente(rolUsuario)) {
      alert('Solo los perfiles con rol Docente pueden recibir cursos asignados.');
      return;
    }

    const existe = asignaciones.some(
      (a) => a.docente_id === userId && a.curso_id === cursoId
    );
    if (existe) {
      const { error } = await supabase
        .from('docente_cursos')
        .delete()
        .eq('docente_id', userId)
        .eq('curso_id', cursoId);
      if (error) {
        alert('Error al quitar curso: ' + error.message);
        return;
      }
      setAsignaciones((prev) =>
        prev.filter((a) => !(a.docente_id === userId && a.curso_id === cursoId))
      );
    } else {
      const { error } = await supabase.from('docente_cursos').insert({
        docente_id: userId,
        curso_id: cursoId,
        colegio_id: colegioGestionId
      });
      if (error) {
        alert('Error al asignar curso: ' + error.message);
        return;
      }
      setAsignaciones((prev) => [
        ...prev,
        { docente_id: userId, curso_id: cursoId, colegio_id: colegioGestionId }
      ]);
    }
  };

  const guardarClaveDirectaUsuario = async (userId) => {
    if (!nuevaClaveUsuario || nuevaClaveUsuario.trim().length < 6) {
      alert('La nueva contraseña debe tener al menos 6 caracteres.');
      return;
    }
    const claveTrim = nuevaClaveUsuario.trim();
    setGuardandoClaveUserId(userId);
    try {
      const { data, error } = await supabase.functions.invoke('admin-cambiar-clave', {
        body: { userId, nuevaPassword: claveTrim, newPassword: claveTrim }
      });
      if (error || data?.error) {
        alert(
          'No se pudo cambiar la clave directamente: ' +
          (data?.error || error?.message || 'Revisa la Edge Function admin-cambiar-clave')
        );
        return;
      }
      await supabase
        .from('perfiles')
        .update({ clave_referencia: claveTrim })
        .eq('id', userId);
      setListaUsuarios((prev) =>
        prev.map((u) => (u.id === userId ? { ...u, clave_referencia: claveTrim } : u))
      );
      setEditandoClaveUserId(null);
      setNuevaClaveUsuario('');
      setClavesVisibles((prev) => ({ ...prev, [userId]: true }));
      alert('Contraseña actualizada correctamente para el usuario.');
    } finally {
      setGuardandoClaveUserId(null);
    }
  };

  const enviarCorreoRestablecimiento = async (correoDestino, userId) => {
    if (!correoDestino) {
      alert('El usuario no tiene correo registrado.');
      return;
    }
    setEnviandoResetUserId(userId);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(correoDestino.trim(), {
        redirectTo: 'https://aulametrica.cl'
      });
      if (error) {
        alert('Error al enviar correo de restablecimiento: ' + error.message);
        return;
      }
      alert(`Correo de recuperación enviado a ${correoDestino} desde AulaMétrica.`);
    } finally {
      setEnviandoResetUserId(null);
    }
  };

  const eliminarUsuario = async (userId, nombreUser, userEmail) => {
    if (userId === perfilActual?.id) {
      alert('No puedes eliminar tu propia cuenta activa.');
      return;
    }
    const ok = confirm(
      `¿Eliminar definitivamente la cuenta de "${nombreUser}" (${userEmail || 'sin correo'})? Esto borrará su acceso y liberará su correo.`
    );
    if (!ok) return;

    setEliminandoUserId(userId);
    try {
      const { data, error } = await supabase.functions.invoke('admin-eliminar-usuario', {
        body: { userId, email: userEmail }
      });

      if (error || data?.error) {
        alert(
          'No se pudo eliminar el usuario de Auth: ' +
          (data?.error || error?.message || 'Revisa la Edge Function admin-eliminar-usuario')
        );
        return;
      }

      await supabase.from('docente_cursos').delete().eq('docente_id', userId);
      await supabase.from('perfiles').delete().eq('id', userId);
      setListaUsuarios((prev) => prev.filter((u) => u.id !== userId));
      setAsignaciones((prev) => prev.filter((a) => a.docente_id !== userId));
      alert(`Cuenta de "${nombreUser}" eliminada y correo liberado.`);
    } catch (err) {
      alert('Error al eliminar usuario: ' + (err?.message || 'Error inesperado'));
    } finally {
      setEliminandoUserId(null);
    }
  };

  const copiarTexto = (texto) => {
    if (!texto) return;
    navigator.clipboard?.writeText(texto);
    alert('Copiado al portapapeles.');
  };

  const nombreNivelPorId = (nivelId) =>
    niveles.find((n) => n.id === nivelId)?.nombre || '';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {puedeGestionarOrganizaciones && (
        <SeccionDesplegable
          titulo="Organizaciones y Colegios (SuperAdmin)"
          subtitulo="Crea o cambia de organización, renombra la activa, crea futuros años escolares y gestiona colegios."
          icono={Building2}
          badge={`${organizacionActivaObj.nombre} • ${colegioObjetivoObj.nombre}`}
          abierta={pestanasAbiertas.global}
          onToggle={() => togglePestana('global')}
        >
          {/* 1. Selector de Organización + Colegio activo */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '12px',
              marginBottom: '16px',
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: '10px',
              padding: '12px 14px'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
              <label style={{ fontSize: '12.5px', fontWeight: '700', color: '#334155' }}>
                Organización:
              </label>
              <select
                value={organizacionActivaId}
                onChange={(e) => setOrganizacionActivaId(e.target.value)}
                style={{
                  padding: '8px 12px',
                  borderRadius: '8px',
                  border: '1px solid #93c5fd',
                  fontWeight: '700',
                  color: '#1e3a8a',
                  background: '#eff6ff'
                }}
              >
                {organizacionesLista.map((org) => (
                  <option key={org.id} value={org.id}>
                    {org.nombre} ({org.id})
                  </option>
                ))}
              </select>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
              <label style={{ fontSize: '12.5px', fontWeight: '700', color: '#334155' }}>
                Colegio activo:
              </label>
              <select
                value={colegioGestionId}
                onChange={(e) => setColegioGestionId(e.target.value)}
                style={{
                  padding: '8px 12px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  fontWeight: '700',
                  color: '#0f172a',
                  background: '#ffffff'
                }}
              >
                {colegiosLista.length === 0 ? (
                  <option value={colegioGestionId}>
                    {colegioObjetivoObj.nombre} ({colegioGestionId})
                  </option>
                ) : (
                  colegiosLista.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nombre} ({c.id}) — Máx {c.max_usuarios || 30}
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>

          {/* Crear Año Escolar (futuros años, predeterminado) */}
          <form
            onSubmit={crearAnioEscolarDesdeAdmin}
            style={{
              display: 'flex',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '10px',
              background: '#f0fdf4',
              padding: '12px 14px',
              borderRadius: '10px',
              border: '1px solid #bbf7d0',
              marginBottom: '14px'
            }}
          >
            <CalendarPlus size={18} color="#15803d" />
            <span style={{ fontSize: '12.5px', fontWeight: '700', color: '#166534' }}>
              Año escolar activo: {anioEscolarActivo}
            </span>
            <input
              type="number"
              min="2027"
              max="2100"
              value={nuevoAnioEscolarAdmin}
              onChange={(e) => setNuevoAnioEscolarAdmin(e.target.value)}
              style={{
                width: '110px',
                padding: '8px 10px',
                borderRadius: '8px',
                border: '1px solid #86efac',
                background: '#ffffff',
                fontSize: '13px',
                fontWeight: '700'
              }}
            />
            <button
              type="submit"
              disabled={creandoAnioAdmin}
              style={{
                background: '#15803d',
                color: '#ffffff',
                border: 'none',
                borderRadius: '8px',
                padding: '8px 14px',
                fontWeight: '700',
                fontSize: '12.5px',
                cursor: 'pointer'
              }}
            >
              {creandoAnioAdmin ? 'Creando año...' : 'Crear Año Escolar'}
            </button>
          </form>

          {/* 2. Renombrar Organización activa */}
          <form
            onSubmit={renombrarOrganizacionActiva}
            style={{
              display: 'flex',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '10px',
              background: '#ffffff',
              padding: '12px 14px',
              borderRadius: '10px',
              border: '1px solid #e2e8f0',
              marginBottom: '14px'
            }}
          >
            <span style={{ fontSize: '12.5px', fontWeight: '700', color: '#334155' }}>
              Nombre organización ({organizacionActivaId}):
            </span>
            <input
              type="text"
              placeholder="Nuevo nombre de la organización"
              value={nombreOrgEdicion}
              onChange={(e) => setNombreOrgEdicion(e.target.value)}
              style={{
                flex: 1,
                minWidth: '210px',
                padding: '8px 11px',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                fontSize: '13px'
              }}
            />
            <button
              type="submit"
              disabled={guardandoNombreOrg}
              style={{
                background: '#0f172a',
                color: '#ffffff',
                border: 'none',
                borderRadius: '8px',
                padding: '8px 14px',
                fontWeight: '700',
                fontSize: '12.5px',
                cursor: 'pointer'
              }}
            >
              {guardandoNombreOrg ? 'Guardando...' : 'Renombrar Organización'}
            </button>
          </form>

          <form
            onSubmit={guardarCuposColegioActivo}
            style={{
              display: 'flex',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '10px',
              background: '#ffffff',
              padding: '12px 14px',
              borderRadius: '10px',
              border: '1px solid #e2e8f0',
              marginBottom: '14px'
            }}
          >
            <span style={{ fontSize: '12.5px', fontWeight: '700', color: '#334155' }}>
              Cupos disponibles ({colegioObjetivoObj.nombre}):
            </span>
            <input
              type="number"
              min="1"
              max="1000"
              value={cuposColegioEdicion}
              onChange={(e) => setCuposColegioEdicion(e.target.value)}
              style={{
                width: '110px',
                padding: '8px 11px',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                fontSize: '13px',
                fontWeight: '700'
              }}
            />
            <span style={{ fontSize: '12px', color: '#64748b' }}>
              (En uso: {listaUsuarios.length})
            </span>
            <button
              type="submit"
              disabled={guardandoCuposColegio}
              style={{
                background: '#1e3a8a',
                color: '#ffffff',
                border: 'none',
                borderRadius: '8px',
                padding: '8px 14px',
                fontWeight: '700',
                fontSize: '12.5px',
                cursor: 'pointer'
              }}
            >
              {guardandoCuposColegio ? 'Guardando...' : 'Guardar Cupos'}
            </button>
          </form>

          {/* 3. Crear nueva Organización */}
          {esMegaAdminGlobal && (
            <form
              onSubmit={crearNuevaOrganizacion}
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                gap: '10px',
                background: '#eff6ff',
                padding: '14px',
                borderRadius: '10px',
                border: '1px solid #bfdbfe',
                marginBottom: '14px'
              }}
            >
              <input
                type="text"
                placeholder="ID organización (ej: fundacion-sur)"
                value={nuevaOrgId}
                onChange={(e) => setNuevaOrgId(e.target.value)}
                style={{
                  padding: '9px 11px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  fontSize: '13px',
                  background: '#ffffff'
                }}
              />
              <input
                type="text"
                placeholder="Nombre organización (ej: Fundación Sur)"
                value={nuevaOrgNombre}
                onChange={(e) => setNuevaOrgNombre(e.target.value)}
                style={{
                  padding: '9px 11px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  fontSize: '13px',
                  background: '#ffffff'
                }}
              />
              <button
                type="submit"
                disabled={creandoOrg}
                style={{
                  background: '#1e3a8a',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '8px',
                  padding: '9px 14px',
                  fontWeight: '700',
                  fontSize: '13px',
                  cursor: 'pointer'
                }}
              >
                {creandoOrg ? 'Creando...' : '+ Crear Organización'}
              </button>
            </form>
          )}

          {/* 4. Crear Colegio dentro de la Organización activa */}
          <form
            onSubmit={crearNuevoColegio}
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
              gap: '10px',
              background: '#f8fafc',
              padding: '14px',
              borderRadius: '10px',
              border: '1px solid #e2e8f0',
              marginBottom: '16px'
            }}
          >
            <input
              type="text"
              placeholder="ID colegio (ej: liceo-norte)"
              value={nuevoColegioId}
              onChange={(e) => setNuevoColegioId(e.target.value)}
              style={{
                padding: '9px 11px',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                fontSize: '13px',
                background: '#ffffff'
              }}
            />
            <input
              type="text"
              placeholder="Nombre del colegio"
              value={nuevoColegioNombre}
              onChange={(e) => setNuevoColegioNombre(e.target.value)}
              style={{
                padding: '9px 11px',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                fontSize: '13px',
                background: '#ffffff'
              }}
            />
            <input
              type="number"
              min="1"
              max="500"
              placeholder="Máx. cuentas"
              value={nuevoColegioMaxUsuarios}
              onChange={(e) => setNuevoColegioMaxUsuarios(e.target.value)}
              style={{
                padding: '9px 11px',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                fontSize: '13px',
                background: '#ffffff'
              }}
            />
            <button
              type="submit"
              disabled={creandoColegio}
              style={{
                background: '#143a82',
                color: '#ffffff',
                border: 'none',
                borderRadius: '8px',
                padding: '9px 14px',
                fontWeight: '700',
                fontSize: '13px',
                cursor: 'pointer'
              }}
            >
              {creandoColegio
                ? 'Creando...'
                : `+ Agregar Colegio a ${organizacionActivaObj.nombre}`}
            </button>
          </form>

          {/* 5. Colegios de la Organización activa */}
          {colegiosLista.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '16px' }}>
              {colegiosLista.map((col) => (
                <div
                  key={col.id}
                  onClick={() => setColegioGestionId(col.id)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '8px',
                    padding: '6px 10px',
                    borderRadius: '8px',
                    border: col.id === colegioGestionId ? '1.5px solid #1e3a8a' : '1px solid #e2e8f0',
                    background: col.id === colegioGestionId ? '#eff6ff' : '#ffffff',
                    fontSize: '12.5px',
                    cursor: 'pointer'
                  }}
                >
                  <strong>{col.nombre}</strong>
                  <span style={{ color: '#64748b' }}>({col.id})</span>
                  {col.id !== 'default' && (
                    <button
                      type="button"
                      disabled={eliminandoColegio}
                      onClick={(e) => {
                        e.stopPropagation();
                        eliminarColegio(col);
                      }}
                      title="Eliminar colegio"
                      style={{
                        background: 'transparent',
                        border: 'none',
                        color: '#dc2626',
                        cursor: 'pointer',
                        padding: '2px',
                        display: 'flex',
                        alignItems: 'center'
                      }}
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {esMegaAdminGlobal && (
            <div>
              <h4 style={{ margin: '0 0 8px 0', fontSize: '14px', fontWeight: '700', color: '#1e293b' }}>
                Tickets de Soporte Recientes ({cargandoTickets ? 'cargando...' : ticketsSoporte.length})
              </h4>
              {ticketsSoporte.length === 0 ? (
                <div style={{ fontSize: '12.5px', color: '#64748b' }}>
                  No hay tickets registrados.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {ticketsSoporte.map((tk) => (
                    <div
                      key={tk.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '12px',
                        padding: '10px 12px',
                        borderRadius: '8px',
                        border: '1px solid #e2e8f0',
                        background: '#f8fafc',
                        fontSize: '12.5px'
                      }}
                    >
                      <div>
                        <strong>{tk.asunto || 'Consulta de soporte'}</strong> —{' '}
                        <span style={{ color: '#475569' }}>{tk.correo_contacto || tk.email}</span>
                        <div style={{ color: '#334155', marginTop: '3px' }}>{tk.mensaje}</div>
                      </div>
                      <select
                        value={tk.estado || 'pendiente'}
                        onChange={(e) => cambiarEstadoTicket(tk.id, e.target.value)}
                        style={{
                          padding: '5px 8px',
                          borderRadius: '6px',
                          border: '1px solid #cbd5e1',
                          fontSize: '12px',
                          fontWeight: '600'
                        }}
                      >
                        <option value="pendiente">Pendiente</option>
                        <option value="en_revision">En revisión</option>
                        <option value="resuelto">Resuelto</option>
                      </select>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </SeccionDesplegable>
      )}

      <SeccionDesplegable
        titulo={`Logos y Apariencia — ${colegioObjetivoObj.nombre}`}
        subtitulo="Configura los logos para hojas de respuestas y barra lateral, o configura el tema del colegio."
        icono={Palette}
        badge={colorActivoPreview}
        abierta={pestanasAbiertas.apariencia}
        onToggle={() => togglePestana('apariencia')}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '12px',
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: '10px',
              padding: '14px 16px'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <label
                style={{
                  background: '#ffffff',
                  color: '#0f172a',
                  border: '1px solid #cbd5e1',
                  borderRadius: '8px',
                  padding: '9px 14px',
                  fontSize: '12.5px',
                  fontWeight: '700',
                  cursor: guardandoLogoTipo === 'hojas' ? 'wait' : 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px'
                }}
              >
                <Upload size={15} />
                {guardandoLogoTipo === 'hojas'
                  ? 'Cargando...'
                  : 'Cargar logo para hojas de respuestas'}
                <input
                  type="file"
                  accept="image/*"
                  disabled={guardandoLogoTipo === 'hojas'}
                  onChange={(e) => manejarSubidaLogoTipo(e, 'hojas')}
                  style={{ display: 'none' }}
                />
              </label>

              <label
                style={{
                  background: '#eff6ff',
                  color: '#1e3a8a',
                  border: '1px solid #93c5fd',
                  borderRadius: '8px',
                  padding: '9px 14px',
                  fontSize: '12.5px',
                  fontWeight: '700',
                  cursor: guardandoLogoTipo === 'sidebar' ? 'wait' : 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px'
                }}
              >
                <ImageIcon size={15} />
                {guardandoLogoTipo === 'sidebar'
                  ? 'Cargando...'
                  : 'Cargar logo para barra lateral'}
                <input
                  type="file"
                  accept="image/*"
                  disabled={guardandoLogoTipo === 'sidebar'}
                  onChange={(e) => manejarSubidaLogoTipo(e, 'sidebar')}
                  style={{ display: 'none' }}
                />
              </label>
            </div>

            <button
              type="button"
              onClick={() => {
                setPasoSubModalTema(null);
                setModalTemaAbierto(true);
              }}
              className="btn-colegio"
              style={{
                padding: '9px 16px',
                fontWeight: '700',
                fontSize: '13px',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px'
              }}
            >
              <Palette size={15} />
              Configurar tema
            </button>
          </div>

          <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap', fontSize: '12px', color: '#475569' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span>Logo hojas:</span>
              <strong>{logoHojasUrl ? 'Cargado' : 'Sin logo'}</strong>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span>Logo barra lateral:</span>
              <strong>{logoSidebarUrl ? 'Cargado' : 'Sin logo'}</strong>
            </div>
          </div>
        </div>
      </SeccionDesplegable>

      {modalTemaAbierto && (
        <div
          onClick={() => {
            setModalTemaAbierto(false);
            setPasoSubModalTema(null);
          }}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.55)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1200,
            padding: '16px'
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: temaPastel.colorFondo,
              border: `2px solid ${colorActivoPreview}`,
              borderRadius: '16px',
              width: '100%',
              maxWidth: '680px',
              maxHeight: '90vh',
              overflowY: 'auto',
              padding: '22px',
              boxShadow: '0 20px 45px rgba(15, 23, 42, 0.25)',
              display: 'flex',
              flexDirection: 'column',
              gap: '16px',
              transition: 'background-color 0.18s ease, border-color 0.18s ease'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                {pasoSubModalTema && (
                  <button
                    type="button"
                    onClick={() => setPasoSubModalTema(null)}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      padding: '6px 10px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      background: temaPastel.colorBoton,
                      color: '#0f172a',
                      fontSize: '12px',
                      fontWeight: '700',
                      cursor: 'pointer'
                    }}
                  >
                    <ArrowLeft size={14} /> Atrás
                  </button>
                )}
                <div>
                  <h3 style={{ margin: 0, fontSize: '18px', fontWeight: '800', color: '#0f172a' }}>
                    {pasoSubModalTema === 'predeterminados'
                      ? 'Temas predeterminados'
                      : pasoSubModalTema === 'personalizados'
                        ? 'Temas personalizados'
                        : `Configurar tema — ${colegioObjetivoObj.nombre}`}
                  </h3>
                  <div style={{ fontSize: '12px', color: '#334155' }}>
                    {pasoSubModalTema === 'predeterminados'
                      ? 'Selecciona una paleta con tonos pastel suaves y barrita de color'
                      : pasoSubModalTema === 'personalizados'
                        ? 'Ponle nombre, ajusta los 4 colores pastel y guarda el tema'
                        : 'Elige entre temas predeterminados o temas personalizados'}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setModalTemaAbierto(false);
                  setPasoSubModalTema(null);
                }}
                style={{
                  background: temaPastel.colorBoton,
                  border: '1px solid #cbd5e1',
                  borderRadius: '8px',
                  padding: '6px 10px',
                  color: '#0f172a',
                  cursor: 'pointer'
                }}
              >
                <X size={17} />
              </button>
            </div>

            {!pasoSubModalTema && (
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                  gap: '14px',
                  background: temaPastel.colorRectangulos,
                  border: '1px solid #cbd5e1',
                  borderRadius: '12px',
                  padding: '18px'
                }}
              >
                <button
                  type="button"
                  onClick={() => setPasoSubModalTema('predeterminados')}
                  style={{
                    padding: '18px 16px',
                    borderRadius: '12px',
                    border: `1.5px solid ${colorActivoPreview}`,
                    background: temaPastel.colorBoton,
                    color: '#0f172a',
                    fontWeight: '800',
                    fontSize: '14px',
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'flex-start',
                    gap: '6px',
                    textAlign: 'left'
                  }}
                >
                  <span>Temas predeterminados</span>
                  <span style={{ fontSize: '12px', fontWeight: '500', color: '#334155' }}>
                    Paletas listas con tonos pastel suaves y barrita de tonos
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setTemaSeleccionadoId('personalizado');
                    setPasoSubModalTema('personalizados');
                  }}
                  style={{
                    padding: '18px 16px',
                    borderRadius: '12px',
                    border: '1px solid #94a3b8',
                    background: '#ffffff',
                    color: '#0f172a',
                    fontWeight: '800',
                    fontSize: '14px',
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'flex-start',
                    gap: '6px',
                    textAlign: 'left'
                  }}
                >
                  <span>Temas personalizados</span>
                  <span style={{ fontSize: '12px', fontWeight: '500', color: '#334155' }}>
                    Ponle nombre y configura los 4 colores pastel
                  </span>
                </button>
              </div>
            )}

            {pasoSubModalTema === 'predeterminados' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div
                  style={{
                    background: temaPastel.colorRectangulos,
                    border: '1px solid #cbd5e1',
                    borderRadius: '12px',
                    padding: '14px',
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(185px, 1fr))',
                    gap: '10px'
                  }}
                >
                  {PALETAS_COLEGIO.filter((p) => p.id !== 'personalizado').map((paleta) => {
                    const activa = temaSeleccionadoId === paleta.id;
                    const tonosPaleta =
                      Array.isArray(paleta.tonos) && paleta.tonos.length > 0
                        ? paleta.tonos
                        : [paleta.color];
                    const colorPrincipal = tonosPaleta[0] || COLOR_PREDETERMINADO;

                    return (
                      <button
                        key={paleta.id}
                        type="button"
                        onClick={() => seleccionarPaleta(paleta)}
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '8px',
                          padding: '10px 12px',
                          borderRadius: '10px',
                          border: activa ? `2px solid ${colorPrincipal}` : '1px solid #cbd5e1',
                          background: activa ? temaPastel.colorBoton : '#ffffff',
                          color: '#0f172a',
                          cursor: 'pointer',
                          textAlign: 'left'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                          <span style={{ fontSize: '12.5px', fontWeight: activa ? '800' : '700', color: '#0f172a' }}>
                            {paleta.nombre}
                          </span>
                          {activa && (
                            <span
                              style={{
                                fontSize: '10.5px',
                                fontWeight: '800',
                                color: colorPrincipal,
                                background: '#ffffff',
                                border: `1px solid ${colorPrincipal}`,
                                borderRadius: '999px',
                                padding: '1px 7px'
                              }}
                            >
                              Activo
                            </span>
                          )}
                        </div>

                        <div
                          style={{
                            display: 'flex',
                            width: '100%',
                            height: '10px',
                            borderRadius: '999px',
                            overflow: 'hidden',
                            border: '1px solid rgba(15, 23, 42, 0.14)'
                          }}
                        >
                          {tonosPaleta.map((tono, idxTono) => (
                            <span
                              key={`${paleta.id}-tono-${idxTono}`}
                              style={{ flex: 1, height: '100%', backgroundColor: tono }}
                            />
                          ))}
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <button
                    type="button"
                    disabled={guardandoApariencia}
                    onClick={guardarAparienciaColegio}
                    style={{
                      padding: '9px 16px',
                      borderRadius: '8px',
                      border: `1px solid ${colorActivoPreview}`,
                      background: temaPastel.colorBoton,
                      color: '#0f172a',
                      fontWeight: '800',
                      fontSize: '13px',
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px'
                    }}
                  >
                    <Save size={15} />
                    {guardandoApariencia ? 'Guardando...' : 'Guardar tema'}
                  </button>
                </div>
              </div>
            )}

            {pasoSubModalTema === 'personalizados' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div
                  style={{
                    background: temaPastel.colorRectangulos,
                    border: '1px solid #cbd5e1',
                    borderRadius: '12px',
                    padding: '14px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '14px'
                  }}
                >
                  <label style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '12.5px', fontWeight: '700', color: '#0f172a' }}>
                    Nombre del tema
                    <input
                      type="text"
                      value={nombreTemaPersonalizado}
                      onChange={(e) => setNombreTemaPersonalizado(e.target.value)}
                      placeholder="Ej: Primavera Institucional"
                      style={{
                        padding: '8px 10px',
                        borderRadius: '8px',
                        border: '1px solid #cbd5e1',
                        background: '#ffffff',
                        color: '#0f172a',
                        fontSize: '13px'
                      }}
                    />
                  </label>

                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
                      gap: '12px'
                    }}
                  >
                    <label style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '12.5px', fontWeight: '700', color: '#0f172a' }}>
                      Color de fondo
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <input
                          type="color"
                          value={temaPastel.colorFondo}
                          onChange={(e) => setTemaPastel((prev) => ({ ...prev, colorFondo: e.target.value }))}
                          style={{ width: '42px', height: '32px', border: 'none', background: 'transparent', cursor: 'pointer' }}
                        />
                        <input
                          type="text"
                          value={temaPastel.colorFondo}
                          onChange={(e) => setTemaPastel((prev) => ({ ...prev, colorFondo: e.target.value }))}
                          style={{ flex: 1, padding: '6px 8px', borderRadius: '7px', border: '1px solid #cbd5e1', background: '#ffffff', color: '#0f172a', fontFamily: 'monospace', fontSize: '12px' }}
                        />
                      </div>
                    </label>

                    <label style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '12.5px', fontWeight: '700', color: '#0f172a' }}>
                      Color de rectángulos
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <input
                          type="color"
                          value={temaPastel.colorRectangulos}
                          onChange={(e) => setTemaPastel((prev) => ({ ...prev, colorRectangulos: e.target.value }))}
                          style={{ width: '42px', height: '32px', border: 'none', background: 'transparent', cursor: 'pointer' }}
                        />
                        <input
                          type="text"
                          value={temaPastel.colorRectangulos}
                          onChange={(e) => setTemaPastel((prev) => ({ ...prev, colorRectangulos: e.target.value }))}
                          style={{ flex: 1, padding: '6px 8px', borderRadius: '7px', border: '1px solid #cbd5e1', background: '#ffffff', color: '#0f172a', fontFamily: 'monospace', fontSize: '12px' }}
                        />
                      </div>
                    </label>

                    <label style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '12.5px', fontWeight: '700', color: '#0f172a' }}>
                      Color de botón
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <input
                          type="color"
                          value={temaPastel.colorBoton}
                          onChange={(e) => setTemaPastel((prev) => ({ ...prev, colorBoton: e.target.value }))}
                          style={{ width: '42px', height: '32px', border: 'none', background: 'transparent', cursor: 'pointer' }}
                        />
                        <input
                          type="text"
                          value={temaPastel.colorBoton}
                          onChange={(e) => setTemaPastel((prev) => ({ ...prev, colorBoton: e.target.value }))}
                          style={{ flex: 1, padding: '6px 8px', borderRadius: '7px', border: '1px solid #cbd5e1', background: '#ffffff', color: '#0f172a', fontFamily: 'monospace', fontSize: '12px' }}
                        />
                      </div>
                    </label>

                    <label style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '12.5px', fontWeight: '700', color: '#0f172a' }}>
                      Color de sidebar
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <input
                          type="color"
                          value={temaPastel.colorSidebar}
                          onChange={(e) => setTemaPastel((prev) => ({ ...prev, colorSidebar: e.target.value }))}
                          style={{ width: '42px', height: '32px', border: 'none', background: 'transparent', cursor: 'pointer' }}
                        />
                        <input
                          type="text"
                          value={temaPastel.colorSidebar}
                          onChange={(e) => setTemaPastel((prev) => ({ ...prev, colorSidebar: e.target.value }))}
                          style={{ flex: 1, padding: '6px 8px', borderRadius: '7px', border: '1px solid #cbd5e1', background: '#ffffff', color: '#0f172a', fontFamily: 'monospace', fontSize: '12px' }}
                        />
                      </div>
                    </label>
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <button
                    type="button"
                    disabled={guardandoApariencia}
                    onClick={guardarAparienciaColegio}
                    style={{
                      padding: '9px 16px',
                      borderRadius: '8px',
                      border: `1px solid ${colorActivoPreview}`,
                      background: temaPastel.colorBoton,
                      color: '#0f172a',
                      fontWeight: '800',
                      fontSize: '13px',
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px'
                    }}
                  >
                    <Save size={15} />
                    {guardandoApariencia ? 'Guardando...' : 'Guardar tema'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      <SeccionDesplegable
        titulo={`Matriz de Permisos por Rol — ${colegioObjetivoObj.nombre}`}
        subtitulo="Configura qué acciones puede realizar cada perfil jerárquico dentro del establecimiento."
        icono={ShieldCheck}
        badge={`${ROLES_META.length} perfiles`}
        abierta={pestanasAbiertas.permisos}
        onToggle={() => togglePestana('permisos')}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'flex-end',
            gap: '8px',
            flexWrap: 'wrap',
            marginBottom: '14px'
          }}
        >
          <button
            type="button"
            onClick={restaurarPermisosDefault}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 12px',
              borderRadius: '8px',
              border: '1px solid #cbd5e1',
              background: '#ffffff',
              color: '#334155',
              fontWeight: '600',
              fontSize: '12.5px',
              cursor: 'pointer'
            }}
          >
            <RotateCcw size={14} />
            Restaurar defecto
          </button>

          <button
            type="button"
            onClick={guardarMatrizPermisos}
            disabled={guardandoPermisos}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 14px',
              borderRadius: '8px',
              border: 'none',
              background: '#143a82',
              color: '#ffffff',
              fontWeight: '700',
              fontSize: '12.5px',
              cursor: 'pointer'
            }}
          >
            <Save size={14} />
            {guardandoPermisos ? 'Guardando...' : 'Guardar Matriz de Permisos'}
          </button>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table
            style={{
              width: '100%',
              borderCollapse: 'collapse',
              fontSize: '13px',
              minWidth: '780px'
            }}
          >
            <thead>
              <tr style={{ background: '#f8fafc', borderBottom: '2px solid #e2e8f0' }}>
                <th style={{ textAlign: 'left', padding: '10px 12px', color: '#334155' }}>
                  Permiso / Acción
                </th>
                {ROLES_META.map((r) => (
                  <th
                    key={r.id}
                    style={{ textAlign: 'center', padding: '10px 10px', color: '#143a82', whiteSpace: 'nowrap' }}
                  >
                    {r.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {FILAS_PERMISOS.map((grupo) => (
                <React.Fragment key={grupo.categoria || grupo.key}>
                  {Array.isArray(grupo.items) ? (
                    <>
                      <tr style={{ background: '#eff6ff' }}>
                        <td
                          colSpan={ROLES_META.length + 1}
                          style={{
                            padding: '8px 12px',
                            fontWeight: '800',
                            fontSize: '12px',
                            color: '#1e3a8a',
                            textTransform: 'uppercase'
                          }}
                        >
                          {grupo.categoria}
                        </td>
                      </tr>
                      {grupo.items.map((item) => (
                        <tr key={item.key} style={{ borderBottom: '1px solid #f1f5f9' }}>
                          <td style={{ padding: '9px 12px', color: '#1e293b' }}>{item.label}</td>
                          {ROLES_META.map((r) => {
                            const bloqueado =
                              obtenerRangoRol(r.id) >= 5 && item.key === 'gestionar_usuarios';
                            const checked = Boolean(matrizPermisos[r.id]?.[item.key]);
                            return (
                              <td key={r.id} style={{ textAlign: 'center', padding: '9px 10px' }}>
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  disabled={bloqueado}
                                  onChange={() => togglePermiso(r.id, item.key)}
                                  style={{
                                    width: '16px',
                                    height: '16px',
                                    cursor: bloqueado ? 'not-allowed' : 'pointer'
                                  }}
                                />
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </>
                  ) : (
                    <tr key={grupo.key} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '9px 12px', color: '#1e293b' }}>{grupo.label}</td>
                      {ROLES_META.map((r) => {
                        const bloqueado =
                          obtenerRangoRol(r.id) >= 5 && grupo.key === 'gestionar_usuarios';
                        const checked = Boolean(matrizPermisos[r.id]?.[grupo.key]);
                        return (
                          <td key={r.id} style={{ textAlign: 'center', padding: '9px 10px' }}>
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={bloqueado}
                              onChange={() => togglePermiso(r.id, grupo.key)}
                              style={{
                                width: '16px',
                                height: '16px',
                                cursor: bloqueado ? 'not-allowed' : 'pointer'
                              }}
                            />
                          </td>
                        );
                      })}
                    </tr>
                  )}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </SeccionDesplegable>

      <SeccionDesplegable
        titulo="Crear Nueva Cuenta"
        subtitulo="Al crear la cuenta se enviará automáticamente un correo de bienvenida desde AulaMétrica con sus credenciales."
        icono={UserPlus}
        badge={`${listaUsuarios.length} / ${colegioObjetivoObj.max_usuarios || 30}`}
        abierta={pestanasAbiertas.crear}
        onToggle={() => togglePestana('crear')}
      >
        <form
          onSubmit={crearNuevaCuenta}
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
            gap: '12px',
            alignItems: 'start'
          }}
        >
          <input
            type="text"
            placeholder="Nombre completo"
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            required
            style={{
              padding: '10px 12px',
              borderRadius: '8px',
              border: '1px solid #cbd5e1',
              fontSize: '13.5px'
            }}
          />

          <input
            type="email"
            placeholder="Correo electrónico"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            style={{
              padding: '10px 12px',
              borderRadius: '8px',
              border: '1px solid #cbd5e1',
              fontSize: '13.5px'
            }}
          />

          <div style={{ position: 'relative' }}>
            <input
              type={clavesVisibles['form'] ? 'text' : 'password'}
              placeholder="Contraseña inicial (mín. 6)"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              style={{
                width: '100%',
                boxSizing: 'border-box',
                padding: '10px 38px 10px 12px',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                fontSize: '13.5px'
              }}
            />
            <button
              type="button"
              onClick={() =>
                setClavesVisibles((prev) => ({ ...prev, form: !prev.form }))
              }
              style={{
                position: 'absolute',
                right: '8px',
                top: '50%',
                transform: 'translateY(-50%)',
                background: 'transparent',
                border: 'none',
                color: '#64748b',
                cursor: 'pointer'
              }}
            >
              {clavesVisibles['form'] ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>

          <select
            value={rol}
            onChange={(e) => {
              const nuevoRol = e.target.value;
              setRol(nuevoRol);
              if (!esRolDocente(nuevoRol)) {
                setCursosSeleccionadosForm([]);
                setDesplegableCursosFormAbierto(false);
              }
            }}
            style={{
              padding: '10px 12px',
              borderRadius: '8px',
              border: '1px solid #cbd5e1',
              fontSize: '13.5px',
              background: '#ffffff'
            }}
          >
            {ROLES_META.map((r) => (
              <option key={r.id} value={r.id}>
                {r.label}
              </option>
            ))}
          </select>

          <div style={{ position: 'relative' }}>
            <button
              type="button"
              onClick={() => {
                setDesplegableAsigFormAbierto((v) => !v);
                setDesplegableCursosFormAbierto(false);
              }}
              style={{
                width: '100%',
                padding: '10px 12px',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                background: '#ffffff',
                fontSize: '13px',
                textAlign: 'left',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                cursor: 'pointer'
              }}
            >
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {asignaturasSeleccionadasForm.length > 0
                  ? asignaturasSeleccionadasForm.join(', ')
                  : 'Seleccionar asignaturas'}
              </span>
              <ChevronDown size={15} />
            </button>

            {desplegableAsigFormAbierto && (
              <div
                style={{
                  position: 'absolute',
                  top: '105%',
                  left: 0,
                  right: 0,
                  maxHeight: '220px',
                  overflowY: 'auto',
                  background: '#ffffff',
                  border: '1px solid #cbd5e1',
                  borderRadius: '8px',
                  padding: '8px',
                  zIndex: 40,
                  boxShadow: '0 8px 20px rgba(0,0,0,0.12)'
                }}
              >
                {TODAS_ASIGNATURAS_ESCRITAS.map((asig) => {
                  const marcada = asignaturasSeleccionadasForm.includes(asig);
                  return (
                    <label
                      key={asig}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        padding: '5px 6px',
                        fontSize: '12.5px',
                        cursor: 'pointer'
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={marcada}
                        onChange={() =>
                          setAsignaturasSeleccionadasForm((prev) =>
                            marcada ? prev.filter((x) => x !== asig) : [...prev, asig]
                          )
                        }
                      />
                      <span>{asig}</span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          <div style={{ position: 'relative' }}>
            <button
              type="button"
              disabled={!esRolDocente(rol)}
              onClick={() => {
                setDesplegableCursosFormAbierto((v) => !v);
                setDesplegableAsigFormAbierto(false);
              }}
              style={{
                width: '100%',
                padding: '10px 12px',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                background: esRolDocente(rol) ? '#ffffff' : '#f1f5f9',
                color: esRolDocente(rol) ? '#0f172a' : '#94a3b8',
                fontSize: '13px',
                textAlign: 'left',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                cursor: esRolDocente(rol) ? 'pointer' : 'not-allowed'
              }}
            >
              <span>
                {!esRolDocente(rol)
                  ? 'Cursos solo para rol Docente'
                  : cursosSeleccionadosForm.length > 0
                    ? `${cursosSeleccionadosForm.length} curso(s) asignado(s)`
                    : 'Asignar cursos (opcional)'}
              </span>
              <ChevronDown size={15} />
            </button>

            {desplegableCursosFormAbierto && esRolDocente(rol) && (
              <div
                style={{
                  position: 'absolute',
                  top: '105%',
                  left: 0,
                  right: 0,
                  maxHeight: '220px',
                  overflowY: 'auto',
                  background: '#ffffff',
                  border: '1px solid #cbd5e1',
                  borderRadius: '8px',
                  padding: '8px',
                  zIndex: 40,
                  boxShadow: '0 8px 20px rgba(0,0,0,0.12)'
                }}
              >
                {cursos.length === 0 ? (
                  <div style={{ fontSize: '12px', color: '#64748b', padding: '6px' }}>
                    Sin cursos creados aún.
                  </div>
                ) : (
                  cursos.map((cur) => {
                    const marcada = cursosSeleccionadosForm.includes(cur.id);
                    const nomNivel = nombreNivelPorId(cur.nivel_id);
                    return (
                      <label
                        key={cur.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '8px',
                          padding: '5px 6px',
                          fontSize: '12.5px',
                          cursor: 'pointer'
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={marcada}
                          onChange={() =>
                            setCursosSeleccionadosForm((prev) =>
                              marcada ? prev.filter((x) => x !== cur.id) : [...prev, cur.id]
                            )
                          }
                        />
                        <span>
                          {cur.nombre} {nomNivel ? `(${nomNivel})` : ''}
                        </span>
                      </label>
                    );
                  })
                )}
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={creando}
            style={{
              background: '#143a82',
              color: '#ffffff',
              border: 'none',
              borderRadius: '8px',
              padding: '10px 16px',
              fontWeight: '700',
              fontSize: '13.5px',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px'
            }}
          >
            <UserPlus size={16} />
            {creando ? 'Creando...' : 'Crear Cuenta'}
          </button>
        </form>
      </SeccionDesplegable>

      <SeccionDesplegable
        titulo="Cuentas Registradas"
        subtitulo="Administra roles, estado de cuenta, restablecimiento de clave, asignaturas y cursos."
        icono={Users}
        badge={`${listaUsuarios.length} cuentas`}
        abierta={pestanasAbiertas.cuentas}
        onToggle={() => togglePestana('cuentas')}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'flex-end',
            marginBottom: '14px'
          }}
        >
          <button
            type="button"
            onClick={() => cargarTodo(colegioGestionId, organizacionActivaId)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '7px 12px',
              borderRadius: '8px',
              border: '1px solid #cbd5e1',
              background: '#f8fafc',
              color: '#334155',
              fontWeight: '600',
              fontSize: '12.5px',
              cursor: 'pointer'
            }}
          >
            <RefreshCw size={14} className={cargandoLista ? 'animate-spin' : ''} />
            Actualizar
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {listaUsuarios.map((u) => {
            const asigsUsuario = parsearAsignaturas(u.asignatura);
            const cursosUsuario = asignaciones
              .filter((a) => a.docente_id === u.id)
              .map((a) => cursos.find((c) => c.id === a.curso_id))
              .filter(Boolean);

            const esDocenteCuenta = esRolDocente(u.rol);
            const claveMostrada = u.clave_referencia || '';
            const verClave = Boolean(clavesVisibles[u.id]);
            const estaEditandoClave = editandoClaveUserId === u.id;

            return (
              <div
                key={u.id}
                style={{
                  border: '1px solid #e2e8f0',
                  borderRadius: '12px',
                  padding: '14px 16px',
                  background: u.activo === false ? '#fef2f2' : '#ffffff',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px'
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: '10px'
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <strong style={{ fontSize: '14.5px', color: '#0f172a' }}>
                        {u.nombre || 'Sin nombre'}
                      </strong>
                      {u.activo === false ? (
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            fontSize: '11.5px',
                            fontWeight: '700',
                            color: '#dc2626',
                            background: '#fee2e2',
                            padding: '2px 8px',
                            borderRadius: '999px'
                          }}
                        >
                          <XCircle size={12} /> Suspendida
                        </span>
                      ) : (
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            fontSize: '11.5px',
                            fontWeight: '700',
                            color: '#15803d',
                            background: '#dcfce7',
                            padding: '2px 8px',
                            borderRadius: '999px'
                          }}
                        >
                          <CheckCircle2 size={12} /> Activa
                        </span>
                      )}
                    </div>

                    <div style={{ fontSize: '12.5px', color: '#475569', marginTop: '2px' }}>
                      {u.email}{' '}
                      {u.email && (
                        <button
                          type="button"
                          onClick={() => copiarTexto(u.email)}
                          title="Copiar correo"
                          style={{
                            background: 'transparent',
                            border: 'none',
                            color: '#64748b',
                            cursor: 'pointer',
                            verticalAlign: 'middle'
                          }}
                        >
                          <Copy size={12} />
                        </button>
                      )}
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <select
                      value={u.rol || 'docente'}
                      onChange={(e) => cambiarRolUsuario(u.id, e.target.value)}
                      style={{
                        padding: '6px 10px',
                        borderRadius: '8px',
                        border: '1px solid #cbd5e1',
                        fontSize: '12.5px',
                        fontWeight: '600',
                        background: '#f8fafc'
                      }}
                    >
                      {ROLES_META.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.label}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      onClick={() => cambiarEstadoUsuario(u.id, u.activo === false)}
                      style={{
                        padding: '6px 10px',
                        borderRadius: '8px',
                        border: '1px solid #cbd5e1',
                        background: '#ffffff',
                        color: u.activo === false ? '#15803d' : '#b45309',
                        fontWeight: '600',
                        fontSize: '12px',
                        cursor: 'pointer'
                      }}
                    >
                      {u.activo === false ? 'Activar' : 'Suspender'}
                    </button>

                    <button
                      type="button"
                      disabled={enviandoResetUserId === u.id}
                      onClick={() => enviarCorreoRestablecimiento(u.email, u.id)}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '5px',
                        padding: '6px 10px',
                        borderRadius: '8px',
                        border: '1px solid #93c5fd',
                        background: '#eff6ff',
                        color: '#1d4ed8',
                        fontWeight: '600',
                        fontSize: '12px',
                        cursor: 'pointer'
                      }}
                    >
                      <Mail size={13} />
                      {enviandoResetUserId === u.id ? 'Enviando...' : 'Enviar restablecer'}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setEditandoClaveUserId(estaEditandoClave ? null : u.id);
                        setNuevaClaveUsuario('');
                      }}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '5px',
                        padding: '6px 10px',
                        borderRadius: '8px',
                        border: '1px solid #cbd5e1',
                        background: '#ffffff',
                        color: '#334155',
                        fontWeight: '600',
                        fontSize: '12px',
                        cursor: 'pointer'
                      }}
                    >
                      <KeyRound size={13} />
                      {estaEditandoClave ? 'Cancelar' : 'Clave'}
                    </button>

                    {u.id !== perfilActual?.id && (
                      <button
                        type="button"
                        disabled={eliminandoUserId === u.id}
                        onClick={() => eliminarUsuario(u.id, u.nombre || u.email, u.email)}
                        title="Eliminar usuario"
                        style={{
                          padding: '6px 8px',
                          borderRadius: '8px',
                          border: '1px solid #fecaca',
                          background: '#fef2f2',
                          color: '#dc2626',
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center'
                        }}
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                </div>

                {claveMostrada && (
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      fontSize: '12px',
                      color: '#475569'
                    }}
                  >
                    <strong>Clave inicial:</strong>
                    <code
                      style={{
                        background: '#f8fafc',
                        border: '1px solid #e2e8f0',
                        borderRadius: '6px',
                        padding: '2px 7px',
                        color: '#0f172a'
                      }}
                    >
                      {verClave ? claveMostrada : '••••••••••••'}
                    </code>
                    <button
                      type="button"
                      onClick={() =>
                        setClavesVisibles((prev) => ({ ...prev, [u.id]: !prev[u.id] }))
                      }
                      style={{
                        background: 'transparent',
                        border: 'none',
                        color: '#475569',
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        padding: '2px'
                      }}
                      title={verClave ? 'Ocultar' : 'Mostrar'}
                    >
                      {verClave ? <EyeOff size={13} /> : <Eye size={13} />}
                    </button>
                    <button
                      type="button"
                      onClick={() => copiarTexto(claveMostrada)}
                      style={{
                        background: 'transparent',
                        border: 'none',
                        color: '#475569',
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        padding: '2px'
                      }}
                      title="Copiar clave"
                    >
                      <Copy size={13} />
                    </button>
                  </div>
                )}

                {estaEditandoClave && (
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      background: '#f8fafc',
                      padding: '10px 12px',
                      borderRadius: '8px',
                      border: '1px solid #e2e8f0'
                    }}
                  >
                    <input
                      type="text"
                      placeholder="Nueva contraseña (mín. 6 caracteres)"
                      value={nuevaClaveUsuario}
                      onChange={(e) => setNuevaClaveUsuario(e.target.value)}
                      style={{
                        padding: '7px 10px',
                        borderRadius: '6px',
                        border: '1px solid #cbd5e1',
                        fontSize: '12.5px',
                        flex: 1
                      }}
                    />
                    <button
                      type="button"
                      disabled={guardandoClaveUserId === u.id}
                      onClick={() => guardarClaveDirectaUsuario(u.id)}
                      style={{
                        padding: '7px 12px',
                        borderRadius: '6px',
                        border: 'none',
                        background: '#143a82',
                        color: '#ffffff',
                        fontWeight: '700',
                        fontSize: '12px',
                        cursor: 'pointer'
                      }}
                    >
                      {guardandoClaveUserId === u.id ? 'Guardando...' : 'Guardar clave'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditandoClaveUserId(null);
                        setNuevaClaveUsuario('');
                      }}
                      style={{
                        padding: '7px 8px',
                        borderRadius: '6px',
                        border: '1px solid #cbd5e1',
                        background: '#ffffff',
                        cursor: 'pointer'
                      }}
                    >
                      <X size={14} />
                    </button>
                  </div>
                )}

                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: '14px',
                    alignItems: 'center',
                    fontSize: '12.5px',
                    color: '#334155',
                    paddingTop: '4px',
                    borderTop: '1px dashed #e2e8f0'
                  }}
                >
                  <div style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                    <BookOpen size={14} color="#2563eb" />
                    <strong>Asignaturas:</strong>
                    <span>{asigsUsuario.length > 0 ? asigsUsuario.join(', ') : u.asignatura || 'Matemática'}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setDesplegableAsigUserId(
                          desplegableAsigUserId === u.id ? null : u.id
                        );
                        setDesplegableCursosUserId(null);
                      }}
                      style={{
                        padding: '3px 8px',
                        borderRadius: '6px',
                        border: '1px solid #cbd5e1',
                        background: '#f8fafc',
                        fontSize: '11.5px',
                        cursor: 'pointer'
                      }}
                    >
                      Editar
                    </button>

                    {desplegableAsigUserId === u.id && (
                      <div
                        style={{
                          position: 'absolute',
                          top: '115%',
                          left: 0,
                          width: '260px',
                          maxHeight: '220px',
                          overflowY: 'auto',
                          background: '#ffffff',
                          border: '1px solid #cbd5e1',
                          borderRadius: '8px',
                          padding: '8px',
                          zIndex: 40,
                          boxShadow: '0 8px 20px rgba(0,0,0,0.12)'
                        }}
                      >
                        {TODAS_ASIGNATURAS_ESCRITAS.map((asig) => (
                          <label
                            key={asig}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '8px',
                              padding: '4px 6px',
                              fontSize: '12px',
                              cursor: 'pointer'
                            }}
                          >
                            <input
                              type="checkbox"
                              checked={asigsUsuario.includes(asig)}
                              onChange={() =>
                                toggleAsignaturaUsuario(u.id, u.asignatura, asig)
                              }
                            />
                            <span>{asig}</span>
                          </label>
                        ))}
                      </div>
                    )}
                  </div>

                  <div style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                    <GraduationCap size={14} color="#0d9488" />
                    <strong>Cursos:</strong>
                    <span>
                      {cursosUsuario.length > 0
                        ? cursosUsuario
                          .map((c) => {
                            const n = nombreNivelPorId(c.nivel_id);
                            return n ? `${c.nombre} (${n})` : c.nombre;
                          })
                          .join(', ')
                        : esDocenteCuenta
                          ? 'Sin cursos asignados'
                          : 'No aplica (solo Docente)'}
                    </span>
                    {esDocenteCuenta && (
                      <button
                        type="button"
                        onClick={() => {
                          setDesplegableCursosUserId(
                            desplegableCursosUserId === u.id ? null : u.id
                          );
                          setDesplegableAsigUserId(null);
                        }}
                        style={{
                          padding: '3px 8px',
                          borderRadius: '6px',
                          border: '1px solid #cbd5e1',
                          background: '#f8fafc',
                          fontSize: '11.5px',
                          cursor: 'pointer'
                        }}
                      >
                        Asignar cursos
                      </button>
                    )}

                    {desplegableCursosUserId === u.id && esDocenteCuenta && (
                      <div
                        style={{
                          position: 'absolute',
                          top: '115%',
                          left: 0,
                          width: '270px',
                          maxHeight: '220px',
                          overflowY: 'auto',
                          background: '#ffffff',
                          border: '1px solid #cbd5e1',
                          borderRadius: '8px',
                          padding: '8px',
                          zIndex: 40,
                          boxShadow: '0 8px 20px rgba(0,0,0,0.12)'
                        }}
                      >
                        {cursos.length === 0 ? (
                          <div style={{ fontSize: '12px', color: '#64748b', padding: '6px' }}>
                            No hay cursos creados en este colegio.
                          </div>
                        ) : (
                          cursos.map((cur) => {
                            const asignado = asignaciones.some(
                              (a) => a.docente_id === u.id && a.curso_id === cur.id
                            );
                            const nomNivel = nombreNivelPorId(cur.nivel_id);
                            return (
                              <label
                                key={cur.id}
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: '8px',
                                  padding: '4px 6px',
                                  fontSize: '12px',
                                  cursor: 'pointer'
                                }}
                              >
                                <input
                                  type="checkbox"
                                  checked={asignado}
                                  onChange={() => toggleCursoUsuario(u.id, cur.id, u.rol)}
                                />
                                <span>
                                  {cur.nombre} {nomNivel ? `(${nomNivel})` : ''}
                                </span>
                              </label>
                            );
                          })
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </SeccionDesplegable>
    </div>
  );
}