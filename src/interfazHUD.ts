// src/interfazHUD.ts: construye y renderiza el HUD 2D ortográfico mediante Camera Stacking y un árbol n-ario propio

import { mat4, type ReadonlyMat4 } from 'gl-matrix';
import { TipoCamara, type EstadoCamaraHUD } from './camara';
import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  COLUMNAS_ATLAS_DIGITOS,
  FILAS_ATLAS_DIGITOS,
  HUD_CAMARA_ALTO,
  HUD_CAMARA_ANCHO,
  HUD_CAMARA_X,
  HUD_CAMARA_Y,
  HUD_FUERZA_ALTO,
  HUD_FUERZA_ANCHO,
  HUD_FUERZA_X,
  HUD_FUERZA_Y,
  HUD_MIRA_ALTO,
  HUD_MIRA_ANCHO,
  HUD_PUNTAJE_ALTO,
  HUD_PUNTAJE_ANCHO,
  HUD_PUNTAJE_X,
  HUD_PUNTAJE_Y,
} from './constants';
import { NodoEscena, type GeometriaNodo } from './grafoEscena';
import { crearTexturasHUD, type TexturasHUD } from './texturas';
import {
  ATTRIB,
  LIGHTING,
  TEXTURE_2D,
  type Color,
  type FixedFunction,
} from './vendor/ff/ff';

// Color blanco neutro exigido por FF v1.2 al modular texturas sin iluminación
const COLOR_NEUTRO_HUD: Color = [1, 1, 1, 1];
const CANTIDAD_DIGITOS_PUNTAJE = 4;
const PUNTAJE_MAXIMO = 9999;

// Búferes compartidos de posiciones e índices para los quads 2D del HUD
interface RecursosQuadBase {
  bufferPosiciones: WebGLBuffer;
  bufferIndices: WebGLBuffer;
  numIndices: number;
}

// Malla de un dígito con VAO propio y VBO de UV dinámico
interface MallaDigitoHUD {
  geometria: GeometriaNodo;
  vboUV: WebGLBuffer;
}

// Calcula las coordenadas UV de un dígito dentro de la rejilla del atlas
function calcularUVsDigito(digito: number): Float32Array {
  const col = digito % COLUMNAS_ATLAS_DIGITOS;
  const fila = Math.floor(digito / COLUMNAS_ATLAS_DIGITOS);

  const uMin = col / COLUMNAS_ATLAS_DIGITOS;
  const uMax = (col + 1) / COLUMNAS_ATLAS_DIGITOS;
  const vMin = 1 - (fila + 1) / FILAS_ATLAS_DIGITOS;
  const vMax = 1 - fila / FILAS_ATLAS_DIGITOS;

  // Ordena los UV igual que los vértices del quad unitario
  return new Float32Array([
    uMin, vMin,
    uMax, vMin,
    uMax, vMax,
    uMin, vMax,
  ]);
}

// Crea los búferes compartidos de posiciones e índices de un quad unitario centrado
function crearRecursosQuadBase(gl: WebGL2RenderingContext): RecursosQuadBase {
  const posiciones = new Float32Array([
    -0.5, -0.5, 0,
     0.5, -0.5, 0,
     0.5,  0.5, 0,
    -0.5,  0.5, 0,
  ]);
  const indices = new Uint16Array([0, 1, 2, 0, 2, 3]);

  const bufferPosiciones = gl.createBuffer();
  const bufferIndices = gl.createBuffer();
  if (!bufferPosiciones || !bufferIndices) {
    throw new Error('No se pudieron crear los búferes base del quad HUD.');
  }

  gl.bindBuffer(gl.ARRAY_BUFFER, bufferPosiciones);
  gl.bufferData(gl.ARRAY_BUFFER, posiciones, gl.STATIC_DRAW);

  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, bufferIndices);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);

  return {
    bufferPosiciones,
    bufferIndices,
    numIndices: indices.length,
  };
}

// Construye un quad 2D unitario estático compatible con NodoEscena y FF v1.2
function crearGeometriaQuadHUD(
  gl: WebGL2RenderingContext,
  base: RecursosQuadBase,
): GeometriaNodo {
  const uvs = new Float32Array([
    0, 0,
    1, 0,
    1, 1,
    0, 1,
  ]);
  const vboUV = gl.createBuffer();
  const vao = gl.createVertexArray();
  if (!vboUV || !vao) {
    throw new Error('No se pudieron crear los recursos WebGL2 del quad HUD.');
  }

  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, base.bufferPosiciones);
  gl.enableVertexAttribArray(ATTRIB.POSITION);
  gl.vertexAttribPointer(ATTRIB.POSITION, 3, gl.FLOAT, false, 0, 0);

  gl.bindBuffer(gl.ARRAY_BUFFER, vboUV);
  gl.bufferData(gl.ARRAY_BUFFER, uvs, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(ATTRIB.UV);
  gl.vertexAttribPointer(ATTRIB.UV, 2, gl.FLOAT, false, 0, 0);

  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, base.bufferIndices);
  gl.bindVertexArray(null);

  return {
    vao,
    numIndices: base.numIndices,
    modo: gl.TRIANGLES,
    tipoIndice: gl.UNSIGNED_SHORT,
    offset: 0,
  };
}

// Crea la malla de un dígito con VAO propio y VBO dinámico para Font Mapping
function crearMallaDigitoHUD(
  gl: WebGL2RenderingContext,
  base: RecursosQuadBase,
): MallaDigitoHUD {
  const vboUV = gl.createBuffer();
  const vao = gl.createVertexArray();
  if (!vboUV || !vao) {
    throw new Error('No se pudieron crear los recursos WebGL2 del dígito HUD.');
  }

  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, base.bufferPosiciones);
  gl.enableVertexAttribArray(ATTRIB.POSITION);
  gl.vertexAttribPointer(ATTRIB.POSITION, 3, gl.FLOAT, false, 0, 0);

  gl.bindBuffer(gl.ARRAY_BUFFER, vboUV);
  gl.bufferData(gl.ARRAY_BUFFER, calcularUVsDigito(0), gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(ATTRIB.UV);
  gl.vertexAttribPointer(ATTRIB.UV, 2, gl.FLOAT, false, 0, 0);

  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, base.bufferIndices);
  gl.bindVertexArray(null);

  return {
    geometria: {
      vao,
      numIndices: base.numIndices,
      modo: gl.TRIANGLES,
      tipoIndice: gl.UNSIGNED_SHORT,
      offset: 0,
    },
    vboUV,
  };
}

// InterfazHUD administra el árbol 2D, las texturas y el pase ortográfico superpuesto sobre la escena 3D
export class InterfazHUD {
  private gl: WebGL2RenderingContext;
  private texturas: TexturasHUD;
  private raizHUD: NodoEscena;
  private nodoCamara: NodoEscena;
  private nodoFuerza: NodoEscena;
  private nodoMira: NodoEscena;
  private nodoContenedorPuntaje: NodoEscena;
  private vbosUVDigitos: WebGLBuffer[];
  private ultimoPuntaje: number = -1;
  private proyeccionOrtografica: mat4;
  private vistaIdentidad: mat4;

  // Inicializa las texturas, la proyección ortográfica y los nodos iniciales del HUD
  constructor(gl: WebGL2RenderingContext) {
    this.gl = gl;
    this.texturas = crearTexturasHUD(gl);
    const quadBase = crearRecursosQuadBase(gl);
    const geometriaQuad = crearGeometriaQuadHUD(gl, quadBase);

    this.proyeccionOrtografica = mat4.ortho(
      mat4.create(),
      0,
      CANVAS_WIDTH,
      0,
      CANVAS_HEIGHT,
      -1,
      1,
    );
    this.vistaIdentidad = mat4.create();

    this.raizHUD = new NodoEscena('raizHUD');

    // Convierte la posición superior izquierda a centro del quad en proyección con Y hacia arriba
    this.nodoCamara = new NodoEscena('hudCamara', geometriaQuad);
    this.nodoCamara.establecerPosicion(
      HUD_CAMARA_X + HUD_CAMARA_ANCHO / 2,
      CANVAS_HEIGHT - HUD_CAMARA_Y - HUD_CAMARA_ALTO / 2,
      0,
    );
    this.nodoCamara.establecerEscala(HUD_CAMARA_ANCHO, HUD_CAMARA_ALTO, 1);
    this.nodoCamara.textura = this.texturas.camaraTercera;
    this.raizHUD.agregarHijo(this.nodoCamara);

    // Posiciona la mira en el centro exacto de la pantalla, oculta inicialmente
    this.nodoMira = new NodoEscena('hudMira', geometriaQuad);
    this.nodoMira.establecerPosicion(CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2, 0);
    this.nodoMira.establecerEscala(HUD_MIRA_ANCHO, HUD_MIRA_ALTO, 1);
    this.nodoMira.textura = this.texturas.mira;
    this.nodoMira.visible = false;
    this.raizHUD.agregarHijo(this.nodoMira);

    // Posiciona el indicador de fuerza en la esquina superior derecha
    this.nodoFuerza = new NodoEscena('hudFuerza', geometriaQuad);
    this.nodoFuerza.establecerPosicion(
      HUD_FUERZA_X + HUD_FUERZA_ANCHO / 2,
      CANVAS_HEIGHT - HUD_FUERZA_Y - HUD_FUERZA_ALTO / 2,
      0,
    );
    this.nodoFuerza.establecerEscala(HUD_FUERZA_ANCHO, HUD_FUERZA_ALTO, 1);
    this.nodoFuerza.textura = this.texturas.fuerza1;
    this.raizHUD.agregarHijo(this.nodoFuerza);

    // Crea el contenedor superior central del puntaje y sus cuatro dígitos
    this.nodoContenedorPuntaje = new NodoEscena('hudPuntaje');
    this.nodoContenedorPuntaje.establecerPosicion(
      HUD_PUNTAJE_X + HUD_PUNTAJE_ANCHO / 2,
      CANVAS_HEIGHT - HUD_PUNTAJE_Y - HUD_PUNTAJE_ALTO / 2,
      0,
    );
    this.raizHUD.agregarHijo(this.nodoContenedorPuntaje);

    this.vbosUVDigitos = [];
    const pasoDigito = HUD_PUNTAJE_ANCHO / CANTIDAD_DIGITOS_PUNTAJE;
    const altoDigito = HUD_PUNTAJE_ALTO;
    const anchoDigito = Math.min(pasoDigito * 0.76, (altoDigito * 2) / 3);

    for (let i = 0; i < CANTIDAD_DIGITOS_PUNTAJE; i++) {
      const mallaDigito = crearMallaDigitoHUD(gl, quadBase);
      const nodoDigito = new NodoEscena(`hudDigito${i}`, mallaDigito.geometria);
      nodoDigito.establecerPosicion(-HUD_PUNTAJE_ANCHO / 2 + pasoDigito * (i + 0.5), 0, 0);
      nodoDigito.establecerEscala(anchoDigito, altoDigito, 1);
      nodoDigito.textura = this.texturas.atlasDigitos;
      this.nodoContenedorPuntaje.agregarHijo(nodoDigito);
      this.vbosUVDigitos.push(mallaDigito.vboUV);
    }

    this.raizHUD.actualizarMatricesMundo();
  }

  // Sincroniza la textura de cámara, la visibilidad de la mira y las matrices del HUD
  actualizar(estadoCamara: EstadoCamaraHUD): void {
    if (estadoCamara.tipo === TipoCamara.TerceraPersona) {
      this.nodoCamara.textura = this.texturas.camaraTercera;
    } else if (estadoCamara.tipo === TipoCamara.Cenital) {
      this.nodoCamara.textura = this.texturas.camaraCenital;
    } else {
      this.nodoCamara.textura = this.texturas.camaraPrimera;
    }

    this.nodoMira.visible = estadoCamara.mostrarMira;
    this.raizHUD.actualizarMatricesMundo();
  }

  // Actualiza la textura del indicador de fuerza según el nivel con respaldo seguro
  actualizarFuerza(nivel: number): void {
    if (nivel <= 1) {
      this.nodoFuerza.textura = this.texturas.fuerza1;
    } else if (nivel === 2) {
      this.nodoFuerza.textura = this.texturas.fuerza2;
    } else {
      this.nodoFuerza.textura = this.texturas.fuerza3;
    }
  }

  // Actualiza las coordenadas UV de los cuatro dígitos solo cuando cambia el puntaje
  actualizarPuntaje(puntaje: number): void {
    const entero = Number.isFinite(puntaje) ? Math.floor(puntaje) : 0;
    const puntajeSeguro = Math.max(0, Math.min(PUNTAJE_MAXIMO, entero));
    if (puntajeSeguro === this.ultimoPuntaje) {
      return;
    }
    this.ultimoPuntaje = puntajeSeguro;

    const texto = String(puntajeSeguro).padStart(CANTIDAD_DIGITOS_PUNTAJE, '0');
    for (let i = 0; i < CANTIDAD_DIGITOS_PUNTAJE; i++) {
      const digito = Number(texto[i]);
      const uvs = calcularUVsDigito(digito);
      this.gl.bindBuffer(this.gl.ARRAY_BUFFER, this.vbosUVDigitos[i]);
      this.gl.bufferSubData(this.gl.ARRAY_BUFFER, 0, uvs);
    }
  }

  // Dibuja el HUD sobre el búfer 3D actual y restaura el estado de renderizado 3D
  renderizar(
    gl: WebGL2RenderingContext,
    ff: FixedFunction,
    proyeccionPerspectiva: ReadonlyMat4,
  ): void {
    // Conserva el color 3D previo, desactiva profundidad e iluminación
    gl.disable(gl.DEPTH_TEST);
    ff.disable(LIGHTING);

    // Activa mezcla alfa estándar para transparencias del HUD
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

    // Configura proyección ortográfica, vista identidad y color neutro
    ff.setProjectionMatrix(this.proyeccionOrtografica);
    ff.setViewMatrix(this.vistaIdentidad);
    ff.setColor(COLOR_NEUTRO_HUD);

    // Renderiza el árbol 2D completo del HUD
    this.raizHUD.renderizar(gl, ff);

    // Restaura exactamente el estado WebGL y FF para el siguiente pase 3D
    ff.disable(TEXTURE_2D);
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
    ff.enable(LIGHTING);
    ff.setProjectionMatrix(proyeccionPerspectiva);
  }
}
