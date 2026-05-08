#!/usr/bin/env python3
"""
convert_pdfs.py — Convierte los cuestionarios SIDRA (PDF) en un JSON persistente.

Uso:
    python convert_pdfs.py

El script escanea recursivamente la carpeta `Cuestionarios_SIDRA_con_soluciones`
en busca de archivos .pdf, extrae las preguntas y genera:
  - data/tests.json   ← Base de datos completa usada por la web app

Puedes volver a ejecutarlo cada vez que añadas PDFs nuevos; los tests
existentes se actualizan y los nuevos se añaden automáticamente.
"""

import json
import os
import re
import sys
from pathlib import Path

# ─── Intentar importar pdfplumber ───────────────────────────────────────────
try:
    import pdfplumber
except ImportError:
    print("ERROR: pdfplumber no está instalado.")
    print("  Instálalo con:  pip install pdfplumber")
    sys.exit(1)

# ─── Configuración ──────────────────────────────────────────────────────────
SCRIPT_DIR = Path(__file__).parent
PDF_ROOT   = SCRIPT_DIR / "Cuestionarios_SIDRA_con_soluciones"
OUTPUT_DIR = SCRIPT_DIR / "data"
OUTPUT_FILE = OUTPUT_DIR / "tests.json"

# Mapa de código de carpeta → nombre legible del bloque temático
BLOCK_NAMES = {
    "B1": "Bloque 1 – Ingeniería del Software",
    "B2": "Bloque 2 – CMMi",
    "B3": "Bloque 3 – Ingeniería de Requisitos",
    "B4": "Bloque 4 – Gestión de Proyectos",
}

# Letras de opción que reconoce el parser
OPTION_LETTERS = list("ABCDEFGH")


def clean(text: str) -> str:
    """Elimina caracteres de control y espacios extra."""
    if text is None:
        return ""
    # Reemplazar saltos de línea por espacios y colapsar múltiples espacios
    text = re.sub(r"\s+", " ", text.strip())
    return text


def infer_block_name(folder_name: str) -> str:
    """Deduce el nombre del bloque a partir del nombre de la carpeta."""
    prefix = folder_name[:2].upper()
    return BLOCK_NAMES.get(prefix, folder_name)


def letter_to_index(letter: str) -> int:
    """Convierte 'A' → 0, 'B' → 1, …"""
    letter = letter.strip().upper()
    if letter in OPTION_LETTERS:
        return OPTION_LETTERS.index(letter)
    return 0


def parse_pdf(pdf_path: Path) -> dict | None:
    """
    Parsea un PDF de cuestionario SIDRA y devuelve un dict con:
      id, name, block, folder, questions: [{q, options, correct}]
    Devuelve None si el PDF no tiene el formato esperado.
    """
    try:
        with pdfplumber.open(pdf_path) as pdf:
            pages = [p.extract_text() or "" for p in pdf.pages]
    except Exception as e:
        print(f"  ⚠ No se pudo leer {pdf_path.name}: {e}")
        return None

    if not pages:
        return None

    # ── Página 1: metadatos ──────────────────────────────────────────────────
    meta_text = pages[0]
    id_match   = re.search(r"Id:\s*(\S+)", meta_text)
    name_match = re.search(r"Nombre:\s*(.+)", meta_text)

    quiz_id   = id_match.group(1).strip()   if id_match   else pdf_path.stem.split("_")[-1]
    quiz_name = name_match.group(1).strip() if name_match else pdf_path.stem

    # ── Páginas 2…N: preguntas ───────────────────────────────────────────────
    questions = []

    for page_text in pages[1:]:
        if not page_text.strip():
            continue

        lines = [l.strip() for l in page_text.splitlines() if l.strip()]

        # La primera línea debe ser "Pregunta número: N"
        if not lines or not re.match(r"Pregunta\s+n[uú]mero\s*:\s*\d+", lines[0], re.IGNORECASE):
            continue

        # Encontrar la línea con la respuesta correcta (siempre la última)
        correct_line = None
        for line in reversed(lines):
            m = re.match(r"Respuesta\s+correcta\s*:\s*([A-H])", line, re.IGNORECASE)
            if m:
                correct_line = m
                break

        if correct_line is None:
            print(f"  ⚠ Página sin 'Respuesta correcta' en {pdf_path.name} — omitida")
            continue

        correct_letter = correct_line.group(1).upper()
        correct_index  = letter_to_index(correct_letter)

        # Extraer texto de la pregunta y las opciones
        # Las opciones empiezan con una letra seguida de ':'
        option_pattern = re.compile(r"^([A-H]):\s*(.+)$", re.IGNORECASE)

        question_lines = []
        options_dict   = {}   # letra → lista de líneas de texto
        current_option = None

        for line in lines[1:]:   # saltamos "Pregunta número: N"
            # ¿Es la línea de respuesta correcta?
            if re.match(r"Respuesta\s+correcta\s*:", line, re.IGNORECASE):
                break

            m = option_pattern.match(line)
            if m:
                current_option = m.group(1).upper()
                options_dict[current_option] = [m.group(2)]
            elif current_option is not None:
                # Continuación de la opción anterior (texto partido en varias líneas)
                options_dict[current_option].append(line)
            else:
                # Todavía no hemos llegado a las opciones → texto de la pregunta
                question_lines.append(line)

        question_text = clean(" ".join(question_lines))
        if not question_text:
            continue

        # Construir lista de opciones en orden (A, B, C, D, …)
        options = []
        for letter in sorted(options_dict.keys()):
            option_text = clean(f"{letter}: " + " ".join(options_dict[letter]))
            options.append(option_text)

        # Verificar que la respuesta correcta tiene opción correspondiente
        if correct_letter not in options_dict:
            print(f"  ⚠ Respuesta '{correct_letter}' no encontrada en opciones de '{question_text[:40]}…' — omitida")
            continue

        questions.append({
            "q":       question_text,
            "options": options,
            "correct": correct_index
        })

    if not questions:
        print(f"  ⚠ No se extrajeron preguntas de {pdf_path.name}")
        return None

    # Bloque temático basado en el nombre de la carpeta padre
    folder_name = pdf_path.parent.name
    block_name  = infer_block_name(folder_name)

    return {
        "id":        quiz_id,
        "name":      quiz_name,
        "block":     block_name,
        "folder":    folder_name,
        "source":    pdf_path.name,
        "questions": questions
    }


def main():
    print("═" * 60)
    print("  Conversor PDF → JSON  (Cuestionarios SIDRA)")
    print("═" * 60)

    if not PDF_ROOT.exists():
        print(f"ERROR: No se encontró la carpeta de PDFs:\n  {PDF_ROOT}")
        sys.exit(1)

    # Cargar datos existentes (para actualización incremental)
    existing: dict[str, dict] = {}
    if OUTPUT_FILE.exists():
        try:
            with OUTPUT_FILE.open(encoding="utf-8") as f:
                existing = json.load(f)
            print(f"📂 Datos existentes cargados: {len(existing)} tests\n")
        except Exception as e:
            print(f"⚠ No se pudo leer {OUTPUT_FILE}: {e} — se creará desde cero\n")

    # Recorrer todas las carpetas y PDFs
    added   = 0
    updated = 0
    skipped = 0

    for pdf_path in sorted(PDF_ROOT.rglob("*.pdf")):
        rel = pdf_path.relative_to(SCRIPT_DIR)
        print(f"📄 Procesando: {rel}")

        result = parse_pdf(pdf_path)
        if result is None:
            skipped += 1
            continue

        quiz_id = result["id"]
        if quiz_id in existing:
            existing[quiz_id] = result
            print(f"   ✏  Actualizado  →  ID={quiz_id}  ({len(result['questions'])} preguntas)")
            updated += 1
        else:
            existing[quiz_id] = result
            print(f"   ✅ Añadido      →  ID={quiz_id}  ({len(result['questions'])} preguntas)")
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
