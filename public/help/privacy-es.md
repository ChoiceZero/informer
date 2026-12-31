# Privacidad

Informer funciona en un servidor que habéis elegido tú o tu organización. Quien desarrolla Informer no recibe nada de él: no hay analítica, ni publicidad, ni informes de fallos automáticos. La persona que administra el servidor decide quién entra y responde de los datos que contiene.

## Qué hay en el servidor

| Qué | Dónde | Cuánto tiempo |
| --- | --- | --- |
| Documentos, imágenes, ajustes y su historial | `docs.git` | Hasta que se elimine todo. Quitar un documento no quita sus versiones anteriores. |
| El nombre que escribiste al iniciar sesión, en cada cambio que hiciste | `docs.git` | Tanto como el historial |
| Comentarios de revisión con el nombre de su autor | `comments.json` | Hasta que se elimine la rama en la aplicación. Fusionarla allí también la elimina, salvo que alguien haya añadido algo mientras tanto. |
| Personas: nombre, rol, una contraseña cifrada que no se puede volver a leer, y el número de cada cuenta que haya conectado | `auth.json` | Hasta que un administrador quite a la persona |
| Quién creó cada rama | `owners.json` | Hasta que se elimine la rama en la aplicación. Fusionarla allí también la elimina, salvo que alguien haya añadido algo mientras tanto. |
| Agentes: nombre, límites, quién los conectó, cuándo se usaron por última vez y una huella de sus secretos | `auth.json` | Hasta que se desconecte el agente |
| Lo que hicieron los agentes: hora, nombre del agente, documento, rama, las palabras que buscó y por qué se le rechazó, con su dirección de red si ese fue el motivo | `activity` | 30 días, y hasta 2 más mientras no se borre el archivo de ese día |
| Dónde se despliega el sitio estático, con su token de acceso | `deploy.json` | Hasta que un administrador elija **Olvidar** o se elimine todo |
| La dirección de red y el nombre escrito con una contraseña incorrecta | Solo en memoria | 15 minutos, o hasta que se reinicie el servidor |

Junto a tu nombre, git necesita una dirección. Informer inventa una a partir del nombre, terminada en `informer.local`. Nunca pide la tuya real.

Si el servidor no tiene contraseña, usa el nombre de la cuenta del equipo con la que se ejecuta.

## Qué hay en tu navegador

- Una cookie que mantiene tu sesión durante siete días. Contiene tu nombre o tu número en la lista de personas y la fecha de fin, firmados para que nadie los cambie.
- Tu disposición, idioma, colores y carpetas cerradas. Se quedan en este navegador.

Mientras inicias sesión con una cuenta de otro sitio, como Google, otra cookie dura diez minutos. Asegura que la respuesta es para ti.

Quien lee el sitio publicado no recibe ninguna cookie. Solo se guarda, en su propio navegador, si prefiere claro u oscuro.

## Qué sale del servidor

- **Buscar actualizaciones** pide a GitHub la lista de versiones. Está desactivado hasta que pulses el botón o actives la comprobación diaria. GitHub ve la dirección del servidor.
- **Novedades** pide la misma lista cuando alguien abre la página.
- Iniciar sesión con GitHub, Google, Microsoft, GitLab, Discord u otro proveedor abre su página en tu navegador, si un administrador lo activó. Después el servidor le pregunta qué cuenta entró y guarda solo su número. En GitHub lee también el nombre público. No pide tu dirección ni tus contactos, y no guarda ningún token.
- **Informar de un error** abre GitHub en tu navegador con la versión, tu navegador y el tipo del último error ya escritos. No se envía nada hasta que lo envíes tú, y el informe es público.
- **Desplegar sitio estático** envía todo lo que pueden leer los visitantes al repositorio git que indicó un administrador, con su token de acceso. Solo ocurre cuando un administrador pulsa el botón. Lo que conserve el alojamiento de ese repositorio depende de él.
- Un agente que conectes puede leer todos los documentos y ramas, salvo que lo limites a algunas carpetas. Lo que haga su proveedor con el texto depende de ese proveedor.
- Una imagen que un documento cargue desde otro sitio web revela a ese sitio la dirección de cada lector.

Si `main` es pública, cualquiera que llegue al servidor puede leer sus documentos. Lo mismo vale para cualquier otra rama que un administrador haya hecho pública.

## Ver, llevarse o eliminar los datos

**Ajustes**, **Datos** exporta los documentos y los ajustes, y puede eliminar todos los documentos, su historial, las ramas, los comentarios, los agentes y su actividad. Las personas y las formas de acceso se conservan: quítalas en **Ajustes**, **Seguridad**. Solo los administradores ven ambas páginas. Una copia de `docs.git` tiene el historial completo. Para quitar un nombre o un texto concreto del historial, la persona que administra el servidor tiene que reescribirlo con git.
