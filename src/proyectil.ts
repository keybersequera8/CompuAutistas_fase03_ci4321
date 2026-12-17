// src/proyectil.ts: define la clase Proyectil y su posicionamiento en el punto de montaje
// Usado por el ciclo principal en main.ts para gestionar y renderizar la bala

import { vec3, type ReadonlyMat4 } from 'gl-matrix';
// Importa las constantes físicas de gravedad y rapidez según nivel de fuerza
import { GRAVEDAD, RAPIDEZ_FUERZA } from './constants';
// Importa la clase Tiempo para consultar el delta del ciclo de juego
import { Tiempo } from './tiempo';

// Representa los estados posibles del proyectil durante la partida
export type EstadoProyectil = 'disponible' | 'en_vuelo';

// Umbral mínimo de longitud para normalizar la dirección sin dividir por cero
const UMBRAL_LONGITUD = 1e-6;

// La clase Proyectil gestiona el estado, poisición y el anclaje de la esfera a la punta
// del cańon antes del lanzamiento

export class Proyectil {
    // Almacena las coordenadas (x, y, z) actuales en el espacio del mundo
    public posicion: vec3;

    // Indica si el proyectil está lista para ser disparado o si ya está en el aire
    public estado: EstadoProyectil;

    // Almacena el vector de velocidad inicial fijo al momento de disparar
    velocidadInicial: [number, number, number] = [0, 0, 0];
    // Guarda las coordenadas de origen donde inició el disparo actual
    posicionInicial: [number, number, number] = [0, 0, 0];

    // Almacena la magnitud escalar de la velocidad al momento del disparo
    public rapidez: number = 0;
    // Almacena el vector unitario de dirección del disparo en 3D
    public direccion: vec3 = vec3.fromValues(0, 0, 0);
    // Registra la velocidad vertical actual afectada por la aceleración de la gravedad
    public velocidadY: number = 0;

    // Inicializa un nuevo proyectil en el origen con estado "disponible"
    constructor() {
        this.posicion = vec3.fromValues(0, 0, 0);
        this.estado = 'disponible';
    }

    // Actualiza la posición del proyectil usando la matriz de mundo de la punta del cañón
    public actualizarEnReposo(matrizPuntaCañon: ReadonlyMat4): void {
        // Evita recalcular el anclaje si la bala ya fue disparada
        if (this.estado !== 'disponible') return;

        // Extrae la posición mundial de la boca del cañón
        vec3.transformMat4(this.posicion, [0, 0, 0], matrizPuntaCañon);
    }

    // Calcula posición y dirección inicial desde la matriz de mundo de la punta del cañón
    disparar(matrizPuntaCañon: ReadonlyMat4, nivelFuerza: number): void {
        // Ignora la orden si ya existe un proyectil en el aire
        if (this.estado !== 'disponible') return;

        // Crea una copia independiente de la posición de salida desde la punta
        const posicionSalida = vec3.create();
        vec3.transformMat4(posicionSalida, [0, 0, 0], matrizPuntaCañon);
        this.posicion = posicionSalida;

        // Marca el proyectil como no disponible durante su trayectoria en vuelo
        this.estado = 'en_vuelo';

        // Fija la posición de salida copiando las coordenadas actuales del tubo
        this.posicionInicial = [
            this.posicion[0],
            this.posicion[1],
            this.posicion[2],
        ];

        // Acota el nivel de fuerza al rango válido para evitar valores indefinidos
        const nivelValido = Number.isFinite(nivelFuerza) ? Math.floor(nivelFuerza) : 1;
        const nivelAcotado = Math.min(Math.max(nivelValido, 1), RAPIDEZ_FUERZA.length);
        this.rapidez = RAPIDEZ_FUERZA[nivelAcotado - 1];

        // Extrae el eje frontal -Z y normaliza solo si supera el umbral seguro
        const direccionSalida = vec3.fromValues(
            -matrizPuntaCañon[8],
            -matrizPuntaCañon[9],
            -matrizPuntaCañon[10]
        );
        if (vec3.length(direccionSalida) > UMBRAL_LONGITUD) {
            vec3.normalize(direccionSalida, direccionSalida);
        } else {
            // Usa dirección segura hacia -Z cuando el vector extraído es nulo
            vec3.set(direccionSalida, 0, 0, -1);
        }
        this.direccion = direccionSalida;

        // Calcula y guarda las componentes del vector velocidad inicial en 3D
        this.velocidadInicial = [
            this.direccion[0] * this.rapidez,
            this.direccion[1] * this.rapidez,
            this.direccion[2] * this.rapidez,
        ];

        // Inicializa la velocidad vertical para aplicarle gravedad en cada cuadro
        this.velocidadY = this.velocidadInicial[1];
    }

    // Restablece el proyectil como disponible y lo ubica en la punta del cañón
    public reiniciar(matrizPuntaCañon: ReadonlyMat4): void {
        // Restablece el estado para permitir un nuevo disparo
        this.estado = 'disponible';
        // Reinicia la rapidez escalar a cero
        this.rapidez = 0;
        // Limpia la velocidad vertical acululada por la gravedad
        this.velocidadY = 0;
        // Limpia las componentes del vector de velocidad inicial
        this.velocidadInicial = [0, 0, 0];
        // Limpia el vector unitario de dirección del disparo
        vec3.set(this.direccion, 0, 0, 0);
        // Posiciona nuevamente la esfera en la punta del tubo
        this.actualizarEnReposo(matrizPuntaCañon);
    }

    // Calcula y actualiza la posición parabólica del proyectil usando el tiempo delta
    public actualizar(t: Tiempo): void {
        // Ignora la actualización física si el proyectil no está volando
        if (this.estado !== 'en_vuelo') return;

        // Multiplica primero los escalares para optimizar el cálculo del desplazamiento
        const desplazamiento = this.rapidez * t.delta;

        // Avanza la posición en X y Z multiplicando escalar por dirección
        this.posicion[0] += desplazamiento * this.direccion[0];
        this.posicion[2] += desplazamiento * this.direccion[2];

        // Actualiza la posición vertical y aplica la aceleración de la gravedad
        this.posicion[1] += this.velocidadY * t.delta + 0.5 * GRAVEDAD * t.delta * t.delta;
        this.velocidadY += GRAVEDAD * t.delta;
    }
}