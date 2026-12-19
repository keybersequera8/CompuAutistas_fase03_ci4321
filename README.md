# Fase 3: Partículas

Fase 3 del proyecto de Computación Gráfica I (CI-4321)

## Integrantes

* Gabriel Noe Orejarena Saez
* Keyber Yosnar Sequera Avendaño

## Instrucciones para correr el proyecto

Tienes que tener instalado Node.js y npm.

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
* **G:** Para hacer girar la cámara alrededor del tanque en tercera persona o en la vista cenital. Puedes salir del giro dandole a la G de nuevo o a cualquier otra tecla.
* **Z:** Para activar o desactivar la lluvia en la vista cenital.
* **X:** Para activar o desactivar el humo en la vista cenital.
* **I:** Para probar las partículas de impacto sin tener que darle a un objetivo.

## De qué trata el juego

La idea que tuvimos desde la fase 2 fue que en primera y tercera persona todo se viera alegre y colorido, pero que al cambiar a la vista cenital pudiéramos ver lo que realmente está pasando.

Podemos mover el tanque por el escenario, girar la torreta, ajustar el cañón y cambiar la fuerza con la que disparamos para darle a los 3 objetivos. Cada uno nos da 100 puntos.

## Cámaras

* **Tercera persona:** Se ve el tanque desde atrás y la cámara lo sigue mientras nos movemos.
* **Vista cenital:** Se ve el escenario desde arriba y se muestra la otra realidad del juego.
* **Primera persona:** Se ve desde la perspectiva de punta del cañón del tanque y sale una mira que nos ayuda a apuntar.

## Cambios con respecto a la Fase 2

En esta tercera fase mas que nada pusimos 4 tipos de efectos de partículas al juego:

* **Impactos:** Cuando le damos a un objetivo salen chispas y un destello en el punto donde choca el proyectil. También podemos probar este efecto con la tecla I.

* **Estela:** Al disparar, el proyectil va dejando una estela de humo con unas partículas brillantes. Cuando choca, deja de emitir partículas y las que quedaban se van desvaneciendo.

* **Lluvia:** Agregamos unos aspersores que sueltan gotas en el escenario cuando estamos en la vista cenital, simulando la lluvia.

* **Humo:** En la vista cenital también hay humo azul verdoso repartido por el escenario, pero sin salirse de los limites (osea de la caja de vidrio).

Para los impactos y la estela usamos el mismo sistema de partículas, pero con emisores y parámetros diferentes. Las partículas se guardan en un arreglo y las vamos reusando en vez de crear y borrar objetos a cada rato.

También usamos billboards esféricos para que las partículas estén orientadas hacia la cámara. El humo del escenario y la lluvia tienen sus propios sistemas.

Aparte de las partículas también hicimos varios cambios visuales:

* Pusimos una caja de vidrio alrededor del escenario.
* Pusimos focos y gradas con espectadores.
* Pusimos más personajes y objetos en el escenario.
* Añadimos las ruedas al tanque.
* Cambiamos la apariencia del proyectil según la cámara.
* Ajustamos la cámara cenital (ahora esta ligeramente mas inclinada) para que se puedan apreciar mejor los modelos.
* Añadimos música para la vista cenital.
* Cambiamos la textura del piso según la cámara.
* Le pusimos manchas de sangre a las ruedas del tanque en la vista cenital.

Todo el escenario y la interfaz los dibujamos con WebGL2, usando el módulo FixedFunction.

## Recursos utilizados

* FixedFunction y ejemplos del profesor: https://github.com/jorge-codes/computer-graphics-usb
* Texturas de piel y madera (Skin 0001, Wood 0049 y Wood 0062): https://www.texturecan.com
* Textura de la manzana: Food 0006.
* Textura de los guantes: Fabric001.
* Música: A Hippo Called Hubert - Joe Griffiths.
* Sonido de respiración: Scary Breathing And Heartbeat Sound Effects - Scary Sound Effects.
* Música de la vista cenital: joker.mp3.
* Las texturas de las partículas las generamos desde el propio código.