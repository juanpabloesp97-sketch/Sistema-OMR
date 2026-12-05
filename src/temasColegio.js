export const COLOR_PREDETERMINADO = '#143a82';

export const TEMA_PASTEL_PREDETERMINADO = {
  colorFondo: '#f8fafc',
  colorRectangulos: '#eff6ff',
  colorBoton: '#dbeafe',
  colorSidebar: '#f1f5f9'
};

export const PALETAS_COLEGIO = [
  {
    id: 'azul_institucional',
    nombre: 'Azul Institucional (Predeterminado)',
    color: '#143a82'
  },
  {
    id: 'esmeralda_bosque',
    nombre: 'Esmeralda Bosque',
    color: '#065f46'
  },
  {
    id: 'borgona_vino',
    nombre: 'Borgoña / Vino',
    color: '#7f1d1d'
  },
  {
    id: 'indigo_marino',
    nombre: 'Índigo Marino',
    color: '#1e1b4b'
  },
  {
    id: 'pizarra_teal',
    nombre: 'Pizarra / Teal',
    color: '#0f766e'
  },
  {
    id: 'terracota_cobre',
    nombre: 'Terracota / Cobre',
    color: '#9a3412'
  },
  {
    id: 'ciruela_violeta',
    nombre: 'Ciruela / Violeta',
    color: '#5b21b6'
  },
  {
    id: 'oliva_cypress',
    nombre: 'Oliva / Cypress',
    color: '#3f6212'
  },
  {
    id: 'petroleo_oceano',
    nombre: 'Petróleo / Océano',
    color: '#0369a1'
  },
  {
    id: 'grafito_rubi',
    nombre: 'Grafito / Rubí',
    color: '#be123c'
  },
  {
    id: 'personalizado',
    nombre: 'Personalizado',
    color: '#143a82'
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

export function obtenerTemaPastelColegio(colegio = null) {
  return {
    colorFondo: normalizarColorHex(
      colegio?.color_fondo_pastel,
      TEMA_PASTEL_PREDETERMINADO.colorFondo
    ),
    colorRectangulos: normalizarColorHex(
      colegio?.color_rectangulos_pastel,
      TEMA_PASTEL_PREDETERMINADO.colorRectangulos
    ),
    colorBoton: normalizarColorHex(
      colegio?.color_boton_pastel,
      TEMA_PASTEL_PREDETERMINADO.colorBoton
    ),
    colorSidebar: normalizarColorHex(
      colegio?.color_sidebar_pastel,
      TEMA_PASTEL_PREDETERMINADO.colorSidebar
    )
  };
}