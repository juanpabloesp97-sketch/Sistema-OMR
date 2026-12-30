import React, { useState, useEffect } from 'react';
import {
  Home, User, GraduationCap, FilePlus2, Building2,
  ChevronDown, ChevronRight, Menu, X, Users, LogOut, Calendar, HelpCircle, FolderPlus
} from 'lucide-react';

const ETIQUETAS_ROL = {
  megaadmin: 'MegaAdmin',
  superadmin: 'SuperAdmin',
  admin: 'Administrador',
  director: 'Director',
  utp: 'UTP',
  jefe_depto: 'Jefe de Depto.',
  docente: 'Docente'
};

function IsotipoAulaMetrica({ size = 42 }) {
  return (
    <img
      src="/logo-ticket.png"
      alt="AulaMétrica"
      style={{
        width: `${size}px`,
        height: `${size}px`,
        objectFit: 'contain',
        background: '#ffffff',
        flexShrink: 0
      }}
    />
  );
}

export default function Sidebar({
  vistaActiva,
  setVistaActiva,
  niveles = [],
  cursos = [],
  evaluaciones = [],
  nivelActivoId,
  setNivelActivoId,
  cursoActivoId,
  setCursoActivoId,
  onAbrirEvaluacion,
  onAbrirSoporte,
  profesor,
  colegioActual,
  colegiosOrganizacion = [],
  organizacionActual = null,
  onSeleccionarColegio,
  logoColorColegio,
  permisos = {},
  onCerrarSesion,
  aniosDisponibles = [2026],
  anioEscolarActivo = 2026,
  onCambiarAnioEscolar
}) {
  const [colapsado, setColapsado] = useState(false);
  const [menuCursosAbierto, setMenuCursosAbierto] = useState(false);
  const [colegiosAbiertos, setColegiosAbiertos] = useState({});
  const [nivelesAbiertos, setNivelesAbiertos] = useState({});
  const [cursosAbiertos, setCursosAbiertos] = useState({});
  const [errorLogoColegio, setErrorLogoColegio] = useState(false);

  const logoColegioSrc =
    logoColorColegio ||
    colegioActual?.logo_sidebar_url ||
    colegioActual?.logo_color_url ||
    colegioActual?.logo_url ||
    null;

  useEffect(() => {
    setErrorLogoColegio(false);
  }, [logoColegioSrc]);

  const rolNorm = String(profesor?.rol || 'docente').toLowerCase().trim();
  const esVistaMultiColegio =
    (rolNorm === 'superadmin' || rolNorm === 'megaadmin') &&
    Array.isArray(colegiosOrganizacion) &&
    colegiosOrganizacion.length > 0;

  const toggleColegio = (e, colId) => {
    e.stopPropagation();
    setColegiosAbiertos((prev) => ({
      ...prev,
      [colId]: !prev[colId]
    }));
  };

  const toggleNivel = (e, claveNivel) => {
    e.stopPropagation();
    setNivelesAbiertos((prev) => ({
      ...prev,
      [claveNivel]: !prev[claveNivel]
    }));
  };

  const toggleCurso = (e, claveCurso) => {
    e.stopPropagation();
    setCursosAbiertos((prev) => ({
      ...prev,
      [claveCurso]: !prev[claveCurso]
    }));
  };

  const estiloBotonMenu = (activo) => ({
    width: '100%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: colapsado ? 'center' : 'space-between',
    gap: '10px',
    padding: '10px 12px',
    borderRadius: '8px',
    border: 'none',
    background: activo ? 'var(--color-colegio-suave, #eff6ff)' : 'transparent',
    color: activo ? 'var(--color-colegio, #1d4ed8)' : '#334155',
    fontWeight: activo ? '700' : '500',
    fontSize: '14px',
    cursor: 'pointer',
    textAlign: 'left',
    transition: 'all 0.15s'
  });

  const puedeGestionarUsuarios =
    ['admin', 'superadmin', 'megaadmin'].includes(rolNorm) ||
    Boolean(permisos?.gestionar_usuarios) ||
    Boolean(permisos?.crear_perfiles_docentes) ||
    Boolean(permisos?.editar_perfiles_docentes) ||
    Boolean(permisos?.configurar_matriz_permisos);

  const puedeConfigurarCursos =
    ['admin', 'director', 'utp', 'superadmin', 'megaadmin'].includes(rolNorm) ||
    Boolean(permisos?.crear_niveles) ||
    Boolean(permisos?.crear_cursos) ||
    Boolean(permisos?.configurar_cursos) ||
    Boolean(permisos?.gestionar_estructura);

  const puedeCrearEvaluaciones =
    ['admin', 'superadmin', 'megaadmin'].includes(rolNorm) ||
    Boolean(permisos?.crear_evaluaciones);

  const etiquetaRolActual = ETIQUETAS_ROL[rolNorm] || 'Docente';

  const renderArbolNivelesYCursos = (colIdFiltro = null, prefijoClave = '') => {
    const nivelesBase = colIdFiltro
      ? niveles.filter((n) => !n.colegio_id || n.colegio_id === colIdFiltro)
      : niveles;

    const cursosBase = colIdFiltro
      ? cursos.filter((c) => !c.colegio_id || c.colegio_id === colIdFiltro)
      : cursos;

    if (nivelesBase.length === 0) {
      return (
        <span style={{ fontSize: '11.5px', color: '#94a3b8', padding: '4px 8px' }}>
          Sin niveles en {anioEscolarActivo}
        </span>
      );
    }

    return nivelesBase.map((nivel) => {
      const claveNivel = `${prefijoClave}niv-${nivel.id}`;
      const cursosDelNivel = cursosBase.filter(
        (c) =>
          c.nivel_id === nivel.id &&
          String(c.nombre || '').trim().toLowerCase() !== String(nivel.nombre || '').trim().toLowerCase()
      );
      const nivelAbierto = Boolean(nivelesAbiertos[claveNivel]);
      const esNivelSeleccionado =
        vistaActiva === 'panel-nivel' &&
        nivelActivoId === nivel.id &&
        (!colIdFiltro || colegioActual?.id === colIdFiltro);

      return (
        <div key={claveNivel} style={{ marginTop: '2px' }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              borderRadius: '6px',
              background: esNivelSeleccionado ? 'var(--color-colegio-suave, #eff6ff)' : 'transparent'
            }}
          >
            <button
              onClick={async () => {
                if (colIdFiltro && colegioActual?.id !== colIdFiltro && typeof onSeleccionarColegio === 'function') {
                  await onSeleccionarColegio(colIdFiltro);
                }
                setNivelActivoId(nivel.id);
                setCursoActivoId('');
                setNivelesAbiertos((prev) => ({ ...prev, [claveNivel]: true }));
                setVistaActiva('panel-nivel');
              }}
              style={{
                flex: 1,
                padding: '6px 8px',
                border: 'none',
                background: 'transparent',
                color: esNivelSeleccionado ? 'var(--color-colegio, #1d4ed8)' : '#334155',
                fontSize: '12px',
                fontWeight: '700',
                cursor: 'pointer',
                textAlign: 'left',
                textTransform: 'uppercase'
              }}
            >
              {nivel.nombre}
            </button>
            <button
              onClick={(e) => toggleNivel(e, claveNivel)}
              style={{
                padding: '6px 8px',
                border: 'none',
                background: 'transparent',
                color: '#64748b',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center'
              }}
            >
              {nivelAbierto ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            </button>
          </div>

          {nivelAbierto && (
            <div style={{ paddingLeft: '10px', display: 'flex', flexDirection: 'column', gap: '2px', marginTop: '2px' }}>
              {cursosDelNivel.length === 0 ? (
                puedeConfigurarCursos ? (
                  <button
                    onClick={async () => {
                      if (colIdFiltro && colegioActual?.id !== colIdFiltro && typeof onSeleccionarColegio === 'function') {
                        await onSeleccionarColegio(colIdFiltro);
                      }
                      setNivelActivoId(nivel.id);
                      setCursoActivoId('');
                      setVistaActiva('visor-curso');
                    }}
                    style={{
                      padding: '5px 8px',
                      border: '1px dashed #cbd5e1',
                      borderRadius: '6px',
                      background: '#f8fafc',
                      color: 'var(--color-colegio, #1d4ed8)',
                      fontSize: '11.5px',
                      fontWeight: '700',
                      cursor: 'pointer',
                      textAlign: 'left',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '5px'
                    }}
                  >
                    <FolderPlus size={13} />
                    <span>Crear curso</span>
                  </button>
                ) : (
                  <span style={{ fontSize: '11.5px', color: '#94a3b8', padding: '4px 8px' }}>
                    Sin cursos en {anioEscolarActivo}
                  </span>
                )
              ) : (
                <>
                  {cursosDelNivel.map((curso) => {
                    const claveCurso = `${prefijoClave}cur-${curso.id}`;
                    const evalsDelCurso = evaluaciones.filter(
                      (ev) =>
                        (!colIdFiltro || !ev.colegio_id || ev.colegio_id === colIdFiltro) &&
                        (ev.curso_id === curso.id || (!ev.curso_id && ev.nivel_id === nivel.id))
                    );
                    const cursoAbierto = Boolean(cursosAbiertos[claveCurso]);
                    const esCursoSeleccionado =
                      vistaActiva === 'panel-curso' &&
                      cursoActivoId === curso.id &&
                      (!colIdFiltro || colegioActual?.id === colIdFiltro);

                    return (
                      <div key={claveCurso}>
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            borderRadius: '6px',
                            background: esCursoSeleccionado ? 'var(--color-colegio-suave, #eff6ff)' : 'transparent'
                          }}
                        >
                          <button
                            onClick={async () => {
                              if (colIdFiltro && colegioActual?.id !== colIdFiltro && typeof onSeleccionarColegio === 'function') {
                                await onSeleccionarColegio(colIdFiltro);
                              }
                              setNivelActivoId(nivel.id);
                              setCursoActivoId(curso.id);
                              setVistaActiva('panel-curso');
                            }}
                            style={{
                              flex: 1,
                              padding: '6px 8px',
                              border: 'none',
                              background: 'transparent',
                              color: esCursoSeleccionado ? 'var(--color-colegio, #1d4ed8)' : '#334155',
                              fontSize: '12.5px',
                              fontWeight: esCursoSeleccionado ? '700' : '500',
                              cursor: 'pointer',
                              textAlign: 'left'
                            }}
                          >
                            {curso.nombre}
                          </button>
                          {evalsDelCurso.length > 0 && (
                            <button
                              onClick={(e) => toggleCurso(e, claveCurso)}
                              style={{
                                padding: '5px 8px',
                                border: 'none',
                                background: 'transparent',
                                color: '#64748b',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center'
                              }}
                            >
                              {cursoAbierto ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                            </button>
                          )}
                        </div>

                        {cursoAbierto && evalsDelCurso.length > 0 && (
                          <div style={{ paddingLeft: '12px', display: 'flex', flexDirection: 'column', gap: '2px', marginTop: '2px', borderLeft: '1px solid #e2e8f0', marginLeft: '8px' }}>
                            {evalsDelCurso.map((ev) => (
                              <button
                                key={`${claveCurso}-${ev.id}`}
                                onClick={async () => {
                                  if (colIdFiltro && colegioActual?.id !== colIdFiltro && typeof onSeleccionarColegio === 'function') {
                                    await onSeleccionarColegio(colIdFiltro);
                                  }
                                  onAbrirEvaluacion(ev, curso.id);
                                }}
                                style={{
                                  padding: '5px 8px',
                                  border: 'none',
                                  borderRadius: '5px',
                                  background: 'transparent',
                                  color: '#475569',
                                  fontSize: '12px',
                                  cursor: 'pointer',
                                  textAlign: 'left',
                                  whiteSpace: 'nowrap',
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis'
                                }}
                                title={ev.titulo}
                              >
                                - {ev.titulo}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {puedeConfigurarCursos && (
                    <button
                      onClick={async () => {
                        if (colIdFiltro && colegioActual?.id !== colIdFiltro && typeof onSeleccionarColegio === 'function') {
                          await onSeleccionarColegio(colIdFiltro);
                        }
                        setNivelActivoId(nivel.id);
                        setCursoActivoId('');
                        setVistaActiva('visor-curso');
                      }}
                      style={{
                        padding: '4px 8px',
                        marginTop: '2px',
                        border: 'none',
                        borderRadius: '5px',
                        background: 'transparent',
                        color: '#64748b',
                        fontSize: '11.5px',
                        fontWeight: '600',
                        cursor: 'pointer',
                        textAlign: 'left',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '4px'
                      }}
                    >
                      <FolderPlus size={12} />
                      <span>Crear curso</span>
                    </button>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      );
    });
  };

  return (
    <aside
      style={{
        width: colapsado ? '68px' : '274px',
        height: '100vh',
        position: 'sticky',
        top: 0,
        alignSelf: 'flex-start',
        background: 'var(--color-sidebar-pastel, #ffffff)',
        borderRight: '1px solid #e2e8f0',
        display: 'flex',
        flexDirection: 'column',
        transition: 'width 0.2s ease, background-color 0.18s ease',
        flexShrink: 0,
        userSelect: 'none',
        zIndex: 30
      }}
    >
      {/* Cabecera */}
      <div
        style={{
          padding: '14px 12px',
          borderBottom: '1px solid #e2e8f0',
          background: '#ffffff',
          display: 'flex',
          alignItems: 'center',
          justifyContent: colapsado ? 'center' : 'space-between',
          gap: '8px',
          flexShrink: 0
        }}
      >
        {!colapsado && (
          <div
            onClick={() => setVistaActiva('inicio')}
            style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', overflow: 'hidden' }}
          >
            <IsotipoAulaMetrica size={42} />
            <div style={{ overflow: 'hidden' }}>
              <div style={{ fontWeight: '900', fontSize: '19px', color: 'var(--color-colegio)', lineHeight: 1.1, letterSpacing: '-0.02em' }}>
                AulaMétrica
              </div>
              <div
                title={colegioActual?.nombre || profesor?.establecimiento || 'Gestión Escolar'}
                style={{ fontSize: '11.5px', fontWeight: '600', color: 'var(--color-colegio)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', marginTop: '3px' }}
              >
                {colegioActual?.nombre || profesor?.establecimiento || 'Gestión Escolar'}
              </div>
            </div>
          </div>
        )}
        <button
          onClick={() => setColapsado(!colapsado)}
          title={colapsado ? 'Expandir menú' : 'Colapsar menú'}
          style={{
            background: '#f1f5f9',
            border: 'none',
            borderRadius: '6px',
            padding: '6px',
            cursor: 'pointer',
            color: '#475569',
            display: 'flex',
            alignItems: 'center',
            flexShrink: 0
          }}
        >
          {colapsado ? <Menu size={18} /> : <X size={18} />}
        </button>
      </div>

      {/* Logo a color del colegio en Sidebar */}
      {!colapsado && logoColegioSrc && !errorLogoColegio && (
        <div
          style={{
            padding: '8px 14px',
            background: '#ffffff',
            borderBottom: '1px solid #e2e8f0',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0
          }}
        >
          <img
            src={logoColegioSrc}
            alt={colegioActual?.nombre || profesor?.establecimiento || 'Logo colegio'}
            onError={() => setErrorLogoColegio(true)}
            style={{
              maxHeight: '36px',
              maxWidth: '180px',
              objectFit: 'contain'
            }}
          />
        </div>
      )}

      {/* Selector Global de Año Escolar */}
      {!colapsado && (
        <div
          style={{
            padding: '10px 14px',
            background: '#f8fafc',
            borderBottom: '1px solid #e2e8f0',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
            flexShrink: 0
          }}
        >
          <span style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: '800', color: 'var(--color-colegio)' }}>
            <Calendar size={15} />
            Año Escolar:
          </span>

          <select
            value={anioEscolarActivo}
            onChange={(e) => onCambiarAnioEscolar && onCambiarAnioEscolar(Number(e.target.value))}
            style={{
              padding: '4px 8px',
              borderRadius: '7px',
              border: '1px solid #cbd5e1',
              background: '#ffffff',
              color: '#0f172a',
              fontWeight: '800',
              fontSize: '13px',
              cursor: 'pointer'
            }}
          >
            {aniosDisponibles.map((anio) => (
              <option key={anio} value={anio}>
                {anio}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Navegación */}
      <nav style={{ padding: '12px 10px', flex: 1, display: 'flex', flexDirection: 'column', gap: '4px', overflowY: 'auto' }}>
        <button
          onClick={() => setVistaActiva('inicio')}
          style={estiloBotonMenu(vistaActiva === 'inicio')}
          title="Panel Principal"
        >
          <span style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Home size={18} />
            {!colapsado && <span>Inicio</span>}
          </span>
        </button>

        <button
          onClick={() => setVistaActiva('perfil')}
          style={estiloBotonMenu(vistaActiva === 'perfil')}
          title="Mi Perfil"
        >
          <span style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <User size={18} />
            {!colapsado && <span>Mi Perfil</span>}
          </span>
        </button>

        {puedeGestionarUsuarios && (
          <button
            onClick={() => setVistaActiva('usuarios')}
            style={estiloBotonMenu(vistaActiva === 'usuarios')}
            title="Organizaciones, Cuentas y Roles"
          >
            <span style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <Users size={18} />
              {!colapsado && (
                <span>{esVistaMultiColegio ? 'Organizaciones y Cuentas' : 'Cuentas y Roles'}</span>
              )}
            </span>
          </button>
        )}

        {/* Árbol: SuperAdmin (Colegios -> Niveles -> Cursos) o Establecimiento (Niveles -> Cursos) */}
        <div style={{ marginTop: '4px' }}>
          <button
            onClick={() => {
              if (colapsado) {
                setColapsado(false);
                setMenuCursosAbierto(true);
              } else {
                setMenuCursosAbierto(!menuCursosAbierto);
              }
            }}
            style={estiloBotonMenu(
              vistaActiva === 'visor-curso' ||
              vistaActiva === 'panel-nivel' ||
              vistaActiva === 'panel-curso' ||
              vistaActiva === 'detalle-evaluacion'
            )}
            title={
              esVistaMultiColegio
                ? `${organizacionActual?.nombre || 'Organización'} (${anioEscolarActivo})`
                : `Mis Cursos (${anioEscolarActivo})`
            }
          >
            <span style={{ display: 'flex', alignItems: 'center', gap: '10px', overflow: 'hidden' }}>
              {esVistaMultiColegio ? <Building2 size={18} /> : <GraduationCap size={18} />}
              {!colapsado && (
                <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {esVistaMultiColegio
                    ? `${organizacionActual?.nombre || 'Colegios'} (${anioEscolarActivo})`
                    : `Mis Cursos (${anioEscolarActivo})`}
                </span>
              )}
            </span>
            {!colapsado && (menuCursosAbierto ? <ChevronDown size={16} /> : <ChevronRight size={16} />)}
          </button>

          {!colapsado && menuCursosAbierto && (
            <div style={{ paddingLeft: '8px', marginTop: '4px', display: 'flex', flexDirection: 'column', gap: '3px' }}>
              {puedeConfigurarCursos && (
                <button
                  onClick={() => {
                    setCursoActivoId('');
                    setVistaActiva('visor-curso');
                  }}
                  style={{
                    ...estiloBotonMenu(vistaActiva === 'visor-curso' && !cursoActivoId),
                    fontSize: '12.5px',
                    padding: '7px 10px',
                    color: '#475569'
                  }}
                >
                  <span>Configurar Cursos y Año</span>
                </button>
              )}

              {esVistaMultiColegio ? (
                colegiosOrganizacion.map((col) => {
                  const colAbierto = Boolean(colegiosAbiertos[col.id]);
                  const esColActivo = colegioActual?.id === col.id;

                  return (
                    <div key={col.id} style={{ marginTop: '2px' }}>
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          borderRadius: '6px',
                          background: esColActivo ? '#ffffff' : 'transparent',
                          border: esColActivo ? '1px solid #cbd5e1' : '1px solid transparent'
                        }}
                      >
                        <button
                          onClick={async () => {
                            if (typeof onSeleccionarColegio === 'function') {
                              await onSeleccionarColegio(col.id);
                            }
                            setColegiosAbiertos((prev) => ({ ...prev, [col.id]: true }));
                          }}
                          style={{
                            flex: 1,
                            padding: '6px 8px',
                            border: 'none',
                            background: 'transparent',
                            color: esColActivo ? 'var(--color-colegio, #1e3a8a)' : '#0f172a',
                            fontSize: '12.5px',
                            fontWeight: esColActivo ? '800' : '700',
                            cursor: 'pointer',
                            textAlign: 'left',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis'
                          }}
                          title={col.nombre}
                        >
                          {col.nombre}
                        </button>
                        <button
                          onClick={(e) => toggleColegio(e, col.id)}
                          style={{
                            padding: '6px 8px',
                            border: 'none',
                            background: 'transparent',
                            color: '#64748b',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center'
                          }}
                        >
                          {colAbierto ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                        </button>
                      </div>

                      {colAbierto && (
                        <div style={{ paddingLeft: '8px', marginTop: '2px', borderLeft: '1px solid #cbd5e1', marginLeft: '6px' }}>
                          {renderArbolNivelesYCursos(col.id, `${col.id}-`)}
                        </div>
                      )}
                    </div>
                  );
                })
              ) : (
                renderArbolNivelesYCursos(null, '')
              )}
            </div>
          )}
        </div>

        {/* Crear Evaluación */}
        {puedeCrearEvaluaciones && (
          <button
            onClick={() => setVistaActiva('crear-evaluacion')}
            style={{
              ...estiloBotonMenu(vistaActiva === 'crear-evaluacion'),
              marginTop: '6px',
              background: vistaActiva === 'crear-evaluacion' ? 'var(--color-colegio, #2563eb)' : '#ffffff',
              color: vistaActiva === 'crear-evaluacion' ? '#ffffff' : '#0f172a',
              border: '1px solid #cbd5e1',
              fontWeight: '700'
            }}
            title="Crear Nueva Evaluación"
          >
            <span style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <FilePlus2 size={18} />
              {!colapsado && <span>Crear Evaluación</span>}
            </span>
          </button>
        )}
      </nav>

      {/* Pie de barra lateral fijo */}
      <div
        style={{
          padding: colapsado ? '10px 8px' : '12px 14px',
          borderTop: '1px solid #e2e8f0',
          background: '#f8fafc',
          display: 'flex',
          flexDirection: 'column',
          gap: '8px',
          flexShrink: 0
        }}
      >
        {!colapsado && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '2px' }}>
            <div
              style={{
                width: '34px',
                height: '34px',
                borderRadius: '999px',
                background: 'var(--color-colegio-suave, #dbeafe)',
                color: 'var(--color-colegio, #1d4ed8)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontWeight: '800',
                fontSize: '14px',
                flexShrink: 0
              }}
            >
              {(profesor?.nombre || 'P').charAt(0).toUpperCase()}
            </div>
            <div style={{ overflow: 'hidden' }}>
              <div style={{ fontSize: '13px', fontWeight: '700', color: '#0f172a', whiteSpace: 'nowrap', textOverflow: 'ellipsis', overflow: 'hidden' }}>
                {profesor?.nombre || 'Docente'}
              </div>
              <div style={{ fontSize: '11px', color: '#64748b' }}>
                {etiquetaRolActual} • {profesor?.asignatura || 'Matemática'}
              </div>
            </div>
          </div>
        )}

        <button
          onClick={() => onAbrirSoporte && onAbrirSoporte()}
          title="Ayuda / Soporte"
          style={{
            width: '100%',
            background: 'var(--color-colegio, #1e3a8a)',
            border: 'none',
            borderRadius: '8px',
            padding: colapsado ? '8px' : '8px 10px',
            fontSize: '12.5px',
            fontWeight: '700',
            color: '#ffffff',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '6px'
          }}
        >
          <HelpCircle size={15} />
          {!colapsado && <span>Ayuda / Soporte</span>}
        </button>

        <button
          onClick={onCerrarSesion}
          title="Cerrar Sesión"
          style={{
            width: '100%',
            background: '#ffffff',
            border: '1px solid #cbd5e1',
            borderRadius: '7px',
            padding: colapsado ? '8px' : '7px 10px',
            fontSize: '12.5px',
            fontWeight: '600',
            color: '#475569',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '6px'
          }}
        >
          <LogOut size={14} />
          {!colapsado && <span>Cerrar Sesión</span>}
        </button>
      </div>
    </aside>
  );
}