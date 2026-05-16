#!/usr/bin/env python3
"""
convert_wooclaps_sstt.py — Convierte los cuestionarios de Wooclaps (XLSX) de
la asignatura SSTT al formato JSON usado por la web app.

Uso:
    python convert_wooclaps_sstt.py

Escanea la carpeta `wooclaps-sstt` en busca de archivos .xlsx y genera:
    data/tests_sstt.json  ← Base de datos de tests de SSTT para la web app

Puedes volver a ejecutarlo cada vez que añadas nuevos XLSX; los tests
existentes se actualizan y los nuevos se añaden automáticamente.

Formato de los XLSX de Wooclaps:
    Columna 1: Type  (MCQ, etc.)
    Columna 2: Title (enunciado de la pregunta)
    Columna 3: Correct (número 1-based indicando qué opción es correcta)
    Columnas 4+: Choice (opciones de respuesta)
"""

import json
import os
import re
import sys
from pathlib import Path

# ─── Intentar importar openpyxl ─────────────────────────────────────────────
try:
    import openpyxl
except ImportError:
    print("ERROR: openpyxl no está instalado.")
    print("  Instálalo con:  pip install openpyxl")
    sys.exit(1)

# ─── Configuración ──────────────────────────────────────────────────────────
SCRIPT_DIR  = Path(__file__).parent
XLSX_ROOT   = SCRIPT_DIR / "wooclaps-sstt"
OUTPUT_DIR  = SCRIPT_DIR / "data"
OUTPUT_FILE = OUTPUT_DIR / "tests_sstt.json"

# Letras de opción para etiquetar las respuestas (igual que en GPDS)
OPTION_LETTERS = list("ABCDEFGH")

# Mapeo de nombre de archivo a tema legible.
# Se infiere automáticamente desde el nombre del fichero, pero puedes
# sobreescribir aquí si quieres nombres más bonitos.
CUSTOM_NAMES: dict[str, str] = {}


def clean(text: str) -> str:
    """Elimina caracteres de control y espacios extra."""
    if text is None:
        return ""
    text = re.sub(r"\s+", " ", str(text).strip())
    return text


def infer_name_from_filename(filename: str) -> str:
    """
    Deduce un nombre legible a partir del nombre del fichero XLSX.
    Ejemplo: 'JNCDIB_Tema_5_DHCP_-_2025-_2026-questions.xlsx'
         →   'Tema 5 DHCP (2025-2026)'
    """
    stem = Path(filename).stem  # quita .xlsx
    # Quitar el prefijo de código (ej. 'JNCDIB_')
    stem = re.sub(r"^[A-Z]{6}_", "", stem)
    # Quitar el sufijo '-questions'
    stem = re.sub(r"-questions$", "", stem, flags=re.IGNORECASE)
    # Reemplazar guiones bajos y guiones múltiples por espacios
    stem = stem.replace("_", " ").replace("-", " ")
    # Colapsar espacios múltiples
    stem = re.sub(r"\s+", " ", stem).strip()
    return stem


def infer_block_from_filename(filename: str) -> str:
    """
    Infiere el bloque temático desde el nombre del fichero.
    Usa el número de tema si lo encuentra.
    """
    m = re.search(r"Tema[_\s]+(\d+)", filename, re.IGNORECASE)
    if m:
        return f"Tema {m.group(1)}"
    return "SSTT"


def parse_xlsx(xlsx_path: Path) -> dict | None:
    """
    Parsea un XLSX de Wooclaps y devuelve un dict compatible con la app:
      { id, name, block, source, questions: [{q, options, correct}] }
    Devuelve None si no tiene el formato esperado.
    """
    try:
        wb = openpyxl.load_workbook(xlsx_path, data_only=True)
    except Exception as e:
        print(f"  ⚠ No se pudo abrir {xlsx_path.name}: {e}")
        return None

    ws = wb.active
    rows = list(ws.iter_rows(values_only=True))

    if not rows:
        print(f"  ⚠ {xlsx_path.name} está vacío")
        return None

    # Fila 0 es cabecera: Type | Title | Correct | Choice | Choice | ...
    header = [str(c).strip().lower() if c else "" for c in rows[0]]

    # Validar columnas mínimas
    if len(header) < 4:
        print(f"  ⚠ {xlsx_path.name} tiene menos de 4 columnas — omitido")
        return None

    questions = []
    skipped_rows = 0

    for row_idx, row in enumerate(rows[1:], start=2):
        if not any(row):
            continue  # fila vacía

        q_type   = clean(row[0]).upper() if row[0] else ""
        q_title  = clean(row[1]) if row[1] else ""
        q_correct = clean(row[2]) if row[2] else ""

        # Solo procesamos preguntas MCQ con enunciado
        if q_type != "MCQ" or not q_title:
            skipped_rows += 1
            continue

        # Opciones: columnas 3 en adelante
        raw_choices = [clean(row[i]) for i in range(3, len(row)) if i < len(row) and row[i]]

        if not raw_choices:
            print(f"  ⚠ Fila {row_idx}: sin opciones — omitida")
            skipped_rows += 1
            continue

        # Etiquetar opciones como "A: texto", "B: texto", …
        options = []
        for i, choice_text in enumerate(raw_choices):
            if i < len(OPTION_LETTERS):
                options.append(f"{OPTION_LETTERS[i]}: {choice_text}")
            else:
                options.append(choice_text)

        # Convertir el número 1-based de Wooclaps a índice 0-based
        try:
            correct_idx = int(float(q_correct)) - 1
        except (ValueError, TypeError):
            print(f"  ⚠ Fila {row_idx}: valor 'Correct' inválido '{q_correct}' — omitida")
            skipped_rows += 1
            continue

        if correct_idx < 0 or correct_idx >= len(options):
            print(f"  ⚠ Fila {row_idx}: índice correcto {correct_idx} fuera de rango — omitida")
            skipped_rows += 1
            continue

        questions.append({
            "q":       q_title,
            "options": options,
            "correct": correct_idx
        })

    if not questions:
        print(f"  ⚠ No se extrajeron preguntas de {xlsx_path.name}")
        return None

    # ID único basado en el prefijo del archivo (ej. 'JNCDIB')
    prefix_match = re.match(r"^([A-Z]{6})", xlsx_path.stem)
    quiz_id = prefix_match.group(1).lower() if prefix_match else xlsx_path.stem.lower()

    # Nombre e informe
    quiz_name  = CUSTOM_NAMES.get(quiz_id, infer_name_from_filename(xlsx_path.name))
    quiz_block = infer_block_from_filename(xlsx_path.name)

    return {
        "id":        quiz_id,
        "name":      quiz_name,
        "block":     quiz_block,
        "source":    xlsx_path.name,
        "questions": questions,
        "_skipped":  skipped_rows
    }


def main():
    print("═" * 60)
    print("  Conversor Wooclaps XLSX → JSON  (Asignatura SSTT)")
    print("═" * 60)

    if not XLSX_ROOT.exists():
        print(f"ERROR: No se encontró la carpeta de XLSX:\n  {XLSX_ROOT}")
        sys.exit(1)

    # Cargar datos existentes (actualización incremental)
    existing: dict[str, dict] = {}
    if OUTPUT_FILE.exists():
        try:
            with OUTPUT_FILE.open(encoding="utf-8") as f:
                existing = json.load(f)
            print(f"📂 Datos existentes cargados: {len(existing)} tests\n")
        except Exception as e:
            print(f"⚠ No se pudo leer {OUTPUT_FILE}: {e} — se creará desde cero\n")

    added   = 0
    updated = 0
    skipped = 0

    for xlsx_path in sorted(XLSX_ROOT.glob("*.xlsx")):
        rel = xlsx_path.relative_to(SCRIPT_DIR)
        print(f"📄 Procesando: {rel}")

        result = parse_xlsx(xlsx_path)
        if result is None:
            skipped += 1
            continue

        # Eliminar campo interno antes de guardar
        skipped_rows = result.pop("_skipped", 0)
        quiz_id = result["id"]

        if quiz_id in existing:
            existing[quiz_id] = result
            print(f"   ✏  Actualizado  → ID={quiz_id}  ({len(result['questions'])} preguntas, {skipped_rows} omitidas)")
            updated += 1
        else:
            existing[quiz_id] = result
            print(f"   ✅ Añadido      → ID={quiz_id}  ({len(result['questions'])} preguntas, {skipped_rows} omitidas)")
            added += 1

    # Guardar el JSON
    OUTPUT_DIR.mkdir(exist_ok=True)
    with OUTPUT_FILE.open("w", encoding="utf-8") as f:
        json.dump(existing, f, ensure_ascii=False, indent=2)

    print()
    print("═" * 60)
    print(f"  Resultado:")
    print(f"    ✅ Añadidos:    {added}")
    print(f"    ✏  Actualizados: {updated}")
    print(f"    ⚠  Omitidos:   {skipped}")
    print(f"    📦 Total tests: {len(existing)}")
    print(f"    💾 Guardado en: {OUTPUT_FILE.relative_to(SCRIPT_DIR)}")
    print("═" * 60)


if __name__ == "__main__":
    main()
