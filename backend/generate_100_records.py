import sys
import os
import random
import datetime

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

def generate_random_plate():
    state = "TS"
    district = f"{random.randint(1, 15):02d}"
    letters = "".join(random.choices("ABCDEFGHJKLMNPQRSTUVWXYZ", k=2))
    num = f"{random.randint(1000, 9999)}"
    return f"{state} {district} {letters} {num}"

def add_hundred_records():
    db = SessionLocal()
    
    # Ensure tables exist
    models.Base.metadata.create_all(bind=engine)
    
    types = ["speeding", "redlight", "nohelmet"]
    statuses = ["PENDING", "APPROVED", "PAID"]
    
    violations_count = 0
    registrations_count = 0
    
    try:
        print("Generating 100 new database records...")
        for i in range(100):
            # 1. Generate unique plate
            plate = generate_random_plate()
            while db.query(models.Registration).filter(models.Registration.plate == plate).first() is not None:
                plate = generate_random_plate()
            
            # 2. Pick random infraction type
            infraction_type = random.choice(types)
            if infraction_type == "speeding":
                val = f"{random.randint(70, 115)} km/h"
                fine = random.choice([1000, 2000])
            elif infraction_type == "redlight":
                val = "Red Light Runner"
                fine = 250
            else:
                val = "No Helmet"
                fine = 500
                
            # Generate a random timestamp within the last 24 hours
            hour = random.randint(1, 12)
            minute = random.randint(0, 59)
            second = random.randint(0, 59)
            ampm = random.choice(["AM", "PM"])
            timestamp = f"{hour:02d}:{minute:02d}:{second:02d} {ampm}"
            
            status = random.choice(statuses)
            
            # Generate unique violation ID
            v_id = f"CH-{random.randint(10000, 99999)}"
            while db.query(models.Violation).filter(models.Violation.id == v_id).first() is not None:
                v_id = f"CH-{random.randint(10000, 99999)}"
                
            # Create Violation
            db_v = models.Violation(
                id=v_id,
                timestamp=timestamp,
                plate=plate,
                type=infraction_type,
                value=val,
                fine=fine,
                status=status,
                image_url="accident_jn4.png"
            )
            db.add(db_v)
            violations_count += 1
            
            # Create RTA vehicle registration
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
            registrations_count += 1
            
        db.commit()
        print(f"Successfully added {violations_count} violations and {registrations_count} vehicle registrations.")
    except Exception as e:
        db.rollback()
        print(f"Error seeding database: {e}")
    finally:
        db.close()

if __name__ == "__main__":
    add_hundred_records()
