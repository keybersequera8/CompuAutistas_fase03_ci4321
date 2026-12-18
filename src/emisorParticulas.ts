// src/emisorParticulas.ts: emisor de partículas en CPU con Object Pooling, emisión continua, ráfagas y control de ciclo.

import { vec3, type ReadonlyVec3 } from 'gl-matrix';
import type { ConfiguracionEmisor, ModoBillboard, Particula } from './particulasTipos';

// Longitud mínima para normalizar vectores sin dividir por cero.
const UMBRAL_EJE = 1e-6;

// Duración mínima de vida en segundos para evitar divisiones por cero.
const DURACION_MINIMA_VIDA = 0.001;

// Parámetros opcionales de posición y dirección para orientar una ráfaga puntual de partículas.
export interface OpcionesRafaga {
  // Posición temporal en el mundo desde donde nace la ráfaga.
  posicion?: ReadonlyVec3;
  // Dirección o normal base hacia donde se orienta la ráfaga.
  direccion?: ReadonlyVec3;
}

// Devuelve un número aleatorio uniforme entre los límites mínimo y máximo indicados.
function aleatorioEnRango(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

// EmisorParticulas administra un pool fijo de partículas, su emisión continua, ráfagas y simulación física por cuadro.
export class EmisorParticulas {
  public readonly configuracion: ConfiguracionEmisor;
  public readonly posicion: vec3;
  public encendido: boolean;

  private readonly particulas: Particula[];
  private readonly tamañosIniciales: Float32Array;
  private readonly capacidadMaxima: number;

  private readonly ejeCono: vec3;
  private readonly tangenteCono: vec3;
  private readonly bitangenteCono: vec3;
  private readonly ejeRafaga: vec3;
  private readonly tangenteRafaga: vec3;
  private readonly bitangenteRafaga: vec3;
  private anguloCono: number;
  private rapidezMin: number;
  private rapidezMax: number;

  private acumuladorEmision: number;
  private tiempoActivo: number;
  private cursorPool: number;

  // Pre-reserva el pool fijo de partículas y prepara los ejes del cono de emisión.
  constructor(configuracion: ConfiguracionEmisor) {
    // Copia la configuración con relación de aspecto 1 por defecto para evitar mutaciones externas.
    const relacion = configuracion.relacionAspecto;
    const relacionAspecto =
      relacion !== undefined && Number.isFinite(relacion) && relacion > 0 ? relacion : 1;
    this.configuracion = {
      ...configuracion,
      relacionAspecto,
    };
    this.posicion = vec3.fromValues(
      configuracion.posicion[0],
      configuracion.posicion[1],
      configuracion.posicion[2],
    );
    this.encendido = configuracion.activo;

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
    this.ejeRafaga = vec3.fromValues(0, 1, 0);
    this.tangenteRafaga = vec3.fromValues(1, 0, 0);
    this.bitangenteRafaga = vec3.fromValues(0, 0, 1);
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

  // Copia la nueva posición de origen para futuras partículas sin afectar las ya emitidas.
  public establecerPosicion(posicion: ReadonlyVec3): void {
    vec3.set(this.posicion, posicion[0], posicion[1], posicion[2]);
  }

  // Devuelve el modo de billboard actual usado por las partículas del emisor.
  public obtenerModoBillboard(): ModoBillboard {
    return this.configuracion.modoBillboard;
  }

  // Cambia el modo de billboard del emisor entre orientación esférica y cilíndrica.
  public establecerModoBillboard(modo: ModoBillboard): void {
    this.configuracion.modoBillboard = modo;
  }

  // Reanuda la emisión continua limpiando el acumulador para evitar saltos bruscos.
  public encender(): void {
    this.encendido = true;
    this.tiempoActivo = 0;
    this.acumuladorEmision = 0;
  }

  // Detiene el nacimiento de nuevas partículas dejando que las activas mueran naturalmente.
  public apagar(): void {
    this.encendido = false;
    this.acumuladorEmision = 0;
  }

  // Desactiva al instante todas las partículas del pool y reinicia el acumulador de emisión.
  public reiniciar(): void {
    for (let i = 0; i < this.capacidadMaxima; i++) {
      this.particulas[i].activa = false;
      this.particulas[i].edad = 0;
    }
    this.acumuladorEmision = 0;
    this.tiempoActivo = 0;
    this.cursorPool = 0;
    this.encendido = this.configuracion.activo;
  }

  // Activa hasta la cantidad pedida de partículas libres ignorando excesos, incluso si está apagado.
  public emitirRafaga(cantidad: number, opciones?: OpcionesRafaga): void {
    if (!Number.isFinite(cantidad) || cantidad <= 0) {
      return;
    }

    const origen: ReadonlyVec3 = opciones?.posicion ?? this.posicion;
    let eje: ReadonlyVec3 = this.ejeCono;
    let tangente: ReadonlyVec3 = this.tangenteCono;
    let bitangente: ReadonlyVec3 = this.bitangenteCono;

    const direccion = opciones?.direccion;
    if (direccion !== undefined) {
      const longitud = Math.hypot(direccion[0], direccion[1], direccion[2]);
      if (longitud > UMBRAL_EJE) {
        vec3.set(
          this.ejeRafaga,
          direccion[0] / longitud,
          direccion[1] / longitud,
          direccion[2] / longitud,
        );
        this.construirBaseOrtonormal(this.ejeRafaga, this.tangenteRafaga, this.bitangenteRafaga);
        eje = this.ejeRafaga;
        tangente = this.tangenteRafaga;
        bitangente = this.bitangenteRafaga;
      }
    }

    const total = Math.floor(cantidad);
    for (let i = 0; i < total; i++) {
      if (!this.emitirUnaParticula(origen, eje, tangente, bitangente)) {
        break;
      }
    }
  }

  // Simula las partículas activas con el delta en segundos y emite nuevas si está encendido.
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

    // Detiene la emisión continua si el emisor está apagado o agotó su duración.
    if (!this.encendido) {
      return;
    }

    if (this.configuracion.duracionEmisor !== null) {
      this.tiempoActivo += dt;
      if (this.tiempoActivo >= this.configuracion.duracionEmisor) {
        this.encendido = false;
        this.acumuladorEmision = 0;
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
        if (!this.emitirUnaParticula(this.posicion, this.ejeCono, this.tangenteCono, this.bitangenteCono)) {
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

    this.construirBaseOrtonormal(this.ejeCono, this.tangenteCono, this.bitangenteCono);
  }

  // Calcula dos vectores unitarios perpendiculares al eje dado sin reservar memoria.
  private construirBaseOrtonormal(
    eje: ReadonlyVec3,
    tangenteSalida: vec3,
    bitangenteSalida: vec3,
  ): void {
    if (Math.abs(eje[1]) > 0.99) {
      vec3.set(tangenteSalida, 1, 0, 0);
    } else {
      vec3.set(tangenteSalida, 0, 1, 0);
    }
    vec3.cross(bitangenteSalida, eje, tangenteSalida);
    vec3.normalize(bitangenteSalida, bitangenteSalida);
    vec3.cross(tangenteSalida, bitangenteSalida, eje);
    vec3.normalize(tangenteSalida, tangenteSalida);
  }

  // Recicla una partícula inactiva del pool y devuelve falso si está lleno.
  private emitirUnaParticula(
    origen: ReadonlyVec3,
    eje: ReadonlyVec3,
    tangente: ReadonlyVec3,
    bitangente: ReadonlyVec3,
  ): boolean {
    const indice = this.buscarIndiceInactivo();
    if (indice === -1) {
      return false;
    }
    this.inicializarParticula(this.particulas[indice], indice, origen, eje, tangente, bitangente);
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
  private inicializarParticula(
    particula: Particula,
    indice: number,
    origen: ReadonlyVec3,
    eje: ReadonlyVec3,
    tangente: ReadonlyVec3,
    bitangente: ReadonlyVec3,
  ): void {
    let px = origen[0];
    let py = origen[1];
    let pz = origen[2];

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
      tangente[0] * sinTheta * cosPhi +
      bitangente[0] * sinTheta * sinPhi +
      eje[0] * cosTheta;
    const dy =
      tangente[1] * sinTheta * cosPhi +
      bitangente[1] * sinTheta * sinPhi +
      eje[1] * cosTheta;
    const dz =
      tangente[2] * sinTheta * cosPhi +
      bitangente[2] * sinTheta * sinPhi +
      eje[2] * cosTheta;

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
