export const ROLES_META = [
  { id: 'megaadmin', label: 'Megaadmin', color: '#7e22ce', bg: '#f3e8ff' },
  { id: 'superadmin', label: 'Superadmin', color: '#1d4ed8', bg: '#dbeafe' },
  { id: 'admin', label: 'Administrador', color: '#1e3a8a', bg: '#e0e7ff' },
  { id: 'director', label: 'Director', color: '#0f766e', bg: '#ccfbf1' },
  { id: 'utp', label: 'UTP', color: '#6d28d9', bg: '#ede9fe' },
  { id: 'jefe_depto', label: 'Jefe de Depto.', color: '#047857', bg: '#d1fae5' },
  { id: 'docente', label: 'Docente', color: '#334155', bg: '#f1f5f9' }
];

export const ROLES_LISTA = ROLES_META.map((r) => r.id);

export const JERARQUIA_ROLES = {
  docente: 1,
  jefe_depto: 2,
  utp: 3,
  director: 4,
  admin: 5,
  superadmin: 6,
  megaadmin: 7
};

export function normalizarRol(rolId = 'docente') {
  const limpio = String(rolId || 'docente').toLowerCase().trim();
  return JERARQUIA_ROLES[limpio] ? limpio : 'docente';
}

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
  recalcular_notas: true,
  recalcular_notas_propias: true,
  recalcular_notas_depto: false,
  recalcular_notas_colegio: false,
  compartir_importar_pautas: false,
  subir_pdf_escanear: true,
  escanear_hojas_propias: true,
  escanear_hojas_depto: false,
  escanear_hojas_colegio: false,
  eliminar_escaneos: true,
  eliminar_escaneos_propias: true,
  eliminar_escaneos_depto: false,
  eliminar_escaneos_colegio: false,
  ver_respuestas_depto: false,
  ver_respuestas_colegio: false,
  corregir_alternativas: true,
  editar_respuestas_propias: true,
  editar_respuestas_depto: false,
  editar_respuestas_colegio: false,
  revisar_blancas_dobles: true,
  revisar_desarrollo: true,
  ver_analisis_depto: false,
  ver_analisis_colegio: false,
  ver_grafico_comparativo_colegios: false,
  exportar_reportes_propias: true,
  exportar_reportes_depto: false,
  exportar_reportes_colegio: false,
  crear_niveles: false,
  crear_cursos: false,
  ver_todos_cursos: false,
  agregar_estudiantes_asignados: true,
  eliminar_estudiantes_asignados: true,
  eximir_estudiantes_propias: true,
  eximir_estudiantes_otros: false,
  autorizar_nivel: false,
  crear_perfiles_docentes: false,
  editar_perfiles_docentes: false,
  configurar_matriz_permisos: false
};

const BASE_JEFE_DEPTO = {
  ...BASE_DOCENTE,
  ver_evals_depto: true,
  editar_evals_depto: false,
  borrar_evals_depto: false,
  recalcular_notas_depto: true,
  escanear_hojas_depto: true,
  eliminar_escaneos_depto: false,
  ver_respuestas_depto: true,
  editar_respuestas_depto: false,
  ver_analisis_depto: true,
  ver_grafico_comparativo_colegios: true,
  exportar_reportes_depto: true,
  ver_todos_cursos: true,
  eximir_estudiantes_otros: true,
  autorizar_nivel: true
};

const BASE_UTP = {
  ...BASE_JEFE_DEPTO,
  ver_evals_colegio: true,
  recalcular_notas_colegio: true,
  escanear_hojas_colegio: true,
  ver_respuestas_colegio: true,
  ver_analisis_colegio: true,
  ver_grafico_comparativo_colegios: true,
  exportar_reportes_colegio: true,
  crear_niveles: false,
  crear_cursos: false
};

const BASE_DIRECTOR = {
  ...BASE_UTP,
  crear_niveles: true,
  crear_cursos: true,
  editar_evals_depto: true,
  borrar_evals_depto: false,
  editar_respuestas_depto: true,
  eliminar_escaneos_depto: true
};

const BASE_ADMIN = {
  ...BASE_DIRECTOR,
  editar_evals_colegio: true,
  borrar_evals_colegio: true,
  recalcular_notas_colegio: true,
  escanear_hojas_colegio: true,
  eliminar_escaneos_colegio: true,
  editar_respuestas_colegio: true,
  crear_perfiles_docentes: true,
  editar_perfiles_docentes: true,
  configurar_matriz_permisos: true
};

const BASE_SUPERADMIN = {
  ...BASE_ADMIN
};

const BASE_MEGAADMIN = {
  ...BASE_SUPERADMIN
};

export const PERMISOS_DEFAULT = {
  docente: BASE_DOCENTE,
  jefe_depto: BASE_JEFE_DEPTO,
  utp: BASE_UTP,
  director: BASE_DIRECTOR,
  admin: BASE_ADMIN,
  superadmin: BASE_SUPERADMIN,
  megaadmin: BASE_MEGAADMIN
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
  { key: 'recalcular_notas', categoria: '1. Evaluaciones y Pautas', label: 'Recalcular notas en evaluaciones' },
  { key: 'recalcular_notas_propias', categoria: '1. Evaluaciones y Pautas', label: 'Recalcular notas al editar pauta en pruebas propias' },
  { key: 'recalcular_notas_depto', categoria: '1. Evaluaciones y Pautas', label: 'Recalcular notas al editar pauta en pruebas del depto' },
  { key: 'recalcular_notas_colegio', categoria: '1. Evaluaciones y Pautas', label: 'Recalcular notas al editar pauta en pruebas del colegio' },
  { key: 'compartir_importar_pautas', categoria: '1. Evaluaciones y Pautas', label: 'Compartir e importar pautas entre colegas' },

  { key: 'subir_pdf_escanear', categoria: '2. Escaneo y Revisión', label: 'Subir PDF e imprimir/escanear hojas' },
  { key: 'escanear_hojas_propias', categoria: '2. Escaneo y Revisión', label: 'Escanear hojas en pruebas propias / de su aula' },
  { key: 'escanear_hojas_depto', categoria: '2. Escaneo y Revisión', label: 'Escanear hojas en pruebas de otros del depto' },
  { key: 'escanear_hojas_colegio', categoria: '2. Escaneo y Revisión', label: 'Escanear hojas en pruebas de todo el colegio' },
  { key: 'eliminar_escaneos', categoria: '2. Escaneo y Revisión', label: 'Eliminar escaneos en evaluaciones' },
  { key: 'eliminar_escaneos_propias', categoria: '2. Escaneo y Revisión', label: 'Eliminar escaneos en pruebas propias / de su aula' },
  { key: 'eliminar_escaneos_depto', categoria: '2. Escaneo y Revisión', label: 'Eliminar escaneos en pruebas del depto' },
  { key: 'eliminar_escaneos_colegio', categoria: '2. Escaneo y Revisión', label: 'Eliminar escaneos en pruebas del colegio' },
  { key: 'corregir_alternativas', categoria: '2. Escaneo y Revisión', label: 'Corregir alternativas manualmente' },
  { key: 'revisar_blancas_dobles', categoria: '2. Escaneo y Revisión', label: 'Revisar preguntas dobles, dudosas y blancas' },
  { key: 'revisar_desarrollo', categoria: '2. Escaneo y Revisión', label: 'Revisar preguntas de desarrollo y completación IA' },

  { key: 'ver_respuestas_depto', categoria: '3. Respuestas, Análisis y Reportes', label: 'Ver respuestas y hojas de otros en el depto' },
  { key: 'ver_respuestas_colegio', categoria: '3. Respuestas, Análisis y Reportes', label: 'Ver respuestas y hojas de todo el colegio' },
  { key: 'editar_respuestas_propias', categoria: '3. Respuestas, Análisis y Reportes', label: 'Editar respuestas de estudiantes en pruebas propias' },
  { key: 'editar_respuestas_depto', categoria: '3. Respuestas, Análisis y Reportes', label: 'Editar respuestas en pruebas de otros del depto' },
  { key: 'editar_respuestas_colegio', categoria: '3. Respuestas, Análisis y Reportes', label: 'Editar respuestas en todas las pruebas del colegio' },
  { key: 'ver_analisis_depto', categoria: '3. Respuestas, Análisis y Reportes', label: 'Ver análisis y gráficos de otros en el depto' },
  { key: 'ver_analisis_colegio', categoria: '3. Respuestas, Análisis y Reportes', label: 'Ver análisis y gráficos de toda la escuela' },
  { key: 'ver_grafico_comparativo_colegios', categoria: '3. Respuestas, Análisis y Reportes', label: 'Ver gráfico comparativo de colegios' },
  { key: 'exportar_reportes_propias', categoria: '3. Respuestas, Análisis y Reportes', label: 'Exportar reportes (PDF/Excel) de pruebas propias' },
  { key: 'exportar_reportes_depto', categoria: '3. Respuestas, Análisis y Reportes', label: 'Exportar reportes (PDF/Excel) de pruebas del depto' },
  { key: 'exportar_reportes_colegio', categoria: '3. Respuestas, Análisis y Reportes', label: 'Exportar reportes (PDF/Excel) de pruebas del colegio' },

  { key: 'crear_niveles', categoria: '4. Estructura Escolar, Nóminas y Cuentas', label: 'Crear niveles' },
  { key: 'crear_cursos', categoria: '4. Estructura Escolar, Nóminas y Cuentas', label: 'Crear cursos' },
  { key: 'ver_todos_cursos', categoria: '4. Estructura Escolar, Nóminas y Cuentas', label: 'Ver todos los niveles y cursos del colegio' },
  { key: 'agregar_estudiantes_asignados', categoria: '4. Estructura Escolar, Nóminas y Cuentas', label: 'Agregar estudiantes en cursos asignados' },
  { key: 'eliminar_estudiantes_asignados', categoria: '4. Estructura Escolar, Nóminas y Cuentas', label: 'Eliminar estudiantes en cursos asignados' },
  { key: 'eximir_estudiantes_propias', categoria: '4. Estructura Escolar, Nóminas y Cuentas', label: 'Eximir estudiantes en pruebas propias / de su aula' },
  { key: 'eximir_estudiantes_otros', categoria: '4. Estructura Escolar, Nóminas y Cuentas', label: 'Eximir estudiantes en pruebas de otros (depto / colegio)' },
  { key: 'autorizar_nivel', categoria: '4. Estructura Escolar, Nóminas y Cuentas', label: 'Autorizar funciones en evaluación/nivel a docentes' },
  { key: 'crear_perfiles_docentes', categoria: '4. Estructura Escolar, Nóminas y Cuentas', label: 'Crear perfiles docentes y asignar cursos' },
  { key: 'editar_perfiles_docentes', categoria: '4. Estructura Escolar, Nóminas y Cuentas', label: 'Editar perfiles docentes, roles y estado' },
  { key: 'configurar_matriz_permisos', categoria: '4. Estructura Escolar, Nóminas y Cuentas', label: 'Configurar matriz de permisos por rol' }
];

export function normalizarMatrizPermisos(parcial = {}) {
  const ordenJerarquico = ['docente', 'jefe_depto', 'utp', 'director', 'admin', 'superadmin', 'megaadmin'];
  const resultado = {};
  let acumuladoAnterior = {};

  ordenJerarquico.forEach((rolId) => {
    const baseRol = {
      ...acumuladoAnterior,
      ...(PERMISOS_DEFAULT[rolId] || {}),
      ...(parcial?.[rolId] || {})
    };
    resultado[rolId] = baseRol;
    acumuladoAnterior = baseRol;
  });

  const finalOrdenado = {};
  ROLES_LISTA.forEach((rolId) => {
    finalOrdenado[rolId] = resultado[rolId] || PERMISOS_DEFAULT.docente;
  });

  return finalOrdenado;
}

export function obtenerPermisosRol(matriz, rolId) {
  const normalizada = normalizarMatrizPermisos(matriz);
  const rolNorm = normalizarRol(rolId);
  return normalizada[rolNorm] || normalizada.docente;
}