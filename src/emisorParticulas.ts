// src/emisorParticulas.ts: emisor de partículas en CPU con Object Pooling, emisión continua y simulación física.

import { vec3 } from 'gl-matrix';
import type { ConfiguracionEmisor, Particula } from './particulasTipos';

// Longitud mínima para normalizar vectores sin dividir por cero.
const UMBRAL_EJE = 1e-6;

// Duración mínima de vida en segundos para evitar divisiones por cero.
const DURACION_MINIMA_VIDA = 0.001;

// Devuelve un número aleatorio uniforme entre los límites mínimo y máximo indicados.
function aleatorioEnRango(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

// EmisorParticulas administra un pool fijo de partículas, su emisión continua y su simulación física por cuadro.
export class EmisorParticulas {
  public readonly configuracion: ConfiguracionEmisor;
  public readonly posicion: vec3;
  public activo: boolean;

  private readonly particulas: Particula[];
  private readonly tamañosIniciales: Float32Array;
  private readonly capacidadMaxima: number;

  private readonly ejeCono: vec3;
  private readonly tangenteCono: vec3;
  private readonly bitangenteCono: vec3;
  private anguloCono: number;
  private rapidezMin: number;
  private rapidezMax: number;

  private acumuladorEmision: number;
  private tiempoActivo: number;
  private cursorPool: number;

  // Pre-reserva el pool fijo de partículas y calcula los ejes del cono de emisión.
  constructor(configuracion: ConfiguracionEmisor) {
    this.configuracion = configuracion;
    this.posicion = vec3.fromValues(
      configuracion.posicion[0],
      configuracion.posicion[1],
      configuracion.posicion[2],
    );
    this.activo = configuracion.activo;

    this.capacidadMaxima = Math.max(0, Math.floor(configuracion.maxParticulas));
    this.particulas = new Array<Particula>(this.capacidadMaxima);
    this.tamañosIniciales = new Float32Array(this.capacidadMaxima);

    for (let i = 0; i < this.capacidadMaxima; i++) {
      this.particulas[i] = {
        activa: false,
        posicion: vec3.create(),
        velocidad: vec3.create(),
        color: [0, 0, 0, 0],
        tamaño: 0,
        edad: 0,
        duracionTotal: 1,
      };
    }

    this.ejeCono = vec3.fromValues(0, 1, 0);
    this.tangenteCono = vec3.fromValues(1, 0, 0);
    this.bitangenteCono = vec3.fromValues(0, 0, 1);
    this.anguloCono = Math.PI;
    this.rapidezMin = 0;
    this.rapidezMax = 0;

    this.acumuladorEmision = 0;
    this.tiempoActivo = 0;
    this.cursorPool = 0;

    this.calcularParametrosCono();
  }

  // Devuelve el arreglo fijo de partículas del emisor para inspección o renderizado.
  public obtenerParticulas(): readonly Particula[] {
    return this.particulas;
  }

  // Actualiza la posición de origen del emisor en el mundo sin reservar memoria.
  public establecerPosicion(x: number, y: number, z: number): void {
    vec3.set(this.posicion, x, y, z);
  }

  // Activa la emisión automática de partículas y reinicia el reloj del emisor.
  public encender(): void {
    this.activo = true;
    this.tiempoActivo = 0;
    this.acumuladorEmision = 0;
  }

  // Detiene la emisión automática permitiendo que las partículas activas terminen su vida.
  public apagar(): void {
    this.activo = false;
  }

  // Desactiva todas las partículas del pool y restablece los contadores del emisor.
  public reiniciar(): void {
    for (let i = 0; i < this.capacidadMaxima; i++) {
      this.particulas[i].activa = false;
      this.particulas[i].edad = 0;
    }
    this.acumuladorEmision = 0;
    this.tiempoActivo = 0;
    this.cursorPool = 0;
    this.activo = this.configuracion.activo;
  }

  // Activa de inmediato hasta la cantidad solicitada de partículas recicladas del pool.
  public emitirRafaga(cantidad: number): void {
    const total = Math.max(0, Math.floor(cantidad));
    for (let i = 0; i < total; i++) {
      if (!this.emitirUnaParticula()) {
        break;
      }
    }
  }

  // Simula las partículas activas con el delta en segundos y emite nuevas según la tasa.
  public actualizar(dt: number): void {
    if (!Number.isFinite(dt) || dt <= 0) {
      return;
    }

    const gravedad = this.configuracion.gravedad;
    const colorInicial = this.configuracion.colorInicial;
    const colorFinal = this.configuracion.colorFinal;

    // Actualiza física, tamaño y color de las partículas vivas sin crear objetos.
    for (let i = 0; i < this.capacidadMaxima; i++) {
      const particula = this.particulas[i];
      if (!particula.activa) {
        continue;
      }

      particula.edad += dt;
      if (particula.edad >= particula.duracionTotal) {
        particula.activa = false;
        continue;
      }

      particula.velocidad[1] += gravedad * dt;
      particula.posicion[0] += particula.velocidad[0] * dt;
      particula.posicion[1] += particula.velocidad[1] * dt;
      particula.posicion[2] += particula.velocidad[2] * dt;

      const progreso = particula.edad / particula.duracionTotal;
      particula.tamaño = this.tamañosIniciales[i] * (1 - progreso);

      particula.color[0] = colorInicial[0] + (colorFinal[0] - colorInicial[0]) * progreso;
      particula.color[1] = colorInicial[1] + (colorFinal[1] - colorInicial[1]) * progreso;
      particula.color[2] = colorInicial[2] + (colorFinal[2] - colorInicial[2]) * progreso;
      particula.color[3] = colorInicial[3] + (colorFinal[3] - colorInicial[3]) * progreso;
    }

    // Controla la duración del emisor y acumula la emisión continua por cuadro.
    if (!this.activo) {
      return;
    }

    if (this.configuracion.duracionEmisor !== null) {
      this.tiempoActivo += dt;
      if (this.tiempoActivo >= this.configuracion.duracionEmisor) {
        this.activo = false;
        return;
      }
    }

    if (this.configuracion.tasaEmision <= 0) {
      return;
    }

    this.acumuladorEmision += this.configuracion.tasaEmision * dt;
    const porEmitir = Math.floor(this.acumuladorEmision);
    if (porEmitir > 0) {
      this.acumuladorEmision -= porEmitir;
      for (let i = 0; i < porEmitir; i++) {
        if (!this.emitirUnaParticula()) {
          break;
        }
      }
    }
  }

  // Calcula eje, base ortonormal, ángulo del cono y rapidez desde rangoVelocidad.
  private calcularParametrosCono(): void {
    const minVel = this.configuracion.rangoVelocidad.min;
    const maxVel = this.configuracion.rangoVelocidad.max;

    const cx = (minVel[0] + maxVel[0]) * 0.5;
    const cy = (minVel[1] + maxVel[1]) * 0.5;
    const cz = (minVel[2] + maxVel[2]) * 0.5;

    const hx = Math.abs(maxVel[0] - minVel[0]) * 0.5;
    const hy = Math.abs(maxVel[1] - minVel[1]) * 0.5;
    const hz = Math.abs(maxVel[2] - minVel[2]) * 0.5;

    const rapidezCentro = Math.hypot(cx, cy, cz);
    if (rapidezCentro > UMBRAL_EJE) {
      const ex = cx / rapidezCentro;
      const ey = cy / rapidezCentro;
      const ez = cz / rapidezCentro;
      vec3.set(this.ejeCono, ex, ey, ez);

      const hAxial = Math.abs(hx * ex) + Math.abs(hy * ey) + Math.abs(hz * ez);
      const hTotalSq = hx * hx + hy * hy + hz * hz;
      const hLateral = Math.sqrt(Math.max(0, hTotalSq - hAxial * hAxial));

      this.anguloCono = Math.atan2(hLateral, rapidezCentro);
      this.rapidezMin = Math.max(0, rapidezCentro - hAxial);
      this.rapidezMax = rapidezCentro + hAxial;
    } else {
      vec3.set(this.ejeCono, 0, 1, 0);
      this.anguloCono = Math.PI;
      this.rapidezMin = 0;
      this.rapidezMax = Math.max(hx, hy, hz);
    }

    // Construye dos ejes perpendiculares al eje del cono evitando colinealidad.
    if (Math.abs(this.ejeCono[1]) > 0.99) {
      vec3.set(this.tangenteCono, 1, 0, 0);
    } else {
      vec3.set(this.tangenteCono, 0, 1, 0);
    }
    vec3.cross(this.bitangenteCono, this.ejeCono, this.tangenteCono);
    vec3.normalize(this.bitangenteCono, this.bitangenteCono);
    vec3.cross(this.tangenteCono, this.bitangenteCono, this.ejeCono);
    vec3.normalize(this.tangenteCono, this.tangenteCono);
  }

  // Recicla una partícula inactiva del pool y devuelve falso si está lleno.
  private emitirUnaParticula(): boolean {
    const indice = this.buscarIndiceInactivo();
    if (indice === -1) {
      return false;
    }
    this.inicializarParticula(this.particulas[indice], indice);
    return true;
  }

  // Busca el siguiente índice inactivo en el pool circular y devuelve -1 si no existe.
  private buscarIndiceInactivo(): number {
    for (let intentos = 0; intentos < this.capacidadMaxima; intentos++) {
      const indice = (this.cursorPool + intentos) % this.capacidadMaxima;
      if (!this.particulas[indice].activa) {
        this.cursorPool = (indice + 1) % this.capacidadMaxima;
        return indice;
      }
    }
    return -1;
  }

  // Sobrescribe posición, velocidad en cono, tamaño, color y vida sobre una partícula reciclada.
  private inicializarParticula(particula: Particula, indice: number): void {
    let px = this.posicion[0];
    let py = this.posicion[1];
    let pz = this.posicion[2];

    const dispersion = this.configuracion.rangoDispersion;
    if (dispersion !== undefined) {
      px += aleatorioEnRango(dispersion.min[0], dispersion.max[0]);
      py += aleatorioEnRango(dispersion.min[1], dispersion.max[1]);
      pz += aleatorioEnRango(dispersion.min[2], dispersion.max[2]);
    }
    vec3.set(particula.posicion, px, py, pz);

    // Muestrea una dirección aleatoria uniforme dentro del cono de emisión.
    const cosMin = Math.cos(this.anguloCono);
    const cosTheta = cosMin + Math.random() * (1 - cosMin);
    const sinTheta = Math.sqrt(Math.max(0, 1 - cosTheta * cosTheta));
    const phi = Math.random() * Math.PI * 2;
    const cosPhi = Math.cos(phi);
    const sinPhi = Math.sin(phi);

    const dx =
      this.tangenteCono[0] * sinTheta * cosPhi +
      this.bitangenteCono[0] * sinTheta * sinPhi +
      this.ejeCono[0] * cosTheta;
    const dy =
      this.tangenteCono[1] * sinTheta * cosPhi +
      this.bitangenteCono[1] * sinTheta * sinPhi +
      this.ejeCono[1] * cosTheta;
    const dz =
      this.tangenteCono[2] * sinTheta * cosPhi +
      this.bitangenteCono[2] * sinTheta * sinPhi +
      this.ejeCono[2] * cosTheta;

    const rapidez = aleatorioEnRango(this.rapidezMin, this.rapidezMax);
    vec3.set(particula.velocidad, dx * rapidez, dy * rapidez, dz * rapidez);

    const tamañoInicial = Math.max(
      0,
      aleatorioEnRango(this.configuracion.rangoTamaño.min, this.configuracion.rangoTamaño.max),
    );
    this.tamañosIniciales[indice] = tamañoInicial;
    particula.tamaño = tamañoInicial;

    const colorInicial = this.configuracion.colorInicial;
    particula.color[0] = colorInicial[0];
    particula.color[1] = colorInicial[1];
    particula.color[2] = colorInicial[2];
    particula.color[3] = colorInicial[3];

    const duracion = aleatorioEnRango(
      this.configuracion.rangoTiempoVida.min,
      this.configuracion.rangoTiempoVida.max,
    );
    particula.duracionTotal = Math.max(DURACION_MINIMA_VIDA, duracion);
    particula.edad = 0;
    particula.activa = true;
  }
}
