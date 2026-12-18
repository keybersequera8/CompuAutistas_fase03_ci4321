// src/texturas.ts: carga texturas WebGL2 y genera texturas RGBA provisionales del HUD en memoria
// Usado por la inicialización del HUD para mostrar placas, dígitos y mira sin usar Canvas 2D

import {
  COLUMNAS_ATLAS_DIGITOS,
  FILAS_ATLAS_DIGITOS,
  RUTAS_TEXTURAS_HUD,
} from './constants';
import { TEXTURE_UNIT } from './vendor/ff/ff';

// Estructura que almacena dimensiones y píxeles RGBA en memoria para una textura provisional
export interface DatosTexturaRGBA {
  ancho: number;
  alto: number;
  pixeles: Uint8Array;
}

// Modos de filtrado soportados para texturas 2D del HUD sin mipmaps
export type FiltroTextura = 'nearest' | 'linear';

// Tupla RGBA de 8 bits por canal en el rango 0 a 255
type ColorRGBA8 = readonly [number, number, number, number];

// Conjunto de texturas WebGL2 listas para dibujar todos los elementos del HUD
export interface TexturasHUD {
  camaraTercera: WebGLTexture;
  camaraCenital: WebGLTexture;
  camaraPrimera: WebGLTexture;
  atlasDigitos: WebGLTexture;
  fuerza1: WebGLTexture;
  fuerza2: WebGLTexture;
  fuerza3: WebGLTexture;
  mira: WebGLTexture;
}

const ANCHO_GLIFO = 5;
const ALTO_GLIFO = 7;

const COLOR_TRANSPARENTE: ColorRGBA8 = [0, 0, 0, 0];
const COLOR_BLANCO: ColorRGBA8 = [255, 255, 255, 255];

// Fuente bitmap 5x7 con dígitos y letras necesarias para las placas provisionales
const FUENTE_5X7: Record<string, readonly string[]> = {
  '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00110', '01000', '10000', '11111'],
  '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['01110', '10000', '10000', '11110', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  C: ['01110', '10001', '10000', '10000', '10000', '10001', '01110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
};

// Configura envoltura y filtros de muestreo sin mipmaps en la textura enlazada
function configurarParametrosTextura(gl: WebGL2RenderingContext, filtro: FiltroTextura): void {
  const modoFiltro = filtro === 'linear' ? gl.LINEAR : gl.NEAREST;
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, modoFiltro);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, modoFiltro);
}

// Crea un búfer RGBA relleno con un color uniforme inicial
function crearBuferRGBA(ancho: number, alto: number, colorFondo: ColorRGBA8): DatosTexturaRGBA {
  const pixeles = new Uint8Array(ancho * alto * 4);
  for (let i = 0; i < pixeles.length; i += 4) {
    pixeles[i] = colorFondo[0];
    pixeles[i + 1] = colorFondo[1];
    pixeles[i + 2] = colorFondo[2];
    pixeles[i + 3] = colorFondo[3];
  }
  return { ancho, alto, pixeles };
}

// Asigna un color RGBA en las coordenadas indicadas si están dentro del búfer
function pintarPixel(
  datos: DatosTexturaRGBA,
  x: number,
  y: number,
  color: ColorRGBA8,
): void {
  if (x < 0 || x >= datos.ancho || y < 0 || y >= datos.alto) {
    return;
  }
  const indice = (y * datos.ancho + x) * 4;
  datos.pixeles[indice] = color[0];
  datos.pixeles[indice + 1] = color[1];
  datos.pixeles[indice + 2] = color[2];
  datos.pixeles[indice + 3] = color[3];
}

// Rellena un rectángulo sólido dentro del búfer de píxeles
function pintarRectangulo(
  datos: DatosTexturaRGBA,
  xInicio: number,
  yInicio: number,
  ancho: number,
  alto: number,
  color: ColorRGBA8,
): void {
  for (let dy = 0; dy < alto; dy++) {
    for (let dx = 0; dx < ancho; dx++) {
      pintarPixel(datos, xInicio + dx, yInicio + dy, color);
    }
  }
}

// Dibuja un borde rectangular del grosor indicado en el perímetro de la textura
function dibujarBorde(datos: DatosTexturaRGBA, grosor: number, color: ColorRGBA8): void {
  pintarRectangulo(datos, 0, 0, datos.ancho, grosor, color);
  pintarRectangulo(datos, 0, datos.alto - grosor, datos.ancho, grosor, color);
  pintarRectangulo(datos, 0, 0, grosor, datos.alto, color);
  pintarRectangulo(datos, datos.ancho - grosor, 0, grosor, datos.alto, color);
}

// Dibuja un glifo 5x7 escalado en la posición indicada del búfer
function dibujarCaracter(
  datos: DatosTexturaRGBA,
  caracter: string,
  xInicio: number,
  yInicio: number,
  escala: number,
  color: ColorRGBA8,
): void {
  const glifo = FUENTE_5X7[caracter];
  if (!glifo) {
    return;
  }
  for (let fila = 0; fila < ALTO_GLIFO; fila++) {
    const patron = glifo[fila];
    for (let col = 0; col < ANCHO_GLIFO; col++) {
      if (patron[col] === '1') {
        pintarRectangulo(
          datos,
          xInicio + col * escala,
          yInicio + fila * escala,
          escala,
          escala,
          color,
        );
      }
    }
  }
}

// Dibuja una cadena centrada dentro del rectángulo indicado en el búfer
function dibujarTextoCentrado(
  datos: DatosTexturaRGBA,
  texto: string,
  rectX: number,
  rectY: number,
  rectAncho: number,
  rectAlto: number,
  escala: number,
  color: ColorRGBA8,
): void {
  if (texto.length === 0) {
    return;
  }
  const separacion = escala;
  const anchoTexto = texto.length * ANCHO_GLIFO * escala + (texto.length - 1) * separacion;
  const altoTexto = ALTO_GLIFO * escala;
  const inicioX = rectX + Math.floor((rectAncho - anchoTexto) / 2);
  const inicioY = rectY + Math.floor((rectAlto - altoTexto) / 2);

  for (let i = 0; i < texto.length; i++) {
    const xCaracter = inicioX + i * (ANCHO_GLIFO * escala + separacion);
    dibujarCaracter(datos, texto[i], xCaracter, inicioY, escala, color);
  }
}

// Crea de forma síncrona una textura WebGL2 con respaldo en memoria y carga opcional por URL
export function cargarTexturaDesdeURL(
  gl: WebGL2RenderingContext,
  url: string | null,
  texturaFallback: DatosTexturaRGBA,
  filtro: FiltroTextura = 'nearest',
): WebGLTexture {
  const textura = gl.createTexture();
  if (!textura) {
    throw new Error('No se pudo crear la textura WebGL2.');
  }

  // Sube primero la textura provisional para usarla de inmediato sin esperar red
  gl.activeTexture(gl.TEXTURE0 + TEXTURE_UNIT);
  gl.bindTexture(gl.TEXTURE_2D, textura);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1);
  configurarParametrosTextura(gl, filtro);
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RGBA,
    texturaFallback.ancho,
    texturaFallback.alto,
    0,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    texturaFallback.pixeles,
  );

  if (url === null) {
    return textura;
  }

  // Carga la imagen asíncronamente y reemplaza los píxeles si responde con éxito
  const imagen = new Image();
  imagen.onload = () => {
    gl.activeTexture(gl.TEXTURE0 + TEXTURE_UNIT);
    gl.bindTexture(gl.TEXTURE_2D, textura);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1);
    configurarParametrosTextura(gl, filtro);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, imagen);
  };
  imagen.onerror = () => {
    // Conserva el respaldo provisional en memoria si falla la descarga de la imagen
  };
  imagen.src = url;

  return textura;
}

// Genera el atlas RGBA con los dígitos del 0 al 9 sobre fondo transparente
export function generarAtlasDigitos(): DatosTexturaRGBA {
  const anchoCelda = 16;
  const altoCelda = 24;
  const ancho = COLUMNAS_ATLAS_DIGITOS * anchoCelda;
  const alto = FILAS_ATLAS_DIGITOS * altoCelda;
  const datos = crearBuferRGBA(ancho, alto, COLOR_TRANSPARENTE);

  for (let digito = 0; digito <= 9; digito++) {
    const columna = digito % COLUMNAS_ATLAS_DIGITOS;
    const fila = Math.floor(digito / COLUMNAS_ATLAS_DIGITOS);
    if (fila >= FILAS_ATLAS_DIGITOS) {
      break;
    }
    dibujarTextoCentrado(
      datos,
      String(digito),
      columna * anchoCelda,
      fila * altoCelda,
      anchoCelda,
      altoCelda,
      2,
      COLOR_BLANCO,
    );
  }

  return datos;
}

// Genera una textura RGBA transparente con una mira minimalista centrada y hueco central
export function generarTexturaMira(): DatosTexturaRGBA {
  const tamaño = 32;
  const datos = crearBuferRGBA(tamaño, tamaño, COLOR_TRANSPARENTE);
  const grosor = 2;
  const centro = 15;

  // Dibuja los cuatro brazos de la cruz dejando libre el centro
  pintarRectangulo(datos, centro, 4, grosor, 8, COLOR_BLANCO);
  pintarRectangulo(datos, centro, 20, grosor, 8, COLOR_BLANCO);
  pintarRectangulo(datos, 4, centro, 8, grosor, COLOR_BLANCO);
  pintarRectangulo(datos, 20, centro, 8, grosor, COLOR_BLANCO);

  return datos;
}

// Genera la placa provisional semitransparente para el modo de cámara indicado
export function generarPlacaCamara(etiqueta: '3P' | 'CEN' | '1P'): DatosTexturaRGBA {
  const ancho = 80;
  const alto = 28;
  const fondo: ColorRGBA8 = [20, 30, 45, 200];
  const borde: ColorRGBA8 = [180, 210, 240, 255];
  const datos = crearBuferRGBA(ancho, alto, fondo);

  dibujarBorde(datos, 2, borde);
  dibujarTextoCentrado(datos, etiqueta, 0, 0, ancho, alto, 2, COLOR_BLANCO);

  return datos;
}

// Genera la placa provisional con color diferenciado para el nivel de fuerza indicado
export function generarPlacaFuerza(nivel: 1 | 2 | 3): DatosTexturaRGBA {
  const ancho = 80;
  const alto = 28;
  const paletaPorNivel: Record<1 | 2 | 3, { fondo: ColorRGBA8; borde: ColorRGBA8 }> = {
    1: { fondo: [25, 95, 45, 210], borde: [110, 230, 130, 255] },
    2: { fondo: [135, 95, 15, 210], borde: [245, 205, 70, 255] },
    3: { fondo: [145, 30, 30, 210], borde: [250, 115, 115, 255] },
  };
  const paleta = paletaPorNivel[nivel];
  const datos = crearBuferRGBA(ancho, alto, paleta.fondo);

  dibujarBorde(datos, 2, paleta.borde);
  dibujarTextoCentrado(datos, `F${nivel}`, 0, 0, ancho, alto, 2, COLOR_BLANCO);

  return datos;
}

// Crea y devuelve todas las texturas del HUD usando las rutas configuradas y respaldos en memoria
export function crearTexturasHUD(gl: WebGL2RenderingContext): TexturasHUD {
  return {
    camaraTercera: cargarTexturaDesdeURL(
      gl,
      RUTAS_TEXTURAS_HUD.camaraTercera,
      generarPlacaCamara('3P'),
    ),
    camaraCenital: cargarTexturaDesdeURL(
      gl,
      RUTAS_TEXTURAS_HUD.camaraCenital,
      generarPlacaCamara('CEN'),
    ),
    camaraPrimera: cargarTexturaDesdeURL(
      gl,
      RUTAS_TEXTURAS_HUD.camaraPrimera,
      generarPlacaCamara('1P'),
    ),
    atlasDigitos: cargarTexturaDesdeURL(
      gl,
      RUTAS_TEXTURAS_HUD.atlasDigitos,
      generarAtlasDigitos(),
    ),
    fuerza1: cargarTexturaDesdeURL(
      gl,
      RUTAS_TEXTURAS_HUD.fuerza1,
      generarPlacaFuerza(1),
    ),
    fuerza2: cargarTexturaDesdeURL(
      gl,
      RUTAS_TEXTURAS_HUD.fuerza2,
      generarPlacaFuerza(2),
    ),
    fuerza3: cargarTexturaDesdeURL(
      gl,
      RUTAS_TEXTURAS_HUD.fuerza3,
      generarPlacaFuerza(3),
    ),
    mira: cargarTexturaDesdeURL(
      gl,
      RUTAS_TEXTURAS_HUD.mira,
      generarTexturaMira(),
    ),
  };
}
// Textura de los arbustos
export function generarTexturaArbusto(): DatosTexturaRGBA {
  const tamaño = 64;
  const fondo: ColorRGBA8 = [45, 110, 45, 0];
  const verdeOscuro: ColorRGBA8 = [34, 96, 36, 255];
  const verdeMedio: ColorRGBA8 = [56, 138, 52, 255];
  const verdeClaro: ColorRGBA8 = [88, 174, 72, 255];
  const tronco: ColorRGBA8 = [102, 66, 36, 255];

  const datos = crearBuferRGBA(tamaño, tamaño, fondo);

  pintarRectangulo(datos, 27, 50, 10, 12, tronco);
  pintarRectangulo(datos, 10, 26, 44, 26, verdeOscuro);
  pintarRectangulo(datos, 16, 16, 32, 32, verdeMedio);
  pintarRectangulo(datos, 22, 10, 20, 18, verdeClaro);
  pintarRectangulo(datos, 14, 24, 14, 14, verdeClaro);
  pintarRectangulo(datos, 36, 26, 14, 14, verdeClaro);

  return datos;
}

// Textura neutra para cambiar el color
export function generarTexturaTanqueNeutral(): DatosTexturaRGBA {
  const tamaño = 64;
  const metal: ColorRGBA8 = [232, 236, 240, 255];
  const junta: ColorRGBA8 = [196, 202, 210, 255];
  const remache: ColorRGBA8 = [170, 178, 188, 255];

  const datos = crearBuferRGBA(tamaño, tamaño, metal);

  dibujarBorde(datos, 2, junta);
  pintarRectangulo(datos, 0, 31, tamaño, 2, junta);
  pintarRectangulo(datos, 31, 0, 2, tamaño, junta);

  pintarRectangulo(datos, 6, 6, 3, 3, remache);
  pintarRectangulo(datos, 55, 6, 3, 3, remache);
  pintarRectangulo(datos, 6, 55, 3, 3, remache);
  pintarRectangulo(datos, 55, 55, 3, 3, remache);

  return datos;
}

// Genera una textura WebGL2 circular blanca con degradado suave de alfa, lista para modular con ff.setColor.
export function generarTexturaParticulaSuave(
  gl: WebGL2RenderingContext,
  tamaño: number = 64,
): WebGLTexture {
  // Inicializa píxeles blancos transparentes para evitar bordes oscuros al filtrar linealmente.
  const fondoBlancoTransparente: ColorRGBA8 = [255, 255, 255, 0];
  const datos = crearBuferRGBA(tamaño, tamaño, fondoBlancoTransparente);
  const centro = (tamaño - 1) / 2;
  const radio = Math.max(1, tamaño / 2 - 1);

  // Calcula el degradado suave desde el centro opaco hasta el borde transparente.
  for (let y = 0; y < tamaño; y++) {
    for (let x = 0; x < tamaño; x++) {
      const distanciaNormalizada = Math.hypot(x - centro, y - centro) / radio;
      if (distanciaNormalizada < 1) {
        const factor = 1 - distanciaNormalizada;
        const suavizado = factor * factor * (3 - 2 * factor);
        const alfa = Math.round(suavizado * 255);
        pintarPixel(datos, x, y, [255, 255, 255, alfa]);
      }
    }
  }

  // Sube el búfer a WebGL2 con filtrado lineal y envoltura CLAMP_TO_EDGE.
  return cargarTexturaDesdeURL(gl, null, datos, 'linear');
}

// Genera una textura WebGL2 blanca de chispa con núcleo brillante y rayos en cruz, modulable con ff.setColor.
export function generarTexturaChispa(
  gl: WebGL2RenderingContext,
  tamaño: number = 64,
): WebGLTexture {
  // Usa fondo blanco transparente para evitar halos oscuros durante el filtrado lineal.
  const fondoBlancoTransparente: ColorRGBA8 = [255, 255, 255, 0];
  const datos = crearBuferRGBA(tamaño, tamaño, fondoBlancoTransparente);
  const centro = (tamaño - 1) / 2;
  const radio = Math.max(1, tamaño / 2 - 1);
  const anchoRayo = 0.18;

  // Combina un núcleo central intenso con rayos horizontales y verticales que se desvanecen.
  for (let y = 0; y < tamaño; y++) {
    for (let x = 0; x < tamaño; x++) {
      const dx = (x - centro) / radio;
      const dy = (y - centro) / radio;
      const distancia = Math.hypot(dx, dy);

      if (distancia < 1) {
        const factorNucleo = Math.max(0, 1 - distancia / 0.45);
        const nucleo = factorNucleo * factorNucleo;

        const falloHorizontal = Math.max(0, 1 - Math.abs(dy) / anchoRayo);
        const falloVertical = Math.max(0, 1 - Math.abs(dx) / anchoRayo);
        const atenuacionBorde = 1 - distancia;

        const rayoHorizontal = falloHorizontal * falloHorizontal * atenuacionBorde;
        const rayoVertical = falloVertical * falloVertical * atenuacionBorde;
        const intensidad = Math.min(1, nucleo + Math.max(rayoHorizontal, rayoVertical));
        const alfa = Math.round(intensidad * 255);

        if (alfa > 0) {
          pintarPixel(datos, x, y, [255, 255, 255, alfa]);
        }
      }
    }
  }

  // Sube la textura a WebGL2 con filtrado lineal y envoltura CLAMP_TO_EDGE.
  return cargarTexturaDesdeURL(gl, null, datos, 'linear');
}