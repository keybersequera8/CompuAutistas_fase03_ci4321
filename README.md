# Fase 2: Movilidad e interfaces

Fase 2 del proyecto de Computación Gráfica I (CI-4321).

## Integrantes

* Gabriel Noe Orejarena Saez
* Keyber Yosnar Sequera Avendaño

## Instrucciones para correr el proyecto

Debes tener instalado Node.js y npm.

1. Abre la carpeta del proyecto en VS Code.

2. Abre la terminal y ejecuta:

   ```
   npm install
   ```

3. Cuando acabes, ejecuta:

   ```
   npm run dev
   ```

4. Abre Chrome o el navegador que quieras y entra a:

   ```
   http://localhost:5173/
   ```

## Controles

* **W y S:** Para avanzar y retroceder con el tanque.
* **A y D:** Para girar el tanque.
* **Flecha de Arriba y Abajo:** Para subir y bajar el cañón.
* **Flecha Izquierda y Derecha:** Para girar la torreta.
* **1, 2 y 3:** Para cambiar la fuerza del disparo.
* **F:** Para ir cambiando entre los 3 niveles de fuerza.
* **Espacio:** Para disparar el proyectil.
* **C:** Para cambiar de cámara.
* **V:** Para cambiar el color del tanque.
* **R:** Para reiniciar la partida.

## De qué trata el juego

En esta segunda fase podemos mover el tanque por el mapa, girar la torreta y ajustar el cañón y la fuerza del disparo para darle a los 3 objetivos. Cada objetivo nos da 100 puntos.

La idea que tuvimos para el juego fue que en primera y tercera persona todo se vuiera alegre y colorido, pero al cambiar a la vista cenital pudieramos ver una realidad mucho mas oscura.

Por eso hicimos que cosas como el árbol, el títere, el fantasma, las cajas, los objetivos y hasta el propio tanque cambien dependiendo de la cámara en la que estemos.

## Cámaras

* **Tercera persona:** Vemos el tanque desde atrás y la cámara lo sigue mientras nos movemos.
* **Vista cenital:** Vemos el escenario desde arriba y podemos ver su otra apariencia (lo que en realidad esta pasando).
* **Primera persona:** Vemos desde la punta del cañón y aparece una mira que nos ayuda a apuntar.

## Cambios con respecto a la Fase 1

* El tanque se mueve por todo el escenario.
* La torreta rota independientemente de la base.
* 3 cámaras diferentes.
* Interfaz que muestra la cámara, el puntaje y la fuerza del disparo.
* Hay una mira para la cámara en primera persona.
* Árbol de escena para manejar las transformaciones de los objetos.
* Pusimos texturas y nuevos modelos en 3D.
* El tanque choca con los obstáculos.
* Skybox que cambia de color según la cámara.
* Arbustos hechos con billboards cilíndricos sin colisiones.
* El tanque puede cambiar de color.
* Añadimos Música y efectos de sonido que cambian según la cámara.

Todo el escenario y la interfaz los dibujamos con WebGL2, usando el módulo FixedFunction v1.2.

## Recursos utilizados

* FixedFunction y ejemplos del profesor: https://github.com/jorge-codes/computer-graphics-usb
* Texturas de piel y madera (Skin 0001, Wood 0049 y Wood 0062): https://www.texturecan.com
* Textura de la manzana: Food 0006.
* Textura de los guantes: Fabric001.
* Música: A Hippo Called Hubert - Joe Griffiths.
* Sonido de respiración: Scary Breathing And Heartbeat Sound Effects - Scary Sound Effects.


