import json
import os

# Rutas
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
INPUT_FILE = os.path.join(BASE_DIR, 'data', 'test_2025.json')
TESTS_FILE = os.path.join(BASE_DIR, 'data', 'tests.json')

# Clave con la que se registrará el test en tests.json
TEST_KEY = 'exam2025'
TEST_ID  = 'exam2025'
TEST_NAME = 'Examen Completo 2025'
TEST_BLOCK = 'Exámenes Oficiales'

# Mapeo de letra → índice
letter_to_idx = {'A': 0, 'B': 1, 'C': 2, 'D': 3}

# Cargar test_2025.json
with open(INPUT_FILE, 'r', encoding='utf-8') as f:
    raw = json.load(f)

questions = []
skipped = 0
for item in raw:
    pregunta = item.get('pregunta', '').strip()
    opciones_dict = item.get('opciones', {})
    respuesta = item.get('respuesta', '').strip().upper()

    # Validar que existan las 4 opciones y que la respuesta sea válida
    if not pregunta:
        skipped += 1
        continue
    if respuesta not in letter_to_idx:
        skipped += 1
        print(f"  [WARN] Respuesta inválida '{respuesta}' en: {pregunta[:60]}...")
        continue

    # Construir lista de opciones con etiqueta incluida (consistente con otros tests)
    options = []
    for letra in ['A', 'B', 'C', 'D']:
        texto = opciones_dict.get(letra, '').strip().replace('\n', ' ')
        options.append(f"{letra}: {texto}")

    correct_idx = letter_to_idx[respuesta]

    questions.append({
        "q": pregunta,
        "options": options,
        "correct": correct_idx
    })

print(f"Preguntas convertidas: {len(questions)}")
print(f"Preguntas omitidas:    {skipped}")

# Construir entrada del test
new_entry = {
    "id": TEST_ID,
    "name": TEST_NAME,
    "block": TEST_BLOCK,
    "questions": questions
}

# Cargar tests.json y añadir/sobreescribir la entrada
with open(TESTS_FILE, 'r', encoding='utf-8') as f:
    tests = json.load(f)

if TEST_KEY in tests:
    print(f"La clave '{TEST_KEY}' ya existe en tests.json — se sobreescribirá.")
else:
    print(f"Añadiendo nueva clave '{TEST_KEY}' a tests.json.")

tests[TEST_KEY] = new_entry

with open(TESTS_FILE, 'w', encoding='utf-8') as f:
    json.dump(tests, f, ensure_ascii=False, indent=2)

print(f"\n✅ tests.json actualizado correctamente.")
print(f"   Test '{TEST_NAME}' → {len(questions)} preguntas bajo la clave '{TEST_KEY}'.")
