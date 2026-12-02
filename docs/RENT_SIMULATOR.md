# Simulador de rentabilidad rural

Módulo autónomo de Alba Capital que proyecta el ingreso por arrendamiento de un campo y la rentabilidad sobre el capital invertido. Vive en `src/features/rent-simulator/` y no depende del lugar donde se muestre.

## Dónde está colocado

- **`/invertir`, a la derecha del hero**: la calculadora compacta (`RentCalculatorCard`) con filtro de grano (Soja, Maíz, Girasol), cotización por tonelada, valor de adquisición y los cuatro indicadores principales. Desde ahí, «Abrir simulador completo» abre el simulador completo en una ventana (se descarga recién al abrirse).
- Un enlace con `?sim=…` abre directamente el simulador completo con esos datos.

## Piezas

| Archivo | Qué hace |
|---|---|
| `engine.ts` | Motor de cálculo puro (sin React ni DOM): validación, ingresos por año y línea, ROI, escenarios, proyección patrimonial. |
| `inputOps.ts` | Operaciones puras sobre los datos (duración, líneas, cotizaciones, grano, cotización automática). |
| `defaults.ts` | Caso de validación de Fraga, San Luis (datos de prueba editables). |
| `format.ts` | Formato y lectura de números por idioma (es-AR, en-US, pt-BR). |
| `copy.ts` | Textos en los tres idiomas. |
| `flags.ts`, `names.ts` | Mensajes de validación por campo y nombre de cada arrendamiento. |
| `shareState.ts` | Enlace para compartir: codifica solo parámetros de la simulación y sanea todo lo que recibe. |
| `exports.ts`, `print.ts` | CSV e informe imprimible (PDF / síntesis ejecutiva). |
| `components/` | Campos, deslizante, paneles de carga, tablero y gráficos. |
| `RentSimulator.tsx` | Simulador completo. Props: `initialInput?`, `className?`. |
| `RentSimulatorHero.tsx` | Calculadora compacta + simulador completo en ventana. |

### Reutilizarlo en otro lugar

```tsx
import RentSimulator from "@/features/rent-simulator/RentSimulator";
import { RentCalculatorCard } from "@/features/rent-simulator/components/RentCalculatorCard";

<RentSimulator initialInput={miSimulacion} />          // ficha, panel de inversores, presentación
<RentCalculatorCard onOpenFull={(input) => abrir(input)} /> // versión compacta
```

Para precargar una ficha: partir de `createDefaultInput()` y ajustar superficie, precio y cánones.

## Fórmulas

- Producción equivalente = superficie arrendada × canon por hectárea (convertido a kg).
- Ingreso anual = cantidad equivalente × cotización del año. Los cánones en USD/ha se suman sin conversión.
- Renta neta = renta bruta − gastos e impuestos informados.
- ROI = renta / capital invertido × 100. **Rentabilidad anual promedio = ROI acumulado / años** (no es una tasa compuesta ni una TIR).
- Equivalente mensual = promedio anual / 12 (referencia matemática, no la periodicidad de cobro).
- Equivalencias: 1 qq = 100 kg; 1 t = 10 qq = 1.000 kg.
- Se mantiene la precisión completa; el redondeo es solo de presentación.

### Verificación con el caso de Fraga (soja a USD 356,03/t)

| Indicador | Calculado | Planilla de referencia |
|---|---:|---:|
| Renta agrícola años 1 / 2 / 3 | 217,75 / 251,25 / 284,75 t | igual |
| Renta del monte acumulada | 9,90 t | igual |
| Renta total equivalente | 763,65 t | igual |
| Ingreso bruto acumulado | USD 271.882,31 | ≈ 271.883 |
| ROI bruto acumulado / anual promedio | 7,77 % / 2,59 % | igual |
| Ingreso promedio anual | USD 90.627,44 | ≈ 90.628 |
| Equivalente mensual | USD 7.552,29 | ≈ 7.552 |

La diferencia de un dólar en dos filas es de redondeo de la planilla: 763,65 × 356,03 = 271.882,3095.

## Cotizaciones

- **Hoy son de carga manual**, con fuente (`Dato de prueba` o `Carga manual`), fecha opcional, moneda y unidad. No se muestran valores históricos como actuales ni se inventan cotizaciones: maíz y girasol esperan que se cargue una.
- El modelo ya admite una cotización automática (`source: "feed"` con `sourceName` y `asOf`) mediante `applyFeedQuote`, que rechaza datos sin fuente, fecha o precio válido. Si la persona la edita, pasa a manual. Un enlace compartido nunca puede declarar una cotización como automática.

### Fuente automática disponible: API GIX de la Bolsa de Comercio de Rosario

La única fuente oficial que se encontró para la pizarra es la API GIX de la BCR (manual de abril de 2025):

- El acceso se solicita en `https://api.bcr.com.ar/form`; los permisos se otorgan por consulta. El manual no indica costo ni condiciones para republicar los datos.
- Autenticación con `api_key` y `secret` en `/Login` → *Bearer token* de 24 horas (producción: `https://api.bcr.com.ar/gix/`, prueba: `https://apiuat.bcr.com.ar/gix/`). El manual no detalla el formato del pedido de login.
- `GET /PreciosCamara?idGrano=…&fechaConcertacionDesde=AAAA-MM-DD&fechaConcertacionHasta=AAAA-MM-DD` (rango máximo de 7 días, 10 registros por página). Ids: Maíz 2, Sorgo 3, Trigo 1, Girasol 20, Soja 21.
- Cada registro trae `fecha_Operacion_Pizarra`, `precio_Cotizacion` (pesos por tonelada), `esEstimado_Cotizacion`, `precio_Dolar` (dólares por tonelada), `cotizacion_Dolar` (dólar BNA usado) y `fecha_Cotizacion_Dolar`.
- Las credenciales deben quedar en variables de entorno del servidor (nunca en el código del navegador): hace falta una función del lado del servidor que consulte la API y devuelva la cotización normalizada.

Para el Mercado Agroganadero no se encontró una API ni una descarga estructurada.

## Pruebas

`npm test` incluye `tests/rent-simulator-*.test.ts`: motor, caso de Fraga, monedas, escenarios, proyección patrimonial, validaciones y bordes, operaciones, enlaces para compartir (incluido contenido hostil), formato, CSV, informe y textos de los tres idiomas.

## Límites conocidos

- El PDF se genera con el cuadro de impresión del navegador («Guardar como PDF»): no se descarga un archivo directo.
- Las variaciones iniciales de los escenarios (−15 % y +15 %) son un valor por defecto elegido para el módulo; se pueden cambiar.
- Los rangos de los deslizantes de maíz y girasol son relativos al valor cargado (±50 %); el de soja usa 250–500 USD/t.
