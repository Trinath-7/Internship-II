const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const DB_FILE = path.join(__dirname, 'db.json');

// Middleware
app.use(cors());
app.use(express.json());
// Serve static frontend files directly
app.use(express.static(__dirname));

// Default initial state for DB
const initialDB = {
  kpis: {
    fines: 12450,
    violations: 48,
    accidents: 1
  },
  violations: [
    {
      id: "CH-94820",
      timestamp: "12:42:10 PM",
      plate: "TS 09 EU 4029",
      type: "speeding",
      value: "84 km/h",
      fine: 1000,
      status: "PENDING"
    },
    {
      id: "CH-84910",
      timestamp: "12:35:15 PM",
      plate: "TS 10 FA 8490",
      type: "nohelmet",
      value: "No Helmet",
      fine: 500,
      status: "PENDING"
    }
  ],
  rules: [
    { id: 'R1', type: 'speed', limit: 60, camera: 1, p1: { x: 100, y: 150 }, p2: { x: 500, y: 150 } },
    { id: 'R2', type: 'redlight', limit: 0, camera: 1, p1: { x: 50, y: 220 }, p2: { x: 400, y: 220 } }
  ],
  accidents: [
    {
      id: "ACC-01",
      junction: "Junction 4 (Main St & Broad St)",
      timestamp: "12:15:30 PM",
      severity: 87,
      vehicles: "Sedan VS SUV",
      status: "DISPATCHED",
      imageUrl: "accident_jn4.png"
    }
  ],
  clips: [],
  registrations: []
};

// Helper: Read DB
function readDatabase() {
  try {
    if (!fs.existsSync(DB_FILE)) {
      fs.writeFileSync(DB_FILE, JSON.stringify(initialDB, null, 2), 'utf8');
      return initialDB;
    }
    const data = fs.readFileSync(DB_FILE, 'utf8');
    const db = JSON.parse(data);
    if (!db.clips) {
      db.clips = [];
    }
    if (!db.registrations) {
      db.registrations = [];
    }
    return db;
  } catch (error) {
    console.error("Error reading database:", error);
    return initialDB;
  }
}

// Helper: Write DB
function writeDatabase(data) {
  try {
    fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2), 'utf8');
  } catch (error) {
    console.error("Error writing database:", error);
  }
}

// Telangana Vehicle Registration Database & seed-based random details resolver
const telanganaOwners = [
  "K. Kalyan Chakravarthy", "S. Ananya Reddy", "T. Srinivas Rao", "M. Pranathi Goud",
  "P. Sai Kumar", "J. Divya Teja", "R. Rahul Verma", "S. Sneha Yelamanchili",
  "V. Manoj Kumar", "C. Harika Challa", "B. Ravi Shankar", "P. Priyanka Varma",
  "N. Venkatesh Babu", "A. Kavitha Reddy", "D. Madhuri Reddy", "K. Vijay Devarakonda",
  "G. Rupa Rani", "M. Mahesh Babu", "P. Harish Goud", "B. Shailaja Goud"
];

const vehicleModels = [
  { brand: "Maruti Suzuki", model: "Swift LXi", class: "LMV Hatchback", fuel: "Petrol" },
  { brand: "Hyundai", model: "Creta SX", class: "LMV SUV", fuel: "Diesel" },
  { brand: "Honda", model: "Activa 6G", class: "Motorcycle/Scooter", fuel: "Petrol" },
  { brand: "Royal Enfield", model: "Classic 350", class: "Motorcycle", fuel: "Petrol" },
  { brand: "Tata", model: "Nexon EV Max", class: "LMV SUV", fuel: "Electric" },
  { brand: "Toyota", model: "Innova Crysta VX", class: "LMV MUV", fuel: "Diesel" },
  { brand: "Honda", model: "City ZX", class: "LMV Sedan", fuel: "Petrol" },
  { brand: "KTM", model: "Duke 390", class: "Motorcycle", fuel: "Petrol" },
  { brand: "TVS", model: "Jupiter 125", class: "Motorcycle/Scooter", fuel: "Petrol" },
  { brand: "Mahindra", model: "Thar LX", class: "LMV SUV", fuel: "Diesel" }
];

function getRegistrationByPlate(plate) {
  const db = readDatabase();
  const cleanPlate = plate.toUpperCase().replace(/[^A-Z0-9]/g, '');
  
  // Check if exists in db
  let reg = (db.registrations || []).find(r => r.plate.toUpperCase().replace(/[^A-Z0-9]/g, '') === cleanPlate);
  if (reg) return reg;
  
  // Seed-based random generator to make lookup for any plate consistent
  let seed = 0;
  for (let i = 0; i < cleanPlate.length; i++) {
    seed += cleanPlate.charCodeAt(i);
  }
  
  const ownerIndex = seed % telanganaOwners.length;
  const modelIndex = (seed + 3) % vehicleModels.length;
  const regDay = 1 + (seed % 28);
  const regMonth = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][seed % 12];
  const regYear = 2016 + (seed % 9);
  
  const tempReg = {
    id: `TS-${cleanPlate.slice(-4)}-${10 + (seed % 90)}`,
    plate: plate.toUpperCase(),
    owner: telanganaOwners[ownerIndex],
    fatherName: telanganaOwners[(ownerIndex + 7) % telanganaOwners.length].split(' ').slice(1).join(' ') || "Rao",
    address: `H.No. ${12 + (seed % 280)}, Road No. ${1 + (seed % 18)}, Jubilee Hills, Hyderabad, TS - 500033`,
    brand: vehicleModels[modelIndex].brand,
    model: vehicleModels[modelIndex].model,
    vehicleClass: vehicleModels[modelIndex].class,
    fuelType: vehicleModels[modelIndex].fuel,
    registrationDate: `${regDay}-${regMonth}-${regYear}`,
    insuranceExpiry: `24-Oct-${regYear + 5}`,
    pollutionStatus: (seed % 9 === 0) ? "EXPIRED" : "ACTIVE",
    taxStatus: "PAID"
  };
  
  return tempReg;
}

// --- API ROUTES ---

// 1. Get entire current system state
app.get('/api/state', (req, res) => {
  const db = readDatabase();
  res.json(db);
});

// 2. Add a new violation infraction
app.post('/api/violations', (req, res) => {
  const { id, timestamp, plate, type, value, fine } = req.body;
  if (!id || !plate || !type) {
    return res.status(400).json({ error: "Missing required fields (id, plate, type)" });
  }

  const db = readDatabase();
  const newViolation = {
    id,
    timestamp: timestamp || new Date().toLocaleTimeString(),
    plate,
    type,
    value: value || "Detected",
    fine: parseInt(fine) || 0,
    status: "PENDING"
  };

  db.violations.unshift(newViolation);
  
  // Update KPIs
  db.kpis.violations = db.violations.length;
  db.kpis.fines += newViolation.fine;

  writeDatabase(db);
  res.status(201).json({ message: "Violation logged successfully", violation: newViolation, kpis: db.kpis });
});

// 3. Approve an E-Challan fine
app.post('/api/violations/approve/:id', (req, res) => {
  const { id } = req.params;
  const db = readDatabase();
  const violation = db.violations.find(v => v.id === id);

  if (!violation) {
    return res.status(404).json({ error: "Violation not found" });
  }

  violation.status = "APPROVED";
  writeDatabase(db);
  res.json({ message: "Challan approved successfully", violation });
});

// 4. Get active configuration rules
app.get('/api/rules', (req, res) => {
  const db = readDatabase();
  res.json(db.rules);
});

// 5. Add a new virtual loop rule
app.post('/api/rules', (req, res) => {
  const { id, type, limit, camera, p1, p2 } = req.body;
  if (!id || !type || camera === undefined) {
    return res.status(400).json({ error: "Missing required fields (id, type, camera)" });
  }

  const db = readDatabase();
  const newRule = { id, type, limit: parseInt(limit) || 0, camera: parseInt(camera), p1, p2 };
  
  db.rules.push(newRule);
  writeDatabase(db);

  res.status(201).json({ message: "Virtual rule added successfully", rule: newRule });
});

// 6. Delete a virtual loop rule
app.delete('/api/rules/:id', (req, res) => {
  const { id } = req.params;
  const db = readDatabase();
  const ruleIndex = db.rules.findIndex(r => r.id === id);

  if (ruleIndex === -1) {
    return res.status(404).json({ error: "Rule not found" });
  }

  db.rules.splice(ruleIndex, 1);
  writeDatabase(db);
  res.json({ message: "Rule deleted successfully" });
});

// 7. Add a new accident detection event
app.post('/api/accidents', (req, res) => {
  const { junction, severity, vehicles } = req.body;
  const db = readDatabase();
  
  const imgUrl = (junction && (junction.includes("Highway") || junction.includes("101"))) ? "accident_hwy101.png" : "accident_jn4.png";

  const newAccident = {
    id: 'ACC-' + Math.floor(10 + Math.random() * 90),
    junction: junction || "Unknown Junction",
    timestamp: new Date().toLocaleTimeString(),
    severity: parseInt(severity) || 50,
    vehicles: vehicles || "Vessels",
    status: "PENDING OPERATOR",
    imageUrl: imgUrl
  };

  db.accidents.unshift(newAccident);
  db.kpis.accidents = db.accidents.length;

  writeDatabase(db);
  res.status(201).json({ message: "Accident logged successfully", accident: newAccident, kpis: db.kpis });
});

// 8. Dispatch emergency responders for an accident
app.post('/api/accidents/dispatch', (req, res) => {
  const db = readDatabase();
  if (db.accidents.length > 0) {
    // Dispatch for the latest pending accident
    const pendingAccident = db.accidents.find(a => a.status === "PENDING OPERATOR");
    if (pendingAccident) {
      pendingAccident.status = "DISPATCHED & ACTIVE";
      writeDatabase(db);
      return res.json({ message: "Emergency services successfully routed", accident: pendingAccident });
    }
  }
  res.status(400).json({ error: "No pending accidents to dispatch" });
});

// 9. Get downloaded clips history
app.get('/api/clips', (req, res) => {
  const db = readDatabase();
  res.json(db.clips || []);
});

// 10. Log a downloaded clip
app.post('/api/clips', (req, res) => {
  const { incidentId, type, plate, camera, filename, severity } = req.body;
  const db = readDatabase();
  
  const newClip = {
    id: 'CLIP-' + Math.floor(10000 + Math.random() * 90000),
    timestamp: new Date().toLocaleTimeString(),
    incidentId: incidentId || 'UNKNOWN',
    type: type || 'unknown',
    plate: plate || '',
    severity: severity || null,
    camera: camera || 'UNKNOWN',
    filename: filename || `CCTV_${type}_${incidentId}.webm`
  };

  db.clips.unshift(newClip);
  writeDatabase(db);
  
  res.status(201).json({ message: "Clip download logged successfully", clip: newClip });
});

// 11. Endpoint for remote client error logging
app.post('/api/logs', (req, res) => {
  console.log(`[CLIENT-LOG] ${req.body.level.toUpperCase()}:`, req.body.message);
  res.sendStatus(200);
});

// 12. Get all RTA registrations
app.get('/api/registrations', (req, res) => {
  const db = readDatabase();
  res.json(db.registrations || []);
});

// 13. Get RTA registration details for specific plate
app.get('/api/registrations/:plate', (req, res) => {
  const { plate } = req.params;
  const reg = getRegistrationByPlate(plate);
  res.json(reg);
});

// Start server
app.listen(PORT, () => {
  console.log(`========================================================================`);
  console.log(`   TRAFFIVISION INTEL BACKEND OPERATIONAL ON PORT ${PORT}`);
  console.log(`   Command Center UI: http://localhost:${PORT}`);
  console.log(`========================================================================`);
});
