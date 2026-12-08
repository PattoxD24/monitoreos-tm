// Utilities to calculate automatic prediction max grade and status per subject

// Extract the last completed activity key (e.g., 'A12') based on non-empty values in the row
export function getLastActivity(row) {
  if (!row) return null;
  const activityKeys = Object.keys(row)
    .filter((k) => /^A\d+$/.test(k))
    .sort((a, b) => parseInt(a.slice(1)) - parseInt(b.slice(1)));

  let last = null;
  for (const key of activityKeys) {
    const raw = row[key];
    const value = typeof raw === 'string' ? raw.replace(/\s/g, '') : raw;
    if (value !== undefined && value !== null && value !== '') {
      last = key;
    }
  }
  return last;
}

// Calculate the maximum possible final grade for a subject row, given its ponderation map
// row: monitoring data for one subject of a student (includes A1..An and "Ponderado")
// ponderations: object like { A1: '10a', A2: '5e', ... }
export function calculateMaxPredictionForRow(row, ponderations) {
  if (!row || !ponderations || Object.keys(ponderations).length === 0) {
    // Fallback to current ponderado if no ponderations
    const p = parseFloat(row?.Ponderado);
    return Number.isFinite(p) ? Math.round(p) : 0;
  }

  const lastActivity = getLastActivity(row);
  const lastNum = lastActivity ? parseInt(lastActivity.slice(1)) : 0;

  // Build ordered list of activities existing in ponderations
  const acts = Object.keys(ponderations)
    .filter((k) => /^A\d+$/.test(k))
    .sort((a, b) => parseInt(a.slice(1)) - parseInt(b.slice(1)));

  let completedSum = 0;
  let maxFutureSum = 0;

  for (const act of acts) {
    const weight = parseFloat(ponderations[act]) || 0;
    const num = parseInt(act.slice(1));
    const raw = row[act];
    const str = typeof raw === 'string' ? raw.replace(/\s/g, '') : raw;

    if (num <= lastNum) {
      // Treat numeric grades; non-numeric entries (NE, SD, NP, SC, DA) count as 0 earned
      const grade = Math.round(parseFloat(str)) || 0;
      completedSum += (grade * weight) / 100;
    } else {
      // Future activities: assume 100 for max prediction
      maxFutureSum += (100 * weight) / 100;
    }
  }

  return Math.round(completedSum + maxFutureSum);
}

// Detect special flags in a subject row
export function detectFlags(row) {
  const values = Object.values(row || {}).map((v) => (typeof v === 'string' ? v.replace(/\s/g, '') : v));
  const hasNP = values.includes('NP') || row?.Ponderado === 'NP';
  const hasSD = values.includes('SD');
  const hasDA = values.includes('DA');
  return { hasNP, hasSD, hasDA };
}

// Detecta si la actividad de examen final (sufijo de ponderación 'ef') ya tiene
// cualquier valor capturado (número, NP, SD, NE, DA). En ese caso la materia se
// considera "cerrada" y los status de alerta temprana dejan de aplicar.
function hasFinalExamGrade(row, ponderations) {
  if (!row || !ponderations) return false;
  return Object.keys(ponderations).some((act) => {
    if (!/^A\d+$/.test(act)) return false;
    const match = String(ponderations[act] ?? '').trim().match(/([a-zA-Z]+)$/);
    if (!match || match[1].toLowerCase() !== 'ef') return false;
    const raw = row[act];
    const value = typeof raw === 'string' ? raw.replace(/\s/g, '') : raw;
    return value !== undefined && value !== null && value !== '';
  });
}

// Compute status for a subject using prediction and business rules
// Returns { statusText, reason, maxPrediction }
export function computeSubjectStatus(row, ponderations) {
  const nombreMateria = row?.['Nombre de la materia'];

  const ponderadoNumerico = parseFloat(row?.Ponderado) || 0;
  const faltasAlumno = parseFloat(row?.['Faltas del alumno']) || 0;
  const limiteFaltas = parseFloat(row?.['Límite de faltas']) || 1;
  const porcentajeFaltas = (faltasAlumno / limiteFaltas) * 100;
  const neAlumno = parseFloat(row?.['NE alumno']) || 0;
  const limiteNE = parseFloat(row?.['Límite de NE']) || 1;
  const porcentajeNE = (neAlumno / limiteNE) * 100;

  const { hasNP, hasSD, hasDA } = detectFlags(row);

  if (hasNP) {
    return { statusText: 'NP', reason: 'Tiene NP en alguna actividad', maxPrediction: 0 };
  }

  if (porcentajeFaltas > 100 || porcentajeNE > 100) {
    return { statusText: 'Recursar', reason: 'Excedió límites de faltas o NE', maxPrediction: 0 };
  }

  const maxPrediction = calculateMaxPredictionForRow(row, ponderations);
  const finalExamDone = hasFinalExamGrade(row, ponderations);

  // SD: la materia pasa a "Sin derecho" y debe recursar automáticamente.
  if (hasSD) {
    return { statusText: 'Recursar', reason: 'Sin derecho (SD)', maxPrediction };
  }

  // Con al menos un DA y predicción máxima < 70 (asumiendo 100 en futuras), se recursa.
  if (hasDA && maxPrediction < 70) {
    return { statusText: 'Recursar', reason: 'Pred. Máx < 70 con DA', maxPrediction };
  }

  // Predicción máxima < 50 (aun con 100 en actividades futuras) se recursa.
  if (maxPrediction < 50) {
    return { statusText: 'Recursar', reason: 'Predicción máxima < 50', maxPrediction };
  }

  // Orden de gravedad: Faltas/NE (riesgo administrativo irreversible) y Extraordinario
  // (ya no alcanza en ordinario) se evalúan ANTES que Peligro (recuperable).
  const alsoExtraordinario = maxPrediction >= 50 && maxPrediction < 70;

  // Faltas/NE altos (>= 80%). Si el examen final ya se capturó, no aplican.
  if (!finalExamDone && porcentajeFaltas >= 80) {
    return { statusText: 'Faltas', reason: 'Faltas ≥ 80%', maxPrediction, alsoExtraordinario };
  }

  if (!finalExamDone && porcentajeNE >= 80) {
    return { statusText: 'NE', reason: 'NE ≥ 80%', maxPrediction, alsoExtraordinario };
  }

  // Extraordinario: predicción máxima entre 50 y 69.9. DA y SD ya recursaron antes.
  if (maxPrediction >= 50 && maxPrediction < 70) {
    return { statusText: 'Extraordinario', reason: 'Predicción máxima permite extraordinario', maxPrediction };
  }

  // Peligro de recursar: ponderado actual < 60 y predicción máxima < 80.
  // Aquí la predicción ya es >= 70 (si no, habría salido como Extraordinario).
  // Si el examen final ya se capturó, la alerta temprana deja de aplicar.
  if (!finalExamDone && ponderadoNumerico < 60 && maxPrediction < 80) {
    return { statusText: 'Peligro', reason: 'Ponderado < 60 y Pred. Máx < 80', maxPrediction };
  }

  // Bajo promedio (antes "Peligro" leve): indicadores altos pero no entra a reglas superiores
  if (!finalExamDone && ponderadoNumerico < 70) {
    return { statusText: 'Bajo promedio', reason: 'Ponderado < 70', maxPrediction };
  }

  return { statusText: 'OK', reason: 'Sin riesgo', maxPrediction };
}
