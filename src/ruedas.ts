import { type Color } from './vendor/ff/ff';
import { NodoEscena, type GeometriaNodo } from './grafoEscena';
import { crearGeometria, texturaPintada } from './aspectoTanque';
import { cargarTexturaDesdeURL } from './texturas';
import { ALTURA_RUEDAS, type Tanque } from './tanque';

// Armamos el prisma
function crearPrisma(gl: WebGL2RenderingContext, perfil: number[][]) {
  const malla = { vertices: [] as number[], indices: [] as number[] };

  function cara(puntos: number[][]) {
    const inicio = malla.vertices.length / 8;
    for (const punto of puntos) {
      malla.vertices.push(...punto);
    }

    malla.indices.push(inicio, inicio + 1, inicio + 2);
    if (puntos.length === 4) {
      malla.indices.push(inicio, inicio + 2, inicio + 3);
    }
  }

  for (let i = 0; i < perfil.length; i++) {
    const [y1, z1] = perfil[i];
    const [y2, z2] = perfil[(i + 1) % perfil.length];
    const dy = y2 - y1;
    const dz = z2 - z1;
    const largo = Math.sqrt(dy * dy + dz * dz);

    // Armamos los lados
    const normal = [0, dz / largo, -dy / largo];
    cara([
      [-0.5, y1, z1, ...normal, 0, 0],
      [-0.5, y2, z2, ...normal, 1, 0],
      [0.5, y2, z2, ...normal, 1, 1],
      [0.5, y1, z1, ...normal, 0, 1]
    ]);

    // Cerramos los 2 lados
    for (const lado of [-1, 1]) {
      const centro = [lado * 0.5, 0, 0, lado, 0, 0, 0.5, 0.5];
      const p = [lado * 0.5, y1, z1, lado, 0, 0, z1 + 0.5, y1 + 0.5];
      const q = [lado * 0.5, y2, z2, lado, 0, 0, z2 + 0.5, y2 + 0.5];
      cara(lado === 1 ? [centro, p, q] : [centro, q, p]);
    }
  }

  return crearGeometria(gl, malla);
}

export function crearRuedas(gl: WebGL2RenderingContext, tanque: Tanque) {
  const circulo: number[][] = [];

  for (let i = 0; i < 16; i++) {
    const a = i * 2 * Math.PI / 16;
    circulo.push([0.5 * Math.cos(a), 0.5 * Math.sin(a)]);
  }

  const rueda = crearPrisma(gl, circulo);
  const oruga = crearPrisma(gl, [
    [0.5, -0.43], [0.5, 0.43], [0.25, 0.5], [-0.25, 0.5],
    [-0.5, 0.43], [-0.5, -0.43], [-0.25, -0.5], [0.25, -0.5]
  ]);

  const fondo = {
    ancho: 1,
    alto: 1,
    pixeles: new Uint8Array([255, 255, 255, 255])
  };

  const texturaRueda = cargarTexturaDesdeURL(gl, '/texturas/rueda.jpg', fondo, 'linear');
  const texturaOruga = cargarTexturaDesdeURL(gl, '/texturas/oruga.jpg', fondo, 'linear');

  // Usamos las mismas manchas del tanque
  function manchar(ruta: string, tipo: 'metal' | 'blanco' | 'oruga') {
    return texturaPintada(gl, ruta, '/texturas/sangre_caja.png',
      (ctx, base, sangre) => {
        const ancho = base.width;
        const alto = base.height;

        if (tipo === 'blanco') {
          ctx.fillStyle = 'white';
          ctx.fillRect(0, 0, ancho, alto);
        } else if (tipo === 'oruga') {
          // Dejamos el color de la cinta sin oscurecer las manchas
          ctx.globalCompositeOperation = 'multiply';
          ctx.fillStyle = 'rgb(46, 69, 97)';
          ctx.fillRect(0, 0, ancho, alto);
          ctx.globalCompositeOperation = 'source-over';
        }

        ctx.globalAlpha = 0.90;
        ctx.drawImage(sangre, 0.04 * ancho, 0.08 * alto,
          0.62 * ancho, 0.62 * alto);
        ctx.drawImage(sangre, 0.57 * ancho, 0.52 * alto,
          0.40 * ancho, 0.40 * alto);
      }
    );
  }

  const ruedaReal = manchar('/texturas/rueda.jpg', 'metal');
  const blancoReal = manchar('/texturas/rueda.jpg', 'blanco');
  const orugaReal = manchar('/texturas/oruga.jpg', 'oruga');

  const cintas: NodoEscena[] = [];
  const ruedasManchadas: NodoEscena[] = [];
  const discosManchados: NodoEscena[] = [];

  for (const lado of [-1, 1]) {
    const soporte = new NodoEscena('oruga' + lado);
    soporte.establecerPosicion(lado * 0.65, -ALTURA_RUEDAS / 2, 0);
    tanque.nodoBase.agregarHijo(soporte);

    function pieza(nombre: string, geo: GeometriaNodo, x: number, z: number,
      ancho: number, alto: number, largo: number, color: Color,
      textura: WebGLTexture | null = null) {

      const nodo = new NodoEscena(nombre, geo);
      nodo.establecerPosicion(lado * x, 0, z);
      nodo.establecerEscala(ancho, alto, largo);
      nodo.establecerColor(color);
      nodo.colorUnlit = color;
      nodo.textura = textura;
      soporte.agregarHijo(nodo);
      return nodo;
    }

    cintas.push(pieza('cinta', oruga, 0, 0, 0.22, ALTURA_RUEDAS, 2,
      [0.18, 0.27, 0.38, 1], texturaOruga));

    // Le ponemos las ruedas
    for (let i = -2; i <= 2; i++) {
      const z = i * 0.38;
      const metal = pieza('rueda', rueda, 0.108, z, 0.035, 0.30, 0.30,
        [1, 1, 1, 1], texturaRueda);
      const blanco = pieza('blanco', rueda, 0.128, z, 0.02, 0.26, 0.26,
        [1, 1, 1, 1]);
      pieza('centro', rueda, 0.14, z, 0.015, 0.105, 0.105, [0.03, 0.03, 0.03, 1]);

      if (lado === -1 ? i !== 0 && i !== 2 : i !== -2 && i !== 1) {
        ruedasManchadas.push(metal);
        discosManchados.push(blanco);
      }
    }
  }

  let vistaAnterior = false;

  return function actualizarRuedas(cenital: boolean) {
    if (cenital === vistaAnterior) return;
    vistaAnterior = cenital;

    for (const nodo of cintas) {
      nodo.textura = cenital ? orugaReal : texturaOruga;
      const color: Color = cenital ? [1, 1, 1, 1] : [0.18, 0.27, 0.38, 1];
      nodo.establecerColor(color);
      nodo.colorUnlit = color;
    }

    for (const nodo of ruedasManchadas) {
      nodo.textura = cenital ? ruedaReal : texturaRueda;
    }

    for (const nodo of discosManchados) {
      nodo.textura = cenital ? blancoReal : null;
    }
  };
}