// src/ constants.ts: constates de geometría, colores y físicas del juego
// Usado por el ciclo principal y generadores para crear las primitivas 3D de la escena

// Color del cielo 
export const CLEAR_COLOR: readonly [number, number, number, number] = [0, 206/255, 200/255, 1];

// Color del suelo 
export const GROUND_COLOR: readonly [number, number, number, number] = [0.55, 0.34, 0.19, 1];

// Color gris oscuro de la torreta
export const TURRET_COLOR: readonly [number, number, number, number] = [0.25, 0.25, 0.25, 1];

// Colores de las barras de fuerza
export const BARRA_ENCENDIDA: readonly [number, number, number, number] = [0.1, 0.95, 0.2, 1];
export const BARRA_APAGADA: readonly [number, number, number, number] = [0.02, 0.2, 0.06, 1];

/** Drawing buffer size in pixels, 4:3. CSS scales the canvas to fit the window; the buffer stays fixed. */
export const CANVAS_WIDTH = 1024;
export const CANVAS_HEIGHT = 768;

/** Cube colors, RGBA. Space cycles through them in this order. */
export const COLORS: readonly (readonly [number, number, number, number])[] = [
  [0, 1, 1, 1], // cyan
  [1, 0, 1, 1], // magenta
  [1, 1, 0, 1], // yellow
];

// 24 vertices (4 per face), not 8 corners. A corner is shared by 3 faces, but a vertex holds
// only one normal. Each face needs its own normal for flat lighting, so each face gets its own 4 vertices
/** Interleaved vertex data: x, y, z, nx, ny, nz per vertex. Half-size 0.5, counter-clockwise seen from outside. */
export const CUBE_VERTICES = new Float32Array([
  //   x      y      z    nx  ny  nz
  // +Z face (front)
  -0.5, -0.5, 0.5, 0, 0, 1, // bottom left
  0.5, -0.5, 0.5, 0, 0, 1, // bottom right
  0.5, 0.5, 0.5, 0, 0, 1, // top right
  -0.5, 0.5, 0.5, 0, 0, 1, // top left
  // -Z face (back)
  0.5, -0.5, -0.5, 0, 0, -1,
  -0.5, -0.5, -0.5, 0, 0, -1,
  -0.5, 0.5, -0.5, 0, 0, -1,
  0.5, 0.5, -0.5, 0, 0, -1,
  // +X face (right)
  0.5, -0.5, 0.5, 1, 0, 0,
  0.5, -0.5, -0.5, 1, 0, 0,
  0.5, 0.5, -0.5, 1, 0, 0,
  0.5, 0.5, 0.5, 1, 0, 0,
  // -X face (left)
  -0.5, -0.5, -0.5, -1, 0, 0,
  -0.5, -0.5, 0.5, -1, 0, 0,
  -0.5, 0.5, 0.5, -1, 0, 0,
  -0.5, 0.5, -0.5, -1, 0, 0,
  // +Y face (top)
  -0.5, 0.5, 0.5, 0, 1, 0,
  0.5, 0.5, 0.5, 0, 1, 0,
  0.5, 0.5, -0.5, 0, 1, 0,
  -0.5, 0.5, -0.5, 0, 1, 0,
  // -Y face (bottom)
  -0.5, -0.5, -0.5, 0, -1, 0,
  0.5, -0.5, -0.5, 0, -1, 0,
  0.5, -0.5, 0.5, 0, -1, 0,
  -0.5, -0.5, 0.5, 0, -1, 0,
]);

/** Two triangles per face, 36 indices. Each face: (0, 1, 2) and (0, 2, 3), both counter-clockwise. */
export const CUBE_INDICES = new Uint16Array([
  0, 1, 2, 0, 2, 3, // +Z
  4, 5, 6, 4, 6, 7, // -Z
  8, 9, 10, 8, 10, 11, // +X
  12, 13, 14, 12, 14, 15, // -X
  16, 17, 18, 16, 18, 19, // +Y
  20, 21, 22, 20, 22, 23, // -Y
]);

// Hacemos los puntos del cañon
const lados = 16;
const verticesCañon: number[] = [];
const indicesCañon: number[] = [];

for (let i = 0; i <= lados; i++) {
  let angulo = i * 2 * Math.PI / lados;
  let x = Math.cos(angulo);
  let y = Math.sin(angulo);

  verticesCañon.push(x / 2, y / 2, -0.5, x, y, 0);
  verticesCañon.push(x / 2, y / 2, 0.5, x, y, 0);
}

// Hacemos los triangulos
for (let i = 0; i < lados; i++) {
  let p = i * 2;

  indicesCañon.push(p, p + 2, p + 1);
  indicesCañon.push(p + 1, p + 2, p + 3);
}

export const CAÑON_VERTICES = new Float32Array(verticesCañon);
export const CAÑON_INDICES = new Uint16Array(indicesCañon);

export const STRIDE_BYTES = 6 * 4; // 4 bytes per float (Float32)
export const NORMAL_OFFSET_BYTES = 3 * 4;

// Color negro en formato RGBA para renderizar el proyectil
export const COLOR_PROYECTIL: readonly [number, number, number, number] = [0, 0, 0, 1];

// Color anaranjado rojizo en formato RGBA para los tres objetivos
export const COLOR_OBJETIVO: readonly [number, number, number, number] = [1, 0.27, 0, 1];

// Radio base para modelar la esfera del proyectil
export const RADIO_PROYECTIL = 0.2;

// Radio para las esferas de los objetivos flotantes
export const RADIO_OBJETIVO = 0.5;

// Aceleración gravitatoria terrestre en metros sobre segundos al cuadrado
export const GRAVEDAD = -9.8;

// Valores escalares de rapidez inicial para los niveles 1, 2 y 3
export const RAPIDEZ_FUERZA: readonly [number, number, number] = [8.0, 12.0, 16.0];

// Dimensiones y escala de la base del tanque
export const ANCHO_BASE_TANQUE: number = 1.44;
export const ALTO_BASE_TANQUE: number = 0.814;
export const LARGO_BASE_TANQUE: number = 2.4;
export const ESCALA_BASE_TANQUE: readonly [number, number, number] = [
  ANCHO_BASE_TANQUE,
  ALTO_BASE_TANQUE,
  LARGO_BASE_TANQUE,
];

// Dimensiones y escala de la torreta superior del tanque
export const ANCHO_TORRETA: number = 0.53;
export const ALTO_TORRETA: number = 0.164;
export const LARGO_TORRETA: number = 0.53;
export const ESCALA_TORRETA: readonly [number, number, number] = [
  ANCHO_TORRETA,
  ALTO_TORRETA,
  LARGO_TORRETA,
];

// Dimensiones y escala del cañón; su longitud coincide con el montaje de la bala
export const DIAMETRO_CAÑON: number = 0.1;
export const LONGITUD_CAÑON: number = 0.92;
export const ESCALA_CAÑON: readonly [number, number, number] = [
  DIAMETRO_CAÑON,
  DIAMETRO_CAÑON,
  LONGITUD_CAÑON,
];

// Cantidad y escala de las barras indicadoras de fuerza
export const CANTIDAD_BARRAS_FUERZA: number = 3;
export const ESCALA_BARRA_FUERZA: readonly [number, number, number] = [0.65, 0.1, 0.1];

// Dimensiones, escala y posición del suelo del escenario
export const ANCHO_SUELO: number = 24;
export const ALTO_SUELO: number = 0.2;
export const LARGO_SUELO: number = 36;
export const ESCALA_SUELO: readonly [number, number, number] = [
  ANCHO_SUELO,
  ALTO_SUELO,
  LARGO_SUELO,
];
export const POSICION_SUELO: readonly [number, number, number] = [0, -ALTO_SUELO / 2, -10.5];

// Offsets locales de mallas y pivotes jerárquicos del tanque
export const OFFSET_MALLA_BASE_TANQUE: readonly [number, number, number] = [
  0,
  ALTO_BASE_TANQUE / 2,
  0,
];
export const OFFSET_PIVOTE_TORRETA: readonly [number, number, number] = [0, ALTO_BASE_TANQUE, 0];
export const OFFSET_MALLA_TORRETA: readonly [number, number, number] = [0, ALTO_TORRETA / 2, 0];
export const OFFSET_PIVOTE_CAÑON: readonly [number, number, number] = [0, 0.12, -0.2];
export const OFFSET_MALLA_CAÑON: readonly [number, number, number] = [0, 0, -LONGITUD_CAÑON / 2];
export const OFFSET_PUNTA_CAÑON: readonly [number, number, number] = [0, 0, -LONGITUD_CAÑON];

// Offset inicial y separación vertical entre las barras de fuerza
export const OFFSET_BARRA_FUERZA_INICIAL: readonly [number, number, number] = [0, 0.17, 0.62];
export const PASO_Y_BARRA_FUERZA: number = 0.16;

// Velocidades de desplazamiento y giro del tanque, la torreta y el cañón
export const VELOCIDAD_DESPLAZAMIENTO_TANQUE: number = 5;
export const VELOCIDAD_GIRO_TANQUE_RAD: number = Math.PI / 2;
export const VELOCIDAD_GIRO_TORRETA_RAD: number = Math.PI / 2;
export const VELOCIDAD_ELEVACION_CAÑON_GRADOS: number = 40;

// Margen de seguridad y límites permitidos del suelo en X y Z
export const MARGEN_BORDE_SUELO: number = 2;
export const LIMITE_SUELO_X_MIN: number = -(ANCHO_SUELO / 2 - MARGEN_BORDE_SUELO);
export const LIMITE_SUELO_X_MAX: number = ANCHO_SUELO / 2 - MARGEN_BORDE_SUELO;
export const LIMITE_SUELO_Z_MIN: number = POSICION_SUELO[2] - LARGO_SUELO / 2 + MARGEN_BORDE_SUELO;
export const LIMITE_SUELO_Z_MAX: number = POSICION_SUELO[2] + LARGO_SUELO / 2 - MARGEN_BORDE_SUELO;

// Ángulos inicial, mínimo y máximo de elevación del cañón en grados
export const ANGULO_CAÑON_INICIAL_GRADOS: number = 45;
export const ANGULO_CAÑON_MIN_GRADOS: number = 5;
export const ANGULO_CAÑON_MAX_GRADOS: number = 90;

// Posición local de la cámara en tercera persona detrás y arriba de nodoBase
export const OFFSET_OJO_TERCERA_PERSONA: readonly [number, number, number] = [0, 4, 10];

// Punto de mira local en tercera persona delante del chasis de nodoBase
export const OFFSET_MIRA_TERCERA_PERSONA: readonly [number, number, number] = [0, 1.5, -5];

// Altura fija de la cámara cenital para encuadrar el suelo dentro del rango visible
export const ALTURA_CAMARA_CENITAL: number = 34;

// Vector vertical fijo hacia el norte, ortogonal a la vista cenital hacia abajo
export const VECTOR_UP_CAMARA_CENITAL: readonly [number, number, number] = [0, 0, -1];

// Distancia hacia adelante usada para calcular el punto de mira en primera persona
export const DISTANCIA_MIRA_PRIMERA_PERSONA: number = 10;

// Puntos otorgados al jugador por cada objetivo esférico derribado
export const PUNTOS_POR_OBJETIVO: number = 100;

// Margen exterior en píxeles para los bloques superiores del HUD
export const HUD_MARGEN_PX: number = 20;

// Dimensiones y posición en píxeles del indicador de cámara arriba a la izquierda
export const HUD_CAMARA_ANCHO: number = 160;
export const HUD_CAMARA_ALTO: number = 56;
export const HUD_CAMARA_X: number = HUD_MARGEN_PX;
export const HUD_CAMARA_Y: number = HUD_MARGEN_PX;

// Dimensiones y posición en píxeles del bloque de puntaje arriba al centro
export const HUD_PUNTAJE_ANCHO: number = 200;
export const HUD_PUNTAJE_ALTO: number = 56;
export const HUD_PUNTAJE_X: number = (CANVAS_WIDTH - HUD_PUNTAJE_ANCHO) / 2;
export const HUD_PUNTAJE_Y: number = HUD_MARGEN_PX;

// Dimensiones y posición en píxeles del indicador de fuerza arriba a la derecha
export const HUD_FUERZA_ANCHO: number = 160;
export const HUD_FUERZA_ALTO: number = 56;
export const HUD_FUERZA_X: number = CANVAS_WIDTH - HUD_FUERZA_ANCHO - HUD_MARGEN_PX;
export const HUD_FUERZA_Y: number = HUD_MARGEN_PX;

// Dimensiones y posición en píxeles de la mira centrada en pantalla
export const HUD_MIRA_ANCHO: number = 48;
export const HUD_MIRA_ALTO: number = 48;
export const HUD_MIRA_X: number = (CANVAS_WIDTH - HUD_MIRA_ANCHO) / 2;
export const HUD_MIRA_Y: number = (CANVAS_HEIGHT - HUD_MIRA_ALTO) / 2;

// Cantidad de columnas y filas del atlas horizontal de dígitos del HUD
export const COLUMNAS_ATLAS_DIGITOS: number = 10;
export const FILAS_ATLAS_DIGITOS: number = 1;

// Rutas de imagen opcionales para las texturas de los elementos del HUD
export interface RutasTexturasHUD {
  camaraTercera: string | null;
  camaraCenital: string | null;
  camaraPrimera: string | null;
  atlasDigitos: string | null;
  fuerza1: string | null;
  fuerza2: string | null;
  fuerza3: string | null;
  mira: string | null;
}

// Mapa de rutas de texturas del HUD inicializado sin archivos asignados
export const RUTAS_TEXTURAS_HUD: RutasTexturasHUD = {
  camaraTercera: null,
  camaraCenital: null,
  camaraPrimera: null,
  atlasDigitos: null,
  fuerza1: null,
  fuerza2: null,
  fuerza3: null,
  mira: null,
};
// Colores del tanque
export const PALETA_COLORES_TANQUE: readonly (readonly [number, number, number, number])[] = [
  [1, 1, 1, 1],
  [0.65, 0.68, 0.72, 1],
  [0.35, 0.55, 0.28, 1],
  [0.25, 0.48, 0.78, 1],
  [0.78, 0.22, 0.22, 1],
  [0.85, 0.72, 0.42, 1],
];

export interface DefinicionBillboard {
  id: string;
  posicion: [number, number, number];
  ancho: number;
  alto: number;
}

// Arbustos del escenario
export const BILLBOARDS_ESCENA: DefinicionBillboard[] = [
  { id: 'arbusto_1', posicion: [2.5, 0, -3.5], ancho: 1.6, alto: 1.6 },
  { id: 'arbusto_2', posicion: [-2.5, 0, -7.5], ancho: 1.8, alto: 1.8 },
  { id: 'arbusto_3', posicion: [-8, 0, -5], ancho: 2, alto: 2 },
  { id: 'arbusto_4', posicion: [8.5, 0, -7], ancho: 1.8, alto: 1.8 },
  { id: 'arbusto_5', posicion: [-4, 0, -14], ancho: 2, alto: 2 },
  { id: 'arbusto_6', posicion: [4, 0, -15], ancho: 1.7, alto: 1.7 },
  { id: 'arbusto_7', posicion: [0, 0, -21], ancho: 2.2, alto: 2.2 },
];