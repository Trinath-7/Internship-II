import sys
import os
import json

# Add backend directory to path
sys.path.append(os.path.dirname(os.path.abspath(__file__)))

from app.database import SessionLocal, engine
from app import models

def get_deterministic_registration(plate: str) -> dict:
    clean_plate = "".join([c for c in plate.upper() if c.isalnum()])
    
    owners = [
        "K. Kalyan Chakravarthy", "S. Ananya Reddy", "T. Srinivas Rao", "M. Pranathi Goud",
        "P. Sai Kumar", "J. Divya Teja", "R. Rahul Verma", "S. Sneha Yelamanchili",
        "V. Manoj Kumar", "C. Harika Challa", "B. Ravi Shankar", "P. Priyanka Varma",
        "N. Venkatesh Babu", "A. Kavitha Reddy", "D. Madhuri Reddy", "K. Vijay Devarakonda",
        "G. Rupa Rani", "M. Mahesh Babu", "P. Harish Goud", "B. Shailaja Goud"
    ]
    
    models_list = [
        {"brand": "Maruti Suzuki", "model": "Swift LXi", "class": "LMV Hatchback", "fuel": "Petrol"},
        {"brand": "Hyundai", "model": "Creta SX", "class": "LMV SUV", "fuel": "Diesel"},
        {"brand": "Honda", "model": "Activa 6G", "class": "Motorcycle/Scooter", "fuel": "Petrol"},
        {"brand": "Royal Enfield", "model": "Classic 350", "class": "Motorcycle", "fuel": "Petrol"},
        {"brand": "Tata", "model": "Nexon EV Max", "class": "LMV SUV", "fuel": "Electric"},
        {"brand": "Toyota", "model": "Innova Crysta VX", "class": "LMV MUV", "fuel": "Diesel"},
        {"brand": "Honda", "model": "City ZX", "class": "LMV Sedan", "fuel": "Petrol"},
        {"brand": "KTM", "model": "Duke 390", "class": "Motorcycle", "fuel": "Petrol"},
        {"brand": "TVS", "model": "Jupiter 125", "class": "Motorcycle/Scooter", "fuel": "Petrol"},
        {"brand": "Mahindra", "model": "Thar LX", "class": "LMV SUV", "fuel": "Diesel"}
    ]
    
    seed = sum(ord(c) for c in clean_plate)
    
    owner_idx = seed % len(owners)
    model_idx = (seed + 3) % len(models_list)
    reg_day = 1 + (seed % 28)
    months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
    reg_month = months[seed % 12]
    reg_year = 2016 + (seed % 9)
    
    father_words = owners[(owner_idx + 7) % len(owners)].split(" ")
    father_name = " ".join(father_words[1:]) if len(father_words) > 1 else "Rao"
    
    last_four = clean_plate[-4:] if len(clean_plate) >= 4 else "0000"
    reg_id = f"TS-{last_four}-{10 + (seed % 90)}"
    
    return {
        "id": reg_id,
        "plate": plate.upper(),
        "owner": owners[owner_idx],
        "father_name": father_name,
        "address": f"H.No. {12 + (seed % 280)}, Road No. {1 + (seed % 18)}, Jubilee Hills, Hyderabad, TS - 500033",
        "brand": models_list[model_idx]["brand"],
        "model": models_list[model_idx]["model"],
        "vehicle_class": models_list[model_idx]["class"],
        "fuel_type": models_list[model_idx]["fuel"],
        "registration_date": f"{reg_day}-{reg_month}-{reg_year}",
        "insurance_expiry": f"24-Oct-{reg_year + 5}",
        "pollution_status": "EXPIRED" if seed % 9 == 0 else "ACTIVE",
        "tax_status": "PAID"
    }

def seed_db():
    json_path = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "db.json")
    if not os.path.exists(json_path):
        print(f"Error: db.json not found at {json_path}")
        return

    with open(json_path, "r", encoding="utf-8") as f:
        data = json.load(f)

    db = SessionLocal()
    try:
        # 1. Seed Violations
        violations_added = 0
        all_plates = set()
        for v in data.get("violations", []):
            all_plates.add(v["plate"])
            existing = db.query(models.Violation).filter(models.Violation.id == v["id"]).first()
            if not existing:
                db_v = models.Violation(
                    id=v["id"],
                    timestamp=v["timestamp"],
                    plate=v["plate"],
                    type=v["type"],
                    value=v["value"],
                    fine=v["fine"],
                    status=v["status"],
                    image_url="/accident_jn4.png"
                )
                db.add(db_v)
                violations_added += 1

        print(f"Added {violations_added} violations from db.json.")

        # 2. Seed Accidents
        accidents_added = 0
        for a in data.get("accidents", []):
            existing = db.query(models.Accident).filter(models.Accident.id == a["id"]).first()
            if not existing:
                db_a = models.Accident(
                    id=a["id"],
                    junction=a["junction"],
                    timestamp=a["timestamp"],
                    severity=a["severity"],
                    vehicles=a["vehicles"],
                    status=a["status"],
                    image_url=a.get("imageUrl") or a.get("image_url") or "accident_jn4.png"
                )
                db.add(db_a)
                accidents_added += 1

        print(f"Added {accidents_added} accidents from db.json.")

        # 3. Seed Virtual Rules
        rules_added = 0
        for r in data.get("rules", []):
            existing = db.query(models.VirtualRule).filter(models.VirtualRule.id == r["id"]).first()
            if not existing:
                db_r = models.VirtualRule(
                    id=r["id"],
                    type=r["type"],
                    limit=r["limit"],
                    camera_id=r["camera"],
                    p1_x=r["p1"]["x"],
                    p1_y=r["p1"]["y"],
                    p2_x=r["p2"]["x"],
                    p2_y=r["p2"]["y"]
                )
                db.add(db_r)
                rules_added += 1

        print(f"Added {rules_added} rules from db.json.")

        # 4. Seed Registrations for all plates
        registrations_added = 0
        for plate in all_plates:
            existing = db.query(models.Registration).filter(models.Registration.plate == plate.upper()).first()
            if not existing:
                mock_reg = get_deterministic_registration(plate)
                db_reg = models.Registration(
                    id=mock_reg["id"],
                    plate=mock_reg["plate"],
                    owner=mock_reg["owner"],
                    father_name=mock_reg["father_name"],
                    address=mock_reg["address"],
                    brand=mock_reg["brand"],
                    model=mock_reg["model"],
                    vehicle_class=mock_reg["vehicle_class"],
                    fuel_type=mock_reg["fuel_type"],
                    registration_date=mock_reg["registration_date"],
                    insurance_expiry=mock_reg["insurance_expiry"],
                    pollution_status=mock_reg["pollution_status"],
                    tax_status=mock_reg["tax_status"]
                )
                db.add(db_reg)
                registrations_added += 1

        print(f"Added {registrations_added} RTA vehicle registration records.")

        db.commit()
        print("Database seed / migration completed successfully!")
    except Exception as e:
        db.rollback()
        print(f"Migration error: {e}")
    finally:
        db.close()

if __name__ == "__main__":
    seed_db()
