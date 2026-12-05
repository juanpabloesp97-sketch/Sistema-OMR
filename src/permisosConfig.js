export const ROLES_META = [
  { id: 'docente', label: 'Docente', rango: 1, color: '#334155', bg: '#f1f5f9' },
  { id: 'jefe_depto', label: 'Jefe de Depto.', rango: 2, color: '#047857', bg: '#d1fae5' },
  { id: 'utp', label: 'UTP', rango: 3, color: '#6d28d9', bg: '#ede9fe' },
  { id: 'director', label: 'Director', rango: 4, color: '#1d4ed8', bg: '#dbeafe' },
  { id: 'admin', label: 'Administrador', rango: 5, color: '#1e3a8a', bg: '#bfdbfe' },
  { id: 'superadmin', label: 'Superadmin', rango: 6, color: '#9a3412', bg: '#ffedd5' },
  { id: 'megaadmin', label: 'Megaadmin', rango: 7, color: '#701a75', bg: '#fae8ff' }
];

export const ROLES_LISTA = ROLES_META.map((r) => r.id);

const BASE_DOCENTE = {
  crear_evaluaciones: true,
  ver_evals_depto: false,
  ver_evals_colegio: false,
  editar_evals_propias: true,
  editar_evals_depto: false,
  editar_evals_colegio: false,
  borrar_evals_propias: true,
  borrar_evals_depto: false,
  borrar_evals_colegio: false,
  recalcular_notas: false,
  recalcular_notas_propias: true,
  recalcular_notas_depto: false,
  recalcular_notas_colegio: false,
  compartir_importar_pautas: true,
  corregir_alternativas: false,
  cambiar_escala: false,
  revisar_blancas_dobles: true,
  revisar_desarrollo: true,
  subir_pdf_escanear: true,
  escanear_hojas_propias: true,
  escanear_hojas_depto: false,
  escanear_hojas_colegio: false,
  eliminar_escaneos: false,
  eliminar_escaneos_propias: true,
  eliminar_escaneos_depto: false,
  eliminar_escaneos_colegio: false,
  ver_respuestas_depto: false,
  ver_respuestas_colegio: false,
  editar_respuestas_propias: true,
  editar_respuestas_depto: false,
  editar_respuestas_colegio: false,
  ver_analisis_depto: false,
  ver_analisis_colegio: false,
  exportar_reportes_propias: true,
  exportar_reportes_depto: false,
  exportar_reportes_colegio: false,
  crear_niveles: false,
  crear_cursos: false,
  gestionar_estructura: false,
  ver_todos_cursos: false,
  agregar_estudiantes_asignados: true,
  eliminar_estudiantes_asignados: true,
  eximir_estudiantes_propias: true,
  eximir_estudiantes_otros: false,
  autorizar_nivel: false,
  crear_perfiles_docentes: false,
  editar_perfiles_docentes: false,
  gestionar_usuarios: false,
  configurar_matriz_permisos: false
};

const BASE_JEFE_DEPTO = {
  ...BASE_DOCENTE,
  ver_evals_depto: true,
  editar_evals_depto: true,
  borrar_evals_depto: true,
  recalcular_notas_depto: true,
  corregir_alternativas: true,
  escanear_hojas_depto: true,
  eliminar_escaneos_depto: true,
  ver_respuestas_depto: true,
  editar_respuestas_depto: true,
  ver_analisis_depto: true,
  exportar_reportes_depto: true,
  ver_todos_cursos: true,
  eximir_estudiantes_otros: true,
  autorizar_nivel: true
};

const BASE_UTP = {
  ...BASE_JEFE_DEPTO,
  ver_evals_colegio: true,
  editar_evals_colegio: true,
  borrar_evals_colegio: true,
  recalcular_notas: true,
  recalcular_notas_colegio: true,
  cambiar_escala: true,
  escanear_hojas_colegio: true,
  eliminar_escaneos: true,
  eliminar_escaneos_colegio: true,
  ver_respuestas_colegio: true,
  editar_respuestas_colegio: true,
  ver_analisis_colegio: true,
  exportar_reportes_colegio: true,
  crear_niveles: true,
  crear_cursos: true,
  gestionar_estructura: true,
  crear_perfiles_docentes: true,
  editar_perfiles_docentes: true
};

const BASE_DIRECTOR = {
  ...BASE_UTP,
  gestionar_usuarios: true
};

const BASE_ADMIN = {
  ...BASE_DIRECTOR,
  configurar_matriz_permisos: true
};

export const PERMISOS_DEFAULT = {
  docente: BASE_DOCENTE,
  jefe_depto: BASE_JEFE_DEPTO,
  utp: BASE_UTP,
  director: BASE_DIRECTOR,
  admin: BASE_ADMIN,
  superadmin: { ...BASE_ADMIN },
  megaadmin: { ...BASE_ADMIN }
};

export const MATRIZ_DEFECTO = PERMISOS_DEFAULT;

export const FILAS_PERMISOS = [
  { key: 'crear_evaluaciones', categoria: '1. Evaluaciones y Pautas', label: 'Crear evaluaciones' },
  { key: 'ver_evals_depto', categoria: '1. Evaluaciones y Pautas', label: 'Ver evaluaciones de su departamento / asignatura' },
  { key: 'ver_evals_colegio', categoria: '1. Evaluaciones y Pautas', label: 'Ver evaluaciones de todo el colegio' },
  { key: 'editar_evals_propias', categoria: '1. Evaluaciones y Pautas', label: 'Editar evaluaciones propias / de su aula' },
  { key: 'editar_evals_depto', categoria: '1. Evaluaciones y Pautas', label: 'Editar evaluaciones de otros en su departamento' },
  { key: 'editar_evals_colegio', categoria: '1. Evaluaciones y Pautas', label: 'Editar evaluaciones de otros en todo el colegio' },
  { key: 'borrar_evals_propias', categoria: '1. Evaluaciones y Pautas', label: 'Borrar evaluaciones propias / de su aula' },
  { key: 'borrar_evals_depto', categoria: '1. Evaluaciones y Pautas', label: 'Borrar evaluaciones de otros en su departamento' },
  { key: 'borrar_evals_colegio', categoria: '1. Evaluaciones y Pautas', label: 'Borrar evaluaciones de otros en todo el colegio' },
  { key: 'cambiar_escala', categoria: '1. Evaluaciones y Pautas', label: 'Cambiar escala de notas / exigencia' },
  { key: 'recalcular_notas', categoria: '1. Evaluaciones y Pautas', label: 'Recalcular notas al guardar cambios' },
  { key: 'recalcular_notas_propias', categoria: '1. Evaluaciones y Pautas', label: 'Recalcular notas en pruebas propias' },
  { key: 'recalcular_notas_depto', categoria: '1. Evaluaciones y Pautas', label: 'Recalcular notas en pruebas del departamento' },
  { key: 'recalcular_notas_colegio', categoria: '1. Evaluaciones y Pautas', label: 'Recalcular notas en pruebas del colegio' },
  { key: 'compartir_importar_pautas', categoria: '1. Evaluaciones y Pautas', label: 'Compartir e importar pautas entre colegas' },

  { key: 'subir_pdf_escanear', categoria: '2. Escaneo de Hojas OMR', label: 'Subir PDF o escanear hojas' },
  { key: 'escanear_hojas_propias', categoria: '2. Escaneo de Hojas OMR', label: 'Escanear hojas en pruebas propias / de su aula' },
  { key: 'escanear_hojas_depto', categoria: '2. Escaneo de Hojas OMR', label: 'Escanear hojas en pruebas de otros del depto' },
  { key: 'escanear_hojas_colegio', categoria: '2. Escaneo de Hojas OMR', label: 'Escanear hojas en pruebas de todo el colegio' },
  { key: 'eliminar_escaneos', categoria: '2. Escaneo de Hojas OMR', label: 'Eliminar escaneos' },
  { key: 'eliminar_escaneos_propias', categoria: '2. Escaneo de Hojas OMR', label: 'Eliminar escaneos en pruebas propias / de su aula' },
  { key: 'eliminar_escaneos_depto', categoria: '2. Escaneo de Hojas OMR', label: 'Eliminar escaneos en pruebas del depto' },
  { key: 'eliminar_escaneos_colegio', categoria: '2. Escaneo de Hojas OMR', label: 'Eliminar escaneos en pruebas del colegio' },

  { key: 'corregir_alternativas', categoria: '3. Respuestas de Estudiantes', label: 'Corregir alternativas manualmente' },
  { key: 'revisar_blancas_dobles', categoria: '3. Respuestas de Estudiantes', label: 'Revisar respuestas blancas y dobles' },
  { key: 'revisar_desarrollo', categoria: '3. Respuestas de Estudiantes', label: 'Revisar preguntas de desarrollo / IA' },
  { key: 'ver_respuestas_depto', categoria: '3. Respuestas de Estudiantes', label: 'Ver respuestas y hojas de otros en el depto' },
  { key: 'ver_respuestas_colegio', categoria: '3. Respuestas de Estudiantes', label: 'Ver respuestas y hojas de todo el colegio' },
  { key: 'editar_respuestas_propias', categoria: '3. Respuestas de Estudiantes', label: 'Editar respuestas de estudiantes en pruebas propias' },
  { key: 'editar_respuestas_depto', categoria: '3. Respuestas de Estudiantes', label: 'Editar respuestas en pruebas de otros del depto' },
  { key: 'editar_respuestas_colegio', categoria: '3. Respuestas de Estudiantes', label: 'Editar respuestas en todas las pruebas del colegio' },

  { key: 'ver_analisis_depto', categoria: '4. Visor de Resultados y Reportes', label: 'Ver análisis y gráficos de otros en el depto' },
  { key: 'ver_analisis_colegio', categoria: '4. Visor de Resultados y Reportes', label: 'Ver análisis y gráficos de toda la escuela' },
  { key: 'exportar_reportes_propias', categoria: '4. Visor de Resultados y Reportes', label: 'Exportar reportes (PDF/Excel) de pruebas propias' },
  { key: 'exportar_reportes_depto', categoria: '4. Visor de Resultados y Reportes', label: 'Exportar reportes (PDF/Excel) de pruebas del depto' },
  { key: 'exportar_reportes_colegio', categoria: '4. Visor de Resultados y Reportes', label: 'Exportar reportes (PDF/Excel) de pruebas del colegio' },

  { key: 'gestionar_estructura', categoria: '5. Estructura Escolar y Nóminas', label: 'Gestionar estructura escolar (niveles y cursos)' },
  { key: 'crear_niveles', categoria: '5. Estructura Escolar y Nóminas', label: 'Crear niveles' },
  { key: 'crear_cursos', categoria: '5. Estructura Escolar y Nóminas', label: 'Crear cursos' },
  { key: 'ver_todos_cursos', categoria: '5. Estructura Escolar y Nóminas', label: 'Ver todos los niveles y cursos del colegio' },
  { key: 'agregar_estudiantes_asignados', categoria: '5. Estructura Escolar y Nóminas', label: 'Agregar estudiantes en cursos asignados' },
  { key: 'eliminar_estudiantes_asignados', categoria: '5. Estructura Escolar y Nóminas', label: 'Eliminar estudiantes en cursos asignados' },
  { key: 'eximir_estudiantes_propias', categoria: '5. Estructura Escolar y Nóminas', label: 'Eximir estudiantes en pruebas propias / de su aula' },
  { key: 'eximir_estudiantes_otros', categoria: '5. Estructura Escolar y Nóminas', label: 'Eximir estudiantes en pruebas de otros (depto / colegio)' },
  { key: 'autorizar_nivel', categoria: '5. Estructura Escolar y Nóminas', label: 'Autorizar funciones puntuales por nivel' },

  { key: 'gestionar_usuarios', categoria: '6. Perfiles Docentes y Sistema', label: 'Gestionar usuarios y cuentas' },
  { key: 'crear_perfiles_docentes', categoria: '6. Perfiles Docentes y Sistema', label: 'Crear perfiles docentes y asignar cursos' },
  { key: 'editar_perfiles_docentes', categoria: '6. Perfiles Docentes y Sistema', label: 'Editar perfiles docentes, roles y estado' },
  { key: 'configurar_matriz_permisos', categoria: '6. Perfiles Docentes y Sistema', label: 'Configurar matriz de permisos por rol' }
];

export function normalizarMatrizPermisos(parcial = {}) {
  const resultado = {};
  ROLES_LISTA.forEach((rolId) => {
    resultado[rolId] = {
      ...PERMISOS_DEFAULT[rolId],
      ...(parcial?.[rolId] || {})
    };
  });
  return resultado;
}

export function obtenerPermisosRol(matriz, rolId) {
  const normalizada = normalizarMatrizPermisos(matriz);
  const clave = String(rolId || 'docente').toLowerCase().trim();
  return normalizada[clave] || normalizada.docente;
}