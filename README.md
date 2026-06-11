# TraffiVision - Intelligent Vision-Based Traffic Enforcement & Accident Detection System

**TraffiVision** is a next-generation "Smart City" command and control console designed for municipal traffic authorities, highway patrol departments, and emergency response teams. It combines state-of-the-art Computer Vision AI pipelines with an enterprise-grade web dashboard to deliver a complete, production-ready solution for intelligent traffic surveillance.

---

## 1. System Architecture

TraffiVision features a highly modular, decoupled architecture dividing the system into three core layers: the **AI Computer Vision Inference Engine**, the **Python FastAPI REST & WebSocket Backend**, and the **Vite React.js Cybersecurity Dashboard**.

```mermaid
graph TD
    %% Surveillance Layer
    CCTV1[CCTV Junction Feed] -->|OpenCV VideoCapture| AIEngine[AI Inference Engine]
    CCTV2[Webcam Operator Stream] -->|OpenCV VideoCapture| AIEngine
    
    %% AI Pipeline
    subgraph AI Engine (ai_engine/)
        AIEngine --> YOLO[YOLOv8 Detection]
        YOLO --> DSORT[DeepSORT Tracking]
        DSORT -->|Infraction Flagged| OCR[EasyOCR License Recognition]
        DSORT -->|Sudden Deceleration / Overlap| LSTM[CNN/LSTM Accident Model]
    end
    
    %% API Communication
    OCR -->|HTTP POST /violations| Backend[FastAPI App app/main.py]
    LSTM -->|HTTP POST /accidents| Backend
    
    %% Backend Persistence & Delivery
    subgraph FastAPI Backend (backend/)
        Backend <-->|SQLAlchemy ORM| SQLite[(Local SQLite DB)]
        Backend <-->|PyMongo Client| Mongo[(NoSQL MongoDB)]
        Backend -->|WebSockets /ws/alerts| WSManager[WebSocket Alert Broker]
    end
    
    %% Frontend Presentation
    subgraph React Frontend (frontend/)
        WSManager -->|Live Stream push| ReactApp[Vite React Dashboard]
        ReactApp -->|HTTP GET /api/state| Backend
        ReactApp -->|Virtual Loop Click-and-Drag| Backend
    end
    
    classDef ai fill:#06b6d4,stroke:#0891b2,color:#070a13,font-weight:bold;
    classDef backend fill:#8b5cf6,stroke:#7c3aed,color:#fff;
    classDef front fill:#1e293b,stroke:#334155,color:#cbd5e1;
    class AIEngine,YOLO,DSORT,OCR,LSTM ai;
    class Backend,SQLite,Mongo,WSManager backend;
    class ReactApp front;
```

---

## 2. Real-Time Data Flow Explanation

The TraffiVision data pipeline is designed for sub-millisecond latency to ensure critical accidents and traffic offenses are registered instantly:

1. **Video Ingestion**: OpenCV captures frames from RTSP network streams or local camera hardware.
2. **AI Inference & Object Tracking**:
   - **YOLOv8** identifies bounding boxes for fleet demographics (cars, trucks, buses, motorcycles), helmets, and pedestrian zones.
   - **DeepSORT** matches bounding boxes across sequential frames, assigning unique tracking IDs and maintaining movement paths.
3. **Heuristic Enforcement**:
   - *Overspeeding*: Bounding box centroid travel time across user-configured **Virtual Detection Zones** is evaluated. Fines are calculated based on speed deviations.
   - *Helmet Infraction*: If a motorcycle is tracked without a correlated helmet detection inside the safety envelope, a violation is registered.
   - *Collisions*: The **CNN/LSTM** analyzer tracks inter-vehicle velocities. Bounding box overlaps coupled with sudden speed drops trigger high-severity accident signals.
4. **OCR License Plate Recognition**: The cropped license region of offending vehicles is fed into **EasyOCR** to extract alphanumeric license text.
5. **API Persistence**: Captured violations and collisions are logged in the database via REST endpoints (`/api/violations` and `/api/accidents`).
6. **Live Broadcast**: The FastAPI alert broker pushes the events immediately over active WebSockets (`/ws/alerts`) directly to the React.js Command Center, triggering pulsing hazard alert cards and audio notifications for operators.

---

## 3. Database Schema Specification

TraffiVision supports a dual-database approach: SQLAlchemy (SQLite/PostgreSQL) for transactional structured data and NoSQL MongoDB for raw high-frequency AI coordinates.

### SQL Database Entities (SQLAlchemy ORM)

#### 1. `users` (Operator Security Accounts)
* `id` (INTEGER, Primary Key, Auto-Increment)
* `username` (VARCHAR, Unique, Indexed)
* `hashed_password` (VARCHAR, Securely Hashed)
* `role` (VARCHAR, Default: `"operator"`)
* `is_active` (BOOLEAN, Default: `True`)

#### 2. `cameras` (Surveillance Stream Registrations)
* `id` (INTEGER, Primary Key)
* `name` (VARCHAR, e.g., `"CAM04_N"`)
* `junction` (VARCHAR, Intersection Name)
* `stream_url` (VARCHAR, RTSP/Video Stream Link)
* `status` (VARCHAR, Default: `"ACTIVE"`)
* `fps` (FLOAT, Default: `30.0`)
* `resolution` (VARCHAR, Default: `"1920x1080"`)

#### 3. `violations` (Enforcement Logs)
* `id` (VARCHAR, Primary Key, e.g., `"CH-94820"`)
* `timestamp` (VARCHAR, Fine Issue Time)
* `plate` (VARCHAR, Extracted License Text)
* `type` (VARCHAR, `"speeding"` | `"redlight"` | `"nohelmet"`)
* `value` (VARCHAR, e.g., `"84 km/h"`)
* `fine` (INTEGER, Ticket Fine in INR)
* `status` (VARCHAR, Default: `"PENDING"`)
* `image_url` (VARCHAR, Snapshot Proof link)

#### 4. `accidents` (Anomaly Collision Boards)
* `id` (VARCHAR, Primary Key, e.g., `"ACC-01"`)
* `junction` (VARCHAR, Collision Intersection)
* `timestamp` (VARCHAR, Accident Event Time)
* `severity` (INTEGER, Impact severity percentage: `0-100`)
* `vehicles` (VARCHAR, e.g., `"SUV VS Sedan"`)
* `status` (VARCHAR, Default: `"PENDING OPERATOR"`)
* `image_url` (VARCHAR, Collision Proof Snapshot)

#### 5. `virtual_rules` (Operator Click-and-Drag Detection Lines)
* `id` (VARCHAR, Primary Key, e.g., `"R1"`)
* `type` (VARCHAR, `"speed"` | `"redlight"`)
* `limit` (INTEGER, Operational threshold limit)
* `camera_id` (INTEGER, Foreign Key mapping to `cameras.id`)
* `p1_x`, `p1_y` (INTEGER, Start Coordinate Point)
* `p2_x`, `p2_y` (INTEGER, End Coordinate Point)

---

## 4. Installation & Setup Instructions

Ensure you have **Python 3.9+** and **Node.js 18+** installed on your workstation before starting.

### Step 1: Initialize Python FastAPI Backend
Navigate to the backend directory, install requirements, and boot up the server:
```bash
# Navigate to backend
cd backend

# Install Python requirements
pip install -r requirements.txt

# Start FastAPI server on port 8000
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```
*The server will automatically generate and seed the local `traffivision.db` file with cameras, rules, and mock incidents on first startup.*

### Step 2: Initialize Vite React Frontend
Open a new terminal window, navigate to the frontend directory, and start the development server:
```bash
# Navigate to frontend
cd ../frontend

# Install node dependencies
npm install

# Start Vite React server locally
npm run dev
```
*Open [**http://localhost:5173**](http://localhost:5173) in your web browser to access the premium cyberpunk dashboard.*

### Step 3: Run AI Computer Vision Engine
To run the physical computer vision engine (YOLOv8 + EasyOCR) on active camera hardware:
```bash
# Navigate to AI module
cd ../ai_engine

# Install execution libraries
pip install ultralytics easyocr opencv-python requests numpy

# Execute inference pipeline (targets webcam index 0 by default)
python inference.py
```

---

## 5. Future Enhancements & Tech Roadmap

The TraffiVision core is structured to scale effortlessly into broader "Smart City" frameworks. Planned upgrades include:

1. **Edge Deployment (NVIDIA Jetson Integration)**: Optimize YOLOv8 pipelines with TensorRT compilation to deploy inference directly inside hardware cameras.
2. **Automated Parking Enforcement**: Map virtual grids onto illegal parking segments, automatically issuing challan fines if a vehicle remains stationary for over 5 minutes.
3. **Wrong-Side Driving Warning System**: Implement directional vector tracking on lane paths to alert municipal traffic systems when vehicles enter roads in forbidden directions.
4. **Emergency Vehicle Traffic Light Preemption**: Track emergency vehicles (Ambulances/Fire trucks) and automatically switch intersection signals to GREEN along their GPS pathways to minimize delays.
