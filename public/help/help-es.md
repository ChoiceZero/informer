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

- **Editar** cambia el documento abierto. Al guardar, los editores eligen **Confirmar en main** o **Enviar a revisión**. Los colaboradores ven **Sugerir un cambio**, y lo que guardan va siempre a una revisión.
- **Vista previa**, a la izquierda, muestra los documentos como los ven los lectores. **Editar esta página**, al final de su lista, lleva de vuelta.
- Pega o suelta una imagen en el editor para añadirla. Se guarda junto con el texto.
- **Renombrar o mover** está en el menú de los tres puntos. En un sitio publicado, la dirección antigua sigue funcionando.
- Para recuperar un texto anterior, abre **Árbol de versiones**, elige la versión y pulsa **Restaurar**.
- Arrastra un panel por su título para moverlo. **Ajustes**, **Disposición** ofrece lo mismo en listas.
- **Ajustes**, **Apariencia** cambia el nombre, el logotipo y los colores para todos.
- **Ajustes**, **Barra lateral** cambia los colores, los tamaños, las entradas y los enlaces de la barra lateral.
- **Ajustes**, **Vista previa** cambia el sitio publicado: logotipo, esquema de colores, barras, paneles, enlaces y el HTML de la página. Una muestra enseña el resultado antes de guardar.
- **Ajustes**, **Seguridad** añade personas, define qué puede hacer cada una y elige cómo se inicia sesión. Solo la ven los administradores.
- **Ajustes**, **Agentes** conecta agentes de IA, define qué puede leer y cambiar cada uno, los pausa y muestra lo que hicieron. Los colaboradores y editores ven sus propios agentes; los administradores, todos.
- **Ajustes**, **Datos** guarda todo lo que hay en main en un archivo, vuelve a leer ese archivo o elimina todo.
- **Estadísticas**, en el menú con tu nombre, muestra los cambios por semana y los documentos que llevan más tiempo sin tocarse.
- **Buscar actualizaciones**, en [Acerca de Informer](#/about), pregunta a GitHub si hay una versión nueva. En **Ajustes**, **Sitio** puedes activarlo para cada día.

## Cuando algo va mal

### Otra persona guardó el documento antes

Tu texto sigue en el editor. Guarda otra vez, elige **Enviar a revisión** y fusiona las dos versiones en la revisión.

### Una rama entra en conflicto con main

Abre su revisión y elige **Actualizar desde main**. El documento muestra entonces los dos textos entre `<<<<<<<` y `>>>>>>>`. Quédate con lo que quieras, borra las marcas, guarda y fusiona.

### Tu sesión ha terminado

Una sesión dura siete días. Inicia sesión en otra pestaña, vuelve y guarda.

### No puedo cambiar un documento

Tu rol aparece junto a tu nombre, abajo a la izquierda. Los lectores leen, los colaboradores sugieren cambios, los editores confirman en `main` y fusionan, y los administradores además gestionan el espacio. Un administrador puede cambiar tu rol.

### He olvidado mi contraseña

Pide a un administrador un **Nuevo enlace**. Te permite elegir otra contraseña y sirve durante una semana. Los administradores sin otra forma de entrar usan `INFORMER_PASSWORD`, que define quien lleva el servidor, junto con un nombre que no tenga ninguna persona de la lista. Al cambiarla se cierra la sesión de quienes la usaron.

### Un agente no puede conectarse

Ábrelo en **Ajustes**, **Agentes**. La página muestra si está en pausa, si se acabó su plazo y, en **Actividad**, por qué se le rechazó. **Reanudar** vuelve a poner en marcha un agente en pausa. Si se acabó su plazo, **Nuevo token** o conectarlo otra vez lo recupera con sus límites. Ningún agente puede escribir en `main`, así que es normal que se le niegue.

### No se puede contactar con el servidor

El texto que tienes abierto no se pierde. Deja la pestaña abierta y guarda de nuevo cuando vuelva el servidor.

## Dónde están tus datos

Todo está en el servidor que ejecuta Informer, en su carpeta de datos: los documentos y su historial en `docs.git`, los comentarios de revisión en `comments.json`, quién creó cada rama en `owners.json`, y las personas y los tokens de los agentes en `auth.json`, y lo que hicieron los agentes en los últimos 30 días en la carpeta `activity`. Tu disposición, idioma y colores se guardan en este navegador.

[Privacidad](#/privacy) indica qué se guarda, cuánto tiempo y qué sale del servidor.

## Informar de un error

[Acerca de Informer](#/about) tiene un botón que abre un informe con tu versión ya escrita.
