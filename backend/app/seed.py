"""Fictional but realistic sample data (Paraguay). Run: uv run python -m app.seed

Every person, supplier, client, RUC, CI and invoice number here is invented.
RUCs carry a valid modulo-11 check digit so they look and validate like real ones.
"""
import random
from datetime import date, datetime, timedelta

from .db import Base, SessionLocal, engine
from .models import (Activity, Chapter, Company, Employee, Expense, HoursEntry, Invoice, Item, MonthlyResult,
                     Project, PurchaseOrder, RepairLine, RepairOrder, StockMove, User)
from .security import hash_password

M = 1_000_000
R = random.Random(2026)
TODAY = date.today()  # open/paid status is computed against the real date


def ruc_dv(base: str) -> int:
    """Paraguayan RUC check digit (modulo 11, weights 2..11 from the right)."""
    total, k = 0, 2
    for ch in reversed(base):
        total += int(ch) * k
        k = 2 if k == 11 else k + 1
    r = total % 11
    return 11 - r if r > 1 else 0


def ruc(base: str) -> str:
    return f"{base}-{ruc_dv(base)}"


def mdate(m: float) -> date:
    """month index (Jan 2026 = 0) -> date"""
    y, mo = 2026 + int(m // 12), int(m % 12) + 1
    day = min(28, 1 + int((m % 1) * 28))
    return date(y, mo, day)


def rnd_date(m0: float, m1: float) -> date:
    d0, d1 = mdate(m0), min(mdate(m1), TODAY)
    if d1 <= d0:
        return d0
    return d0 + timedelta(days=R.randint(0, (d1 - d0).days))


def phone() -> str:
    return f"{R.choice(['0981', '0982', '0983', '0971', '0972', '0991', '0985'])} {R.randint(100, 999)} {R.randint(100, 999)}"


# ---------------------------------------------------------------- companies & users
COMPANIES = [
    ("mafado", "Mafado – Construction", "construction", "Mafado S.A.", "80045217", "Av. Eusebio Ayala km 4,5 – Asunción", "16532847", "001-001"),
    ("pietra", "Pietra – Equipment & Logistics", "logistics", "Pietra S.A.", "80098341", "Ruta PY02 km 18 – Capiatá", "16540112", "001-001"),
    ("moto", "Motorcycle Business", "retail", "Moto Center S.R.L.", "80102776", "Av. Mcal. López 4120 – Fernando de la Mora", "16547390", "001-002"),
    ("dir1", "Director A – Sole proprietorship", "sole", "Unipersonal Director A", "2984511", "Asunción", "16551204", "001-001"),
    ("dir2", "Director B – Sole proprietorship", "sole", "Unipersonal Director B", "3120786", "Asunción", "16551877", "001-001"),
]

USERS = [
    ("director@mafado.demo", "Dirección General", "director", "*"),
    ("contabilidad@mafado.demo", "Lourdes Paredes (Contadora)", "accountant", "*"),
    ("obra@mafado.demo", "Ing. Derlis Cáceres (Obra)", "supervisor", "mafado"),
    ("taller@mafado.demo", "Rubén Sosa (Jefe de taller)", "workshop", "moto"),
]
DEMO_PASSWORD = "demo1234"

# ---------------------------------------------------------------- parties
SUPPLIERS = {
    "Materials": [("Cementos del Este S.A.", "80031544"), ("Hierros Central S.A.", "80027810"), ("Ladrillería San Blas S.R.L.", "80066123"),
                  ("Áridos Tebicuary S.R.L.", "80071459"), ("Hormigonera Ypacaraí S.A.", "80052287"), ("Cerámica Guaireña S.A.", "80019934"),
                  ("Pinturas Chaco S.R.L.", "80083305"), ("Ferretería Industrial Luque S.A.", "80040728")],
    "Subcontract": [("ElectroRed S.R.L.", "80088214"), ("Sanitarios Mburicaó S.R.L.", "80091637"), ("Climatización Norte S.R.L.", "80094470"),
                    ("Vidriería Asunción S.R.L.", "80076652")],
    "Equipment": [("Pietra S.A.", "80098341"), ("Andamios Paraguay S.R.L.", "80068915")],
}
CLIENTS = {
    "P-101": ("Desarrollos Inmobiliarios del Sur S.A.", "80074426"),
    "P-102": ("LogiSur Paraguay S.R.L.", "80085093"),
    "P-103": ("Centro Médico San Rafael S.A.", "80029618"),
    "P-104": ("Benítez Ocampo, Carlos Alberto", "2345871"),
    "P-105": ("Corporación Andina del Paraguay S.A.", "80061187"),
    "P-106": ("Distribuidora La Esquina S.R.L.", "80079240"),
    "P-201": ("Mafado S.A. (interempresa)", "80045217"),
    "P-202": ("Mafado S.A. (interempresa)", "80045217"),
}

# ---------------------------------------------------------------- projects
# id, company, name, cost centre, est hours, actual hours, chapters (name, budget M, spent M, progress %, start, end)
PROJECTS = [
    ("P-101", "mafado", "Torre Residencial Lambaré", "CC-01 Edificios", 18000, 9300, [
        ("Obras preliminares", 180, 175, 100, 3, 4), ("Fundaciones", 620, 655, 100, 3, 6), ("Estructura de H°A°", 1500, 1010, 60, 5, 14),
        ("Mampostería", 520, 160, 30, 9, 16), ("Instalaciones", 780, 210, 20, 10, 18), ("Terminaciones", 600, 0, 0, 15, 20)]),
    ("P-102", "mafado", "Depósito Logístico San Lorenzo", "CC-02 Industrial", 7200, 7000, [
        ("Movimiento de suelo", 150, 158, 100, 2, 3), ("Fundaciones", 320, 345, 100, 3, 5), ("Estructura metálica", 640, 690, 100, 4, 8),
        ("Techo y cerramientos", 380, 360, 85, 7, 11), ("Instalaciones", 260, 175, 55, 8, 12.5), ("Pisos y terminaciones", 100, 10, 10, 10.5, 14)]),
    ("P-103", "mafado", "Ampliación Centro Médico Luque", "CC-03 Salud", 9800, 2500, [
        ("Demolición", 120, 115, 100, 8, 9), ("Fundaciones", 380, 330, 90, 9, 11), ("Estructura de H°A°", 900, 240, 25, 10, 16),
        ("Instalaciones", 700, 0, 0, 13, 20), ("Terminaciones", 500, 0, 0, 17, 22)]),
    ("P-104", "mafado", "Vivienda Unifamiliar Villa Morra", "CC-04 Residencial", 3100, 3350, [
        ("Estructura", 260, 285, 100, 1, 5), ("Mampostería", 150, 168, 100, 4, 7),
        ("Instalaciones", 170, 196, 95, 6, 10), ("Terminaciones", 200, 205, 80, 9, 12)]),
    ("P-105", "mafado", "Edificio de Oficinas Fernando de la Mora", "CC-01 Edificios", 26000, 3950, [
        ("Movimiento de suelo", 200, 190, 100, 6, 7), ("Fundaciones", 850, 420, 55, 7, 12.5), ("Estructura de H°A°", 2400, 180, 8, 11, 19),
        ("Instalaciones", 1300, 0, 0, 14, 22), ("Terminaciones", 1100, 0, 0, 18, 24)]),
    ("P-106", "mafado", "Remodelación Local Comercial Mcal. López", "CC-05 Comercial", 2200, 1650, [
        ("Demolición", 45, 44, 100, 9, 9.5), ("Instalaciones", 120, 118, 90, 9.3, 11.5), ("Terminaciones", 160, 104, 60, 10.5, 12.5)]),
    ("P-201", "pietra", "Alquiler grúa torre – Torre Lambaré", "CC-P1 Alquileres", 1200, 520, [
        ("Movilización", 40, 38, 100, 9, 9.5), ("Alquiler mensual", 240, 90, 40, 9, 15), ("Operador y mantenimiento", 30, 14, 40, 9, 15)]),
    ("P-202", "pietra", "Logística de áridos – Depósito San Lorenzo", "CC-P2 Logística", 3000, 2450, [
        ("Transporte de áridos", 380, 310, 80, 2, 13), ("Operación de equipos", 120, 95, 82, 2, 13)]),
]

MATERIAL_LINES = [
    ("Cemento Portland 50 kg", "bolsa", 62_000), ("Varilla Ø12 mm x 12 m", "barra", 76_000), ("Varilla Ø8 mm x 12 m", "barra", 34_000),
    ("Hormigón elaborado H-21", "m³", 980_000), ("Ladrillo hueco 6 agujeros", "u", 1_500), ("Arena lavada", "m³", 150_000),
    ("Piedra triturada 4ta", "m³", 230_000), ("Porcelanato 60x60", "m²", 120_000), ("Pintura látex interior 20 L", "balde", 450_000),
    ("Caño PVC 100 mm x 6 m", "barra", 95_000), ("Cable unipolar 4 mm²", "m", 6_500),
]
SUB_LINES = ["Instalación eléctrica – certificado N° {n}", "Instalación sanitaria – certificado N° {n}",
             "Aire acondicionado – avance N° {n}", "Aberturas de aluminio – certificado N° {n}"]
EQ_LINES = ["Alquiler retroexcavadora – {n} días", "Alquiler andamios tubulares – {n} días", "Camión volquete – {n} viajes"]
CREWS = ["Cuadrilla A (8 operarios)", "Cuadrilla B (6 operarios)", "Cuadrilla C (5 operarios)", "Encofradores (4)", "Electricistas (3)",
         "Plomeros (2)", "Pintores (4)", "Operador grúa (1)", "Choferes (2)"]


def category_for(chapter: str) -> list[str]:
    c = chapter.lower()
    if "instalac" in c:
        return ["Subcontract", "Materials", "Labour"]
    if "alquiler" in c or "movil" in c or "operac" in c or "operador" in c or "transporte" in c:
        return ["Equipment", "Labour"]
    if "suelo" in c or "demol" in c:
        return ["Equipment", "Labour", "Materials"]
    return ["Materials", "Materials", "Labour", "Subcontract"]


def describe(cat: str, amount: float) -> tuple[str, str, str]:
    """-> description, supplier, supplier ruc"""
    if cat == "Materials":
        name, unit, price = R.choice(MATERIAL_LINES)
        qty = max(1, round(amount / price))
        sup, r = R.choice(SUPPLIERS["Materials"])
        return f"{name} x {qty:,} {unit}".replace(",", "."), sup, ruc(r)
    if cat == "Subcontract":
        sup, r = R.choice(SUPPLIERS["Subcontract"])
        return R.choice(SUB_LINES).format(n=R.randint(1, 6)), sup, ruc(r)
    if cat == "Equipment":
        sup, r = R.choice(SUPPLIERS["Equipment"])
        return R.choice(EQ_LINES).format(n=R.randint(3, 25)), sup, ruc(r)
    return f"Jornales {R.choice(CREWS)} – semana {R.randint(1, 52)}", "", ""


# ---------------------------------------------------------------- staff
FIRST = ["Juan Carlos", "María Liz", "Derlis", "Osvaldo", "Rossana", "Fernando", "Gustavo", "Carmen", "Nelson", "Liz Paola", "Ramón",
         "Diego", "Celso", "Fátima", "Arnaldo", "Sergio", "Patricia", "Hugo", "Rubén", "Mirna", "Édgar", "Víctor", "Nidia", "Blas",
         "Ever", "Cinthia", "Teodoro", "Gladys"]
LAST = ["Benítez", "González", "Giménez", "Ramírez", "Villalba", "Ayala", "Ortiz", "Duarte", "Riveros", "Acosta", "Ledesma",
        "Sanabria", "Martínez", "Rojas", "Báez", "Cabrera", "Núñez", "Fernández", "Vera", "Franco", "Aquino", "Escobar", "Galeano",
        "Brítez", "Areco", "Chamorro", "Florentín"]
STAFF = [  # company, position, department, salary, project
    ("mafado", "Gerente de Obras", "Dirección técnica", 18_500_000, None),
    ("mafado", "Ingeniero residente", "Obra", 12_000_000, "P-101"),
    ("mafado", "Ingeniero residente", "Obra", 11_500_000, "P-105"),
    ("mafado", "Arquitecta de proyecto", "Proyectos", 10_000_000, "P-103"),
    ("mafado", "Capataz", "Obra", 5_800_000, "P-101"),
    ("mafado", "Capataz", "Obra", 5_500_000, "P-102"),
    ("mafado", "Capataz", "Obra", 5_500_000, "P-104"),
    ("mafado", "Oficial albañil", "Obra", 3_900_000, "P-101"),
    ("mafado", "Oficial albañil", "Obra", 3_900_000, "P-101"),
    ("mafado", "Oficial armador", "Obra", 4_100_000, "P-105"),
    ("mafado", "Oficial electricista", "Obra", 4_300_000, "P-102"),
    ("mafado", "Ayudante", "Obra", 2_900_000, "P-101"),
    ("mafado", "Ayudante", "Obra", 2_900_000, "P-103"),
    ("mafado", "Ayudante", "Obra", 2_900_000, "P-106"),
    ("mafado", "Encargada de compras", "Administración", 6_200_000, None),
    ("mafado", "Auxiliar contable", "Administración", 4_500_000, None),
    ("mafado", "Responsable de RR.HH.", "Administración", 7_800_000, None),
    ("pietra", "Jefe de logística", "Operaciones", 9_500_000, None),
    ("pietra", "Operador de grúa torre", "Operaciones", 6_800_000, "P-201"),
    ("pietra", "Chofer de camión volquete", "Operaciones", 4_600_000, "P-202"),
    ("pietra", "Chofer de camión volquete", "Operaciones", 4_600_000, "P-202"),
    ("moto", "Jefe de taller", "Taller", 7_200_000, None),
    ("moto", "Mecánico", "Taller", 4_400_000, None),
    ("moto", "Mecánico", "Taller", 4_200_000, None),
    ("moto", "Vendedor", "Ventas", 3_600_000, None),
    ("moto", "Vendedora", "Ventas", 3_600_000, None),
    ("moto", "Cajera", "Administración", 3_200_000, None),
    ("dir1", "Asistente administrativa", "Administración", 3_500_000, None),
    ("dir2", "Asistente administrativo", "Administración", 3_500_000, None),
]

# ---------------------------------------------------------------- inventory
ITEMS = [  # company, category, sku, name, qty, min, unit, unit cost, location
    ("mafado", "Construction materials", "MAT-CEM-50", "Cemento Portland 50 kg", 340, 500, "bolsa", 62_000, "Depósito central"),
    ("mafado", "Construction materials", "MAT-VAR-12", "Varilla Ø12 mm x 12 m", 2100, 1000, "barra", 76_000, "Depósito central"),
    ("mafado", "Construction materials", "MAT-VAR-08", "Varilla Ø8 mm x 12 m", 1450, 800, "barra", 34_000, "Depósito central"),
    ("mafado", "Construction materials", "MAT-LAD-H6", "Ladrillo hueco 6 agujeros", 18500, 10000, "u", 1_500, "Obra P-101"),
    ("mafado", "Construction materials", "MAT-BLQ-15", "Bloque de hormigón 15 cm", 5200, 3000, "u", 4_500, "Obra P-105"),
    ("mafado", "Construction materials", "MAT-ARE-M3", "Arena lavada", 45, 60, "m³", 150_000, "Depósito central"),
    ("mafado", "Construction materials", "MAT-PIE-4T", "Piedra triturada 4ta", 72, 40, "m³", 230_000, "Depósito central"),
    ("mafado", "Construction materials", "MAT-CAL-25", "Cal hidratada 25 kg", 210, 150, "bolsa", 25_000, "Depósito central"),
    ("mafado", "Construction materials", "MAT-PVC-100", "Caño PVC 100 mm x 6 m", 64, 80, "barra", 95_000, "Depósito central"),
    ("mafado", "Construction materials", "MAT-CAB-4", "Cable unipolar 4 mm²", 3800, 2000, "m", 6_500, "Depósito central"),
    ("mafado", "Construction materials", "MAT-POR-60", "Porcelanato 60x60", 420, 300, "m²", 120_000, "Obra P-104"),
    ("mafado", "Construction materials", "MAT-PIN-20", "Pintura látex interior 20 L", 18, 25, "balde", 450_000, "Depósito central"),
    ("pietra", "Equipment", "EQ-GRU-08", "Grúa torre 8 t", 2, 1, "u", 850 * M, "Alquilada – P-101"),
    ("pietra", "Equipment", "EQ-RET-4X4", "Retroexcavadora 4x4", 2, 1, "u", 480 * M, "Patio Capiatá"),
    ("pietra", "Equipment", "EQ-EXC-20", "Excavadora 20 t", 1, 1, "u", 620 * M, "Alquilada – P-103"),
    ("pietra", "Equipment", "EQ-VOL-14", "Camión volquete 14 m³", 3, 2, "u", 390 * M, "En ruta – P-202"),
    ("pietra", "Equipment", "EQ-HOR-350", "Hormigonera 350 L", 4, 2, "u", 9.5 * M, "Patio Capiatá"),
    ("pietra", "Equipment", "EQ-AND-CPO", "Andamio tubular (cuerpo)", 120, 80, "u", 850_000, "Patio Capiatá"),
    ("moto", "Motorcycles", "MOT-URB-110", "Moto Urbana 110cc", 11, 8, "u", 6.9 * M, "Salón de ventas"),
    ("moto", "Motorcycles", "MOT-STR-150", "Moto Street 150cc", 14, 10, "u", 9.8 * M, "Salón de ventas"),
    ("moto", "Motorcycles", "MOT-TRL-200", "Moto Trail 200cc", 6, 4, "u", 14.5 * M, "Salón de ventas"),
    ("moto", "Motorcycles", "MOT-SPT-250", "Moto Sport 250cc", 3, 5, "u", 21 * M, "Salón de ventas"),
    ("moto", "Motorcycles", "MOT-CAR-200", "Motocarro de carga 200cc", 2, 2, "u", 24 * M, "Depósito"),
    ("moto", "Spare parts", "REP-PAS-150", "Pastillas de freno 150cc", 62, 40, "juego", 45_000, "Taller"),
    ("moto", "Spare parts", "REP-KIT-428", "Kit de transmisión 428", 9, 20, "kit", 180_000, "Taller"),
    ("moto", "Spare parts", "REP-CUB-18", "Cubierta 2.75-18", 24, 16, "u", 160_000, "Taller"),
    ("moto", "Spare parts", "REP-CAM-18", "Cámara 18\"", 40, 20, "u", 35_000, "Taller"),
    ("moto", "Spare parts", "REP-ACE-4T", "Aceite 4T 20W50 1 L", 96, 60, "u", 38_000, "Taller"),
    ("moto", "Spare parts", "REP-BUJ-01", "Bujía", 55, 30, "u", 22_000, "Taller"),
    ("moto", "Spare parts", "REP-FIL-150", "Filtro de aire 150cc", 14, 15, "u", 30_000, "Taller"),
    ("moto", "Spare parts", "REP-BAT-7A", "Batería 12V 7Ah", 12, 8, "u", 210_000, "Taller"),
    ("moto", "Spare parts", "REP-CAB-EMB", "Cable de embrague", 18, 10, "u", 25_000, "Taller"),
]

MONTHS = ["2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12"]
RESULTS = {
    "mafado": ([1450, 1620, 1380, 1710, 1890, 1760], [1240, 1390, 1300, 1450, 1610, 1580]),
    "pietra": ([180, 195, 210, 190, 230, 240], [120, 130, 140, 128, 150, 155]),
    "moto": ([320, 290, 350, 410, 380, 450], [260, 240, 290, 330, 310, 360]),
    "dir1": ([40, 42, 38, 45, 44, 47], [22, 25, 21, 26, 24, 27]),
    "dir2": ([30, 28, 33, 35, 31, 36], [18, 17, 20, 21, 19, 22]),
}


def cdc() -> str:
    """Simulated 44-digit e-invoice control code (CDC)."""
    return "01" + "".join(str(R.randint(0, 9)) for _ in range(42))


def seed() -> None:
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    with SessionLocal() as db:
        cos = {}
        for i, n, k, legal, r, addr, timb, point in COMPANIES:
            cos[i] = Company(id=i, name=n, kind=k, legal_name=legal, ruc=ruc(r), address=addr, timbrado=timb, point=point)
            db.add(cos[i])
        db.add_all(User(email=e, name=n, role=r, companies=c, password_hash=hash_password(DEMO_PASSWORD)) for e, n, r, c in USERS)
        db.flush()  # Postgres enforces foreign keys: parents must exist before children

        # ---------- projects, with generated cost history ----------
        chapters: dict[tuple[str, str], Chapter] = {}
        ap_from_costs = []
        for pid, co, name, cc, est, hrs, chs in PROJECTS:
            client, cruc = CLIENTS[pid]
            p = Project(id=pid, company_id=co, name=name, client=client, cost_center=cc, est_hours=est)
            db.add(p)
            db.flush()
            hour_rows = []
            start = min(c[4] for c in chs)
            # weekly hours history covering ~55% of actual hours
            weeks = max(1, int((min(10.1, max(c[5] for c in chs)) - start) * 4.3))
            per_week = hrs * 0.55 / weeks
            for w in range(weeks):
                d = mdate(start) + timedelta(days=7 * w + 4)
                if d > TODAY:
                    break
                h = round(per_week * R.uniform(0.75, 1.25))
                hour_rows.append(HoursEntry(project_id=pid, date=d, crew=R.choice(CREWS), hours=h))
            p.base_hours = hrs - sum(h.hours for h in hour_rows)
            db.add_all(hour_rows)

            for cn, b, s, prog, ps, pe in chs:
                ch = Chapter(project=p, name=cn, budget=b * M, progress=prog, plan_start=ps, plan_end=pe, base_spent=0)
                db.add(ch)
                chapters[(pid, cn)] = ch
                if not s:
                    continue
                target = s * M * R.uniform(0.5, 0.65)
                n = R.randint(3, 6)
                weights = [R.uniform(0.6, 1.4) for _ in range(n)]
                generated = 0.0
                for w in weights:
                    amt = round(target * w / sum(weights), -5)
                    cat = R.choice(category_for(cn))
                    desc, sup, sruc = describe(cat, amt)
                    d = rnd_date(ps, min(pe, 10.1))
                    e = Expense(chapter=ch, date=d, category=cat, description=desc, supplier=sup, amount=amt, status="approved",
                                created_by="Ing. Derlis Cáceres (Obra)" if co == "mafado" else "Jefe de logística",
                                decided_by="Dirección General")
                    db.add(e)
                    generated += amt
                    if sup:
                        ap_from_costs.append((co, sup, sruc, d, amt))
                ch.base_spent = s * M - generated

        # ---------- explicit recent entries (two pending, one rejected) ----------
        explicit = [
            ("P-104", "Instalaciones", date(2026, 12, 3), "Materials", "Ampliación sanitaria (pedido del cliente) – caños y accesorios", "Sanitarios Mburicaó S.R.L.", 18 * M, "pending"),
            ("P-101", "Mampostería", date(2026, 12, 3), "Materials", "Ladrillo hueco 6 agujeros x 11.000 u", "Ladrillería San Blas S.R.L.", 17 * M, "pending"),
            ("P-103", "Estructura de H°A°", date(2026, 12, 4), "Equipment", "Alquiler excavadora 20 t – 12 días", "Pietra S.A.", 22 * M, "pending"),
            ("P-106", "Terminaciones", date(2026, 11, 27), "Materials", "Porcelanato importado (no presupuestado)", "Cerámica Guaireña S.A.", 9.5 * M, "rejected"),
        ]
        for pid, cn, d, cat, desc, sup, amt, st in explicit:
            db.add(Expense(chapter=chapters[(pid, cn)], date=d, category=cat, description=desc, supplier=sup, amount=amt, status=st,
                           created_by="Ing. Derlis Cáceres (Obra)", decided_by="Dirección General" if st != "pending" else ""))

        # ---------- receivables: monthly progress certificates ----------
        seq = {c: 4400 if c == "mafado" else 870 if c == "pietra" else 1200 for c in cos}
        ar_rows = []
        for pid, co, name, cc, est, hrs, chs in PROJECTS:
            client, cruc = CLIENTS[pid]
            budget = sum(c[1] for c in chs) * M
            start = int(min(c[4] for c in chs))
            for m in range(start + 1, 12):
                issued = date(2026, m, R.randint(25, 28)) if m <= 11 else None
                if not issued or issued > TODAY:
                    continue
                amt = round(budget * R.uniform(0.04, 0.08), -5)
                ar_rows.append((issued, co, client, cruc, amt, pid, f"Certificado de obra N° {m - start}"))
        # sales from the other businesses
        for m in range(7, 12):
            for _ in range(R.randint(3, 5)):
                ar_rows.append((date(2026, m, R.randint(2, 27)), "moto", R.choice(["Venta a crédito – ", "Plan cuotas – "]) +
                                f"{R.choice(FIRST)} {R.choice(LAST)}", ruc(str(R.randint(1_500_000, 6_500_000))),
                                round(R.uniform(7, 24) * M, -5), None, "Venta de motocicleta"))
            ar_rows.append((date(2026, m, 28), "pietra", "Constructora Norte S.R.L.", ruc("80057731"), round(R.uniform(35, 55) * M, -5), None, "Alquiler de equipos"))
            ar_rows.append((date(2026, m, 5), "dir1", "Asesoría Integral S.A.", ruc("80063350"), 12 * M, None, "Honorarios de consultoría"))
            ar_rows.append((date(2026, m, 6), "dir2", "Agropecuaria Santa Clara S.A.", ruc("80070214"), 9.5 * M, None, "Servicios profesionales"))
        ar_rows.sort(key=lambda r: r[0])
        open_ar = {("P-101", 9), ("P-104", 10)}  # deliberately overdue
        for issued, co, party, pruc, amt, pid, _concept in ar_rows:
            seq[co] += 1
            due = issued + timedelta(days=30)
            overdue_keep = pid and (pid, issued.month) in open_ar
            recent = due >= TODAY
            paid = None if (recent or overdue_keep or (R.random() < 0.05 and "interempresa" not in party)) else due - timedelta(days=R.randint(0, 12))
            c = cos[co]
            db.add(Invoice(kind="ar", company_id=co, party=party, party_ruc=pruc, number=f"{c.point}-{seq[co]:07d}", timbrado=c.timbrado,
                           cdc=cdc(), sifen_status="approved", issued=issued, due=due, amount=amt, project_id=pid, paid_on=paid))

        # ---------- payables: one supplier invoice per approved cost with supplier ----------
        for co, sup, sruc, d, amt in ap_from_costs:
            due = d + timedelta(days=30)
            paid = None if due >= TODAY or R.random() < 0.04 else due - timedelta(days=R.randint(0, 8))
            db.add(Invoice(kind="ap", company_id=co, party=sup, party_ruc=sruc,
                           number=f"00{R.randint(1, 3)}-00{R.randint(1, 4)}-{R.randint(1000, 99999):07d}", timbrado=str(R.randint(15_000_000, 16_999_999)),
                           issued=d, due=due, amount=amt, paid_on=paid))
        extra_ap = [("moto", "Importadora de Motos del Sur S.A.", "80036618", date(2026, 11, 20), 410 * M),
                    ("moto", "Repuestos Total S.R.L.", "80081129", date(2026, 11, 29), 18.4 * M),
                    ("pietra", "Lubricantes y Filtros S.A.", "80043392", date(2026, 11, 18), 31 * M),
                    ("dir2", "Inmobiliaria Las Lomas S.R.L.", "80054875", date(2026, 12, 1), 6 * M)]
        for co, sup, r, d, amt in extra_ap:
            db.add(Invoice(kind="ap", company_id=co, party=sup, party_ruc=ruc(r), number=f"001-001-{R.randint(1000, 99999):07d}",
                           timbrado=str(R.randint(15_000_000, 16_999_999)), issued=d, due=d + timedelta(days=30), amount=amt))
        # intercompany: Pietra rents the crane to Mafado (receivable in Pietra, payable in Mafado)
        seq["pietra"] += 1
        num = f"001-001-{seq['pietra']:07d}"
        db.add(Invoice(kind="ar", company_id="pietra", party="Mafado S.A. (interempresa)", party_ruc=cos["mafado"].ruc, number=num,
                       timbrado=cos["pietra"].timbrado, cdc=cdc(), sifen_status="approved", issued=date(2026, 11, 30), due=date(2026, 12, 30), amount=45 * M, project_id="P-201"))
        db.add(Invoice(kind="ap", company_id="mafado", party="Pietra S.A. (interempresa)", party_ruc=cos["pietra"].ruc, number=num,
                       timbrado=cos["pietra"].timbrado, issued=date(2026, 11, 30), due=date(2026, 12, 30), amount=45 * M))

        # ---------- inventory ----------
        items = {}
        for co, cat, sku, name, q, mn, u, c, loc in ITEMS:
            items[sku] = Item(company_id=co, category=cat, sku=sku, name=name, qty=q, min_qty=mn, unit=u, unit_cost=c, location=loc)
            db.add(items[sku])
        db.flush()
        moves = [("MAT-CEM-50", -160, "Salida a P-101 / Estructura de H°A°"), ("MAT-CEM-50", 400, "Recepción OC-2026-0412 – Cementos del Este"),
                 ("MAT-VAR-12", -320, "Salida a P-105 / Fundaciones"), ("MAT-LAD-H6", -6000, "Salida a P-101 / Mampostería"),
                 ("MAT-ARE-M3", -18, "Salida a P-104 / Terminaciones"), ("MAT-PIN-20", -12, "Salida a P-106 / Terminaciones"),
                 ("MOT-STR-150", -2, "Venta – factura 001-002-0001288"), ("MOT-URB-110", -1, "Venta – factura 001-002-0001291"),
                 ("MOT-TRL-200", 4, "Recepción importación – Importadora de Motos del Sur"), ("REP-ACE-4T", -12, "Consumo taller – OT-000226"),
                 ("REP-PAS-150", -6, "Consumo taller – OT-000228"), ("EQ-AND-CPO", -40, "Alquiler a Constructora Norte S.R.L.")]
        for i, (sku, q, ref) in enumerate(moves):
            db.add(StockMove(item_id=items[sku].id, date=TODAY - timedelta(days=len(moves) - i), qty=q, reference=ref))

        # ---------- staff ----------
        used = set()
        emps = {}
        for co, pos, dept, sal, pid in STAFF:
            while True:
                n = f"{R.choice(FIRST)} {R.choice(LAST)} {R.choice(LAST)}"
                if n not in used:
                    used.add(n)
                    break
            e = Employee(company_id=co, name=n, ci=f"{R.randint(1_800_000, 6_900_000):,}".replace(",", "."), position=pos, department=dept,
                         salary=sal, hired=date(R.randint(2012, 2025), R.randint(1, 12), R.randint(1, 28)),
                         ips_number=str(R.randint(1_000_000, 9_999_999)), project_id=pid, phone=phone())
            db.add(e)
            emps.setdefault((co, pos), []).append(e)
        mechanics = [e.name for e in emps[("moto", "Mecánico")]] + [emps[("moto", "Jefe de taller")][0].name]

        # ---------- workshop repair orders ----------
        bikes = ["Moto Street 150cc 2022", "Moto Urbana 110cc 2021", "Moto Trail 200cc 2023", "Moto Street 150cc 2019", "Moto Sport 250cc 2024",
                 "Motocarro 200cc 2022", "Moto Urbana 110cc 2024"]
        problems = ["Service de 10.000 km", "Ruido en transmisión, cambiar kit", "No arranca – revisar batería y bujía", "Frenos delanteros gastados",
                    "Pinchadura y cambio de cubierta trasera", "Service completo + cambio de aceite", "Falla en embrague"]
        statuses = ["delivered", "delivered", "ready", "in_progress", "in_progress", "received", "received"]
        parts_for = [["REP-ACE-4T", "REP-FIL-150", "REP-BUJ-01"], ["REP-KIT-428"], ["REP-BAT-7A", "REP-BUJ-01"], ["REP-PAS-150"],
                     ["REP-CUB-18", "REP-CAM-18"], ["REP-ACE-4T", "REP-FIL-150"], ["REP-CAB-EMB"]]
        moto_seq = seq["moto"]
        for k in range(7):
            cust = f"{R.choice(FIRST)} {R.choice(LAST)}"
            ro = RepairOrder(number=f"OT-{224 + k:06d}", opened=TODAY - timedelta(days=12 - k * 2), customer=cust,
                             customer_ruc=ruc(str(R.randint(1_500_000, 6_500_000))), phone=phone(), bike=bikes[k],
                             plate=f"{R.randint(100, 999)} {''.join(R.choice('ABCDEFGHJKLMNPRSTUVXYZ') for _ in range(3))}",
                             km=R.randint(4_000, 38_000), problem=problems[k], mechanic=R.choice(mechanics),
                             labour=0 if statuses[k] == "received" else R.choice([80_000, 120_000, 150_000, 200_000]), status=statuses[k])
            db.add(ro)
            db.flush()
            if statuses[k] != "received":
                for sku in parts_for[k]:
                    it = items[sku]
                    q = 1
                    db.add(RepairLine(order_id=ro.id, item_id=it.id, qty=q, price=round(it.unit_cost * 1.6, -3)))
            if statuses[k] == "delivered":
                moto_seq += 1
                total = ro.labour + sum(round(items[s].unit_cost * 1.6, -3) for s in parts_for[k])
                inv = Invoice(kind="ar", company_id="moto", party=cust, party_ruc=ro.customer_ruc, number=f"001-002-{moto_seq:07d}",
                              timbrado=cos["moto"].timbrado, cdc=cdc(), sifen_status="approved", issued=ro.opened + timedelta(days=2),
                              due=ro.opened + timedelta(days=2), amount=total, paid_on=ro.opened + timedelta(days=2))
                db.add(inv)
                db.flush()
                ro.invoice_id = inv.id

        # ---------- purchase orders ----------
        pos = [
            ("OC-2026-0418", "mafado", date(2026, 11, 26), "Ing. Derlis Cáceres (Obra)", "Cementos del Este S.A.", "80031544", ("P-101", "Estructura de H°A°"), None, "Cemento Portland 50 kg", 400, "bolsa", 62_000, "received"),
            ("OC-2026-0421", "mafado", date(2026, 11, 30), "Ing. Derlis Cáceres (Obra)", "Hierros Central S.A.", "80027810", ("P-105", "Fundaciones"), None, "Varilla Ø12 mm x 12 m", 600, "barra", 76_000, "ordered"),
            ("OC-2026-0423", "mafado", date(2026, 12, 2), "Encargada de compras", "Áridos Tebicuary S.R.L.", "80071459", None, "MAT-ARE-M3", "Arena lavada", 40, "m³", 150_000, "ordered"),
            ("", "mafado", date(2026, 12, 3), "Ing. Derlis Cáceres (Obra)", "ElectroRed S.R.L.", "80088214", ("P-103", "Instalaciones"), None, "Tablero eléctrico general 400 A", 1, "u", 38_500_000, "requested"),
            ("", "mafado", date(2026, 12, 4), "Ing. Derlis Cáceres (Obra)", "Pinturas Chaco S.R.L.", "80083305", None, "MAT-PIN-20", "Pintura látex interior 20 L", 30, "balde", 450_000, "requested"),
            ("", "moto", date(2026, 12, 4), "Rubén Sosa (Jefe de taller)", "Repuestos Total S.R.L.", "80081129", None, "REP-KIT-428", "Kit de transmisión 428", 30, "kit", 180_000, "requested"),
        ]
        for num, co, d, by, sup, r, ch, sku, desc, q, u, price, st in pos:
            db.add(PurchaseOrder(number=num, company_id=co, requested=d, requested_by=by, supplier=sup, supplier_ruc=ruc(r),
                                 chapter_id=chapters[ch].id if ch else None, item_id=items[sku].id if sku else None, description=desc,
                                 qty=q, unit=u, unit_price=price, status=st, approved_by="Dirección General" if num else ""))

        # ---------- monthly results & activity ----------
        for co, (rev, cost) in RESULTS.items():
            db.add_all(MonthlyResult(company_id=co, month=m, revenue=r * M, cost=c * M) for m, r, c in zip(MONTHS, rev, cost))
        acts = [
            (datetime(2026, 12, 4, 8, 12), "Ing. Derlis Cáceres (Obra)", "mafado", "Cargó alquiler de excavadora ₲ 22 M en P-103 (pendiente de aprobación)"),
            (datetime(2026, 12, 4, 7, 55), "Rubén Sosa (Jefe de taller)", "moto", "Solicitó compra de 30 kits de transmisión (stock bajo mínimo)"),
            (datetime(2026, 12, 3, 17, 40), "Ing. Derlis Cáceres (Obra)", "mafado", "Registró 72 h de Cuadrilla A en P-101"),
            (datetime(2026, 12, 3, 16, 5), "Ing. Derlis Cáceres (Obra)", "mafado", "Avance P-102 / Techo y cerramientos: 80% → 85%"),
            (datetime(2026, 12, 3, 11, 5), "Lourdes Paredes (Contadora)", "mafado", "Registró cobro de LogiSur Paraguay S.R.L. – ₲ 96 M"),
            (datetime(2026, 12, 2, 15, 30), "Dirección General", "mafado", "Aprobó OC-2026-0423 – Arena lavada 40 m³"),
            (datetime(2026, 12, 2, 10, 20), "Lourdes Paredes (Contadora)", "pietra", "Emitió factura electrónica a Constructora Norte S.R.L. (SIFEN aprobado)"),
            (datetime(2026, 11, 30, 18, 0), "Rubén Sosa (Jefe de taller)", "moto", "Entregó OT-000225 – Moto Urbana 110cc 2021"),
        ]
        db.add_all(Activity(at=a, user=u, company_id=c, message=m) for a, u, c, m in acts)
        db.commit()


if __name__ == "__main__":
    seed()
    print("Database seeded. Users (password demo1234):", ", ".join(u[0] for u in USERS))
