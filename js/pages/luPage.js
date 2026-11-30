/**
 * Controlador de la página de Factorización LU (lu.html).
 * Conecta el formulario, ejemplos precargados, renderizado KaTeX y resultados paso a paso.
 */

import { luDecomposition } from '../methods/lu.js';
import {
  renderMatrixInput,
  renderVectorInput,
  readMatrixInput,
  readVectorInput,
  readRawMatrixStrings,
  readRawVectorStrings,
  setMatrixValues,
  setVectorValues,
  toSubscript
} from '../ui/matrixInput.js';
import {
  cleanZero,
  normalizeDecimals,
  formatNumber,
  formatMetric
} from '../utils.js';

/**
 * Catálogo oficial de ejemplos precargados (sección 5 de spec.md).
 */
const LU_EXAMPLES = {
  'standard-2x2': {
    size: 2,
    A: [
      [2, 1],
      [1, 3]
    ],
    b: [3, 5]
  },
  'pivot-3x3': {
    size: 3,
    A: [
      [0, 1, 2],
      [2, 1, 1],
      [1, 3, 1]
    ],
    b: [8, 7, 10]
  },
  'singular-2x2': {
    size: 2,
    A: [
      [1, 2],
      [2, 4]
    ],
    b: [3, 6]
  }
};

/**
 * Renderiza las fórmulas estáticas de la sección teórica usando KaTeX de forma segura.
 */
function renderStaticFormulas() {
  if (!window.katex) {
    return;
  }
  const blocks = document.querySelectorAll('.math-block[data-tex]');
  blocks.forEach((el) => {
    const tex = el.dataset.tex;
    if (tex) {
      window.katex.render(tex, el, {
        throwOnError: false,
        displayMode: true
      });
    }
  });
}

/**
 * Crea un elemento de alerta accesible usando exclusivamente textContent.
 * @param {'error' | 'warning' | 'info'} type
 * @param {string} message
 * @returns {HTMLDivElement}
 */
function createAlertElement(type, message) {
  const div = document.createElement('div');
  div.className = `alert alert-${type}`;
  div.textContent = message;
  return div;
}

/**
 * Crea una insignia (badge) de estado.
 * @param {'success' | 'warning' | 'danger' | 'info' | 'neutral'} variant
 * @param {string} text
 * @returns {HTMLSpanElement}
 */
function createBadge(variant, text) {
  const span = document.createElement('span');
  span.className = `badge badge-${variant}`;
  span.textContent = text;
  return span;
}

/**
 * Crea una métrica individual para la cuadrícula de resumen.
 * @param {string} label
 * @param {string} value
 * @returns {HTMLDivElement}
 */
function createSummaryMetric(label, value) {
  const box = document.createElement('div');
  box.className = 'summary-metric';

  const labelEl = document.createElement('span');
  labelEl.className = 'summary-metric-label';
  labelEl.textContent = label;

  const valueEl = document.createElement('span');
  valueEl.className = 'summary-metric-value';
  valueEl.textContent = value;

  box.appendChild(labelEl);
  box.appendChild(valueEl);
  return box;
}

/**
 * Construye una caja visual con tabla matricial formateada.
 * @param {string} title
 * @param {number[][]} matrix
 * @param {(val: number) => string} formatter
 * @returns {HTMLDivElement}
 */
function createMatrixBox(title, matrix, formatter) {
  const box = document.createElement('div');
  box.className = 'matrix-box';

  const heading = document.createElement('div');
  heading.className = 'matrix-box-title';
  heading.textContent = title;
  box.appendChild(heading);

  const table = document.createElement('table');
  table.className = 'matrix-display-table';
  const tbody = document.createElement('tbody');

  for (let i = 0; i < matrix.length; i += 1) {
    const tr = document.createElement('tr');
    for (let j = 0; j < matrix[i].length; j += 1) {
      const td = document.createElement('td');
      td.textContent = formatter(matrix[i][j]);
      tr.appendChild(td);
    }
    tbody.appendChild(tr);
  }

  table.appendChild(tbody);
  box.appendChild(table);
  return box;
}

/**
 * Construye una caja visual para un vector columna (n x 1).
 * @param {string} title
 * @param {number[]} vector
 * @param {(val: number) => string} formatter
 * @returns {HTMLDivElement}
 */
function createVectorBox(title, vector, formatter) {
  const colMatrix = vector.map((val) => [val]);
  return createMatrixBox(title, colMatrix, formatter);
}

/**
 * Inicializa el controlador cuando el DOM está listo.
 */
function initLuPage() {
  renderStaticFormulas();

  const form = document.getElementById('lu-form');
  const sizeSelect = document.getElementById('matrix-size');
  const decimalsSelect = document.getElementById('decimals-select');
  const matrixAContainer = document.getElementById('matrix-a-container');
  const vectorBContainer = document.getElementById('vector-b-container');
  const formAlerts = document.getElementById('form-alerts');
  const clearBtn = document.getElementById('btn-clear');
  const exampleButtons = document.querySelectorAll('.examples-bar button[data-example]');

  const resultsSection = document.getElementById('results-section');
  const summaryCard = document.getElementById('summary-card');
  const matricesOutput = document.getElementById('matrices-output');
  const stepsContainer = document.getElementById('steps-container');

  /** @type {ReturnType<typeof luDecomposition> | null} */
  let lastResult = null;

  function getSelectedSize() {
    const parsed = Number.parseInt(sizeSelect.value, 10);
    return Number.isInteger(parsed) && parsed >= 2 && parsed <= 6 ? parsed : 3;
  }

  function getSelectedDecimals() {
    return normalizeDecimals(decimalsSelect.value);
  }

  function clearActiveExampleChips() {
    exampleButtons.forEach((btn) => btn.classList.remove('active'));
  }

  function clearFormAlerts() {
    formAlerts.replaceChildren();
  }

  function showFormErrors(errors) {
    clearFormAlerts();
    if (errors.length === 0) {
      return;
    }
    if (errors.length === 1) {
      formAlerts.appendChild(createAlertElement('error', errors[0]));
      return;
    }
    const summaryText = `${errors[0]} (Se detectaron ${errors.length - 1} campos adicionales con formato inválido o vacíos, resaltados en rojo).`;
    formAlerts.appendChild(createAlertElement('error', summaryText));
  }

  function buildInputs(size, valuesA = null, valuesB = null) {
    const handleManualEdit = () => {
      clearActiveExampleChips();
      clearFormAlerts();
    };

    renderMatrixInput(matrixAContainer, size, {
      title: `Matriz A (${size} × ${size})`,
      symbol: 'A',
      prefix: 'lu-a',
      values: valuesA,
      onInput: handleManualEdit
    });

    renderVectorInput(vectorBContainer, size, {
      title: `Vector b (${size})`,
      symbol: 'b',
      prefix: 'lu-b',
      values: valuesB,
      onInput: handleManualEdit
    });
  }

  /**
   * Renderiza la tarjeta de resumen superior.
   */
  function renderSummary(result, decimals) {
    summaryCard.replaceChildren();

    const header = document.createElement('div');
    header.className = 'summary-header';

    const title = document.createElement('h3');
    title.textContent = 'Resumen de la factorización';

    const badges = document.createElement('div');
    badges.className = 'summary-badges';

    if (result.status === 'ok' && result.verification && result.x) {
      badges.appendChild(createBadge('success', 'Solución única hallada'));
      badges.appendChild(
        result.pivoted
          ? createBadge('info', 'Con pivoteo parcial')
          : createBadge('neutral', 'Sin intercambio de filas')
      );
      badges.appendChild(
        result.verification.ok
          ? createBadge('success', 'Verificación PA = LU correcta')
          : createBadge('warning', 'Residuo relativo elevado')
      );

      header.appendChild(title);
      header.appendChild(badges);
      summaryCard.appendChild(header);

      const grid = document.createElement('div');
      grid.className = 'summary-grid';
      grid.appendChild(
        createSummaryMetric(
          '¿Hubo pivoteo parcial?',
          result.pivoted ? 'Sí (se permutaron filas)' : 'No fue necesario (P = I)'
        )
      );
      grid.appendChild(
        createSummaryMetric(
          'Residuo ‖P·A − L·U‖∞',
          formatMetric(result.verification.factorResidual)
        )
      );
      grid.appendChild(
        createSummaryMetric(
          'Residuo del sistema ‖A·x − b‖∞',
          formatMetric(result.verification.solutionResidual)
        )
      );
      grid.appendChild(
        createSummaryMetric(
          'Criterio ‖PA − LU‖∞ ≤ 10⁻⁹·‖PA‖∞',
          result.verification.ok ? 'Cumplido' : 'No cumplido'
        )
      );
      summaryCard.appendChild(grid);

      const solBlock = document.createElement('div');
      solBlock.style.marginTop = '1rem';

      const solLabel = document.createElement('span');
      solLabel.className = 'summary-metric-label';
      solLabel.textContent = 'Vector solución x:';
      solBlock.appendChild(solLabel);

      const chips = document.createElement('div');
      chips.className = 'solution-vector-list';
      result.x.forEach((val, i) => {
        const chip = document.createElement('span');
        chip.className = 'solution-chip';
        chip.textContent = `x${toSubscript(i + 1)} = ${formatNumber(val, decimals)}`;
        chips.appendChild(chip);
      });
      solBlock.appendChild(chips);
      summaryCard.appendChild(solBlock);

      if (result.warnings.length > 0) {
        const warnStack = document.createElement('div');
        warnStack.className = 'alerts-stack';
        result.warnings.forEach((w) => {
          warnStack.appendChild(createAlertElement('warning', w));
        });
        summaryCard.appendChild(warnStack);
      }
      return;
    }

    // Caso status === 'singular'
    badges.appendChild(createBadge('danger', 'Matriz singular'));
    header.appendChild(title);
    header.appendChild(badges);
    summaryCard.appendChild(header);

    if (result.error) {
      summaryCard.appendChild(createAlertElement('error', result.error));
    }

    const hint = document.createElement('p');
    hint.className = 'text-muted';
    hint.style.marginTop = '0.75rem';
    hint.textContent =
      'Se muestran a continuación los pasos realizados por columna hasta el punto exacto donde se detectó el pivote nulo.';
    summaryCard.appendChild(hint);
  }

  /**
   * Renderiza las matrices P, L, U y los vectores y, x cuando la factorización es exitosa.
   */
  function renderMatricesAndVectors(result, decimals) {
    matricesOutput.replaceChildren();

    if (result.status !== 'ok' || !result.P || !result.L || !result.U || !result.y || !result.x) {
      matricesOutput.hidden = true;
      return;
    }

    matricesOutput.hidden = false;

    const heading = document.createElement('h3');
    heading.textContent = 'Matrices de la factorización y vectores de sustitución';
    matricesOutput.appendChild(heading);

    const subtitle = document.createElement('p');
    subtitle.className = 'text-muted';
    subtitle.textContent =
      'Descomposición P · A = L · U seguida de sustitución hacia adelante (L · y = P · b) y hacia atrás (U · x = y).';
    matricesOutput.appendChild(subtitle);

    const fmtReal = (val) => formatNumber(val, decimals);
    const fmtPerm = (val) => (cleanZero(val) === 0 ? '0' : '1');

    const grid = document.createElement('div');
    grid.className = 'matrices-grid';

    grid.appendChild(createMatrixBox('Matriz de permutación P', result.P, fmtPerm));
    grid.appendChild(createMatrixBox('Matriz triangular inferior L', result.L, fmtReal));
    grid.appendChild(createMatrixBox('Matriz triangular superior U', result.U, fmtReal));
    grid.appendChild(createVectorBox('Vector intermedio y (L·y = P·b)', result.y, fmtReal));
    grid.appendChild(createVectorBox('Vector solución x (U·x = y)', result.x, fmtReal));

    matricesOutput.appendChild(grid);
  }

  /**
   * Renderiza el acordeón paso a paso por columna, preservando qué paneles estaban abiertos
   * cuando solo se actualiza la cantidad de decimales.
   */
  function renderSteps(result, decimals, preserveOpenState = false) {
    const previouslyOpen = new Set();
    if (preserveOpenState) {
      stepsContainer.querySelectorAll('details.step-accordion[open]').forEach((el) => {
        const idx = Number.parseInt(el.dataset.stepIndex ?? '', 10);
        if (Number.isInteger(idx)) {
          previouslyOpen.add(idx);
        }
      });
    }

    stepsContainer.replaceChildren();

    if (!result.steps || result.steps.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'empty-state';
      empty.textContent = 'No hay pasos registrados.';
      stepsContainer.appendChild(empty);
      return;
    }

    const fmtReal = (val) => formatNumber(val, decimals);

    result.steps.forEach((step, idx) => {
      const isFailedStep = result.status === 'singular' && idx === result.steps.length - 1;

      const details = document.createElement('details');
      details.className = 'step-accordion';
      details.dataset.stepIndex = String(idx);

      if (preserveOpenState) {
        details.open = previouslyOpen.has(idx);
      } else if (result.steps.length <= 3 || idx === 0 || isFailedStep) {
        details.open = true;
      }

      const summary = document.createElement('summary');
      const summaryLabel = document.createElement('span');
      summaryLabel.textContent = `Paso ${idx + 1}: Columna ${step.col + 1}`;
      summary.appendChild(summaryLabel);

      if (isFailedStep) {
        summary.appendChild(createBadge('danger', 'Fallo por pivote nulo'));
      } else if (step.swapped) {
        summary.appendChild(
          createBadge('info', `Intercambio F${step.col + 1} ↔ F${step.pivotRow + 1}`)
        );
      } else {
        summary.appendChild(createBadge('neutral', 'Sin intercambio'));
      }

      details.appendChild(summary);

      const body = document.createElement('div');
      body.className = 'step-accordion-body';

      const pivotVal = step.matrixSnapshot[step.col][step.col];

      // 1. Pivote elegido
      const pivotPara = document.createElement('p');
      if (isFailedStep) {
        pivotPara.textContent = `Pivote evaluado en columna ${step.col + 1}: ${fmtReal(pivotVal)} (|pivote| = ${formatMetric(Math.abs(pivotVal))}, fila candidata ${step.pivotRow + 1}). Cumple la condición de nulidad relativa |pivote| ≤ ε · máx|A|, por lo que la matriz es singular y la eliminación se detiene aquí.`;
      } else {
        pivotPara.textContent = `Pivote elegido: U[${step.col + 1},${step.col + 1}] = ${fmtReal(pivotVal)} (seleccionado de la fila ${step.pivotRow + 1} antes de permutar).`;
      }
      body.appendChild(pivotPara);

      // 2. Intercambio de filas
      const swapPara = document.createElement('p');
      if (step.swapped) {
        swapPara.textContent = `Intercambio de filas: se intercambió la fila ${step.col + 1} con la fila ${step.pivotRow + 1}.`;
      } else {
        swapPara.textContent = `Intercambio de filas: no hubo intercambio (la fila ${step.col + 1} ya contenía el pivote de mayor magnitud).`;
      }
      body.appendChild(swapPara);

      // 3. Multiplicadores
      const multContainer = document.createElement('div');
      if (isFailedStep) {
        const multMsg = document.createElement('p');
        multMsg.className = 'text-muted';
        multMsg.textContent =
          'Multiplicadores: no fue posible calcularlos al anularse el pivote de esta columna.';
        multContainer.appendChild(multMsg);
      } else if (step.multipliers.length === 0) {
        const multMsg = document.createElement('p');
        multMsg.className = 'text-muted';
        multMsg.textContent =
          'Multiplicadores: no se requieren (última columna, sin entradas debajo de la diagonal).';
        multContainer.appendChild(multMsg);
      } else {
        const multTitle = document.createElement('span');
        multTitle.className = 'summary-metric-label';
        multTitle.textContent = 'Multiplicadores calculados (entradas de L):';
        multContainer.appendChild(multTitle);

        const multList = document.createElement('div');
        multList.className = 'solution-vector-list';
        multList.style.marginTop = '0.35rem';

        step.multipliers.forEach((mVal, mIdx) => {
          const targetRow = step.col + 2 + mIdx;
          const targetCol = step.col + 1;
          const chip = document.createElement('span');
          chip.className = 'solution-chip';
          chip.textContent = `l${toSubscript(targetRow)},${toSubscript(targetCol)} = ${fmtReal(mVal)}`;
          multList.appendChild(chip);
        });
        multContainer.appendChild(multList);
      }
      body.appendChild(multContainer);

      // 4. Estado intermedio de U
      const snapshotTitle = isFailedStep
        ? `Estado de la matriz U al detenerse en la columna ${step.col + 1}`
        : `Estado intermedio de U tras procesar la columna ${step.col + 1}`;
      body.appendChild(createMatrixBox(snapshotTitle, step.matrixSnapshot, fmtReal));

      details.appendChild(body);
      stepsContainer.appendChild(details);
    });
  }

  /**
   * Renderiza toda la sección de resultados a partir del objeto en memoria.
   */
  function renderResults(result, decimals, preserveOpenState = false) {
    if (!result || result.status === 'invalid') {
      resultsSection.hidden = true;
      return;
    }

    renderSummary(result, decimals);
    renderMatricesAndVectors(result, decimals);
    renderSteps(result, decimals, preserveOpenState);
    resultsSection.hidden = false;
  }

  /**
   * Lee las entradas actuales, valida y ejecuta la factorización LU.
   */
  function executeCalculation() {
    clearFormAlerts();
    const size = getSelectedSize();

    const readA = readMatrixInput(matrixAContainer, size, 'A');
    const readB = readVectorInput(vectorBContainer, size, 'b');

    if (!readA.valid || !readB.valid) {
      const combinedErrors = [...readA.errors, ...readB.errors];
      showFormErrors(combinedErrors);
      lastResult = null;
      resultsSection.hidden = true;

      const firstInvalid = readA.firstInvalidInput ?? readB.firstInvalidInput;
      if (firstInvalid) {
        firstInvalid.focus();
      }
      return;
    }

    const result = luDecomposition(readA.matrix, readB.vector);
    if (result.status === 'invalid') {
      showFormErrors([result.error ?? 'Los datos ingresados no son válidos.']);
      lastResult = null;
      resultsSection.hidden = true;
      return;
    }

    lastResult = result;
    renderResults(lastResult, getSelectedDecimals(), false);
  }

  // Evento: cambio de dimensión n (conserva celdas superpuestas ya escritas)
  sizeSelect.addEventListener('change', () => {
    const newSize = getSelectedSize();
    const prevA = readRawMatrixStrings(matrixAContainer);
    const prevB = readRawVectorStrings(vectorBContainer);
    clearActiveExampleChips();
    clearFormAlerts();
    lastResult = null;
    resultsSection.hidden = true;
    buildInputs(newSize, prevA, prevB);
  });

  // Evento: cambio de decimales (re-renderiza desde memoria sin recalcular)
  decimalsSelect.addEventListener('change', () => {
    if (lastResult) {
      renderResults(lastResult, getSelectedDecimals(), true);
    }
  });

  // Evento: envío del formulario (botón Calcular)
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    executeCalculation();
  });

  // Evento: botón Limpiar
  clearBtn.addEventListener('click', () => {
    clearActiveExampleChips();
    clearFormAlerts();
    setMatrixValues(matrixAContainer, null, '');
    setVectorValues(vectorBContainer, null, '');
    lastResult = null;
    resultsSection.hidden = true;
  });

  // Eventos: botones de ejemplos precargados
  exampleButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.example;
      const example = key ? LU_EXAMPLES[key] : null;
      if (!example) {
        return;
      }

      clearActiveExampleChips();
      btn.classList.add('active');
      clearFormAlerts();

      sizeSelect.value = String(example.size);
      buildInputs(example.size, example.A, example.b);
      executeCalculation();
    });
  });

  // Renderizado inicial de la cuadrícula por defecto (3 x 3)
  buildInputs(getSelectedSize());
}

initLuPage();
