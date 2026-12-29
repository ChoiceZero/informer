# Tutoriales

## Cambia un documento y pide que lo revisen

1. Abre cualquier documento y elige **Editar**. El texto está a la izquierda y el resultado a la derecha.
2. Cambia una frase y elige **Guardar**.
3. Di qué has cambiado. En **Cómo guardar**, elige **Enviar a revisión**. Los colaboradores no eligen: sus cambios van siempre a una revisión.
4. Pulsa **Enviar a revisión** abajo. Ahora estás en la revisión: las líneas verdes son nuevas y las rojas ya no están. Tus compañeros la encuentran en [Revisiones](#/reviews).
5. Un editor elige **Fusionar en main**. Se abre el [Árbol de versiones](#/tree) y muestra cómo tu rama se une a `main`.

## Invita a alguien

1. Como administrador, ve a [Ajustes, Seguridad](#/settings/security).
2. En **Personas**, escribe un nombre, elige un rol y pulsa **Añadir persona**. **Colaborador** va bien para casi todos: sugieren y un editor fusiona.
3. Copia el enlace y envíalo solo a esa persona. Quien lo use primero elige una contraseña, o conecta una cuenta como la de Google si lo activaste.
4. Para cambiar lo que alguien puede hacer, elige otro rol en la lista. Vale al momento.

## Deja que un agente proponga un cambio

1. Ve a [Ajustes, Agentes](#/settings/agents), escribe un nombre como `Claude` y elige **Crear token**.
2. Copia el comando de Claude Code y ejecútalo en una terminal. Para otros clientes, copia el segundo texto en sus ajustes de MCP. El token solo se muestra una vez.
3. Pídele al agente: «Lee el documento Welcome en Informer y propón un primer párrafo más claro».
4. Aparece un número junto a **Revisiones**. Abre la revisión para ver el cambio. Una marca cuadrada significa que lo hizo un agente; una redonda, una persona.
5. ¿Aún no está bien? Escribe lo que quieres en **Comentarios** y pide al agente que los lea. Cuando esté bien, elige **Fusionar en main**.

## Publica un sitio y conserva una versión

1. Ve a [Ajustes, Sitio](#/settings/site) y elige **Publicar**. Cualquiera que pueda abrir el servidor puede leer ya `main` sin iniciar sesión.
2. Abre la dirección que termina en `/docs` para ver el sitio.
3. De vuelta en los ajustes, en **Versiones**, escribe `1.0` y elige **Guardar main como versión**.
4. Cambia un documento en `main`. El sitio muestra el texto nuevo y `/docs/@1.0` sigue mostrando el antiguo.
5. Para retirar el sitio, elige **Dejar de publicar**.
