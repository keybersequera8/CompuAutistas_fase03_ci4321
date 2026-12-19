// src/tanque.ts: define la clase Tanque y ensambla su jerarquía de nodos en el grafo de escena

import { vec3 } from 'gl-matrix';
import {
  ALTO_BASE_TANQUE,
  ALTO_TORRETA,
  ANCHO_BASE_TANQUE,
  ANGULO_CAÑON_INICIAL_GRADOS,
  ANGULO_CAÑON_MAX_GRADOS,
  ANGULO_CAÑON_MIN_GRADOS,
  BARRA_APAGADA,
  BARRA_ENCENDIDA,
  CANTIDAD_BARRAS_FUERZA,
  ESCALA_BARRA_FUERZA,
  ESCALA_BASE_TANQUE,
  ESCALA_CAÑON,
  ESCALA_TORRETA,
  LARGO_BASE_TANQUE,
  LIMITE_SUELO_X_MAX,
  LIMITE_SUELO_X_MIN,
  LIMITE_SUELO_Z_MAX,
  LIMITE_SUELO_Z_MIN,
  OFFSET_BARRA_FUERZA_INICIAL,
  OFFSET_MALLA_BASE_TANQUE,
  OFFSET_MALLA_CAÑON,
  OFFSET_MALLA_TORRETA,
  OFFSET_PIVOTE_CAÑON,
  OFFSET_PIVOTE_TORRETA,
  OFFSET_PUNTA_CAÑON,
  PASO_Y_BARRA_FUERZA,
  TURRET_COLOR,
  VELOCIDAD_DESPLAZAMIENTO_TANQUE,
  VELOCIDAD_ELEVACION_CAÑON_GRADOS,
  VELOCIDAD_GIRO_TANQUE_RAD,
  VELOCIDAD_GIRO_TORRETA_RAD,
} from './constants';
import { NodoEscena, type GeometriaNodo } from './grafoEscena';
import {
  detectarColisionAABB,
  type CajaAABB,
  type ObstaculoColisionable,
} from './colision';

// Convierte un ángulo expresado en grados a radianes
function gradosARadianes(grados: number): number {
  return (grados * Math.PI) / 180;
}

// Acota un número dentro del rango definido por mínimo y máximo
function limitar(valor: number, minimo: number, maximo: number): number {
  if (valor < minimo) return minimo;
  if (valor > maximo) return maximo;
  return valor;
}

const ANGULO_CAÑON_INICIAL_RAD: number = gradosARadianes(ANGULO_CAÑON_INICIAL_GRADOS);
const ANGULO_CAÑON_MIN_RAD: number = gradosARadianes(ANGULO_CAÑON_MIN_GRADOS);
const ANGULO_CAÑON_MAX_RAD: number = gradosARadianes(ANGULO_CAÑON_MAX_GRADOS);
const VELOCIDAD_ELEVACION_CAÑON_RAD: number = gradosARadianes(VELOCIDAD_ELEVACION_CAÑON_GRADOS);

export const ALTURA_RUEDAS = 0.36;

// EntradaMovimientoBase describe las direcciones activas para mover y girar la base del tanque.
export interface EntradaMovimientoBase {
  adelante: boolean;
  atras: boolean;
  izquierda: boolean;
  derecha: boolean;
}

// EntradaRotacionTorreta describe las direcciones activas para girar la torreta
export interface EntradaRotacionTorreta {
  torretaIzquierda: boolean;
  torretaDerecha: boolean;
}

// EntradaElevacionCañon describe las direcciones activas para subir o bajar el cañón
export interface EntradaElevacionCañon {
  subirCañon: boolean;
  bajarCañon: boolean;
}

// Tanque administra el subárbol jerárquico del jugador, sus transformaciones locales y sus barras de fuerza
export class Tanque {
  nodoBase: NodoEscena;
  mallaBase: NodoEscena;
  barrasFuerza: NodoEscena[];
  nodoTorreta: NodoEscena;
  mallaTorreta: NodoEscena;
  nodoPivoteCañon: NodoEscena;
  mallaCañon: NodoEscena;
  nodoPuntaCañon: NodoEscena;

  x: number;
  z: number;
  anguloBase: number;
  anguloTorreta: number;
  anguloCañon: number;
  fuerza: number;

  // Construye el subárbol Base -> Torreta -> Cañón con sus mallas, pivotes y estado inicial
  constructor(geometriaCubo: GeometriaNodo, geometriaCañon: GeometriaNodo) {
    this.nodoBase = new NodoEscena('nodoBase');

    this.mallaBase = new NodoEscena('mallaBase', geometriaCubo);
    this.mallaBase.establecerColor(TURRET_COLOR);
    this.mallaBase.establecerPosicion(...OFFSET_MALLA_BASE_TANQUE);
    this.mallaBase.establecerEscala(...ESCALA_BASE_TANQUE);
    this.nodoBase.agregarHijo(this.mallaBase);

    this.barrasFuerza = [];
    for (let i = 0; i < CANTIDAD_BARRAS_FUERZA; i++) {
      const barra = new NodoEscena(`barraFuerza${i + 1}`, geometriaCubo);
      const yBarra = OFFSET_BARRA_FUERZA_INICIAL[1] + i * PASO_Y_BARRA_FUERZA;
      barra.establecerPosicion(OFFSET_BARRA_FUERZA_INICIAL[0], yBarra, OFFSET_BARRA_FUERZA_INICIAL[2]);
      barra.establecerEscala(...ESCALA_BARRA_FUERZA);
      this.barrasFuerza.push(barra);
      this.nodoBase.agregarHijo(barra);
    }

    this.nodoTorreta = new NodoEscena('nodoTorreta');
    this.nodoTorreta.establecerPosicion(...OFFSET_PIVOTE_TORRETA);
    this.nodoBase.agregarHijo(this.nodoTorreta);

    this.mallaTorreta = new NodoEscena('mallaTorreta', geometriaCubo);
    this.mallaTorreta.establecerColor(TURRET_COLOR);
    this.mallaTorreta.establecerPosicion(...OFFSET_MALLA_TORRETA);
    this.mallaTorreta.establecerEscala(...ESCALA_TORRETA);
    this.nodoTorreta.agregarHijo(this.mallaTorreta);

    this.nodoPivoteCañon = new NodoEscena('nodoPivoteCañon');
    this.nodoPivoteCañon.establecerPosicion(...OFFSET_PIVOTE_CAÑON);
    this.nodoTorreta.agregarHijo(this.nodoPivoteCañon);

    this.mallaCañon = new NodoEscena('mallaCañon', geometriaCañon);
    this.mallaCañon.establecerColor(TURRET_COLOR);
    this.mallaCañon.establecerPosicion(...OFFSET_MALLA_CAÑON);
    this.mallaCañon.establecerEscala(...ESCALA_CAÑON);
    this.nodoPivoteCañon.agregarHijo(this.mallaCañon);

    this.nodoPuntaCañon = new NodoEscena('nodoPuntaCañon');
    this.nodoPuntaCañon.establecerPosicion(...OFFSET_PUNTA_CAÑON);
    this.nodoPivoteCañon.agregarHijo(this.nodoPuntaCañon);

    this.x = 0;
    this.z = 0;
    this.anguloBase = 0;
    this.anguloTorreta = 0;
    this.anguloCañon = ANGULO_CAÑON_INICIAL_RAD;
    this.fuerza = 1;

    this.sincronizarTransformaciones();
    this.establecerFuerza(this.fuerza);
  }

  // Aplica la posición y rotaciones actuales sobre los nodos jerárquicos del tanque
  private sincronizarTransformaciones(): void {
    this.nodoBase.establecerPosicion(this.x, ALTURA_RUEDAS, this.z);
    this.nodoBase.establecerRotacion(0, this.anguloBase, 0);
    this.nodoTorreta.establecerRotacion(0, this.anguloTorreta, 0);
    this.nodoPivoteCañon.establecerRotacion(this.anguloCañon, 0, 0);
  }

  // Actualiza posición y rotación de la base usando entrada WASD y límites del suelo.
  actualizarMovimiento(entrada: EntradaMovimientoBase, dt: number): void {
    let giro = 0;
    if (entrada.izquierda) giro += 1;
    if (entrada.derecha) giro -= 1;

    if (giro !== 0) {
      this.anguloBase += giro * VELOCIDAD_GIRO_TANQUE_RAD * dt;
    }

    let avance = 0;
    if (entrada.adelante) avance += 1;
    if (entrada.atras) avance -= 1;

    if (avance !== 0) {
      const distancia = avance * VELOCIDAD_DESPLAZAMIENTO_TANQUE * dt;
      const frenteX = -Math.sin(this.anguloBase);
      const frenteZ = -Math.cos(this.anguloBase);
      this.x = limitar(this.x + frenteX * distancia, LIMITE_SUELO_X_MIN, LIMITE_SUELO_X_MAX);
      this.z = limitar(this.z + frenteZ * distancia, LIMITE_SUELO_Z_MIN, LIMITE_SUELO_Z_MAX);
    }

    this.nodoBase.posicion[0] = this.x;
    this.nodoBase.posicion[2] = this.z;
    this.nodoBase.rotacion[1] = this.anguloBase;
  }

  // Actualiza el ángulo local en Y de la torreta según la entrada
  actualizarTorreta(entrada: EntradaRotacionTorreta, dt: number): void {
    let giro = 0;
    if (entrada.torretaIzquierda) giro += 1;
    if (entrada.torretaDerecha) giro -= 1;

    if (giro !== 0) {
      this.anguloTorreta += giro * VELOCIDAD_GIRO_TORRETA_RAD * dt;
    }

    this.nodoTorreta.rotacion[1] = this.anguloTorreta;
  }

  // Actualiza la elevación del cañón en X dentro de sus límites seguros
  actualizarCañon(entrada: EntradaElevacionCañon, dt: number): void {
    let elevacion = 0;
    if (entrada.subirCañon) elevacion += 1;
    if (entrada.bajarCañon) elevacion -= 1;

    if (elevacion !== 0) {
      const nuevoAngulo = this.anguloCañon + elevacion * VELOCIDAD_ELEVACION_CAÑON_RAD * dt;
      this.anguloCañon = limitar(nuevoAngulo, ANGULO_CAÑON_MIN_RAD, ANGULO_CAÑON_MAX_RAD);
    }

    this.nodoPivoteCañon.rotacion[0] = this.anguloCañon;
  }

  // Devuelve el ángulo de elevación actual del cañón en grados
  obtenerAnguloCañonGrados(): number {
    return (this.anguloCañon * 180) / Math.PI;
  }

  // Establece la posición del tanque en el suelo dentro de los límites seguros
  establecerPosicion(x: number, z: number): void {
    this.x = limitar(x, LIMITE_SUELO_X_MIN, LIMITE_SUELO_X_MAX);
    this.z = limitar(z, LIMITE_SUELO_Z_MIN, LIMITE_SUELO_Z_MAX);
    this.sincronizarTransformaciones();
  }

  // Desplaza el tanque hacia adelante o atrás según la orientación actual de la base
  avanzar(direccion: number, dt: number): void {
    const paso = direccion * VELOCIDAD_DESPLAZAMIENTO_TANQUE * dt;
    const nuevoX = this.x - Math.sin(this.anguloBase) * paso;
    const nuevoZ = this.z - Math.cos(this.anguloBase) * paso;
    this.establecerPosicion(nuevoX, nuevoZ);
  }

  // Rota la base del tanque alrededor del eje vertical Y
  girarBase(direccion: number, dt: number): void {
    this.anguloBase += direccion * VELOCIDAD_GIRO_TANQUE_RAD * dt;
    this.sincronizarTransformaciones();
  }

  // Rota la torreta de forma independiente sobre la base en el eje Y
  girarTorreta(direccion: number, dt: number): void {
    this.anguloTorreta += direccion * VELOCIDAD_GIRO_TORRETA_RAD * dt;
    this.nodoTorreta.rotacion[1] = this.anguloTorreta;
  }

  // Inclina el cañón en el eje X respetando los ángulos mínimo y máximo
  elevarCañon(direccion: number, dt: number): void {
    const nuevoAngulo = this.anguloCañon + direccion * VELOCIDAD_ELEVACION_CAÑON_RAD * dt;
    this.anguloCañon = limitar(nuevoAngulo, ANGULO_CAÑON_MIN_RAD, ANGULO_CAÑON_MAX_RAD);
    this.nodoPivoteCañon.rotacion[0] = this.anguloCañon;
  }

  // Actualiza el nivel de fuerza y el color de cada barra indicadora
  establecerFuerza(nivel: number): void {
    this.fuerza = limitar(Math.round(nivel), 1, CANTIDAD_BARRAS_FUERZA);
    for (let i = 0; i < this.barrasFuerza.length; i++) {
      const encendida = i + 1 <= this.fuerza;
      this.barrasFuerza[i].establecerColor(encendida ? BARRA_ENCENDIDA : BARRA_APAGADA);
    }
  }

  // Restablece la posición, los ángulos y la fuerza inicial del tanque
  reiniciar(): void {
    this.x = 0;
    this.z = 0;
    this.anguloBase = 0;
    this.anguloTorreta = 0;
    this.anguloCañon = ANGULO_CAÑON_INICIAL_RAD;
    this.sincronizarTransformaciones();
    this.establecerFuerza(1);
  }

  // Calcula y devuelve la posición actual de la punta del cañón en mundo
  obtenerPosicionPuntaMundo(): vec3 {
    const posicion = vec3.create();
    vec3.transformMat4(posicion, [0, 0, 0], this.nodoPuntaCañon.matrizMundo);
    return posicion;
  }

  // Calcula y devuelve el vector unitario hacia donde apunta el cañón en mundo
  obtenerDireccionCañonMundo(): vec3 {
    const pivoteMundo = vec3.create();
    const puntaMundo = this.obtenerPosicionPuntaMundo();
    vec3.transformMat4(pivoteMundo, [0, 0, 0], this.nodoPivoteCañon.matrizMundo);

    const direccion = vec3.create();
    vec3.subtract(direccion, puntaMundo, pivoteMundo);
    vec3.normalize(direccion, direccion);
    return direccion;
  }

  // Construye y devuelve la caja AABB del tanque con semi-ancho simétrico en XZ
  obtenerCajaAABB(): CajaAABB {
    // Suma la altura de la base y la torreta para cubrir todo el tanque
    const altoTotal = ALTURA_RUEDAS + ALTO_BASE_TANQUE + ALTO_TORRETA;
    // Usa el mayor semi-ancho horizontal para evitar enganches al girar junto a paredes
    const semiAnchoXZ = Math.max(ANCHO_BASE_TANQUE, LARGO_BASE_TANQUE) / 2;

    return {
      centro: [this.x, altoTotal / 2, this.z],
      mitadTamaño: [semiAnchoXZ, altoTotal / 2, semiAnchoXZ],
    };
  }

  // Resuelve colisiones del tanque contra obstáculos sólidos desplazándolo y respetando los límites del suelo
  resolverColisiones(obstaculos: readonly ObstaculoColisionable[]): void {
    for (const obstaculo of obstaculos) {
      // Omite los obstáculos no sólidos que no bloquean el paso
      if (obstaculo.solido !== true) continue;

      // Comprueba si la caja actual del tanque se solapa con el obstáculo
      const [colisiona, correccion] = detectarColisionAABB(this.obtenerCajaAABB(), obstaculo.caja);

      if (colisiona) {
        // Aplica la corrección horizontal y vuelve a acotar la posición en el suelo
        this.x = limitar(this.x + correccion[0], LIMITE_SUELO_X_MIN, LIMITE_SUELO_X_MAX);
        this.z = limitar(this.z + correccion[2], LIMITE_SUELO_Z_MIN, LIMITE_SUELO_Z_MAX);

        // Sincroniza la posición horizontal del nodo base en el grafo de escena
        this.nodoBase.posicion[0] = this.x;
        this.nodoBase.posicion[2] = this.z;
      }
    }
  }
}
