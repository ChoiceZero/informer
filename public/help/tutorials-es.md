# Tutoriales

## Cambia un documento y pide que lo revisen

1. Abre cualquier documento y elige **Editar**. Los colaboradores ven **Sugerir un cambio** en su lugar. El texto está a la izquierda y el resultado a la derecha.
2. Cambia una frase y elige **Guardar**.
3. Di qué has cambiado. En **Cómo guardar**, elige **Enviar a revisión**. En `main` los colaboradores no eligen: sus cambios van siempre a una revisión.
4. Pulsa **Enviar a revisión** abajo. Ahora estás en la revisión: las líneas verdes son nuevas y las rojas ya no están. Tus compañeros la encuentran en [Revisiones](#/reviews).
5. Un editor elige **Fusionar en main**. Se abre el [Árbol de versiones](#/tree) y muestra cómo tu rama se une a `main`.

## Invita a alguien

1. Como administrador, ve a [Ajustes, Seguridad](#/settings/security).
2. En **Personas**, escribe un nombre, elige un rol y pulsa **Añadir persona**. **Colaborador** va bien para casi todos: sugieren y un editor fusiona.
3. Copia el enlace y envíalo solo a esa persona. Quien lo use primero elige una contraseña, o conecta una cuenta como la de Google si lo activaste.
4. Para cambiar lo que alguien puede hacer, elige otro rol en la lista. Vale al momento.

## Deja que un agente proponga un cambio

1. Ve a [Ajustes, Agentes](#/settings/agents) y copia el comando para Claude Code, o el texto para otros clientes. Pueden hacerlo colaboradores, editores y administradores.
2. Inicia el agente y entra en Informer desde ahí. En Claude Code, escribe `/mcp`. Se abre una página aquí: comprueba quién lo pide y elige **Permitir**. Sin `https` o sin navegador, usa **Crear token**.
3. Pídele al agente: «Lee el documento Welcome en Informer y propón un primer párrafo más claro».
4. Aparece un número junto a **Revisiones**. Abre la revisión para ver el cambio. Una marca cuadrada significa que lo hizo un agente; una redonda, una persona.
5. ¿Aún no está bien? Escribe lo que quieres en **Comentarios** y pide al agente que los lea. Cuando esté bien, elige **Fusionar en main**.

## Publica un sitio y conserva una versión

1. Ve a [Ajustes, Sitio](#/settings/site), activa **Público** junto a `main` y elige **Publicar**. Cualquiera que pueda abrir el servidor puede leer ya `main` sin iniciar sesión.
2. Abre la dirección que termina en `/docs` para ver el sitio.
3. De vuelta en los ajustes, en **Versiones**, escribe `1.0` y elige **Guardar main como versión**.
4. Cambia un documento en `main`. El sitio muestra el texto nuevo y `/docs/@1.0` sigue mostrando el antiguo.
5. Para retirar el sitio, desactiva **Público** junto a `main` y a las demás ramas públicas.
6. Para mostrar una rama que aún no se ha fusionado, activa **Público** junto a ella. **Vista previa** enseña antes sus páginas.
7. Para alojar el sitio sin Informer, escribe su dirección en **Sitio estático**. **Exportar sitio estático** descarga los archivos y **Desplegar sitio estático** los envía a una rama de git que GitHub Pages puede mostrar.

## Da tu aspecto al sitio publicado

1. Como administrador, ve a [Ajustes, Vista previa](#/settings/preview). La muestra de arriba enseña cómo quedaría el sitio.
2. En **Logotipo y nombre**, elige **Elegir archivo** junto a **Logotipo** y selecciona una imagen.
3. En **Colores**, elige un **Esquema de colores**. Elige **Oscuro** debajo de la muestra para ver el otro modo.
4. En **Barras**, pon la **Barra superior** en toda la ventana y añade una línea en **Enlaces de la barra superior**, como `Blog https://example.com/blog`.
5. Elige **Guardar** y después **Abrir vista previa**. Si el sitio está publicado, los visitantes ven el nuevo aspecto al momento.

## Cambia la barra lateral

1. Como administrador, ve a [Ajustes, Barra lateral](#/settings/sidebar). La barra lateral junto a la página cambia mientras pruebas.
2. En **Colores**, elige un **Fondo**. El texto y las líneas cambian a lo que se pueda leer sobre él. **Restablecer** recupera un color.
3. En **Entradas**, desmarca lo que no necesites y mueve el resto con las flechas.
4. Añade las direcciones que tu equipo usa a menudo en **Enlaces propios**, una por línea.
5. Elige **Guardar**. Todos reciben la nueva barra lateral.
