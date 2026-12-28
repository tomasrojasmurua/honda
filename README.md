# HONDO

Juego de cartas pixel art para celular, de 2 a 10 jugadores. Baja, captura criaturas y sube a tiempo.

- **Con amigos:** crea una sala y comparte el código por WhatsApp.
- **Contra la IA:** 1 a 9 rivales, tres niveles. Funciona sin conexión.

## Reglas

1. Los buzos se sumergen de a uno; los demás miran. Cada ronda empieza otro jugador.
2. En tu turno: **bajar** (sacar una carta) o **subir** (asegurar tus puntos).
3. Si sale una criatura que ya tienes, pierdes todo lo de esa inmersión.
4. Con 4 especies distintas tus puntos valen ×2; con 6, ×3; con 8 tocas fondo: ×4 y subes solo.
5. La mejor inmersión de la ronda gana la corona (+10).
6. Gana quien suma más al final de las rondas.

| Especial | Efecto |
| --- | --- |
| Tesoros | Doblón +2, Ánfora +4, Brújula +6, Máscara +8, Cofre +10 e Ídolo +20; suman aparte, sin multiplicarse |
| Burbuja | Perdona una repetida |
| Corriente | 3 cartas seguidas: para ti ahora, o para un rival al empezar su próxima inmersión |
| Pulpo | Roba 10 puntos a quien elijas; quedan en juego hasta que subas |

Hay tantas copias como el número: doce 12, once 11… un solo 1, y un único 0 (la Bota, que no suma pero cuenta como distinta).
Además, 6 tesoros distintos, 3 burbujas, 3 corrientes y 3 pulpos: 94 cartas.
Es un solo mazo para toda la partida: solo se baraja de nuevo cuando se acaba.

## Publicar en GitHub Pages

1. Sube esta carpeta a la rama `main` de un repositorio.
2. En **Settings → Pages → Source**, elige **GitHub Actions**.
3. Cada `push` corre las pruebas y publica.

## Desarrollo

Sin dependencias ni compilación: JavaScript moderno, tal cual. Requiere Node 22.

```sh
npm start         # http://localhost:8080
npm test
npm run relay     # relevos locales; abrir con ?relevo=local
npm run balance   # simula miles de partidas de IA
npm run art       # regenera assets/ (Python con numpy, Pillow y fonttools)
```

| Carpeta | Contenido |
| --- | --- |
| `src/core` | Reglas, IA y ritmo. Funciones puras, sin pantalla ni red |
| `src/session` | Árbitro, partida local y sala online |
| `src/net` | Cliente MQTT mínimo y canal cifrado |
| `src/ui`, `src/gfx`, `src/audio` | Pantallas, océano y sonido sintetizado |
| `tools/art` | Todo el arte, la tipografía y el logo se generan por código |

Para rebalancear, edita `src/core/cards.js`.

## Cómo funciona el modo online

GitHub Pages solo sirve archivos, así que los teléfonos se hablan a través de relevos MQTT públicos
(EMQX y HiveMQ, los dos a la vez por si uno falla). El teléfono de quien crea la sala hace de árbitro.

- Si el anfitrión se va, otro jugador toma su lugar y la partida sigue.
- Si alguien se desconecta, la IA juega por él hasta que vuelva.
- Los mensajes van cifrados con el código de la sala. Es suficiente para jugar entre amigos, pero el código es corto:
  no es un canal para datos sensibles.
- Los relevos públicos son gratuitos y sin garantía. Para mucho tráfico, usa uno propio cambiando `src/config.js`.

Al publicar un cambio, sube `VERSION` en `src/config.js` y `CACHE` en `sw.js`: así una sala nunca mezcla versiones.

## Muestra de estilos

`muestra/` compara el dibujo actual con dos alternativas. Su arte se genera con `python3 tools/art/sample.py <fuente.ttf>`
(requiere además opencv). No forma parte del juego.

`muestra/3d/` es la versión en Three.js (incluida en `vendor/`, licencia MIT). Las esculturas salen de fórmulas:
`python3 tools/art/models.py && node tools/art/simplify.mjs <repositorio three.js>`.
