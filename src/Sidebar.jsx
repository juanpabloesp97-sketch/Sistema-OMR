import React, { useState, useEffect } from 'react';
import {
  Home, User, GraduationCap, FilePlus2,
  ChevronDown, ChevronRight, Menu, X, Users, LogOut, Calendar, HelpCircle
} from 'lucide-react';

const ETIQUETAS_ROL = {
  docente: 'Docente',
  jefe_depto: 'Jefe de Depto.',
  utp: 'UTP',
  director: 'Director',
  admin: 'Administrador',
  superadmin: 'Superadmin',
  megaadmin: 'Megaadmin'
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
  niveles,
  cursos,
  evaluaciones,
  nivelActivoId,
  setNivelActivoId,
  cursoActivoId,
  setCursoActivoId,
  onAbrirEvaluacion,
  onAbrirSoporte,
  profesor,
  colegioActual,
  logoColorColegio,
  permisos = {},
  onCerrarSesion,
  aniosDisponibles = [2026],
  anioEscolarActivo = 2026,
  onCambiarAnioEscolar
}) {
  const [colapsado, setColapsado] = useState(false);
  const [menuCursosAbierto, setMenuCursosAbierto] = useState(false);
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

  const toggleNivel = (e, nivelId) => {
    e.stopPropagation();
    setNivelesAbiertos((prev) => ({
      ...prev,
      [nivelId]: !prev[nivelId]
    }));
  };

  const toggleCurso = (e, cursoId) => {
    e.stopPropagation();
    setCursosAbiertos((prev) => ({
      ...prev,
      [cursoId]: !prev[cursoId]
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

  const rolClave = String(profesor?.rol || 'docente').toLowerCase().trim();
  const puedeGestionarUsuarios =
    Boolean(permisos?.gestionar_usuarios) ||
    Boolean(permisos?.crear_perfiles_docentes) ||
    Boolean(permisos?.editar_perfiles_docentes) ||
    Boolean(permisos?.configurar_matriz_permisos);
  const puedeConfigurarCursos =
    Boolean(permisos?.gestionar_estructura) ||
    Boolean(permisos?.crear_niveles) ||
    Boolean(permisos?.crear_cursos) ||
    Boolean(permisos?.configurar_cursos);
  const puedeCrearEvaluaciones = permisos?.crear_evaluaciones !== false;
  const etiquetaRolActual = ETIQUETAS_ROL[rolClave] || 'Docente';

  return (
    <aside
      style={{
        width: colapsado ? '68px' : '270px',
        height: '100vh',
        position: 'sticky',
        top: 0,
        alignSelf: 'flex-start',
        background: 'var(--color-sidebar-pastel, #ffffff)',
        borderRight: '1px solid #e2e8f0',
        display: 'flex',
        flexDirection: 'column',
        transition: 'width 0.2s ease',
        flexShrink: 0,
        userSelect: 'none',
        zIndex: 30
      }}
    >
      <div
        style={{
          padding: '14px 12px',
          borderBottom: '1px solid #e2e8f0',
          display: 'flex',
          alignItems: 'center',
          justifyContent: colapsado ? 'center' : 'space-between',
          gap: '8px',
          flexShrink: 0,
          background: '#ffffff'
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
                style={{ fontSize: '11.5px', fontWeight: '600', color: 'var(--color-colegio, #2563eb)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', marginTop: '3px' }}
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
          <span style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: '800', color: '#1e3a8a' }}>
            <Calendar size={15} color="#2563eb" />
            Año Escolar:
          </span>

          <select
            value={anioEscolarActivo}
            onChange={(e) => onCambiarAnioEscolar && onCambiarAnioEscolar(Number(e.target.value))}
            style={{
              padding: '4px 8px',
              borderRadius: '7px',
              border: '1px solid #93c5fd',
              background: '#ffffff',
              color: '#1e3a8a',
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
          title="Mi Perfil Docente"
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
            title="Administrar Cuentas y Roles"
          >
            <span style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <Users size={18} />
              {!colapsado && <span>Cuentas y Roles</span>}
            </span>
          </button>
        )}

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
            title={`Mis Cursos (${anioEscolarActivo})`}
          >
            <span style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <GraduationCap size={18} />
              {!colapsado && <span>Mis Cursos ({anioEscolarActivo})</span>}
            </span>
            {!colapsado && (menuCursosAbierto ? <ChevronDown size={16} /> : <ChevronRight size={16} />)}
          </button>

          {!colapsado && menuCursosAbierto && (
            <div style={{ paddingLeft: '10px', marginTop: '4px', display: 'flex', flexDirection: 'column', gap: '2px' }}>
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

              {niveles.map((nivel) => {
                const cursosDelNivel = cursos.filter((c) => c.nivel_id === nivel.id);
                const nivelAbierto = Boolean(nivelesAbiertos[nivel.id]);
                const esNivelSeleccionado = vistaActiva === 'panel-nivel' && nivelActivoId === nivel.id;

                return (
                  <div key={nivel.id} style={{ marginTop: '2px' }}>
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
                        onClick={() => {
                          setNivelActivoId(nivel.id);
                          setCursoActivoId('');
                          setVistaActiva('panel-nivel');
                        }}
                        style={{
                          flex: 1,
                          padding: '6px 8px',
                          border: 'none',
                          background: 'transparent',
                          color: esNivelSeleccionado ? 'var(--color-colegio, #1d4ed8)' : '#334155',
                          fontSize: '12.5px',
                          fontWeight: '700',
                          cursor: 'pointer',
                          textAlign: 'left',
                          textTransform: 'uppercase'
                        }}
                      >
                        {nivel.nombre}
                      </button>
                      <button
                        onClick={(e) => toggleNivel(e, nivel.id)}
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
                          <span style={{ fontSize: '11.5px', color: '#94a3b8', padding: '4px 8px' }}>
                            Sin cursos en {anioEscolarActivo}
                          </span>
                        ) : (
                          cursosDelNivel.map((curso) => {
                            const evalsDelCurso = evaluaciones.filter(
                              (ev) => ev.curso_id === curso.id || (!ev.curso_id && ev.nivel_id === nivel.id)
                            );
                            const cursoAbierto = Boolean(cursosAbiertos[curso.id]);
                            const esCursoSeleccionado = vistaActiva === 'panel-curso' && cursoActivoId === curso.id;

                            return (
                              <div key={curso.id}>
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
                                    onClick={() => {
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
                                      fontSize: '13px',
                                      fontWeight: esCursoSeleccionado ? '700' : '500',
                                      cursor: 'pointer',
                                      textAlign: 'left'
                                    }}
                                  >
                                    {curso.nombre}
                                  </button>
                                  {evalsDelCurso.length > 0 && (
                                    <button
                                      onClick={(e) => toggleCurso(e, curso.id)}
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
                                        key={`${curso.id}-${ev.id}`}
                                        onClick={() => onAbrirEvaluacion(ev, curso.id)}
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
                          })
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {puedeCrearEvaluaciones && (
          <button
            onClick={() => setVistaActiva('crear-evaluacion')}
            style={{
              ...estiloBotonMenu(vistaActiva === 'crear-evaluacion'),
              marginTop: '6px',
              background: vistaActiva === 'crear-evaluacion' ? 'var(--color-colegio, #2563eb)' : '#f1f5f9',
              color: vistaActiva === 'crear-evaluacion' ? '#ffffff' : '#0f172a',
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