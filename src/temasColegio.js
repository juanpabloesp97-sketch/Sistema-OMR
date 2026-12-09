export const COLOR_PREDETERMINADO = '#1e3a8a';

export const PALETAS_COLEGIO = [
  {
    id: 'azul_institucional',
    nombre: 'Brisa del Pacífico (Predeterminado)',
    color: '#1e3a8a',
    tonos: ['#1e3a8a', '#2563eb', '#93c5fd', '#eff6ff']
  },
  {
    id: 'bosque_austral',
    nombre: 'Bosque Austral',
    color: '#047857',
    tonos: ['#047857', '#10b981', '#6ee7b7', '#ecfdf5']
  },
  {
    id: 'atardecer_cobre',
    nombre: 'Atardecer de Cobre',
    color: '#b45309',
    tonos: ['#b45309', '#f59e0b', '#fcd34d', '#fffbeb']
  },
  {
    id: 'jardin_lavanda',
    nombre: 'Jardín de Lavanda',
    color: '#6d28d9',
    tonos: ['#6d28d9', '#8b5cf6', '#c4b5fd', '#f5f3ff']
  },
  {
    id: 'laguna_serena',
    nombre: 'Laguna Serena',
    color: '#0e7490',
    tonos: ['#0e7490', '#06b6d4', '#67e8f9', '#ecfeff']
  },
  {
    id: 'flor_de_hibisco',
    nombre: 'Flor de Hibisco',
    color: '#be123c',
    tonos: ['#be123c', '#f43f5e', '#fda4af', '#fff1f2']
  },
  {
    id: 'olivar_mediterraneo',
    nombre: 'Olivar del Valle',
    color: '#4d7c0f',
    tonos: ['#4d7c0f', '#84cc16', '#bef264', '#f7fee7']
  },
  {
    id: 'aurora_coral',
    nombre: 'Aurora Coral',
    color: '#c2410c',
    tonos: ['#c2410c', '#fb923c', '#fdba74', '#fff7ed']
  },
  {
    id: 'noche_estrellada',
    nombre: 'Noche Estrellada',
    color: '#3730a3',
    tonos: ['#3730a3', '#6366f1', '#a5b4fc', '#eef2ff']
  },
  {
    id: 'menta_fresca',
    nombre: 'Menta Fresca',
    color: '#0f766e',
    tonos: ['#0f766e', '#14b8a6', '#5eead4', '#f0fdfa']
  },
  {
    id: 'personalizado',
    nombre: 'A tu Medida',
    color: '#1e3a8a',
    tonos: ['#1e3a8a', '#3b82f6', '#93c5fd', '#eff6ff']
  }
];

export function normalizarColorHex(valor, respaldo = COLOR_PREDETERMINADO) {
  if (!valor || typeof valor !== 'string') return respaldo;
  const limpio = valor.trim();
  if (/^#[0-9A-Fa-f]{6}$/.test(limpio)) {
    return limpio.toLowerCase();
  }
  if (/^#[0-9A-Fa-f]{3}$/.test(limpio)) {
    const r = limpio[1];
    const g = limpio[2];
    const b = limpio[3];
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return respaldo;
}

export function obtenerPaletaPorId(temaId) {
  return (
    PALETAS_COLEGIO.find((p) => p.id === temaId) || PALETAS_COLEGIO[0]
  );
}

export function aplicarTemaEnDocumento(colegio = {}) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const colorFinal = normalizarColorHex(
    colegio?.color_primario,
    COLOR_PREDETERMINADO
  );

  root.style.setProperty('--color-colegio', colorFinal);
  if (colegio?.color_fondo_pastel) {
    root.style.setProperty('--color-fondo-pastel', colegio.color_fondo_pastel);
  }
  if (colegio?.color_rectangulos_pastel) {
    root.style.setProperty('--color-rectangulos-pastel', colegio.color_rectangulos_pastel);
  }
  if (colegio?.color_boton_pastel) {
    root.style.setProperty('--color-boton-pastel', colegio.color_boton_pastel);
  }
  if (colegio?.color_sidebar_pastel) {
    root.style.setProperty('--color-sidebar-pastel', colegio.color_sidebar_pastel);
  }
}