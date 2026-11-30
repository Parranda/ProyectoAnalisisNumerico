/**
 * Controlador de la página del Método de Newton-Raphson para sistemas no lineales (newton-raphson.html).
 * Conecta funciones simbólicas (sin normalizar comas), ejemplos precargados, Jacobiano en KaTeX,
 * tabla de iteraciones con detalle desplegable (J evaluado y Δ) y gráfica dual de normas.
 */

import { newtonRaphson } from '../methods/newtonRaphson.js';
import {
  renderVectorInput,
  readVectorInput,
  readRawVectorStrings,
  setVectorValues,
  toSubscript
} from '../ui/matrixInput.js';
import { renderIterationsTable, getExpandedRowKeys } from '../ui/tables.js';
import { renderConvergenceChart, destroyConvergenceChart } from '../ui/charts.js';
import {
  parseDecimalInput,
  validateDecimalInput,
  normalizeDecimals,
  formatNumber,
  formatMetric
} from '../utils.js';

const FIXED_VARIABLES = ['x', 'y', 'z', 'w'];

const FUNCTION_PLACEHOLDERS = [
  'x^2 + y^2 - 4',
  'x*y - 1',
  'x + y - z',
  'z + w - 2'
];

const SUPERSCRIPT_DIGITS = ['⁰', '¹', '²', '³', '⁴', '⁵', '⁶', '⁷', '⁸', '⁹'];

/**
 * Catálogo oficial de los 4 ejemplos precargados para Newton-Raphson (sección 5 de spec.md).
 */
const NEWTON_EXAMPLES = {
  'quad-2x2': {
    size: 2,
    funcs: ['x^2 + y^2 - 4', 'x*y - 1'],
    x0: [2, 0.5],
    tol: '1e-6',
    maxIter: '50'
  },
  'ln-2x2': {
    size: 2,
    funcs: ['ln(x) - y', 'x^2 + y - 1'],
    x0: [1.5, 0.5],
    tol: '1e-6',
    maxIter: '50'
  },
  'singular-2x2': {
    size: 2,
    funcs: ['x^2 + y^2 - 4', 'x*y - 1'],
    x0: [1, 1],
    tol: '1e-6',
    maxIter: '50'
  },
  'domain-div-2x2': {
    size: 2,
    funcs: ['ln(x)', 'y - 1'],
    x0: [10, 1],
    tol: '1e-6',
    maxIter: '50'
  }
};

/**
 * Convierte un entero no negativo a superíndice Unicode (p. ej. 0 -> "⁰", 12 -> "¹²").
 * @param {number} num
 * @returns {string}
 */
function toSuperscript(num) {
  return String(num)
    .split('')
    .map((ch) => {
      const code = ch.charCodeAt(0) - 48;
      return code >= 0 && code <= 9 ? SUPERSCRIPT_DIGITS[code] : ch;
    })
    .join('');
}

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
 * Marca o limpia el estado visual de invalidez en un campo de formulario.
 * @param {HTMLElement | null} input
 * @param {boolean} isInvalid
 */
function setFieldInvalidState(input, isInvalid) {
  if (!input) {
    return;
  }
  if (isInvalid) {
    input.classList.add('input-invalid');
    input.setAttribute('aria-invalid', 'true');
  } else {
    input.classList.remove('input-invalid');
    input.removeAttribute('aria-invalid');
  }
}

/**
 * Construye una caja visual con tabla matricial formateada con textContent.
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
 * Construye una caja visual para el vector de incremento Δ con etiquetas por variable.
 * @param {string} title
 * @param {number[]} delta
 * @param {string[]} vars
 * @param {(val: number) => string} formatter
 * @returns {HTMLDivElement}
 */
function createDeltaVectorBox(title, delta, vars, formatter) {
  const box = document.createElement('div');
  box.className = 'matrix-box';

  const heading = document.createElement('div');
  heading.className = 'matrix-box-title';
  heading.textContent = title;
  box.appendChild(heading);

  const table = document.createElement('table');
  table.className = 'matrix-display-table';
  const tbody = document.createElement('tbody');

  for (let i = 0; i < delta.length; i += 1) {
    const tr = document.createElement('tr');

    const labelTd = document.createElement('td');
    labelTd.style.textAlign = 'left';
    labelTd.style.color = 'var(--text-muted)';
    labelTd.textContent = `Δ${vars[i] ?? `x${toSubscript(i + 1)}`} =`;

    const valTd = document.createElement('td');
    valTd.textContent = formatter(delta[i]);

    tr.appendChild(labelTd);
    tr.appendChild(valTd);
    tbody.appendChild(tr);
  }

  table.appendChild(tbody);
  box.appendChild(table);
  return box;
}

/**
 * Obtiene las variables activas para la dimensión n (x, y, z, w).
 * @param {number} size
 * @returns {string[]}
 */
function getActiveVariables(size) {
  return FIXED_VARIABLES.slice(0, size);
}

/**
 * Genera las etiquetas x⁽⁰⁾, y⁽⁰⁾, ... para el vector inicial de Newton-Raphson.
 * @param {string[]} vars
 * @returns {string[]}
 */
function buildNewtonX0Labels(vars) {
  return vars.map((v) => `${v}⁽⁰⁾`);
}

/**
 * Describe el estado de ejecución para badges y métricas de la tarjeta de resumen.
 * @param {'converged' | 'max_iter' | 'diverged' | 'singular' | 'invalid'} status
 */
function getStatusDescriptor(status) {
  switch (status) {
    case 'converged':
      return {
        badgeVariant: 'success',
        badgeText: 'Convergió',
        metricText: 'Convergencia alcanzada'
      };
    case 'max_iter':
      return {
        badgeVariant: 'warning',
        badgeText: 'Máx. iteraciones',
        metricText: 'Detenido en máx. iteraciones'
      };
    case 'singular':
      return {
        badgeVariant: 'danger',
        badgeText: 'Jacobiano singular',
        metricText: 'Jacobiano singular detectado'
      };
    case 'diverged':
    default:
      return {
        badgeVariant: 'danger',
        badgeText: 'Divergió',
        metricText: 'Divergencia / fuera de dominio'
      };
  }
}

/**
 * Describe en español claro el criterio que detuvo las iteraciones.
 * @param {'converged' | 'max_iter' | 'diverged' | 'singular' | 'invalid'} status
 * @param {'delta' | 'fx' | 'both' | null} stoppedBy
 * @param {number} iterations
 * @returns {string}
 */
function formatStoppedByLabel(status, stoppedBy, iterations) {
  if (status === 'converged') {
    if (stoppedBy === 'both') {
      return '‖Δ‖∞ < tol y ‖F(x)‖∞ < tol';
    }
    if (stoppedBy === 'delta') {
      return 'Incremento ‖Δ‖∞ < tol';
    }
    if (stoppedBy === 'fx') {
      return iterations === 0
        ? '‖F(x⁽⁰⁾)‖∞ < tol (raíz inicial)'
        : 'Residuo ‖F(x)‖∞ < tol';
    }
  }
  if (status === 'max_iter') {
    return 'Límite de iteraciones (maxIter)';
  }
  if (status === 'singular') {
    return 'Detenido por Jacobiano singular';
  }
  return 'Corte por divergencia o dominio';
}

/**
 * Inicializa el controlador de la página de Newton-Raphson.
 */
function initNewtonRaphsonPage() {
  renderStaticFormulas();

  const form = document.getElementById('newton-form');
  const sizeSelect = document.getElementById('system-size');
  const tolInput = document.getElementById('tol-input');
  const maxIterInput = document.getElementById('max-iter-input');
  const decimalsSelect = document.getElementById('decimals-select');

  const functionsContainer = document.getElementById('functions-container');
  const vectorX0Container = document.getElementById('vector-x0-container');
  const formAlerts = document.getElementById('form-alerts');

  const clearBtn = document.getElementById('btn-clear');
  const exampleButtons = document.querySelectorAll('.examples-bar button[data-example]');

  const resultsSection = document.getElementById('results-section');
  const summaryCard = document.getElementById('summary-card');
  const jacobianCard = document.getElementById('jacobian-card');
  const jacobianSymbolicOutput = document.getElementById('jacobian-symbolic-output');
  const tableHint = document.querySelector('#table-card .table-hint');
  const tableContainer = document.getElementById('iterations-table-container');

  const scaleToggleBtn = document.getElementById('btn-scale-toggle');
  const chartNotice = document.getElementById('chart-notice');
  const chartEmptyMessage = document.getElementById('chart-empty-message');
  const chartWrapper = document.getElementById('chart-wrapper');
  const chartCanvas = document.getElementById('convergence-chart');

  /**
   * Estado en memoria de la última ejecución válida para re-renderizar sin recalcular.
   * @type {{
   *   result: ReturnType<typeof newtonRaphson>,
   *   vars: string[]
   * } | null}
   */
  let lastState = null;

  /** @type {'linear' | 'logarithmic'} */
  let currentScale = 'linear';

  function getSelectedSize() {
    const parsed = Number.parseInt(sizeSelect.value, 10);
    return Number.isInteger(parsed) && parsed >= 2 && parsed <= 4 ? parsed : 2;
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
    const summaryText = `${errors[0]} (Se detectaron ${errors.length - 1} errores adicionales en los campos resaltados).`;
    formAlerts.appendChild(createAlertElement('error', summaryText));
  }

  function hideResults() {
    lastState = null;
    destroyConvergenceChart(chartCanvas);
    resultsSection.hidden = true;
  }

  /**
   * Lee los textos crudos actuales de los campos de funciones para conservarlos al cambiar n.
   * @returns {string[]}
   */
  function readRawFunctionStrings() {
    const raw = [];
    const inputs = functionsContainer.querySelectorAll('input.function-expr-input');
    inputs.forEach((input) => {
      const idx = Number.parseInt(input.dataset.index ?? '', 10);
      if (Number.isInteger(idx)) {
        raw[idx] = input.value;
      }
    });
    return raw;
  }

  /**
   * Rellena o limpia los campos de funciones existentes sin normalizar comas.
   * @param {string[] | null} values
   */
  function setFunctionValues(values) {
    const inputs = functionsContainer.querySelectorAll('input.function-expr-input');
    inputs.forEach((input) => {
      const idx = Number.parseInt(input.dataset.index ?? '', 10);
      const val = values?.[idx];
      input.value = val !== undefined && val !== null ? String(val) : '';
      setFieldInvalidState(input, false);
    });
  }

  /**
   * Genera dinámicamente los n campos de funciones f_1 .. f_n y el vector inicial x^(0).
   * @param {number} size
   * @param {string[] | null} [funcValues=null]
   * @param {Array<number | string> | null} [x0Values=null]
   */
  function buildInputs(size, funcValues = null, x0Values = null) {
    const vars = getActiveVariables(size);
    const varsSig = vars.join(', ');

    const handleManualEdit = () => {
      clearActiveExampleChips();
      clearFormAlerts();
    };

    functionsContainer.replaceChildren();

    const panelLabel = document.createElement('span');
    panelLabel.className = 'panel-label';
    panelLabel.textContent = `Ecuaciones del sistema F(${varsSig}) = 0`;
    functionsContainer.appendChild(panelLabel);

    for (let i = 0; i < size; i += 1) {
      const row = document.createElement('div');
      row.className = 'function-row';

      const inputId = `newton-func-${i}`;
      const fnName = `f${toSubscript(i + 1)}(${varsSig})`;

      const label = document.createElement('label');
      label.htmlFor = inputId;
      label.textContent = fnName;

      const input = document.createElement('input');
      input.type = 'text';
      input.id = inputId;
      input.className = 'function-expr-input';
      input.dataset.index = String(i);
      input.maxLength = 200;
      input.autocomplete = 'off';
      input.spellcheck = false;
      input.placeholder = FUNCTION_PLACEHOLDERS[i] ?? '0';
      input.setAttribute(
        'aria-label',
        `Ecuación ${fnName} igualada a cero (máximo 200 caracteres)`
      );

      const initialVal = funcValues?.[i];
      input.value = initialVal !== undefined && initialVal !== null ? String(initialVal) : '';

      input.addEventListener('input', () => {
        setFieldInvalidState(input, false);
        handleManualEdit();
      });

      const equalsSpan = document.createElement('span');
      equalsSpan.className = 'function-equals';
      equalsSpan.setAttribute('aria-hidden', 'true');
      equalsSpan.textContent = '= 0';

      row.appendChild(label);
      row.appendChild(input);
      row.appendChild(equalsSpan);
      functionsContainer.appendChild(row);
    }

    renderVectorInput(vectorX0Container, size, {
      title: `Vector inicial x⁽⁰⁾ (${size})`,
      symbol: 'x',
      prefix: 'newton-x0',
      rowLabels: buildNewtonX0Labels(vars),
      values: x0Values,
      defaultValue: '1',
      placeholder: '1',
      onInput: handleManualEdit
    });
  }

  /**
   * Lee y valida superficialmente las n funciones sin normalizar comas.
   * @param {number} size
   */
  function readFunctionsInput(size) {
    const funcs = new Array(size).fill('');
    const errors = [];
    let firstInvalidInput = null;

    for (let i = 0; i < size; i += 1) {
      const input = functionsContainer.querySelector(
        `input.function-expr-input[data-index="${i}"]`
      );
      const label = `f${toSubscript(i + 1)}`;

      if (!input) {
        errors.push(`No se encontró el campo de la ecuación ${label}.`);
        continue;
      }

      const raw = input.value;
      if (raw.trim().length === 0) {
        setFieldInvalidState(input, true);
        firstInvalidInput = firstInvalidInput ?? input;
        errors.push(`La ecuación ${label} no puede estar vacía.`);
      } else if (raw.length > 200) {
        setFieldInvalidState(input, true);
        firstInvalidInput = firstInvalidInput ?? input;
        errors.push(`La ecuación ${label} supera el máximo permitido de 200 caracteres.`);
      } else {
        setFieldInvalidState(input, false);
        // Importante (spec.md 6): no se normalizan comas en los campos de funciones de Newton
        funcs[i] = raw;
      }
    }

    return {
      valid: errors.length === 0,
      funcs: errors.length === 0 ? funcs : null,
      errors,
      firstInvalidInput
    };
  }

  /**
   * Lee y valida tol y maxIter del formulario.
   */
  function readParameters() {
    const errors = [];
    let firstInvalid = null;

    const tolCheck = validateDecimalInput(tolInput.value, 'La tolerancia (tol)');
    const tolVal = parseDecimalInput(tolInput.value);
    if (!tolCheck.valid || !Number.isFinite(tolVal) || tolVal <= 0) {
      setFieldInvalidState(tolInput, true);
      firstInvalid = firstInvalid ?? tolInput;
      errors.push(
        !tolCheck.valid
          ? tolCheck.error
          : 'La tolerancia (tol) debe ser un número estrictamente mayor que 0.'
      );
    } else {
      setFieldInvalidState(tolInput, false);
    }

    const rawMaxIter = maxIterInput.value.trim();
    const maxIterParsed = /^[+-]?\d+$/.test(rawMaxIter)
      ? Number.parseInt(rawMaxIter, 10)
      : NaN;
    if (!Number.isInteger(maxIterParsed) || maxIterParsed < 1 || maxIterParsed > 1000) {
      setFieldInvalidState(maxIterInput, true);
      firstInvalid = firstInvalid ?? maxIterInput;
      errors.push('El número máximo de iteraciones debe ser un entero entre 1 y 1000.');
    } else {
      setFieldInvalidState(maxIterInput, false);
    }

    return {
      valid: errors.length === 0,
      tol: tolVal,
      maxIter: maxIterParsed,
      errors,
      firstInvalid
    };
  }

  /**
   * Renderiza la tarjeta de resumen de Newton-Raphson.
   */
  function renderSummary(result, vars, decimals) {
    summaryCard.replaceChildren();

    const header = document.createElement('div');
    header.className = 'summary-header';

    const title = document.createElement('h3');
    title.textContent = 'Resumen del Método de Newton-Raphson';

    const badges = document.createElement('div');
    badges.className = 'summary-badges';

    const statusInfo = getStatusDescriptor(result.status);
    badges.appendChild(createBadge(statusInfo.badgeVariant, statusInfo.badgeText));

    if (result.status === 'converged' && result.stoppedBy) {
      const stopBadgeLabel =
        result.stoppedBy === 'both'
          ? 'Parada: Δ y F(x)'
          : result.stoppedBy === 'delta'
            ? 'Parada por ‖Δ‖∞'
            : 'Parada por ‖F(x)‖∞';
      badges.appendChild(createBadge('info', stopBadgeLabel));
    }

    header.appendChild(title);
    header.appendChild(badges);
    summaryCard.appendChild(header);

    const lastEntry =
      result.history.length > 0 ? result.history[result.history.length - 1] : null;
    const finalFxNorm = result.solution && lastEntry ? lastEntry.fxNorm : null;

    const grid = document.createElement('div');
    grid.className = 'summary-grid';
    grid.appendChild(createSummaryMetric('Estado', statusInfo.metricText));
    grid.appendChild(createSummaryMetric('Iteraciones realizadas', String(result.iterations)));
    grid.appendChild(
      createSummaryMetric(
        'Criterio de parada',
        formatStoppedByLabel(result.status, result.stoppedBy, result.iterations)
      )
    );
    grid.appendChild(
      createSummaryMetric('Norma residual ‖F(x)‖∞', formatMetric(finalFxNorm))
    );
    summaryCard.appendChild(grid);

    if ((result.status === 'singular' || result.status === 'diverged') && result.error) {
      const errStack = document.createElement('div');
      errStack.className = 'alerts-stack';
      errStack.appendChild(createAlertElement('error', result.error));
      summaryCard.appendChild(errStack);
    }

    if (result.solution) {
      const solBlock = document.createElement('div');
      solBlock.style.marginTop = '1rem';

      const solLabel = document.createElement('span');
      solLabel.className = 'summary-metric-label';
      solLabel.textContent =
        result.status === 'converged'
          ? 'Vector raíz aproximado:'
          : 'Última aproximación calculada (sin alcanzar tolerancia):';
      solBlock.appendChild(solLabel);

      const chips = document.createElement('div');
      chips.className = 'solution-vector-list';
      result.solution.forEach((val, idx) => {
        const chip = document.createElement('span');
        chip.className = 'solution-chip';
        const varName = vars[idx] ?? `x${toSubscript(idx + 1)}`;
        chip.textContent = `${varName} = ${formatNumber(val, decimals)}`;
        chips.appendChild(chip);
      });
      solBlock.appendChild(chips);
      summaryCard.appendChild(solBlock);
    }

    if (result.warnings.length > 0) {
      const warnStack = document.createElement('div');
      warnStack.className = 'alerts-stack';
      result.warnings.forEach((w) => {
        warnStack.appendChild(createAlertElement('warning', w));
      });
      summaryCard.appendChild(warnStack);
    }
  }

  /**
   * Renderiza la matriz Jacobiana simbólica J(x) usando KaTeX con throwOnError: false.
   */
  function renderSymbolicJacobian(result, vars) {
    jacobianSymbolicOutput.replaceChildren();

    if (!Array.isArray(result.jacobianSymbolic) || result.jacobianSymbolic.length === 0) {
      jacobianCard.hidden = true;
      return;
    }

    jacobianCard.hidden = false;

    const varsSig = vars.join(', ');
    const rowsTex = result.jacobianSymbolic.map((row) => row.join(' & ')).join(' \\\\ ');
    const fullTex = `J(${varsSig}) = \\begin{pmatrix} ${rowsTex} \\end{pmatrix}`;

    if (window.katex) {
      window.katex.render(fullTex, jacobianSymbolicOutput, {
        throwOnError: false,
        displayMode: true
      });
    } else {
      jacobianSymbolicOutput.textContent = fullTex;
    }
  }

  /**
   * Renderiza la tabla de iteraciones desde k = 0 con fila desplegable en cada k >= 1
   * para inspeccionar jacobianUsed (J(x^(k-1)) evaluado) y el vector incremento delta (Δ).
   */
  function renderNewtonTable(result, vars, decimals, preserveExpanded = false) {
    const previouslyExpanded = preserveExpanded ? getExpandedRowKeys(tableContainer) : null;
    const hasExpandableSteps = result.history.some((entry) => entry.k >= 1);

    if (tableHint) {
      tableHint.textContent = hasExpandableSteps
        ? 'Haz clic en cualquier fila desde k = 1 para desplegar u ocultar el Jacobiano evaluado J(x⁽ᵏ⁻¹⁾) y el vector incremento Δ que generaron esa iteración.'
        : 'Solo se registró el estado inicial k = 0 antes de detenerse el proceso; las filas desplegables aparecen a partir de k = 1.';
    }

    const dim = vars.length;
    const fmtReal = (val) => formatNumber(val, decimals);

    const columns = [
      {
        header: 'k',
        getValue: (entry) => String(entry.k)
      }
    ];

    for (let i = 0; i < dim; i += 1) {
      columns.push({
        header: vars[i],
        getValue: (entry) => fmtReal(entry.x?.[i])
      });
    }

    for (let i = 0; i < dim; i += 1) {
      columns.push({
        header: `f${toSubscript(i + 1)}(x)`,
        getValue: (entry) => fmtReal(entry.fx?.[i])
      });
    }

    columns.push({
      header: '‖Δ‖∞',
      getValue: (entry) => formatMetric(entry.deltaNorm)
    });

    columns.push({
      header: '‖F(x)‖∞',
      getValue: (entry) => formatMetric(entry.fxNorm)
    });

    renderIterationsTable(tableContainer, {
      columns,
      rows: result.history,
      getRowKey: (entry) => String(entry.k),
      isRowExpandable: (entry) =>
        entry.k >= 1 && Array.isArray(entry.jacobianUsed) && Array.isArray(entry.delta),
      initialExpandedKeys: previouslyExpanded,
      renderDetailContent: (entry) => {
        const wrapper = document.createElement('div');
        wrapper.style.display = 'flex';
        wrapper.style.flexDirection = 'column';
        wrapper.style.gap = '0.7rem';

        const prevSup = `⁽${toSuperscript(entry.k - 1)}⁾`;
        const currSup = `⁽${toSuperscript(entry.k)}⁾`;

        const caption = document.createElement('p');
        caption.className = 'text-muted';
        caption.style.margin = '0';
        caption.style.fontSize = '0.86rem';
        caption.textContent = `Paso lineal k = ${entry.k} resuelto con LU: J(x${prevSup}) · Δ${currSup} = −F(x${prevSup})  →  x${currSup} = x${prevSup} + Δ${currSup}`;
        wrapper.appendChild(caption);

        const detailGrid = document.createElement('div');
        detailGrid.className = 'detail-grid';

        detailGrid.appendChild(
          createMatrixBox(
            `Jacobiano evaluado J(x${prevSup})`,
            entry.jacobianUsed,
            fmtReal
          )
        );

        detailGrid.appendChild(
          createDeltaVectorBox(
            `Vector incremento Δ${currSup}`,
            entry.delta,
            vars,
            fmtReal
          )
        );

        wrapper.appendChild(detailGrid);
        return wrapper;
      }
    });
  }

  /**
   * Renderiza la gráfica dual de convergencia (‖Δ‖∞ y ‖F(x)‖∞ desde k = 1).
   */
  function renderChartFromState() {
    if (!lastState) {
      return;
    }

    const { result } = lastState;
    const stepEntries = result.history.slice(1);
    const deltaSeries = stepEntries.map((entry) => entry.deltaNorm);
    const fxSeries = stepEntries.map((entry) => entry.fxNorm);

    let emptyMsg =
      'No hay puntos graficables desde k = 1 (0 iteraciones completadas).';
    if (result.status === 'diverged') {
      emptyMsg =
        'No hay puntos graficables desde k = 1: el método se detuvo en k = 1 por fallo de dominio o divergencia (0 puntos graficables).';
    } else if (result.status === 'singular') {
      emptyMsg =
        'No hay puntos graficables desde k = 1: el Jacobiano resultó singular en k = 1 antes de completar el primer paso (0 puntos graficables).';
    } else if (result.status === 'converged') {
      emptyMsg =
        'No hay puntos graficables desde k = 1: el punto inicial x⁽⁰⁾ ya cumplía la tolerancia en k = 0 (0 puntos graficables).';
    }

    renderConvergenceChart(
      {
        canvas: chartCanvas,
        wrapper: chartWrapper,
        noticeEl: chartNotice,
        emptyMessageEl: chartEmptyMessage,
        scaleToggleBtn
      },
      {
        series: [
          {
            label: '‖Δ‖∞ (incremento)',
            values: deltaSeries,
            borderColor: '#1d4ed8',
            backgroundColor: 'rgba(29, 78, 216, 0.12)'
          },
          {
            label: '‖F(x)‖∞ (residuo)',
            values: fxSeries,
            borderColor: '#0f766e',
            backgroundColor: 'rgba(15, 118, 110, 0.12)'
          }
        ],
        scale: currentScale,
        yAxisLabel: 'Norma infinito',
        emptyMessage: emptyMsg
      }
    );
  }

  /**
   * Renderiza resumen, Jacobiano simbólico, tabla y gráfica a partir del estado en memoria.
   * @param {boolean} [redrawSymbolicAndChart=true]
   */
  function renderAllResults(redrawSymbolicAndChart = true) {
    if (!lastState || lastState.result.status === 'invalid') {
      resultsSection.hidden = true;
      return;
    }

    const decimals = getSelectedDecimals();
    const { result, vars } = lastState;

    renderSummary(result, vars, decimals);
    renderNewtonTable(result, vars, decimals, !redrawSymbolicAndChart);

    if (redrawSymbolicAndChart) {
      renderSymbolicJacobian(result, vars);
    }

    resultsSection.hidden = false;

    if (redrawSymbolicAndChart) {
      renderChartFromState();
    }
  }

  /**
   * Resalta el campo de función específico si el mensaje de validación de newtonRaphson
   * identifica una ecuación concreta (f_1, f_2, ...).
   * @param {string | null} errorMsg
   */
  function highlightInvalidFunctionFromError(errorMsg) {
    if (!errorMsg) {
      return;
    }
    const match = errorMsg.match(/\bf_([1-4])\b/);
    if (!match) {
      return;
    }
    const eqIdx = Number.parseInt(match[1], 10) - 1;
    const targetInput = functionsContainer.querySelector(
      `input.function-expr-input[data-index="${eqIdx}"]`
    );
    if (targetInput) {
      setFieldInvalidState(targetInput, true);
      targetInput.focus();
    }
  }

  /**
   * Valida todas las entradas del formulario y ejecuta el algoritmo puro de Newton-Raphson.
   */
  function executeCalculation() {
    clearFormAlerts();
    const size = getSelectedSize();
    const vars = getActiveVariables(size);

    const readFuncs = readFunctionsInput(size);
    const readX0 = readVectorInput(
      vectorX0Container,
      size,
      'x⁽⁰⁾',
      buildNewtonX0Labels(vars)
    );
    const params = readParameters();

    if (!readFuncs.valid || !readX0.valid || !params.valid) {
      const allErrors = [...readFuncs.errors, ...readX0.errors, ...params.errors];
      showFormErrors(allErrors);
      hideResults();

      const firstInvalid =
        readFuncs.firstInvalidInput ?? readX0.firstInvalidInput ?? params.firstInvalid;
      if (firstInvalid) {
        firstInvalid.focus();
      }
      return;
    }

    const result = newtonRaphson(
      readFuncs.funcs,
      vars,
      readX0.vector,
      params.tol,
      params.maxIter
    );

    if (result.status === 'invalid') {
      const msg = result.error ?? 'Los datos ingresados no son válidos para Newton-Raphson.';
      showFormErrors([msg]);
      highlightInvalidFunctionFromError(result.error);
      hideResults();
      return;
    }

    lastState = {
      result,
      vars
    };
    currentScale = 'linear';
    renderAllResults(true);
  }

  // Evento: cambio de dimensión n (2, 3 o 4 variables)
  sizeSelect.addEventListener('change', () => {
    const newSize = getSelectedSize();
    const prevFuncs = readRawFunctionStrings();
    const prevX0 = readRawVectorStrings(vectorX0Container);
    clearActiveExampleChips();
    clearFormAlerts();
    hideResults();
    buildInputs(newSize, prevFuncs, prevX0);
  });

  // Limpieza de estados de error en parámetros escalares
  tolInput.addEventListener('input', () => {
    setFieldInvalidState(tolInput, false);
    clearActiveExampleChips();
    clearFormAlerts();
  });

  maxIterInput.addEventListener('input', () => {
    setFieldInvalidState(maxIterInput, false);
    clearActiveExampleChips();
    clearFormAlerts();
  });

  // Evento: cambio de decimales visibles (re-renderiza desde memoria sin recalcular)
  decimalsSelect.addEventListener('change', () => {
    if (lastState) {
      renderAllResults(false);
    }
  });

  // Evento: alternar escala lineal / logarítmica en la gráfica
  scaleToggleBtn.addEventListener('click', () => {
    if (!lastState) {
      return;
    }
    currentScale = currentScale === 'linear' ? 'logarithmic' : 'linear';
    renderChartFromState();
  });

  // Evento: envío del formulario (botón Calcular)
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    executeCalculation();
  });

  // Evento: botón Limpiar (restaura funciones vacías y x^(0) = [1, ..., 1])
  clearBtn.addEventListener('click', () => {
    clearActiveExampleChips();
    clearFormAlerts();
    setFieldInvalidState(tolInput, false);
    setFieldInvalidState(maxIterInput, false);
    setFunctionValues(null);
    setVectorValues(vectorX0Container, null, '1');
    hideResults();
  });

  // Eventos: botones de los 4 ejemplos precargados
  exampleButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.example;
      const example = key ? NEWTON_EXAMPLES[key] : null;
      if (!example) {
        return;
      }

      clearActiveExampleChips();
      btn.classList.add('active');
      clearFormAlerts();
      setFieldInvalidState(tolInput, false);
      setFieldInvalidState(maxIterInput, false);

      sizeSelect.value = String(example.size);
      tolInput.value = example.tol;
      maxIterInput.value = example.maxIter;

      buildInputs(example.size, example.funcs, example.x0);
      executeCalculation();
    });
  });

  // Renderizado inicial por defecto (2 variables: x, y; vector inicial [1, 1])
  buildInputs(getSelectedSize());
}

initNewtonRaphsonPage();
