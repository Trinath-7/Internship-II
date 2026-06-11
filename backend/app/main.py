from fastapi import FastAPI, Depends, HTTPException, status, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
from typing import List, Dict, Any, Set
import datetime
import math
import random

from .database import Base, engine, get_db
from . import models, schemas

# Initialize FastAPI application
app = FastAPI(
    title="TraffiVision AI Backend API",
    description="Intelligent Vision-Based Traffic Enforcement & Accident Detection Command Center API",
    version="1.0.0"
)

# Enable CORS for frontend integration
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Adjust in production
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Real-time WebSocket connection manager
class ConnectionManager:
    def __init__(self):
        self.active_connections: Set[WebSocket] = set()

    async def connect(self, websocket: WebSocket):
        await websocket.accept()
        self.active_connections.add(websocket)

    def disconnect(self, websocket: WebSocket):
        self.active_connections.remove(websocket)

    async def broadcast(self, message: Dict[str, Any]):
        for connection in self.active_connections:
            try:
                await connection.send_json(message)
            except Exception:
                # Handle stale connection
                pass

manager = ConnectionManager()

# Automatic Database Initialization and Seeding
@app.on_event("startup")
def startup_populate_db():
    Base.metadata.create_all(bind=engine)
    db = next(get_db())
    
    # Seed Admin Operator if not exists
    admin_user = db.query(models.User).filter_by(username="admin").first()
    if not admin_user:
        # Simplistic bcrypt-hash simulation for demonstration (operator/admin)
        db.add(models.User(username="admin", hashed_password="hashed_admin_password", role="admin"))
        db.add(models.User(username="operator", hashed_password="hashed_operator_password", role="operator"))

    # Seed Default Cameras if empty
    if db.query(models.Camera).count() == 0:
        db.add(models.Camera(id=1, name="Junction 4 (North)", junction="Junction 4 (Main St & Broad St)", stream_url="rtsp://192.168.1.100/stream1", status="ACTIVE"))
        db.add(models.Camera(id=2, name="Junction 4 (South)", junction="Junction 4 (Main St & Broad St)", stream_url="rtsp://192.168.1.101/stream1", status="ACTIVE"))
        db.add(models.Camera(id=3, name="Highway 101", junction="Highway 101 Freeway (Route 6)", stream_url="rtsp://192.168.1.102/stream1", status="ACTIVE"))
        db.add(models.Camera(id=4, name="School Zone", junction="School Zone (Park Lane)", stream_url="rtsp://192.168.1.103/stream1", status="ACTIVE"))

    # Seed Initial Rules if empty
    if db.query(models.VirtualRule).count() == 0:
        db.add(models.VirtualRule(id="R1", type="speed", limit=60, camera_id=1, p1_x=100, p1_y=150, p2_x=500, p2_y=150))
        db.add(models.VirtualRule(id="R2", type="redlight", limit=0, camera_id=1, p1_x=50, p1_y=220, p2_x=400, p2_y=220))

    # Seed Initial Violations if empty
    if db.query(models.Violation).count() == 0:
        db.add(models.Violation(
            id="CH-94820", timestamp="12:42:10 PM", plate="TS 09 EU 4029",
            type="speeding", value="84 km/h", fine=1000, status="PAID"
        ))
        db.add(models.Violation(
            id="CH-84910", timestamp="12:35:15 PM", plate="TS 10 FA 8490",
            type="nohelmet", value="No Helmet", fine=500, status="PENDING"
        ))

    # Seed Initial Accident if empty
    if db.query(models.Accident).count() == 0:
        db.add(models.Accident(
            id="ACC-01", junction="Junction 4 (Main St & Broad St)",
            timestamp="12:15:30 PM", severity=87, vehicles="Sedan VS SUV",
            status="DISPATCHED & ACTIVE", image_url="accident_jn4.png"
        ))

    # Seed Initial Registrations if empty
    if db.query(models.Registration).count() == 0:
        plates_to_seed = [
            "TS 09 EU 4029", "TS 10 FA 8490", "TS 06 GO 7980", "TS 04 TI 7562",
            "TS 06 MF 9020", "TS 09 DG 2651", "TS 02 VI 4628", "TS 05 FZ 5144",
            "TS 07 RP 7741", "TS 02 AH 6936", "TS 04 GJ 4102", "TS 05 YS 9311",
            "TS 09 ET 3144", "TS 06 VY 8820", "TS 01 EE 8333", "TS 03 NN 8295"
        ]
        for plate_num in plates_to_seed:
            mock_data = get_deterministic_registration(plate_num)
            db.add(models.Registration(**mock_data))


    db.commit()
    db.close()

# --- WebSocket Broadcast Endpoint ---
@app.websocket("/ws/alerts")
async def websocket_endpoint(websocket: WebSocket):
    await manager.connect(websocket)
    try:
        while True:
            # Maintain connection, wait for client messages if any
            data = await websocket.receive_text()
            await websocket.send_json({"status": "received", "data": data})
    except WebSocketDisconnect:
        manager.disconnect(websocket)

# --- REST API ROUTES ---

# 1. State API - Gets complete database state (KPIs, violations, rules, accidents)
@app.get("/api/state")
def get_system_state(db: Session = Depends(get_db)):
    violations = db.query(models.Violation).order_by(models.Violation.timestamp.desc()).all()
    rules = db.query(models.VirtualRule).all()
    accidents = db.query(models.Accident).order_by(models.Accident.timestamp.desc()).all()
    
    # Calculate KPIs
    total_fines = sum(v.fine for v in violations)
    total_violations = len(violations)
    total_accidents = len(accidents)

    # Structure rules back into coordinate schema for frontend
    rules_list = []
    for r in rules:
        rules_list.append({
            "id": r.id,
            "type": r.type,
            "limit": r.limit,
            "camera": r.camera_id,
            "p1": {"x": r.p1_x, "y": r.p1_y},
            "p2": {"x": r.p2_x, "y": r.p2_y}
        })

    return {
        "kpis": {
            "fines": total_fines,
            "violations": total_violations,
            "accidents": total_accidents
        },
        "violations": violations,
        "rules": rules_list,
        "accidents": accidents
    }

# 2. Add New Violation
@app.post("/api/violations", status_code=201)
async def create_violation(violation: schemas.ViolationCreate, db: Session = Depends(get_db)):
    db_violation = db.query(models.Violation).filter(models.Violation.id == violation.id).first()
    if db_violation:
        raise HTTPException(status_code=400, detail="Violation already exists")
    
    timestamp = violation.timestamp or datetime.datetime.now().strftime("%I:%M:%S %p")
    new_violation = models.Violation(
        id=violation.id,
        timestamp=timestamp,
        plate=violation.plate,
        type=violation.type,
        value=violation.value,
        fine=violation.fine,
        status="PENDING",
        image_url="/accident_jn4.png"  # Placeholder simulation snapshot
    )
    db.add(new_violation)
    db.commit()
    db.refresh(new_violation)
    
    # Broadcast Alert to Connected Clients via WebSockets
    alert_payload = {
        "event": "violation",
        "data": {
            "id": new_violation.id,
            "timestamp": new_violation.timestamp,
            "plate": new_violation.plate,
            "type": new_violation.type,
            "value": new_violation.value,
            "fine": new_violation.fine
        }
    }
    await manager.broadcast(alert_payload)
    
    return {"message": "Violation logged successfully", "violation": new_violation}

# 3. Approve E-Challan
@app.post("/api/violations/approve/{id}")
def approve_violation(id: str, db: Session = Depends(get_db)):
    violation = db.query(models.Violation).filter(models.Violation.id == id).first()
    if not violation:
        raise HTTPException(status_code=404, detail="Violation not found")
    
    violation.status = "APPROVED"
    db.commit()
    return {"message": "Challan approved successfully", "violation": violation}

# 4. Get Rules
@app.get("/api/rules", response_model=List[schemas.VirtualRuleResponse])
def get_virtual_rules(db: Session = Depends(get_db)):
    return db.query(models.VirtualRule).all()

# 5. Add Virtual Rule
@app.post("/api/rules", status_code=201)
def add_virtual_rule(rule: schemas.VirtualRuleCreate, db: Session = Depends(get_db)):
    new_rule = models.VirtualRule(
        id=rule.id,
        type=rule.type,
        limit=rule.limit,
        camera_id=rule.camera_id,
        p1_x=rule.p1.x,
        p1_y=rule.p1.y,
        p2_x=rule.p2.x,
        p2_y=rule.p2.y
    )
    db.add(new_rule)
    db.commit()
    db.refresh(new_rule)
    return {"message": "Virtual loop rule created", "rule": rule}

# 6. Delete Virtual Rule
@app.delete("/api/rules/{id}")
def delete_virtual_rule(id: str, db: Session = Depends(get_db)):
    rule = db.query(models.VirtualRule).filter(models.VirtualRule.id == id).first()
    if not rule:
        raise HTTPException(status_code=404, detail="Rule not found")
    
    db.delete(rule)
    db.commit()
    return {"message": "Rule deleted successfully"}

# 7. Log Accident
@app.post("/api/accidents", status_code=201)
async def log_accident_event(accident: schemas.AccidentCreate, db: Session = Depends(get_db)):
    img_url = "accident_hwy101.png" if "Highway" in accident.junction else "accident_jn4.png"
    
    new_accident = models.Accident(
        id="ACC-" + str(random.randint(10, 99)),
        junction=accident.junction,
        timestamp=datetime.datetime.now().strftime("%I:%M:%S %p"),
        severity=accident.severity,
        vehicles=accident.vehicles,
        status="PENDING OPERATOR",
        image_url=img_url
    )
    db.add(new_accident)
    db.commit()
    db.refresh(new_accident)

    # Broadcast Accident Alert via WebSockets
    alert_payload = {
        "event": "accident",
        "data": {
            "id": new_accident.id,
            "junction": new_accident.junction,
            "timestamp": new_accident.timestamp,
            "severity": new_accident.severity,
            "vehicles": new_accident.vehicles,
            "status": new_accident.status
        }
    }
    await manager.broadcast(alert_payload)

    return {"message": "Accident logged successfully", "accident": new_accident}

# 8. Dispatch Emergency Services
@app.post("/api/accidents/dispatch")
def dispatch_emergency_response(db: Session = Depends(get_db)):
    pending_accident = db.query(models.Accident).filter(models.Accident.status == "PENDING OPERATOR").first()
    if not pending_accident:
        # Fallback to dispatching latest active
        pending_accident = db.query(models.Accident).order_by(models.Accident.timestamp.desc()).first()
        if not pending_accident:
            raise HTTPException(status_code=400, detail="No accidents recorded to dispatch")
    
    pending_accident.status = "DISPATCHED & ACTIVE"
    db.commit()
    return {"message": "Emergency response successfully dispatched", "accident": pending_accident}

# --- Camera Management API ---
@app.get("/api/cameras", response_model=List[schemas.CameraResponse])
def get_cameras(db: Session = Depends(get_db)):
    return db.query(models.Camera).all()

# Helper to generate a deterministic mock registration based on plate seed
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

# --- Registration Management API ---

@app.get("/api/registrations", response_model=List[schemas.RegistrationResponse])
def get_all_registrations(db: Session = Depends(get_db)):
    return db.query(models.Registration).all()

@app.get("/api/registrations/{plate}", response_model=schemas.RegistrationResponse)
def get_registration_by_plate(plate: str, db: Session = Depends(get_db)):
    clean_plate = plate.upper().strip()
    # Try finding in database
    reg = db.query(models.Registration).filter(models.Registration.plate == clean_plate).first()
    if reg:
        return reg
        
    # Generate deterministic mock and store it
    mock_data = get_deterministic_registration(clean_plate)
    db_reg = models.Registration(**mock_data)
    db.add(db_reg)
    db.commit()
    db.refresh(db_reg)
    return db_reg
