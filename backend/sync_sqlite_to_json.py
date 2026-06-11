import json
import sqlite3
import os

def sync():
    base_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    db_path = os.path.join(base_dir, 'backend', 'trafficvision.db')
    json_path = os.path.join(base_dir, 'db.json')
    
    if not os.path.exists(db_path):
        print(f"Database not found at {db_path}.")
        return
        
    conn = sqlite3.connect(db_path)
    cursor = conn.cursor()
    
    # 1. Get violations
    cursor.execute("SELECT id, timestamp, plate, type, value, fine, status FROM violations")
    violations = []
    total_fines = 0
    for row in cursor.fetchall():
        violations.append({
            "id": row[0],
            "timestamp": row[1],
            "plate": row[2],
            "type": row[3],
            "value": row[4],
            "fine": row[5],
            "status": row[6]
        })
        total_fines += row[5]
        
    # 2. Get accidents
    cursor.execute("SELECT id, junction, timestamp, severity, vehicles, status, image_url FROM accidents")
    accidents = []
    for row in cursor.fetchall():
        accidents.append({
            "id": row[0],
            "junction": row[1],
            "timestamp": row[2],
            "severity": row[3],
            "vehicles": row[4],
            "status": row[5],
            "imageUrl": row[6]
        })
        
    # 3. Get rules
    cursor.execute("SELECT id, type, \"limit\", camera_id, p1_x, p1_y, p2_x, p2_y FROM virtual_rules")
    rules = []
    for row in cursor.fetchall():
        rules.append({
            "id": row[0],
            "type": row[1],
            "limit": row[2],
            "camera": row[3],
            "p1": {"x": row[4], "y": row[5]},
            "p2": {"x": row[6], "y": row[7]}
        })
        
    # 4. Get registrations
    cursor.execute("SELECT id, plate, owner, father_name, address, brand, model, vehicle_class, fuel_type, registration_date, insurance_expiry, pollution_status, tax_status FROM registrations")
    registrations = []
    for row in cursor.fetchall():
        registrations.append({
            "id": row[0],
            "plate": row[1],
            "owner": row[2],
            "fatherName": row[3],
            "address": row[4],
            "brand": row[5],
            "model": row[6],
            "vehicleClass": row[7],
            "fuelType": row[8],
            "registrationDate": row[9],
            "insuranceExpiry": row[10],
            "pollutionStatus": row[11],
            "taxStatus": row[12]
        })
        
    # 5. Build JSON data
    db_json = {
        "kpis": {
            "fines": total_fines,
            "violations": len(violations),
            "accidents": len(accidents)
        },
        "violations": violations,
        "rules": rules,
        "accidents": accidents,
        "clips": [],
        "registrations": registrations
    }
    
    with open(json_path, 'w', encoding='utf-8') as f:
        json.dump(db_json, f, indent=2)
        
    print(f"Successfully synced database to db.json with {len(violations)} violations and {len(registrations)} registrations!")

if __name__ == '__main__':
    sync()
