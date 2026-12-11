# Resúmenes de riesgo por región

Un archivo `.md` por región — `caribe.md`, `centroamerica.md`, `mexico.md`, `usa.md` — que la web enseña en la
pestaña «Resumen de los próximos días», justo debajo del mapa de riesgo de cada página (`js/sala-resumen.js`).
Lo escribe el equipo de agentes (Muse) en horario programado, después de cada edición del Laboratorio
(≈ 07:30 y 19:30 UTC). El historial día a día es el de Git.

**Un solo commit por ejecución, con las cuatro regiones juntas, y que solo toque `resumenes/`.** Esos commits no
construyen ni despliegan Netlify (regla `ignore` de `netlify.toml`): la página lee los `.md` directamente de GitHub
por `/resumenes/*`, así que el resumen nuevo se ve en unos 5 minutos sin gastar crédito de Netlify. Si un commit
mezcla `resumenes/` con otros archivos, sí despliega.

## Datos

Lee solo `https://fenomenosmedia.org/datos-lab/resumen/insumos-<región>.json`. Trae, para los Días 1–3, el nivel más
alto de cada peligro y las provincias o estados en cada nivel (la misma regla que el mapa), los nombres de los días
y las instrucciones de redacción.

## Formato

```markdown
---
region: caribe
actualizado: 2026-12-11T19:40Z
edicion: 20261211T1520
---
Primer párrafo.

Segundo párrafo.

Sigue siempre los avisos oficiales de tu país.
```

- `region` igual al nombre del archivo; `actualizado` en UTC (ISO); `edicion` = la de los insumos usados.
- Cuerpo en texto plano: párrafos separados por una línea en blanco; sin títulos, listas, enlaces, HTML ni emojis.
- 80–150 palabras. Niveles con sus nombres exactos: Mínimo, Leve, Elevado, Alto, Muy alto, Extremo.

## Antes de guardar (validación)

No se hace commit si el texto:

1. menciona un nivel que no aparece en los insumos;
2. nombra una provincia o estado que no está en `lugares_con_riesgo`;
3. menciona un día de la semana fuera de los tres de `dias`;
4. tiene enlaces o HTML, o se sale de 60–160 palabras.

Si la validación falla, se deja el archivo anterior. La página oculta la pestaña si el resumen tiene más de 36 horas,
así que un resumen viejo nunca se enseña.
