# Reglas para agentes (`AGENTS.md`)

## Fuente de verdad y flujo
- Usa `spec.md` como fuente de verdad técnica y `task.md` como orden estricto de ejecución.
- Implementa **una fase o tarea a la vez**, marca lo completado en `task.md` y espera confirmación antes de avanzar.
- No agregues funcionalidades, dependencias ni archivos fuera del alcance definido en `spec.md`.

## Restricciones técnicas inquebrantables
- **Stack puro:** solo HTML5, CSS3 y JavaScript (ES6+ con ES Modules). Prohibido crear `package.json`, usar `npm`, bundlers o frameworks.
- **Rutas relativas:** usa siempre `./css/...` y `./js/...` (nunca `/...`) para compatibilidad con GitHub Pages.
- **CDNs fijados:** usa únicamente las versiones y URLs verificadas en `spec.md`, cargadas con `<script>` clásico (sin `async`) antes del `<script type="module">`.
- **Separación estricta:** `js/methods/` contiene solo lógica matemática pura, sin acceso al DOM y sin mutar matrices o vectores de entrada. La interfaz vive únicamente en `js/ui/` y `js/pages/`.
- **Contratos:** respeta exactamente las firmas de retorno (`status`, `history`, `iterations`) y `errorType` (`'absolute' | 'relative'`) definidos en `spec.md`.
- **Seguridad:** nunca uses `innerHTML` con entradas del usuario (usa `textContent`) y renderiza fórmulas solo con `katex.render(..., { throwOnError: false })`.

## Interfaz e idioma
- Todos los textos visibles, etiquetas, advertencias y mensajes de error deben estar en **español claro y didáctico**.
- Mantén un diseño limpio, minimalista, responsive y sin JavaScript incrustado en los archivos `.html`.
- Antes de cerrar cada fase, verifica que no haya errores en consola ni fallos de formato (`-0.000000`, `NaN`, `Infinity`).