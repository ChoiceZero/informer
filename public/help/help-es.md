# Ayuda

¿Es tu primera vez? Los [tutoriales](#/tutorials) llevan unos minutos cada uno.

## Atajos

| Tecla | Qué hace |
| --- | --- |
| `Ctrl K` | Busca documentos o ejecuta un comando. En un Mac, usa `⌘` en lugar de `Ctrl`. |
| `E` | Edita el documento abierto |
| `Ctrl S` | Guarda mientras editas |
| `[` y `]` | Muestran u ocultan los paneles de la izquierda y la derecha |
| `/` | Busca en el sitio publicado |

## Tareas habituales

- **Editar** cambia el documento abierto. Al guardar, elige la rama actual o **Nueva rama**.
- Pega o suelta una imagen en el editor para subirla.
- **Renombrar o mover** está en el menú de los tres puntos. En un sitio publicado, la dirección antigua sigue funcionando.
- Para recuperar un texto anterior, abre **Árbol de versiones**, elige la versión y pulsa **Restaurar**.
- Arrastra un panel por su título para moverlo. **Ajustes**, **Disposición** ofrece lo mismo en listas.
- **Ajustes**, **Apariencia** cambia el nombre, el logotipo y los colores para todos.
- **Ajustes**, **Datos** guarda todo lo que hay en main en un archivo, vuelve a leer ese archivo o elimina todo.
- **Estadísticas**, en el menú con tu nombre, muestra los cambios por semana y los documentos que llevan más tiempo sin tocarse.
- **Buscar actualizaciones**, en [Acerca de Informer](#/about), pregunta a GitHub si hay una versión nueva. En **Ajustes**, **Sitio** puedes activarlo para cada día.

## Cuando algo va mal

### Otra persona guardó el documento antes

Tu texto sigue en el editor. Guarda otra vez, elige **Nueva rama** y fusiona las dos versiones en la revisión.

### Una rama entra en conflicto con main

Abre su revisión y elige **Actualizar desde main**. El documento muestra entonces los dos textos entre `<<<<<<<` y `>>>>>>>`. Quédate con lo que quieras, borra las marcas, guarda y fusiona.

### Tu sesión ha terminado

Una sesión dura siete días. Inicia sesión en otra pestaña, vuelve y guarda.

### No sé la contraseña

Todos comparten una contraseña. La define quien administra el servidor, como `INFORMER_PASSWORD`. Al cambiarla se cierran todas las sesiones.

### Un agente no puede conectarse

Puede que se haya quitado su token. Crea otro en **Ajustes**, **Agentes**. Los agentes escriben en cualquier rama excepto `main`, así que es normal que se les niegue escribir en `main`.

### No se puede contactar con el servidor

El texto que tienes abierto no se pierde. Deja la pestaña abierta y guarda de nuevo cuando vuelva el servidor.

## Dónde están tus datos

Todo está en el servidor que ejecuta Informer, en su carpeta de datos: los documentos y su historial en `docs.git`, los comentarios de revisión en `comments.json` y los tokens de los agentes en `auth.json`. Tu disposición, idioma y colores se guardan en este navegador.

[Privacidad](#/privacy) indica qué se guarda, cuánto tiempo y qué sale del servidor.

## Informar de un error

[Acerca de Informer](#/about) tiene un botón que abre un informe con tu versión ya escrita.
