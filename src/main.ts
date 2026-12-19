// src/main.ts: ciclo principal de entrada, actualización, grafo de escena y renderizado WebGL2
import './style.css';
// Importa mat4 y vec3 de gl-matrix para matrices y vectores
import { mat4, vec3, type ReadonlyMat4 } from 'gl-matrix';
import { ATTRIB, createFixedFunction, LIGHTING, type FixedFunction } from './vendor/ff/ff';
import {
  BILLBOARDS_ESCENA,
  PALETA_COLORES_TANQUE,
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  CLEAR_COLOR,
  CUBE_INDICES,
  CUBE_VERTICES,
  ESCALA_SUELO,
  GROUND_COLOR,
  POSICION_SUELO,
  CAÑON_VERTICES,
  CAÑON_INDICES,
  NORMAL_OFFSET_BYTES,
  STRIDE_BYTES,
  COLOR_PROYECTIL,
  RADIO_PROYECTIL,
  COLOR_OBJETIVO,
  RADIO_OBJETIVO,
  PUNTOS_POR_OBJETIVO,
  GRAVEDAD,
} from './constants';

// Importa el generador de mallas esféricas y la clase Proyectil
import { generarEsfera } from './esfera';
import { Proyectil } from './proyectil';
// Importa las utilidades de colisión para suelo, esferas y obstáculos AABB
import {
  calcularContactoEsferas,
  colisionanEsferas,
  colisionaConSuelo,
  crearCajaDesdePosicionYEscala,
  type ObstaculoColisionable,
} from './colision';
// Importa el grafo de escena y la jerarquía del tanque
import { NodoEscena, type GeometriaNodo } from './grafoEscena';
import { Tanque } from './tanque';
// Importa el controlador de cámaras de la escena
import { ControladorCamara, TipoCamara } from './camara';
// Importa la interfaz HUD 2D superpuesta por Camera Stacking
import { InterfazHUD } from './interfazHUD';

// Importa el controlador de tiempo para gestionar el ciclo del juego
import { Tiempo } from './tiempo';
import { Sol } from './sol';
import { prepararAspectoTanque } from './aspectoTanque';
import { Bombona } from './bombona';
import { Fantasma } from './fantasma';
import { crearManos } from './manos';
import { crearRuedas } from './ruedas';
import { Titere } from './titere';
import { Arbol, crearGeometria } from './arbol';
import { Vitrina } from './vitrina';
import { Estudio, prepararPiso } from './estudio';
import { Cajas } from './cajas';
import { Skybox } from './skybox';
import { SistemaBillboards } from './billboards';
import { Humo } from './humo';
import { Lluvia } from './lluvia';
import { cargarTexturaDesdeURL, generarTexturaArbusto } from './texturas';
// Importa el sistema de partículas, emisor, estela, efecto de impacto y configuración.
import { EfectoImpacto } from './efectoImpacto';
import { EmisorParticulas } from './emisorParticulas';
import { EstelaProyectil } from './estelaProyectil';
import type { ConfiguracionEmisor } from './particulasTipos';
import { SistemaParticulas } from './sistemaParticulas';

const MAX_DT = 0.1; // seconds

// Step 1. Get the WebGL2 context.
function getContext(canvas: HTMLCanvasElement): WebGL2RenderingContext {
  const gl = canvas.getContext('webgl2');
  if (!gl) throw new Error('WebGL2 is not available.');
  return gl;
}

// Step 2. Shaders and program: FF creates and owns them.
// Step 3. Vertex specification: copy the vertex and index data to the GPU.
function createVertexBuffer(gl: WebGL2RenderingContext, data: Float32Array): WebGLBuffer {
  const buffer = gl.createBuffer()!;
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  return buffer;
}

function createIndexBuffer(gl: WebGL2RenderingContext, data: Uint16Array): WebGLBuffer {
  const buffer = gl.createBuffer()!;
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, data, gl.STATIC_DRAW);
  return buffer;
}

// Step 4. Describe how the vertex data is laid out, using FF's attribute slots.
// No ATTRIB.COLOR: lit colors come from the material.
function createVAO(gl: WebGL2RenderingContext, vertices: WebGLBuffer, indices: WebGLBuffer): WebGLVertexArrayObject {
  const vao = gl.createVertexArray()!;
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
  gl.enableVertexAttribArray(ATTRIB.POSITION);
  gl.vertexAttribPointer(ATTRIB.POSITION, 3, gl.FLOAT, false, STRIDE_BYTES, 0);
  gl.enableVertexAttribArray(ATTRIB.NORMAL);
  gl.vertexAttribPointer(ATTRIB.NORMAL, 3, gl.FLOAT, false, STRIDE_BYTES, NORMAL_OFFSET_BYTES);
  // The VAO remembers the ELEMENT_ARRAY_BUFFER bound while it is bound.
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indices);
  gl.bindVertexArray(null);
  return vao;
}

// Step 5. Pipeline state: canvas size, viewport, clear color, depth test, face culling.
function setupState(gl: WebGL2RenderingContext, canvas: HTMLCanvasElement): void {
  canvas.width = CANVAS_WIDTH;
  canvas.height = CANVAS_HEIGHT;
  gl.viewport(0, 0, canvas.width, canvas.height);
  gl.clearColor(...CLEAR_COLOR);
  gl.enable(gl.DEPTH_TEST); // new vs. the triangle: nearer faces must hide farther ones
  gl.enable(gl.CULL_FACE); // skip back faces; front faces are counter-clockwise (the default)
}

// Step 6. Scene: lighting, one directional light, camera.
function setupScene(ff: FixedFunction): mat4 {
  ff.enable(LIGHTING);
  ff.setGlobalAmbient([0.2, 0.2, 0.2, 1]); // the FF default, set explicitly to make it visible

  // The light TRAVELS in direction (-1, -1, -0.5): down, left, slightly away from the camera.
  // FF's position (w = 0) points TOWARD the light, so the sign flips: (1, 1, 0.5, 0).
  // Passing the travel direction instead lights the faces that point away from the light.
  ff.setLight(0, { position: [1, 1, 0.5, 0], diffuse: [1, 1, 1, 1] });
  ff.enableLight(0);

  // Aplica la matriz de vista inicial calculada por el controlador de cámara
  ff.setViewMatrix(camara.obtenerMatrizVista());
  // Aspect = width / height of the drawing buffer (4:3). A wrong aspect stretches the cube.
  const projection = mat4.perspective(mat4.create(), Math.PI / 4, CANVAS_WIDTH / CANVAS_HEIGHT, 0.1, 100);
  ff.setProjectionMatrix(projection);
  return projection;
}

// ---------------------------------------------------------------------------
// Game loop. Every frame does three separate phases:
//   1. processInput: read what the user did.
//   2. update(dt): advance the simulation by the elapsed time dt.
//   3. render: draw the current state.
// Keep the phases apart: render never changes the state, and update never calls WebGL.
// ---------------------------------------------------------------------------

// Estado del juego con el nivel de fuerza y el puntaje acumulado
const state = { fuerza: 1, puntaje: 0 };

// Instancia el proyectil principal del juego para controlar su estado y posición
const proyectil = new Proyectil();
// Instancia el controlador encargado de gestionar los modos de cámara
const camara = new ControladorCamara();
const musica = new Audio('/musica/hubert.mp3');
musica.loop = false;
const respiracion = new Audio('/musica/respiracion.mp3');
respiracion.loop = false;
const musicaCenital = new Audio('/musica/joker.mp3');
musicaCenital.loop = true;

// Ponemos musica segun la camara
function actualizarMusica(): void {
  if (camara.obtenerEstadoHUD().tipo === TipoCamara.TerceraPersona) {
    if (musica.paused && !musica.ended) {
      musica.play().catch(() => {});
    }
  } else {
    musica.pause();
    musica.currentTime = 0;
  }
  if (camara.obtenerEstadoHUD().tipo === TipoCamara.PrimeraPersona) {
    if (respiracion.paused && !respiracion.ended) {
      respiracion.play().catch(() => {});
    }
  } else {
    respiracion.pause();
    respiracion.currentTime = 0;
  }
  if (camara.obtenerEstadoHUD().tipo === TipoCamara.Cenital) {
    if (musicaCenital.paused) {
      musicaCenital.play().catch(() => {});
    }
  } else {
    musicaCenital.pause();
    musicaCenital.currentTime = 0;
  }
}

actualizarMusica();

// Iniciamos la musica al interactuar con el juego
window.addEventListener('pointerdown', actualizarMusica);
window.addEventListener('keydown', (e) => {
  if (e.code !== 'KeyC') {
    actualizarMusica();
  }
});

// Representa un blanco esférico flotante con su posición y estado de visibilidad
interface Objetivo {
  // Coordenadas (x, y, z) del centro del objetivo en el mundo
  posicion: vec3;
  // Indica si el objetivo aún no ha sido alcanzado y debe dibujarse
  activo: boolean;
}

// Define los tres objetivos a distintas profundidades y alturas para cada fuerza
const objetivos: Objetivo[] = [
  { posicion: vec3.fromValues(-6, 2.0, -5.5), activo: true },
  { posicion: vec3.fromValues(0, 3.5, -9.5), activo: true },
  { posicion: vec3.fromValues(8, 5.0, -14.0), activo: true },
];

// Lista de obstáculos colisionables usada para restringir el desplazamiento del tanque
const obstaculosColisionables: ObstaculoColisionable[] = [];

// EntradaUsuario almacena el estado activo de las teclas WASD y de las flechas.
interface EntradaUsuario {
  adelante: boolean;
  atras: boolean;
  izquierda: boolean;
  derecha: boolean;
  torretaIzquierda: boolean;
  torretaDerecha: boolean;
  subirCañon: boolean;
  bajarCañon: boolean;
}

const entradaUsuario: EntradaUsuario = {
  adelante: false,
  atras: false,
  izquierda: false,
  derecha: false,
  torretaIzquierda: false,
  torretaDerecha: false,
  subirCañon: false,
  bajarCañon: false,
};

// Input: the keydown listener only records presses. processInput handles them later, once per frame

// Guardamos la tecla R
let rPresionada = false;
// Registra un disparo pendiente al pulsar Espacio para ejecutarlo en update
let disparoPendiente = false;
// Registra si el jugador presionó C para cambiar de cámara
let cPresionada = false;
// Registra si el jugador presionó F para ciclar la fuerza
let fPresionada = false;
let vPresionada = false;
// Registra si el jugador presionó I para detonar un impacto de prueba.
let iPresionada = false;
let indiceColor = 0;

let efectos = true;
let humoActivo = true;

// Activa o desactiva el emisor temporal de prueba y sus teclas P, B y O.
const MODO_PRUEBA_PARTICULAS: boolean = false;

// Colores cálidos para modo esférico y fríos para modo cilíndrico en la prueba visual.
const COLOR_PRUEBA_ESFERICO_INICIAL: readonly [number, number, number, number] = [1.0, 0.85, 0.25, 0.95];
const COLOR_PRUEBA_ESFERICO_FINAL: readonly [number, number, number, number] = [1.0, 0.25, 0.05, 0.0];
const COLOR_PRUEBA_CILINDRICO_INICIAL: readonly [number, number, number, number] = [0.3, 0.85, 1.0, 0.95];
const COLOR_PRUEBA_CILINDRICO_FINAL: readonly [number, number, number, number] = [0.05, 0.35, 1.0, 0.0];

// Registra la tecla P para encender o apagar el emisor de prueba.
let pPresionada = false;
// Registra la tecla B para disparar una ráfaga puntual de prueba.
let bPresionada = false;
// Registra la tecla O para alternar el modo de billboard de prueba.
let oPresionada = false;

// Offsets locales y vectores reutilizables para posicionar el emisor y sus ráfagas.
const OFFSET_EMISOR_PRUEBA: readonly [number, number, number] = [0, 1.4, 0];
const OFFSET_RAFAGA_FRENTE_TANQUE: readonly [number, number, number] = [0, 0.9, -2.0];
const posicionEmisorPrueba = vec3.create();
const posicionRafagaPrueba = vec3.create();
const direccionRafagaPrueba = vec3.create();
// Vectores temporales reutilizables para calcular punto y normal de impacto sin reservar memoria.
const puntoImpacto = vec3.create();
const normalImpacto = vec3.create();
// Posición local frente al tanque (-Z) para los impactos de prueba.
const OFFSET_IMPACTO_PRUEBA: readonly [number, number, number] = [0, 1.5, -4.5];

// Limpia las banderas pendientes del modo de prueba de partículas.
function limpiarTeclasPruebaParticulas(): void {
  pPresionada = false;
  bPresionada = false;
  oPresionada = false;
}

// Registra las teclas P, B y O solo cuando el modo de prueba está activo.
function registrarTeclasPruebaParticulas(e: KeyboardEvent): void {
  if (!MODO_PRUEBA_PARTICULAS || e.repeat) {
    return;
  }
  if (e.code === 'KeyP') {
    pPresionada = true;
  } else if (e.code === 'KeyB') {
    bPresionada = true;
  } else if (e.code === 'KeyO') {
    oPresionada = true;
  }
}

// Asigna colores cálidos en modo esférico o fríos en cilíndrico para distinguirlos visualmente.
function aplicarColorModoPrueba(emisor: EmisorParticulas): void {
  if (emisor.obtenerModoBillboard() === 'esferico') {
    emisor.configuracion.colorInicial = COLOR_PRUEBA_ESFERICO_INICIAL;
    emisor.configuracion.colorFinal = COLOR_PRUEBA_ESFERICO_FINAL;
  } else {
    emisor.configuracion.colorInicial = COLOR_PRUEBA_CILINDRICO_INICIAL;
    emisor.configuracion.colorFinal = COLOR_PRUEBA_CILINDRICO_FINAL;
  }
}

// Crea el emisor de prueba temporal con parámetros visibles en todas las cámaras.
function crearEmisorPrueba(): EmisorParticulas {
  const configuracion: ConfiguracionEmisor = {
    posicion: [0, 1.4, 0],
    modoBillboard: 'esferico',
    modoMezcla: 'alfa',
    textura: null,
    maxParticulas: 160,
    tasaEmision: 35,
    duracionEmisor: null,
    activo: false,
    gravedad: GRAVEDAD * 0.25,
    rangoVelocidad: {
      min: [-1.4, 2.2, -1.4],
      max: [1.4, 4.2, 1.4],
    },
    rangoTamaño: { min: 0.35, max: 0.7 },
    rangoTiempoVida: { min: 1.0, max: 1.8 },
    rangoDispersion: {
      min: [-0.25, 0, -0.25],
      max: [0.25, 0.2, 0.25],
    },
    colorInicial: COLOR_PRUEBA_ESFERICO_INICIAL,
    colorFinal: COLOR_PRUEBA_ESFERICO_FINAL,
  };
  return new EmisorParticulas(configuracion);
}

// Sincroniza la posición del emisor de prueba sobre el tanque si está activo.
function sincronizarEmisorPrueba(
  escena: EscenaJuego,
  emisorPrueba: EmisorParticulas | null,
): void {
  if (!MODO_PRUEBA_PARTICULAS || emisorPrueba === null) {
    return;
  }
  vec3.transformMat4(
    posicionEmisorPrueba,
    OFFSET_EMISOR_PRUEBA,
    escena.tanque.nodoBase.matrizMundo,
  );
  emisorPrueba.establecerPosicion(posicionEmisorPrueba);
}

// Crea y registra el emisor de prueba si MODO_PRUEBA_PARTICULAS está activo.
function inicializarEmisorPrueba(
  sistemaParticulas: SistemaParticulas,
  escena: EscenaJuego,
): EmisorParticulas | null {
  if (!MODO_PRUEBA_PARTICULAS) {
    return null;
  }
  const emisor = crearEmisorPrueba();
  sincronizarEmisorPrueba(escena, emisor);
  sistemaParticulas.agregarEmisor(emisor);
  return emisor;
}

// Procesa las teclas P, B y O para probar el emisor temporal.
function procesarTeclasPruebaParticulas(
  escena: EscenaJuego,
  emisorPrueba: EmisorParticulas | null,
): void {
  if (!MODO_PRUEBA_PARTICULAS || emisorPrueba === null) {
    limpiarTeclasPruebaParticulas();
    return;
  }

  // Alterna el encendido del emisor continuo de prueba al pulsar P.
  if (pPresionada) {
    if (emisorPrueba.encendido) {
      emisorPrueba.apagar();
    } else {
      emisorPrueba.encender();
    }
    pPresionada = false;
  }

  // Dispara una ráfaga frente al tanque al pulsar B, incluso apagado.
  if (bPresionada) {
    const matrizBase = escena.tanque.nodoBase.matrizMundo;
    vec3.transformMat4(posicionRafagaPrueba, OFFSET_RAFAGA_FRENTE_TANQUE, matrizBase);
    vec3.set(
      direccionRafagaPrueba,
      -matrizBase[8],
      -matrizBase[9] + 0.5,
      -matrizBase[10],
    );
    emisorPrueba.emitirRafaga(30, {
      posicion: posicionRafagaPrueba,
      direccion: direccionRafagaPrueba,
    });
    bPresionada = false;
  }

  // Alterna el modo de billboard con O y actualiza su señal visual.
  if (oPresionada) {
    const modoSiguiente =
      emisorPrueba.obtenerModoBillboard() === 'esferico'
        ? 'cilindrico_y'
        : 'esferico';
    emisorPrueba.establecerModoBillboard(modoSiguiente);
    aplicarColorModoPrueba(emisorPrueba);
    oPresionada = false;
  }
}

// Actualiza el estado de las teclas WASD en la entrada del usuario
function cambiarTeclaMovimiento(e: KeyboardEvent, activo: boolean): void {
  if (e.code === 'KeyW') entradaUsuario.adelante = activo;
  else if (e.code === 'KeyS') entradaUsuario.atras = activo;
  else if (e.code === 'KeyA') entradaUsuario.izquierda = activo;
  else if (e.code === 'KeyD') entradaUsuario.derecha = activo;
}

// Vemos que flecha se esta usando
function cambiarFlecha(e: KeyboardEvent, valor: boolean): void {
  if (e.code === 'ArrowLeft') entradaUsuario.torretaIzquierda = valor;
  else if (e.code === 'ArrowRight') entradaUsuario.torretaDerecha = valor;
  else if (e.code === 'ArrowUp') entradaUsuario.subirCañon = valor;
  else if (e.code === 'ArrowDown') entradaUsuario.bajarCañon = valor;
  else return;

  e.preventDefault();
}

function setupInput(): void {
  window.addEventListener('keydown', (e) => {
    if (e.code === 'KeyZ' && !e.repeat &&
        camara.obtenerEstadoHUD().tipo === TipoCamara.Cenital) {
      efectos = !efectos;
    }
    if (e.code === 'KeyX' && !e.repeat &&
        camara.obtenerEstadoHUD().tipo === TipoCamara.Cenital) {
      humoActivo = !humoActivo;
    }
    if (camara.manejarGiro(e.code, e.repeat)) {
      e.preventDefault();
      return;
    }
    cambiarTeclaMovimiento(e, true);
    cambiarFlecha(e, true);
    // Vemos si se presiono R
    if (e.code === 'KeyR' && !e.repeat) {
      rPresionada = true;
    }

    // Registra un disparo pendiente al presionar Espacio sin repetición
    if (e.code === 'Space' && !e.repeat) {
      disparoPendiente = true;
      e.preventDefault();
    }

    // Registra la tecla C sin repetición para alternar entre cámaras
    if (e.code === 'KeyC' && !e.repeat) {
      cPresionada = true;
    }

    // Registra la tecla F sin repetición para ciclar la fuerza
    if (e.code === 'KeyF' && !e.repeat) {
      fPresionada = true;
    }
    if (e.code === 'KeyV' && !e.repeat) {
      vPresionada = true;
    }
    // Registra la tecla I sin repetición para detonar un impacto de prueba.
    if (e.code === 'KeyI' && !e.repeat) {
      iPresionada = true;
    }
    registrarTeclasPruebaParticulas(e);

    // Cambiamos el nivel de fuerza
    if (e.code === 'Digit1') state.fuerza = 1;
    if (e.code === 'Digit2') state.fuerza = 2;
    if (e.code === 'Digit3') state.fuerza = 3;
  });

  window.addEventListener('keyup', (e) => {
    cambiarTeclaMovimiento(e, false);
    cambiarFlecha(e, false);
  });
}

// Oculta el proyectil en reposo en primera persona para no bloquear la cámara
function actualizarVisibilidadProyectil(escena: EscenaJuego): void {
  const enPrimeraPersona = camara.obtenerEstadoHUD().tipo === TipoCamara.PrimeraPersona;
  escena.nodoProyectil.visible = !(enPrimeraPersona && proyectil.estado === 'disponible');
}

// Procesa reinicio con R, cámara con C, fuerza con F e impacto de prueba con I.
function processInput(
  escena: EscenaJuego,
  sistemaParticulas: SistemaParticulas,
  efectoImpacto: EfectoImpacto,
  emisorPrueba: EmisorParticulas | null,
): void {
  // Reiniciamos el tanque y devuelve el proyectil al tubo con R
  if (rPresionada) {
    // Restablece fuerza, puntaje, pendientes y reinicia el tanque y sus matrices
    state.fuerza = 1;
    state.puntaje = 0;
    escena.tanque.establecerFuerza(state.fuerza);
    disparoPendiente = false;
    fPresionada = false;
    vPresionada = false;
    iPresionada = false;
    limpiarTeclasPruebaParticulas();
    indiceColor = 0;  

    escena.tanque.reiniciar();
    escena.raizEscena.actualizarMatricesMundo();
    sistemaParticulas.reiniciarTodos();
    sincronizarEmisorPrueba(escena, emisorPrueba);

    const matrizPunta = escena.tanque.nodoPuntaCañon.matrizMundo;
    proyectil.reiniciar(matrizPunta);

    // Reactiva todos los objetivos y sus nodos visuales para la partida
    for (let i = 0; i < objetivos.length; i++) {
      objetivos[i].activo = true;
      escena.nodosObjetivos[i].visible = true;
    }

    // Sincroniza de inmediato cámara, nodo visual y visibilidad del proyectil
    camara.actualizar(escena.tanque);
    escena.nodoProyectil.establecerPosicion(
      proyectil.posicion[0],
      proyectil.posicion[1],
      proyectil.posicion[2],
    );
    escena.nodoProyectil.actualizarMatricesMundo();
    actualizarVisibilidadProyectil(escena);

    rPresionada = false;
  }

  // Cambia a la siguiente cámara disponible si se presionó C
  if (cPresionada) {
    camara.siguienteCamara();
    actualizarMusica();
    actualizarVisibilidadProyectil(escena);
    cPresionada = false;
  }

  // Cicla el nivel de fuerza en orden 1, 2 y 3 al pulsar F
  if (fPresionada) {
    state.fuerza = state.fuerza >= 3 ? 1 : state.fuerza + 1;
    escena.tanque.establecerFuerza(state.fuerza);
    fPresionada = false;
  }
  if (vPresionada) {
    indiceColor = (indiceColor + 1) % PALETA_COLORES_TANQUE.length;
    vPresionada = false;
  }

  procesarTeclasPruebaParticulas(escena, emisorPrueba);

  // Calcula posición y normal frente al tanque y detona un impacto de prueba con I.
  if (iPresionada) {
    const matrizBase = escena.tanque.nodoBase.matrizMundo;
    vec3.transformMat4(puntoImpacto, OFFSET_IMPACTO_PRUEBA, matrizBase);
    vec3.set(
      normalImpacto,
      matrizBase[8],
      matrizBase[9] + 0.35,
      matrizBase[10],
    );
    vec3.normalize(normalImpacto, normalImpacto);
    efectoImpacto.detonar(puntoImpacto, normalImpacto);
    iPresionada = false;
  }
}

// EscenaJuego agrupa los nodos del grafo de escena necesarios para actualizar y dibujar el juego
interface EscenaJuego {
  raizEscena: NodoEscena;
  tanque: Tanque;
  nodoProyectil: NodoEscena;
  nodosObjetivos: NodoEscena[];
}

// Crea el árbol de escena inicial con el suelo, tanque, objetivos y proyectil
function crearEscena(
  geometriaCubo: GeometriaNodo,
  geometriaCañon: GeometriaNodo,
  geometriaProyectil: GeometriaNodo,
  geometriaObjetivo: GeometriaNodo,
): EscenaJuego {
  const raizEscena = new NodoEscena('raizEscena');

  const nodoSuelo = new NodoEscena('suelo', geometriaCubo);
  nodoSuelo.establecerColor(GROUND_COLOR);
  nodoSuelo.establecerPosicion(...POSICION_SUELO);
  nodoSuelo.establecerEscala(...ESCALA_SUELO);
  raizEscena.agregarHijo(nodoSuelo);

  const tanque = new Tanque(geometriaCubo, geometriaCañon);
  raizEscena.agregarHijo(tanque.nodoBase);

  const nodosObjetivos: NodoEscena[] = [];
  for (let i = 0; i < objetivos.length; i++) {
    const objetivo = objetivos[i];
    const nodoObjetivo = new NodoEscena(`objetivo${i + 1}`, geometriaObjetivo);
    nodoObjetivo.establecerColor(COLOR_OBJETIVO);
    nodoObjetivo.establecerPosicion(objetivo.posicion[0], objetivo.posicion[1], objetivo.posicion[2]);
    nodoObjetivo.visible = objetivo.activo;
    nodosObjetivos.push(nodoObjetivo);
    raizEscena.agregarHijo(nodoObjetivo);
  }

  const nodoProyectil = new NodoEscena('proyectil', geometriaProyectil);
  nodoProyectil.establecerColor(COLOR_PROYECTIL);
  nodoProyectil.establecerPosicion(
    proyectil.posicion[0],
    proyectil.posicion[1],
    proyectil.posicion[2],
  );
  raizEscena.agregarHijo(nodoProyectil);

  return { raizEscena, tanque, nodoProyectil, nodosObjetivos };
}

// Actualiza tanque, cañón, proyectil, objetivos, partículas, HUD y matrices del grafo en CPU
function update(
  t: Tiempo,
  escena: EscenaJuego,
  hud: InterfazHUD,
  sistemaParticulas: SistemaParticulas,
  efectoImpacto: EfectoImpacto,
  estelaProyectil: EstelaProyectil,
  emisorPrueba: EmisorParticulas | null,
): void {
  // Extrae el delta de tiempo en segundos para los cálculos cinemáticos
  const dt = t.delta;

  escena.tanque.actualizarMovimiento(entradaUsuario, dt);
  // Resuelve colisiones del tanque contra obstáculos sólidos antes de actualizar matrices
  escena.tanque.resolverColisiones(obstaculosColisionables);
  escena.tanque.actualizarTorreta(entradaUsuario, dt);
  escena.tanque.actualizarCañon(entradaUsuario, dt);
  escena.tanque.establecerFuerza(state.fuerza);

  // Actualiza matrices del grafo en CPU antes de consultar la punta del cañón
  escena.raizEscena.actualizarMatricesMundo();
  // Calcula la nueva matriz de vista en CPU con el tanque actualizado
  camara.actualizar(escena.tanque, dt);
  const matrizPunta = escena.tanque.nodoPuntaCañon.matrizMundo;

  // Ejecuta el disparo pendiente con la matriz de mundo exacta de este cuadro
  if (disparoPendiente) {
    if (proyectil.estado === 'disponible') {
      proyectil.disparar(matrizPunta, state.fuerza);
      // Activa la estela del proyectil en la boca del cañón al disparar.
      estelaProyectil.activar(proyectil.posicion);
    }
    disparoPendiente = false;
  }

  // Sincroniza la posición del proyectil con la punta del cañón en reposo
  proyectil.actualizarEnReposo(matrizPunta);

  // Actualiza la trayectoria parabólica del proyectil si se encuentra en vuelo
  proyectil.actualizar(t);

  // Evalúa colisiones únicamente cuando el proyectil está volando en la escena
  if (proyectil.estado === 'en_vuelo') {
    // Apaga la estela y recarga el proyectil si golpea el suelo.
    if (colisionaConSuelo(proyectil.posicion)) {
      estelaProyectil.desactivar();
      proyectil.reiniciar(matrizPunta);
    } else {
      // Verifica si el proyectil alcanza alguno de los tres objetivos activos
      for (const objetivo of objetivos) {
        if (
          objetivo.activo &&
          colisionanEsferas(
            proyectil.posicion,
            RADIO_PROYECTIL,
            objetivo.posicion,
            RADIO_OBJETIVO
          )
        ) {
          // Calcula el punto de contacto y detona el efecto antes de reiniciar el proyectil.
          calcularContactoEsferas(
            proyectil.posicion,
            objetivo.posicion,
            RADIO_OBJETIVO,
            puntoImpacto,
            normalImpacto,
          );
          efectoImpacto.detonar(puntoImpacto, normalImpacto);
          // Apaga la estela progresivamente al impactar contra el objetivo.
          estelaProyectil.desactivar();
          // Oculta el objetivo alcanzado, suma puntaje y recarga el proyectil
          objetivo.activo = false;
          state.puntaje += PUNTOS_POR_OBJETIVO;
          proyectil.reiniciar(matrizPunta);
          break;
        }
      }
    }
  }

  // Sincroniza el nodo del proyectil en este cuadro para evitar desfase visual
  escena.nodoProyectil.establecerPosicion(
    proyectil.posicion[0],
    proyectil.posicion[1],
    proyectil.posicion[2],
  );
  escena.nodoProyectil.actualizarMatricesMundo();
  // Actualiza la visibilidad según la cámara activa y el estado del proyectil
  actualizarVisibilidadProyectil(escena);
  // Sincroniza el HUD con el modo de cámara, fuerza y puntaje actuales
  hud.actualizar(camara.obtenerEstadoHUD());
  hud.actualizarFuerza(state.fuerza);
  hud.actualizarPuntaje(state.puntaje);
  for (let i = 0; i < objetivos.length; i++) {
    escena.nodosObjetivos[i].visible = objetivos[i].activo;
  }

  sincronizarEmisorPrueba(escena, emisorPrueba);
  // Actualiza la posición de la estela mientras el proyectil sigue en vuelo.
  if (proyectil.estado === 'en_vuelo') {
    estelaProyectil.actualizarPosicion(proyectil.posicion);
  }
  sistemaParticulas.actualizar(dt);
}

// Limpia los buffers, aplica la vista actual y dibuja el grafo 3D y el HUD 2D
function render(
  gl: WebGL2RenderingContext,
  ff: FixedFunction,
  raizEscena: NodoEscena,
  hud: InterfazHUD,
  proyeccionPerspectiva: ReadonlyMat4,
  vitrina: Vitrina,
  estudio: Estudio,
  sol: Sol,
  skybox: Skybox,
  cieloNegro: WebGLTexture,
  billboards: SistemaBillboards,
  humo: Humo,
  lluvia: Lluvia,
  sistemaParticulas: SistemaParticulas,
): void {
  const cenital = camara.obtenerEstadoHUD().tipo === TipoCamara.Cenital;

  if (cenital) {
    gl.clearColor(0, 0, 0, 1);
  } else {
    gl.clearColor(...CLEAR_COLOR);
  }

  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  skybox.dibujar(
    gl, ff, camara.obtenerMatrizVista(),
    cenital ? cieloNegro : undefined
  );

  if (!cenital) {
    sol.renderizar(gl, ff, camara.obtenerMatrizVista());
  }
  ff.setViewMatrix(camara.obtenerMatrizVista());
  if (cenital) {
    estudio.dibujar(gl, ff, raizEscena);
    vitrina.dibujar(gl, ff, true);
  } else {
    raizEscena.renderizar(gl, ff);
  }

  billboards.renderizar(gl, ff);
  // Dibuja el sistema de partículas tras los billboards y antes del HUD.
  sistemaParticulas.renderizar(
    gl,
    ff,
    camara.obtenerMatrizVista(),
    camara.obtenerPosicionOjo(),
  );

  if (cenital) {
    if (humoActivo) {
      humo.renderizar(gl, ff);
    }
    if (efectos) {
      lluvia.renderizar(gl, ff);
    }
    vitrina.dibujar(gl, ff, false);
  }
  hud.renderizar(gl, ff, proyeccionPerspectiva);
}

function run(canvas: HTMLCanvasElement): void {
  const gl = getContext(canvas);
  const ff = createFixedFunction(gl, { debug: true });
  const vertices = createVertexBuffer(gl, CUBE_VERTICES);
  const indices = createIndexBuffer(gl, CUBE_INDICES);
  const vao = createVAO(gl, vertices, indices);
  // Preparamos el cañon
  const verticesCañon = createVertexBuffer(gl, CAÑON_VERTICES);
  const indicesCañon = createIndexBuffer(gl, CAÑON_INDICES);
  const vaoCañon = createVAO(gl, verticesCañon, indicesCañon);
  // Armamos la esfera del proyectil con sus UV
  const divisionesBola = 32;
  const mallaProyectil = generarEsfera(RADIO_PROYECTIL, divisionesBola, divisionesBola);
  const datosBola: number[] = [];
  const datosMetal: number[] = [];

  for (let lat = 0; lat <= divisionesBola; lat++) {
    for (let lon = 0; lon <= divisionesBola; lon++) {
      const i = (lat * (divisionesBola + 1) + lon) * 6;

      const cuarto = divisionesBola / 4;
      const columna = Math.max(cuarto, Math.min(lon, 3 * cuarto));
      const j = (lat * (divisionesBola + 1) + columna) * 6;

      const x = mallaProyectil.vertices[j + 3];
      const y = mallaProyectil.vertices[j + 4];
      const u = (1725 - 765 * x) / 3300;
      const v = 1 - (1085 - 765 * y) / 2550;

      datosBola.push(...mallaProyectil.vertices.slice(i, i + 6), u, v);
      
      datosMetal.push(
        ...mallaProyectil.vertices.slice(i, i + 6),
        lon / divisionesBola, lat / divisionesBola
      );
    }
  }

  // Dejamos los triangulos orientados hacia afuera
  for (let i = 0; i < mallaProyectil.indices.length; i += 3) {
    const aux = mallaProyectil.indices[i + 1];
    mallaProyectil.indices[i + 1] = mallaProyectil.indices[i + 2];
    mallaProyectil.indices[i + 2] = aux;
  }

  const vaoProyectil = gl.createVertexArray()!;
  gl.bindVertexArray(vaoProyectil);

  createVertexBuffer(gl, new Float32Array(datosBola));
  gl.enableVertexAttribArray(ATTRIB.POSITION);
  gl.vertexAttribPointer(ATTRIB.POSITION, 3, gl.FLOAT, false, 32, 0);
  gl.enableVertexAttribArray(ATTRIB.NORMAL);
  gl.vertexAttribPointer(ATTRIB.NORMAL, 3, gl.FLOAT, false, 32, 12);
  gl.enableVertexAttribArray(ATTRIB.UV);
  gl.vertexAttribPointer(ATTRIB.UV, 2, gl.FLOAT, false, 32, 24);

  createIndexBuffer(gl, mallaProyectil.indices);
  gl.bindVertexArray(null);
  
  const geometriaMetal = crearGeometria(
    gl, datosMetal, Array.from(mallaProyectil.indices)
  );

  const texturaMetal = cargarTexturaDesdeURL(gl, '/texturas/proyectil.jpg', {
    ancho: 1,
    alto: 1,
    pixeles: new Uint8Array([160, 160, 160, 255])
  }, 'linear');

  // Cargamos la cara del proyectil
  const texturaProyectil = cargarTexturaDesdeURL(gl, '/texturas/cara_proyectil.jpg', {
    ancho: 1,
    alto: 1,
    pixeles: new Uint8Array([210, 182, 235, 255])
  }, 'linear');
  // Genera la malla esférica de los tres objetivos y crea su VAO
  const mallaObjetivo = generarEsfera(RADIO_OBJETIVO);
  const verticesObjetivo = createVertexBuffer(gl, mallaObjetivo.vertices);
  const indicesObjetivo = createIndexBuffer(gl, mallaObjetivo.indices);
  const vaoObjetivo = createVAO(gl, verticesObjetivo, indicesObjetivo);

  // Construye los descriptores de geometría y arma el grafo de escena.
  const geometriaCubo: GeometriaNodo = { vao, numIndices: CUBE_INDICES.length };
  const geometriaCañon: GeometriaNodo = { vao: vaoCañon, numIndices: CAÑON_INDICES.length };
  const geometriaProyectil: GeometriaNodo = {
    vao: vaoProyectil,
    numIndices: mallaProyectil.indices.length,
  };
  const geometriaObjetivo: GeometriaNodo = {
    vao: vaoObjetivo,
    numIndices: mallaObjetivo.indices.length,
  };
  const escena = crearEscena(geometriaCubo, geometriaCañon, geometriaProyectil, geometriaObjetivo);
  const actualizarPiso = prepararPiso(gl, escena.raizEscena.hijos.find(n => n.nombre === 'suelo')!);
  const actualizarAspecto = prepararAspectoTanque(gl, escena.tanque);
  const actualizarRuedas = crearRuedas(gl, escena.tanque);
  const manos = crearManos(gl);
  escena.tanque.nodoBase.agregarHijo(manos);
  const bombona = new Bombona(gl);
  escena.raizEscena.agregarHijo(bombona);
  const humo = new Humo(gl, bombona.posicion);
  const fantasma = new Fantasma(gl);
  escena.raizEscena.agregarHijo(fantasma);

  // Agregamos la bombona como obstaculo
  obstaculosColisionables.push({
    id: 'bombona',
    caja: crearCajaDesdePosicionYEscala(
      [bombona.posicion[0], bombona.posicion[1] + 1.24, bombona.posicion[2]],
      [1.2, 2.48, 1.2]
    ),
    solido: true
  });
  
  // Agregamos el fantasma como obstaculo
  const obstaculoFantasma: ObstaculoColisionable = {
    id: 'fantasma_cadaver',
    caja: crearCajaDesdePosicionYEscala(
      [fantasma.posicion[0], 1.35, fantasma.posicion[2]],
      [2.2, 2.7, 1.4]
    ),
    solido: true
  };

  obstaculosColisionables.push(obstaculoFantasma);
  const titere = new Titere(gl, geometriaCubo);
  escena.raizEscena.agregarHijo(titere);

  // Agregamos el titere como obstaculo
  obstaculosColisionables.push({
    id: 'titere_poste',
    caja: crearCajaDesdePosicionYEscala(
      [titere.posicion[0] - 0.4, 1.6, titere.posicion[2]],
      [1.9, 3.2, 1.2]
    ),
    solido: true
  });

  const arbol = new Arbol(gl);
  escena.raizEscena.agregarHijo(arbol);
  const cadaver = arbol.crearCadaver(gl);
  escena.raizEscena.agregarHijo(cadaver);

  // Agregamos el arbol como obstaculo
  obstaculosColisionables.push({
    id: 'arbol',
    caja: crearCajaDesdePosicionYEscala(
      [arbol.posicion[0], 1.95, arbol.posicion[2]],
      [1.7, 3.9, 1.7]
    ),
    solido: true
  });

const cajas = new Cajas(gl);
escena.raizEscena.agregarHijo(cajas);

  // Usamos las caras de las bolas de plastilina (o serafines) para los objetivos
  const carasObjetivos = [
    cajas.crearCaraObjetivo('enojada', RADIO_OBJETIVO),
    cajas.crearCaraObjetivo('feliz', RADIO_OBJETIVO),
    cajas.crearCaraObjetivo('sorprendida', RADIO_OBJETIVO)
  ];

  for (let i = 0; i < carasObjetivos.length; i++) {
    escena.nodosObjetivos[i].agregarHijo(carasObjetivos[i]);
  }

  // Ponemos las 3 bolas en el lugar del cadaver
  const bolasPiso = new NodoEscena('bolasPiso');

  bolasPiso.establecerPosicion(
    cadaver.posicion[0], 0, cadaver.posicion[2]
  );

  const expresiones = ['feliz', 'enojada', 'maliciosa'] as const;

  for (let i = 0; i < 3; i++) {
    const bola = cajas.crearCaraObjetivo(expresiones[i], 0.32);

    bola.establecerPosicion((i - 1) * 0.64, 0.32, 0);

    bolasPiso.agregarHijo(bola);
  }

  escena.raizEscena.agregarHijo(bolasPiso);

  const hombresObjetivos = arbol.crearHombresObjetivo(
    gl, objetivos.map(o => o.posicion[1]), RADIO_OBJETIVO
  );
  const obstaculosObjetivos: ObstaculoColisionable[] = [];

  for (let i = 0; i < objetivos.length; i++) {
    const [x, , z] = objetivos[i].posicion;
    const h = hombresObjetivos[i];

    escena.nodosObjetivos[i].agregarHijo(h.hombre);

    cajas.agregarBaseObjetivo(x, z + h.zCaja, h.alto);
    const ancho = Math.min(1.7, 0.8 + h.alto * 0.25);
    const obstaculo: ObstaculoColisionable = {
      id: 'baseObjetivo' + i,
      caja: crearCajaDesdePosicionYEscala(
        [x, h.alto / 2, z + h.zCaja],
        [ancho, h.alto, ancho]
      ),
      solido: false
    };
    obstaculosObjetivos.push(obstaculo);
    obstaculosColisionables.push(obstaculo);
  }

// Agregamos las 2 cajas de abajo como obstaculos
for (let i = 0; i < 2; i++) {
  const [x, y, z] = cajas.posiciones[i];

  obstaculosColisionables.push({
    id: 'caja' + i,
    caja: crearCajaDesdePosicionYEscala(
      [
        cajas.posicion[0] + x,
        cajas.posicion[1] + y,
        cajas.posicion[2] + z
      ],
      [1.8, 1.8, 1.8]
    ),
    solido: true
  });
}

  // Inicializa las matrices del grafo y ubica el proyectil en la punta del cañón
  escena.raizEscena.actualizarMatricesMundo();
  // Sincroniza la cámara inicial tras el primer cálculo de matrices de mundo
  camara.actualizar(escena.tanque);
  proyectil.actualizarEnReposo(escena.tanque.nodoPuntaCañon.matrizMundo);
  escena.nodoProyectil.establecerPosicion(
    proyectil.posicion[0],
    proyectil.posicion[1],
    proyectil.posicion[2],
  );
  escena.nodoProyectil.actualizarMatricesMundo();
  // Sincroniza la visibilidad inicial del proyectil según la cámara activa
  actualizarVisibilidadProyectil(escena);

  setupState(gl, canvas);
  const proyeccionPerspectiva = setupScene(ff);
  setupInput();
  const vitrina = new Vitrina(gl);
  const estudio = new Estudio(gl, geometriaCubo, hombresObjetivos[0].hombre);
  const lluvia = new Lluvia(gl, vitrina.aspersores);
  const sol = new Sol(gl);
  // Conservamos los colores que ya tenia el cielo
  const cielo = cargarTexturaDesdeURL(gl, null, {
    ancho: 1,
    alto: 1,
    pixeles: new Uint8Array(
      CLEAR_COLOR.map(c => Math.round(c * 255))
    )
  });

  const cieloNegro = cargarTexturaDesdeURL(gl, null, {
    ancho: 1,
    alto: 1,
    pixeles: new Uint8Array([0, 0, 0, 255])
  });

  const skybox = new Skybox(gl, cielo);

  const arbusto = cargarTexturaDesdeURL(
    gl, null, generarTexturaArbusto(), 'linear'
  );

  const billboards = new SistemaBillboards(
    gl, BILLBOARDS_ESCENA, arbusto
  );

  // Inicializa el sistema general de partículas listo para los emisores del juego.
  const sistemaParticulas = new SistemaParticulas(gl);
  // Crea el efecto de impacto y registra sus emisores en el sistema de partículas.
  const efectoImpacto = new EfectoImpacto(gl, sistemaParticulas);
  // Crea la estela del proyectil y registra sus emisores en el sistema.
  const estelaProyectil = new EstelaProyectil(sistemaParticulas);
  // Inicializa el emisor temporal de prueba si MODO_PRUEBA_PARTICULAS está activo.
  const emisorPrueba = inicializarEmisorPrueba(sistemaParticulas, escena);

  // Inicializa el HUD ortográfico y lo sincroniza con cámara, fuerza y puntaje iniciales
  const hud = new InterfazHUD(gl);
  hud.actualizar(camara.obtenerEstadoHUD());
  hud.actualizarFuerza(state.fuerza);
  hud.actualizarPuntaje(state.puntaje);

  // Instancia el controlador de tiempo
  let tiempo: Tiempo | null = null;

  function frame(now: number): void {
    // Inicializa el reloj en el primer cuadro o actualiza el tiempo transcurrido
    if (tiempo === null) {
      tiempo = new Tiempo(now);
    } else {
      tiempo.actualizar(now, MAX_DT);
    }

    processInput(escena, sistemaParticulas, efectoImpacto, emisorPrueba);
    const cenital = camara.obtenerEstadoHUD().tipo === TipoCamara.Cenital;
    actualizarPiso(cenital);
    actualizarRuedas(cenital);
    manos.visible = !cenital;
    titere.actualizar(cenital);
    arbol.actualizar(cenital);
    cadaver.visible = cenital;
    bolasPiso.visible = !cenital;
    cajas.actualizar(cenital);
    for (const obstaculo of obstaculosObjetivos) {
      obstaculo.solido = cenital;
    }
    // Cambiamos como se ven los objetivos segun la camara
    for (let i = 0; i < carasObjetivos.length; i++) {
      escena.nodosObjetivos[i].geometria = null;
      hombresObjetivos[i].hombre.visible = cenital;
      carasObjetivos[i].visible = !cenital;
    }
    fantasma.actualizar(tiempo.total, cenital);

    const x = fantasma.posicion[0];
    const z = fantasma.posicion[2];

    // Cambiamos la caja de colision segun lo que estamos mostrando
    if (cenital) {
      obstaculoFantasma.caja = crearCajaDesdePosicionYEscala(
        [x, 0.30, z], [3.7, 0.6, 1.4]
      );
    } else {
      obstaculoFantasma.caja = crearCajaDesdePosicionYEscala(
        [x, 1.35, z], [2.2, 2.7, 1.4]
      );
    }
    const bola = escena.nodoProyectil;
    const estabaCargada = proyectil.estado === 'disponible';

    update(tiempo, escena, hud, sistemaParticulas, efectoImpacto, estelaProyectil, emisorPrueba);

    bola.geometria = cenital ? geometriaMetal : geometriaProyectil;
    bola.textura = cenital ? texturaMetal : texturaProyectil;
    bola.establecerColor([1, 1, 1, 1]);

    if (estabaCargada || proyectil.estado === 'disponible') {
      const tanque = escena.tanque;
      bola.establecerRotacion(
        tanque.anguloCañon,
        tanque.anguloBase + tanque.anguloTorreta,
        0
      );
      bola.actualizarMatricesMundo();
    }
    actualizarAspecto(
      camara.obtenerEstadoHUD().tipo === TipoCamara.TerceraPersona,
      cenital, indiceColor
    );

    humo.actualizar(tiempo.delta, cenital && humoActivo, camara.obtenerMatrizVista());
    if (cenital && efectos) {
      lluvia.actualizar(tiempo.delta, camara.obtenerMatrizVista());
    }
    billboards.actualizar(camara.obtenerPosicionOjo());
    sol.actualizar(tiempo.total);

    render(
      gl, ff, escena.raizEscena, hud, proyeccionPerspectiva,
      vitrina, estudio, sol, skybox, cieloNegro, billboards, humo, lluvia, sistemaParticulas
    );
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

// Page scaffolding: create the canvas and start the cube.
const canvas = document.createElement('canvas');
document.getElementById('stage')!.append(canvas);
run(canvas);
