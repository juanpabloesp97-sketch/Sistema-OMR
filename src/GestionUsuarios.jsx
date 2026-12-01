import React, { useState, useEffect } from 'react';
import { createClient } from '@supabase/supabase-js';
import {
  UserPlus, Users, BookOpen, CheckCircle2, XCircle, GraduationCap,
  RefreshCw, ShieldCheck, Save, RotateCcw, Eye, EyeOff, Copy,
  KeyRound, Mail, Trash2, ChevronDown, ChevronRight, X, Building2, Palette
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

function parsearAsignaturas(raw = '') {
  if (!raw) return [];
  return String(raw)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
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
  onRecargarColegio
}) {
  const esSuperAdminGlobal =
    perfilActual?.email?.toLowerCase().trim() === 'juan.pabloesp97@gmail.com';

  const [pestanasAbiertas, setPestanasAbiertas] = useState({
    global: false,
    apariencia: false,
    permisos: false,
    crear: true,
    cuentas: true
  });

  const togglePestana = (clave) => {
    setPestanasAbiertas((prev) => ({ ...prev, [clave]: !prev[clave] }));
  };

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

  const [temaSeleccionadoId, setTemaSeleccionadoId] = useState('azul_institucional');
  const [colorPersonalizado, setColorPersonalizado] = useState(COLOR_PREDETERMINADO);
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
    cargarTodo(colegioGestionId);
  }, [colegioGestionId]);

  const sincronizarEstadoApariencia = (colObj) => {
    const temaId = colObj?.tema_id || 'azul_institucional';
    const colorNorm = normalizarColorHex(colObj?.color_primario, COLOR_PREDETERMINADO);
    setTemaSeleccionadoId(temaId);
    setColorPersonalizado(colorNorm);
  };

  const cargarTodo = async (targetColegioId = colegioGestionId) => {
    if (!supabase) return;
    setCargandoLista(true);
    try {
      let colObjetivo = null;

      if (esSuperAdminGlobal) {
        const { data: cols } = await supabase
          .from('colegios')
          .select('*')
          .order('created_at', { ascending: true });
        if (cols) {
          setColegiosLista(cols);
          colObjetivo = cols.find((c) => c.id === targetColegioId) || null;
        }

        setCargandoTickets(true);
        const { data: tks } = await supabase
          .from('soporte_tickets')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(30);
        if (tks) setTicketsSoporte(tks);
        setCargandoTickets(false);
      }

      if (!colObjetivo) {
        const { data: colSingle } = await supabase
          .from('colegios')
          .select('*')
          .eq('id', targetColegioId)
          .maybeSingle();
        colObjetivo = colSingle || (colegioActual?.id === targetColegioId ? colegioActual : null);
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
          .eq('colegio_id', targetColegioId)
          .order('nombre'),
        supabase
          .from('niveles')
          .select('*')
          .eq('colegio_id', targetColegioId)
          .order('orden', { ascending: true }),
        supabase
          .from('cursos')
          .select('*')
          .eq('colegio_id', targetColegioId)
          .order('nombre'),
        supabase
          .from('docente_cursos')
          .select('*')
          .eq('colegio_id', targetColegioId),
        supabase
          .from('roles_permisos')
          .select('*')
          .eq('colegio_id', targetColegioId)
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
  };

  const seleccionarPaleta = (paleta) => {
    setTemaSeleccionadoId(paleta.id);
    if (paleta.id !== 'personalizado') {
      setColorPersonalizado(paleta.color);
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

    setGuardandoApariencia(true);
    try {
      const { error } = await supabase
        .from('colegios')
        .update({
          tema_id: temaSeleccionadoId,
          color_primario: colorFinal
        })
        .eq('id', colegioGestionId);

      if (error) {
        alert('Error al guardar apariencia del colegio: ' + error.message);
        return;
      }

      if (colegioGestionId === (perfilActual?.colegio_id || 'default')) {
        document.documentElement.style.setProperty('--color-colegio', colorFinal);
      }

      if (onRecargarColegio) {
        await onRecargarColegio();
      }
      await cargarTodo(colegioGestionId);
      alert('Colores del establecimiento actualizados en la nube.');
    } finally {
      setGuardandoApariencia(false);
    }
  };

  const togglePermiso = (rolId, permisoKey) => {
    if (rolId === 'admin' && permisoKey === 'gestionar_usuarios') return;
    setMatrizPermisos((prev) => ({
      ...prev,
      [rolId]: {
        ...prev[rolId],
        [permisoKey]: !prev[rolId]?.[permisoKey]
      }
    }));
  };

  const guardarMatrizPermisos = async () => {
    if (!supabase) return;
    setGuardandoPermisos(true);
    try {
      const normalizada = normalizarMatrizPermisos(matrizPermisos);
      const filasUpsert = ROLES_META.map((r) => ({
        rol: r.id,
        colegio_id: colegioGestionId,
        nombre_mostrar: r.label,
        permisos: normalizada[r.id],
        updated_at: new Date().toISOString()
      }));

      const { error } = await supabase
        .from('roles_permisos')
        .upsert(filasUpsert, { onConflict: 'colegio_id,rol' });

      if (error) {
        alert('Error al guardar permisos: ' + error.message);
        return;
      }

      if (onPermisosActualizados && colegioGestionId === (perfilActual?.colegio_id || 'default')) {
        onPermisosActualizados(normalizada);
      }
      alert('Matriz de permisos por rol actualizada en la nube.');
    } finally {
      setGuardandoPermisos(false);
    }
  };

  const restaurarPermisosDefault = () => {
    if (!confirm('¿Restaurar las casillas de los 4 roles a la configuración recomendada inicial?')) return;
    setMatrizPermisos(normalizarMatrizPermisos(MATRIZ_DEFECTO));
  };

  const crearNuevoColegio = async (e) => {
    e.preventDefault();
    if (!esSuperAdminGlobal) return;
    const idLimpio = nuevoColegioId
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9_-]/g, '-');
    const nombreLimpio = nuevoColegioNombre.trim();
    if (!idLimpio || !nombreLimpio) {
      alert('Completa el identificador (ID) y el nombre del establecimiento.');
      return;
    }

    setCreandoColegio(true);
    try {
      const { error } = await supabase.from('colegios').insert({
        id: idLimpio,
        nombre: nombreLimpio,
        max_usuarios: Number(nuevoColegioMaxUsuarios) || 30,
        activo: true,
        tema_id: 'azul_institucional',
        color_primario: COLOR_PREDETERMINADO
      });
      if (error) {
        alert('Error al crear colegio: ' + error.message);
        return;
      }
      setNuevoColegioId('');
      setNuevoColegioNombre('');
      setNuevoColegioMaxUsuarios(30);
      if (onRecargarColegio) await onRecargarColegio();
      await cargarTodo(idLimpio);
      setColegioGestionId(idLimpio);
      alert(`Establecimiento "${nombreLimpio}" creado correctamente.`);
    } finally {
      setCreandoColegio(false);
    }
  };

  const eliminarColegio = async (col) => {
    if (!esSuperAdminGlobal || !col?.id) return;
    if (col.id === 'default') {
      alert('No se puede eliminar el establecimiento base "default".');
      return;
    }
    const ok = confirm(
      `¿Eliminar definitivamente el establecimiento "${col.nombre}" (${col.id})? Esto borrará sus cursos, niveles y asignaciones asociadas.`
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
      await cargarTodo(destino);
      alert(`Establecimiento "${col.nombre}" eliminado.`);
    } finally {
      setEliminandoColegio(false);
    }
  };

  const cambiarEstadoTicket = async (ticketId, nuevoEstado) => {
    if (!esSuperAdminGlobal) return;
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
            rol,
            activo: true,
            clave_referencia: claveLimpia
          },
          { onConflict: 'id' }
        );

        if (errPerfil) {
          console.error('Error sincronizando perfil:', errPerfil);
        }

        if (cursosSeleccionadosForm.length > 0) {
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

      alert(
        `Cuenta creada correctamente para ${nombreLimpio} en ${colegioObjetivoObj.nombre}.`
      );

      setNombre('');
      setEmail('');
      setPassword('');
      setCursosSeleccionadosForm([]);
      await cargarTodo(colegioGestionId);
    } finally {
      setCreando(false);
    }
  };

  const cambiarRolUsuario = async (userId, nuevoRol) => {
    const { error } = await supabase
      .from('perfiles')
      .update({ rol: nuevoRol })
      .eq('id', userId);
    if (error) {
      alert('Error al cambiar rol: ' + error.message);
      return;
    }
    setListaUsuarios((prev) =>
      prev.map((u) => (u.id === userId ? { ...u, rol: nuevoRol } : u))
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

  const toggleCursoUsuario = async (userId, cursoId) => {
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
      {esSuperAdminGlobal && (
        <SeccionDesplegable
          titulo="Panel Global — Establecimientos y Soporte"
          subtitulo="Selecciona qué colegio administrar, crea establecimientos o revisa tickets."
          icono={Building2}
          badge={colegioObjetivoObj.nombre}
          abierta={pestanasAbiertas.global}
          onToggle={() => togglePestana('global')}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'flex-end',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '8px',
              marginBottom: '16px'
            }}
          >
            <label style={{ fontSize: '12.5px', fontWeight: '700', color: '#334155' }}>
              Colegio activo:
            </label>
            <select
              value={colegioGestionId}
              onChange={(e) => setColegioGestionId(e.target.value)}
              style={{
                padding: '8px 12px',
                borderRadius: '8px',
                border: '1px solid #93c5fd',
                fontWeight: '700',
                color: '#1e3a8a',
                background: '#eff6ff'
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
                fontSize: '13px'
              }}
            />
            <input
              type="text"
              placeholder="Nombre establecimiento"
              value={nuevoColegioNombre}
              onChange={(e) => setNuevoColegioNombre(e.target.value)}
              style={{
                padding: '9px 11px',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                fontSize: '13px'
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
                fontSize: '13px'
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
              {creandoColegio ? 'Creando...' : '+ Crear Establecimiento'}
            </button>
          </form>

          {colegiosLista.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '16px' }}>
              {colegiosLista.map((col) => (
                <div
                  key={col.id}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '8px',
                    padding: '6px 10px',
                    borderRadius: '8px',
                    border: '1px solid #e2e8f0',
                    background: col.id === colegioGestionId ? '#eff6ff' : '#ffffff',
                    fontSize: '12.5px'
                  }}
                >
                  <strong>{col.nombre}</strong>
                  <span style={{ color: '#64748b' }}>({col.id})</span>
                  {col.id !== 'default' && (
                    <button
                      type="button"
                      disabled={eliminandoColegio}
                      onClick={() => eliminarColegio(col)}
                      title="Eliminar establecimiento"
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
        </SeccionDesplegable>
      )}

      {/* Pestaña Apariencia y Colores del Establecimiento */}
      <SeccionDesplegable
        titulo={`Colores del Establecimiento — ${colegioObjetivoObj.nombre}`}
        subtitulo="Elige entre 10 paletas predefinidas o un color personalizado para botones, desplegables y tarjetas de curso/nivel."
        icono={Palette}
        badge={colorActivoPreview}
        abierta={pestanasAbiertas.apariencia}
        onToggle={() => togglePestana('apariencia')}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
              gap: '10px'
            }}
          >
            {PALETAS_COLEGIO.map((paleta) => {
              const activa = temaSeleccionadoId === paleta.id;
              const muestraColor =
                paleta.id === 'personalizado' ? colorActivoPreview : paleta.color;

              return (
                <button
                  key={paleta.id}
                  type="button"
                  onClick={() => seleccionarPaleta(paleta)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                    padding: '10px 12px',
                    borderRadius: '10px',
                    border: activa ? '2px solid #0f172a' : '1px solid #cbd5e1',
                    background: activa ? '#f8fafc' : '#ffffff',
                    cursor: 'pointer',
                    textAlign: 'left'
                  }}
                >
                  <span
                    style={{
                      width: '22px',
                      height: '22px',
                      borderRadius: '999px',
                      background: muestraColor,
                      border: '1px solid rgba(15,23,42,0.2)',
                      flexShrink: 0
                    }}
                  />
                  <div style={{ overflow: 'hidden' }}>
                    <div
                      style={{
                        fontSize: '12.5px',
                        fontWeight: activa ? '800' : '600',
                        color: '#0f172a',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis'
                      }}
                    >
                      {paleta.nombre}
                    </div>
                    <div style={{ fontSize: '11px', color: '#64748b' }}>
                      {paleta.id === 'personalizado' ? 'Elegir tono' : paleta.color}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {temaSeleccionadoId === 'personalizado' && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '12px',
                flexWrap: 'wrap',
                background: '#f8fafc',
                padding: '12px 14px',
                borderRadius: '10px',
                border: '1px solid #e2e8f0'
              }}
            >
              <label style={{ fontSize: '13px', fontWeight: '700', color: '#0f172a' }}>
                Color personalizado:
              </label>
              <input
                type="color"
                value={colorActivoPreview}
                onChange={(e) => setColorPersonalizado(e.target.value)}
                style={{ width: '46px', height: '34px', border: 'none', background: 'transparent', cursor: 'pointer' }}
              />
              <input
                type="text"
                value={colorPersonalizado}
                onChange={(e) => setColorPersonalizado(e.target.value)}
                placeholder="#143a82"
                style={{
                  width: '120px',
                  padding: '7px 10px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  fontFamily: 'monospace',
                  fontSize: '13px'
                }}
              />
            </div>
          )}

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '12px',
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: '10px',
              padding: '12px 16px'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '12.5px', fontWeight: '700', color: '#475569' }}>
                Vista previa:
              </span>
              <span
                style={{
                  background: colorActivoPreview,
                  color: '#ffffff',
                  padding: '6px 12px',
                  borderRadius: '8px',
                  fontSize: '12.5px',
                  fontWeight: '700'
                }}
              >
                Botón ejemplo
              </span>
              <span
                style={{
                  borderLeft: `4px solid ${colorActivoPreview}`,
                  background: '#ffffff',
                  border: '1px solid #e2e8f0',
                  padding: '6px 12px',
                  borderRadius: '8px',
                  fontSize: '12.5px',
                  fontWeight: '700',
                  color: '#0f172a'
                }}
              >
                Tarjeta / Desplegable
              </span>
            </div>

            <button
              type="button"
              disabled={guardandoApariencia}
              onClick={guardarAparienciaColegio}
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
              <Save size={15} />
              {guardandoApariencia ? 'Guardando...' : 'Guardar Colores'}
            </button>
          </div>
        </div>
      </SeccionDesplegable>

      <SeccionDesplegable
        titulo={`Matriz de Permisos por Rol — ${colegioObjetivoObj.nombre}`}
        subtitulo="Configura qué acciones puede realizar cada rol dentro del establecimiento."
        icono={ShieldCheck}
        badge="4 roles"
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
              minWidth: '640px'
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
                    style={{ textAlign: 'center', padding: '10px 12px', color: '#143a82' }}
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
                              r.id === 'admin' && item.key === 'gestionar_usuarios';
                            const checked = Boolean(matrizPermisos[r.id]?.[item.key]);
                            return (
                              <td key={r.id} style={{ textAlign: 'center', padding: '9px 12px' }}>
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
                          r.id === 'admin' && grupo.key === 'gestionar_usuarios';
                        const checked = Boolean(matrizPermisos[r.id]?.[grupo.key]);
                        return (
                          <td key={r.id} style={{ textAlign: 'center', padding: '9px 12px' }}>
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
            onChange={(e) => setRol(e.target.value)}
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
              onClick={() => {
                setDesplegableCursosFormAbierto((v) => !v);
                setDesplegableAsigFormAbierto(false);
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
              <span>
                {cursosSeleccionadosForm.length > 0
                  ? `${cursosSeleccionadosForm.length} curso(s) asignado(s)`
                  : 'Asignar cursos (opcional)'}
              </span>
              <ChevronDown size={15} />
            </button>

            {desplegableCursosFormAbierto && (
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
            onClick={() => cargarTodo(colegioGestionId)}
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
                        : 'Sin cursos asignados'}
                    </span>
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

                    {desplegableCursosUserId === u.id && (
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
                                  onChange={() => toggleCursoUsuario(u.id, cur.id)}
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