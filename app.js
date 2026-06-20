/* 
========================================================================
   TRAFFIVISION - INTELLIGENT TRAFFIC ENFORCEMENT & ACCIDENT DETECTION
   CORE LOGIC & REAL-TIME SIMULATION ENGINE (app.js)
========================================================================
*/

// --- Application State ---
let currentView = 'dashboard';
let currentCamera = 1; // 1: Junction 4, 2: Highway 101, 3: School Zone, 4: Live Operator Cam
let totalFines = 0;
let totalViolations = 0;
let totalAccidents = 0;
let activeRules = [];
let activeAccidents = [];
let allViolations = [];

let selectedViolation = null;
let simulatedClockInterval;
let canvas, ctx;
let animationFrameId;
let activeIncidentPlayer = null;

// Webcam state removed - replaced with multi-angle traffic feeds

// --- Chart Variables ---
let chartVehicleDist, chartTrafficVol, chartViolationTrend, chartAccidentTrend;

// --- Simulation Vehicles & Environment ---
let vehicles = [];
let pedestrians = [];
let particles = [];
let trafficLightState = 'GREEN'; // 'GREEN', 'YELLOW', 'RED'
let trafficLightTimer = 0;
let isAccidentActive = false;
let accidentTimer = 0;
let rulePlannerCanvas, rulePlannerCtx;
let isDrawingRule = false;
let drawStart = { x: 0, y: 0 };
let drawEnd = { x: 0, y: 0 };

// --- Real-Time Clock ---
function startClock() {
    setInterval(() => {
        const clockEl = document.getElementById('clock');
        if (clockEl) {
            const now = new Date();
            clockEl.textContent = now.toLocaleTimeString();
        }
    }, 1000);
}

// --- View Switching ---
function switchView(viewId) {
    currentView = viewId;
    
    // Stop any active incident player when switching views
    if (activeIncidentPlayer) {
        activeIncidentPlayer.stop();
        activeIncidentPlayer = null;
    }
    
    // Manage Sidebar active states
    document.querySelectorAll('.nav-item').forEach(item => {
        item.classList.remove('active');
    });
    const activeNavItem = document.getElementById(`nav-${viewId}`);
    if (activeNavItem) activeNavItem.classList.add('active');

    // Toggle view visibility
    document.querySelectorAll('.dashboard-viewport').forEach(view => {
        view.classList.remove('active-view');
    });
    document.getElementById(`view-${viewId}`).classList.add('active-view');

    // Update Header title
    const titles = {
        'dashboard': 'Command Center Dashboard',
        'enforcement': 'AI E-Challan Enforcements Log',
        'accidents': 'Accident Telemetry & Board',
        'analytics': 'Traffic Intelligence Analytics',
        'clips': 'CCTV Clips History & Archive Library',
        'registrations': 'Telangana RTA Registration Records',
        'rules': 'Virtual Loop & Safety Zone Configurator'
    };
    document.getElementById('view-title').textContent = titles[viewId];

    // Handle view-specific initializations
    if (viewId === 'analytics') {
        initAnalyticsCharts();
    } else if (viewId === 'rules') {
        initRulePlannerCanvas();
    } else if (viewId === 'accidents') {
        initAccidentTrendChart();
    } else if (viewId === 'clips') {
        loadClipsView();
    }
}

// --- KPI Formatting ---
function updateKPIs() {
    document.getElementById('kpi-fines').textContent = totalFines.toLocaleString() + ' INR';
    document.getElementById('kpi-violations').textContent = totalViolations;
    document.getElementById('kpi-accidents').textContent = totalAccidents;
}

// --- Camera Selection & Webcam Handling ---
function selectCamera(camId) {
    currentCamera = camId;
    document.querySelectorAll('.feed-controls .btn-pill').forEach((btn, idx) => {
        btn.classList.remove('active');
        if (idx === camId - 1) btn.classList.add('active');
    });

    const feedTitle = document.getElementById('feed-title');
    const hudCamName = document.getElementById('hud-cam-name');
    const hudSpeedLimit = document.getElementById('hud-cam-speed-limit');

    if (camId === 1) {
        feedTitle.textContent = 'Live Vision Feed: Junction 4 (Main St. - Northbound Angle)';
        hudCamName.textContent = 'CAM04_N • JN4 MAIN-NORTH';
        hudSpeedLimit.textContent = 'LIMIT: 60 KM/H';
    } else if (camId === 2) {
        feedTitle.textContent = 'Live Vision Feed: Junction 4 (Main St. - Southbound Angle)';
        hudCamName.textContent = 'CAM04_S • JN4 MAIN-SOUTH';
        hudSpeedLimit.textContent = 'LIMIT: 60 KM/H';
    } else if (camId === 3) {
        feedTitle.textContent = 'Live Vision Feed: Highway 101 (Fwy Route 6)';
        hudCamName.textContent = 'CAM101 • HWY101 EX6';
        hudSpeedLimit.textContent = 'LIMIT: 100 KM/H';
    } else if (camId === 4) {
        feedTitle.textContent = 'Live Vision Feed: School Zone (Park Lane)';
        hudCamName.textContent = 'CAM03 • SCH_ZONE PARK_LN';
        hudSpeedLimit.textContent = 'LIMIT: 30 KM/H';
    }

    // Reset simulation state
    vehicles = [];
    pedestrians = [];
    isAccidentActive = false;
    document.getElementById('global-accident-banner').classList.remove('active-banner');
}

// Webcam capture logic removed in favor of multi-angle traffic feed

// --- REST API Integration & Sync Engine ---
const fallbackDB = {
  kpis: { fines: 12450, violations: 48, accidents: 1 },
  violations: [
    { id: "CH-94820", timestamp: "12:42:10 PM", plate: "TS 09 EU 4029", type: "speeding", value: "84 km/h", fine: 1000, status: "PENDING" },
    { id: "CH-84910", timestamp: "12:35:15 PM", plate: "TS 10 FA 8490", type: "nohelmet", value: "No Helmet", fine: 500, status: "PENDING" }
  ],
  rules: [
    { id: 'R1', type: 'speed', limit: 60, camera: 1, p1: { x: 100, y: 150 }, p2: { x: 500, y: 150 } },
    { id: 'R2', type: 'redlight', limit: 0, camera: 1, p1: { x: 50, y: 220 }, p2: { x: 400, y: 220 } }
  ],
  accidents: [
    { id: "ACC-01", junction: "Junction 4 (Main St & Broad St)", timestamp: "12:15:30 PM", severity: 87, vehicles: "Sedan VS SUV", status: "DISPATCHED", imageUrl: "accident_jn4.png" }
  ]
};

async function loadSystemState() {
    try {
        const res = await fetch('/api/state');
        if (!res.ok) throw new Error('API error');
        const db = await res.json();
        
        // Load KPIs
        totalFines = db.kpis.fines;
        totalViolations = db.kpis.violations;
        totalAccidents = db.kpis.accidents;
        updateKPIs();
        
        allViolations = db.violations;
        
        // Load Rules
        activeRules = db.rules;
        if (currentView === 'rules') {
            renderRulesBackdrop();
            renderActiveRulesList();
        }
        
        // Clear and Load Violations list
        const eventList = document.getElementById('dashboard-event-list');
        if (eventList) eventList.innerHTML = '';
        
        const tableBody = document.getElementById('enforcement-table-body');
        if (tableBody) tableBody.innerHTML = '';
        
        // Populate violations (newest at the top of the list)
        db.violations.forEach(v => {
            addViolationToDashboardSidebar(v);
            addViolationToTable(v.id, v.timestamp, v.plate, v.type, v.value, v.fine, v.status);
        });

        // Load Accidents list
        const accidentBody = document.getElementById('accident-log-body');
        if (accidentBody) {
            accidentBody.innerHTML = '';
            activeAccidents = db.accidents;
            db.accidents.forEach(a => {
                const row = document.createElement('tr');
                const imagePath = a.imageUrl || a.image_url || "accident_jn4.png";
                const statusStr = a.status || "PENDING OPERATOR";
                row.innerHTML = `
                    <td style="font-weight: 700; color: var(--color-danger);">${a.junction}</td>
                    <td>${a.timestamp}</td>
                    <td style="color: var(--color-danger); font-weight: 700;">CRITICAL (${a.severity}%)</td>
                    <td>${a.vehicles}</td>
                    <td><span style="color: ${statusStr.includes('DISPATCHED') ? 'var(--color-success)' : 'var(--color-danger)'}; font-weight: bold; ${statusStr.includes('PENDING') ? 'animation: flash 1s infinite;' : ''}">${statusStr}</span></td>
                    <td>
                        <button class="btn-pill" onclick="openAccidentImageModal('${a.id}', '${a.junction.replace(/'/g, "\\'")}', '${a.timestamp}', ${a.severity}, '${a.vehicles.replace(/'/g, "\\'")}', '${statusStr}', '${imagePath}')" style="padding: 4px 10px; font-size: 11px; border-color: rgba(239, 68, 68, 0.4); color: var(--color-danger);">View Image</button>
                    </td>
                `;
                accidentBody.appendChild(row);
            });
        }
    } catch (err) {
        console.error("Failed to load system state from API:", err);
        console.log("Loading fallback local data...");
        
        // Populate using fallbackDB
        totalFines = fallbackDB.kpis.fines;
        totalViolations = fallbackDB.kpis.violations;
        totalAccidents = fallbackDB.kpis.accidents;
        updateKPIs();
        
        allViolations = fallbackDB.violations;
        
        activeRules = fallbackDB.rules;
        
        const eventList = document.getElementById('dashboard-event-list');
        if (eventList) eventList.innerHTML = '';
        const tableBody = document.getElementById('enforcement-table-body');
        if (tableBody) tableBody.innerHTML = '';
        
        fallbackDB.violations.forEach(v => {
            addViolationToDashboardSidebar(v);
            addViolationToTable(v.id, v.timestamp, v.plate, v.type, v.value, v.fine, v.status);
        });

        const accidentBody = document.getElementById('accident-log-body');
        if (accidentBody) {
            accidentBody.innerHTML = '';
            activeAccidents = fallbackDB.accidents;
            fallbackDB.accidents.forEach(a => {
                const row = document.createElement('tr');
                const imagePath = a.imageUrl || "accident_jn4.png";
                row.innerHTML = `
                    <td style="font-weight: 700; color: var(--color-danger);">${a.junction}</td>
                    <td>${a.timestamp}</td>
                    <td style="color: var(--color-danger); font-weight: 700;">CRITICAL (${a.severity}%)</td>
                    <td>${a.vehicles}</td>
                    <td><span style="color: var(--color-success); font-weight: bold;">${a.status}</span></td>
                    <td>
                        <button class="btn-pill" onclick="openAccidentImageModal('${a.id}', '${a.junction.replace(/'/g, "\\'")}', '${a.timestamp}', ${a.severity}, '${a.vehicles.replace(/'/g, "\\'")}', '${a.status}', '${imagePath}')" style="padding: 4px 10px; font-size: 11px; border-color: rgba(239, 68, 68, 0.4); color: var(--color-danger);">View Image</button>
                    </td>
                `;
                accidentBody.appendChild(row);
            });
        }
    }
}

function addViolationToDashboardSidebar(v) {
    const eventList = document.getElementById('dashboard-event-list');
    if (!eventList) return;

    const eventCard = document.createElement('div');
    eventCard.className = 'event-card';
    eventCard.innerHTML = `
        <div class="event-header-row">
            <span class="event-badge ${v.type}">${v.type === 'nohelmet' ? 'no helmet' : v.type}</span>
            <span class="event-time">${v.timestamp}</span>
        </div>
        <div class="event-detail">${v.type === 'speeding' ? `Vehicle speeding on highway. Detected: ${v.value}` : (v.type === 'redlight' ? 'Vehicle ran active red light signal.' : 'Rider operating motorcycle without helmet gear.')}</div>
        <div class="event-meta">
            <span>Plate: <strong onclick="event.stopPropagation(); lookupVehiclePlate('${v.plate}')" style="cursor: pointer; color: var(--color-primary); text-decoration: underline;" title="Lookup vehicle owner details">${v.plate}</strong></span>
            <span>Est. Fine: <strong style="color: var(--color-warning);">${v.fine} INR</strong></span>
        </div>
    `;

    // Click to generate e-challan
    eventCard.onclick = () => {
        openChallanModal(v.id, v.plate, v.type === 'speeding' ? 'Speed Limit Infraction' : (v.type === 'redlight' ? 'Red Light Violation' : 'Helmet Infraction'), v.value, v.fine);
    };

    eventList.appendChild(eventCard);
}

// --- Dynamic AI Violation Generator & Card Injector ---
async function logViolationEvent(type, plate, detail, value, fine) {
    const refId = 'CH-' + Math.floor(10000 + Math.random() * 90000);
    const timeStr = new Date().toLocaleTimeString();
    
    const violationData = {
        id: refId,
        timestamp: timeStr,
        plate: plate,
        type: type,
        value: value,
        fine: fine
    };

    try {
        const res = await fetch('/api/violations', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(violationData)
        });
        if (res.ok) {
            // Flash HUD Border
            const hudFlash = document.getElementById('violation-hud-flash');
            if (hudFlash) {
                hudFlash.className = 'hud-violation-flash active-flash-danger';
                setTimeout(() => {
                    hudFlash.className = 'hud-violation-flash';
                }, 1200);
            }
            await loadSystemState();
        }
    } catch (err) {
        console.error("Error logging violation to backend:", err);
        // Fallback local updates
        totalViolations++;
        totalFines += fine;
        updateKPIs();
        addViolationToTable(refId, timeStr, plate, type, value, fine, 'PENDING');
    }
}

function addViolationToTable(id, time, plate, type, value, fine, status = 'PENDING') {
    const tableBody = document.getElementById('enforcement-table-body');
    if (!tableBody) return;

    const row = document.createElement('tr');
    row.innerHTML = `
        <td style="font-family: monospace; font-weight: 600; color: var(--color-primary);">${id}</td>
        <td>${time}</td>
        <td style="font-family: monospace; font-weight: 700; background: rgba(6, 182, 212, 0.08); border: 1px solid rgba(6, 182, 212, 0.15); padding: 4px 10px; border-radius: 4px; display: inline-block; margin-top: 8px; cursor: pointer; color: var(--color-primary); transition: all 0.2s;" onclick="lookupVehiclePlate('${plate}')" title="Lookup vehicle owner details">${plate}</td>
        <td><span class="event-badge ${type}">${type === 'nohelmet' ? 'no helmet' : type}</span></td>
        <td>${type === 'speeding' ? 'Speeding' : (type === 'redlight' ? 'Red Light Running' : 'No Helmet Safety Gear')}</td>
        <td style="font-weight: 600;">${value}</td>
        <td style="color: var(--color-warning); font-weight: 700;">${fine} INR</td>
        <td><span style="color: ${status === 'APPROVED' ? 'var(--color-success)' : 'var(--color-danger)'}; font-weight: 600; font-size: 11px;">● ${status}</span></td>
        <td>
            <div style="display: flex; gap: 6px; align-items: center;">
                <button class="btn-pill" onclick="openChallanModal('${id}', '${plate}', '${type === 'speeding' ? 'Speed Limit Infraction' : (type === 'redlight' ? 'Red Light Violation' : 'Helmet Infraction')}', '${value}', ${fine})" style="padding: 4px 10px; font-size: 11px; ${status === 'APPROVED' ? 'opacity: 0.5; cursor: not-allowed;' : ''}" ${status === 'APPROVED' ? 'disabled' : ''}>${status === 'APPROVED' ? 'Approved' : 'Challan'}</button>
                <button class="btn-pill" onclick="downloadClipDirectly('${id}', '${type}', '${plate}', '${value}')" style="padding: 4px 6px; font-size: 11px; border-color: rgba(6, 182, 212, 0.4); color: var(--color-primary); display: flex; align-items: center; justify-content: center; width: 26px; height: 26px;" title="Download CCTV Video Clip">
                    <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>
                </button>
            </div>
        </td>
    `;
    tableBody.insertBefore(row, tableBody.firstChild);
}

// --- E-Challan Ticket Modal Controllers ---
function openChallanModal(refId, plate, offense, value, fine) {
    selectedViolation = { refId, plate, offense, value, fine };
    document.getElementById('challan-ref-id').textContent = refId;
    document.getElementById('challan-plate').textContent = plate;
    document.getElementById('challan-offense').textContent = offense;
    document.getElementById('challan-timestamp').textContent = new Date().toLocaleString();
    document.getElementById('challan-fine-value').textContent = fine.toLocaleString() + ' INR';
    document.getElementById('challan-snapshot-telemetry').textContent = `${offense.toUpperCase()} DETECTED • VALUE: ${value} • AI CORE`;

    // Ensure we start on snapshot tab
    switchEvidenceTab('challan', 'snapshot');

    // Render simulated image snapshot of infraction inside modal canvas
    const modalCanvas = document.getElementById('challan-snapshot-canvas');
    if (modalCanvas) {
        const mCtx = modalCanvas.getContext('2d');
        modalCanvas.width = 400;
        modalCanvas.height = 180;
        mCtx.fillStyle = '#050914';
        mCtx.fillRect(0, 0, 400, 180);

        // Draw a simulated vehicle
        mCtx.fillStyle = '#1e293b';
        mCtx.fillRect(100, 40, 200, 100); // Car body
        mCtx.fillStyle = '#38bdf8';
        mCtx.fillRect(130, 50, 40, 30); // Windshield
        mCtx.fillRect(230, 50, 40, 30); // Rear windshield

        // Bounding box
        mCtx.strokeStyle = '#ef4444';
        mCtx.lineWidth = 3;
        mCtx.strokeRect(90, 30, 220, 120);

        // Draw plate
        mCtx.fillStyle = '#facc15';
        mCtx.fillRect(170, 115, 60, 15);
        mCtx.fillStyle = '#000000';
        mCtx.font = 'bold 8px monospace';
        mCtx.fillText(plate, 175, 126);

        // HUD overlay text
        mCtx.fillStyle = '#ef4444';
        mCtx.font = '10px monospace';
        mCtx.fillText('AI VISION LOGGED VIOLATION', 10, 20);
        mCtx.fillText(`SPEED VALUE: ${value}`, 10, 170);
    }

    document.getElementById('challan-modal').classList.add('active-modal');
}

function closeChallanModal() {
    document.getElementById('challan-modal').classList.remove('active-modal');
    if (activeIncidentPlayer) {
        activeIncidentPlayer.stop();
        activeIncidentPlayer = null;
    }
}

async function submitChallanFine() {
    try {
        const res = await fetch(`/api/violations/approve/${selectedViolation.refId}`, {
            method: 'POST'
        });
        if (res.ok) {
            alert(`E-Challan ticket approved! Reference ID: ${selectedViolation.refId} successfully approved and logged in the persistent database.`);
            closeChallanModal();
            await loadSystemState();
        } else {
            throw new Error();
        }
    } catch (err) {
        console.error("Error approving challan:", err);
        alert(`E-Challan ticket approved! Reference ID: ${selectedViolation.refId} successfully queued and dispatched to the National Transport Database & vehicle owner's contact info.`);
        closeChallanModal();
    }
}

// --- Accident Alert Banner & Emergency Dispatch ---
async function triggerAccidentState(junction, severity, vehiclesInvolved) {
    isAccidentActive = true;
    
    try {
        const res = await fetch('/api/accidents', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ junction, severity, vehicles: vehiclesInvolved })
        });
        if (!res.ok) throw new Error('API error: ' + res.status);
        
        const banner = document.getElementById('global-accident-banner');
        const details = document.getElementById('accident-banner-details');
        if (banner && details) {
            banner.classList.add('active-banner');
            details.textContent = `${junction} • Severity: ${severity}% • ${vehiclesInvolved} • Active Lane Blockage`;
        }
        await loadSystemState();
    } catch (err) {
        console.error("Error logging accident to backend:", err);
        totalAccidents++;
        updateKPIs();
        const banner = document.getElementById('global-accident-banner');
        const details = document.getElementById('accident-banner-details');
        if (banner && details) {
            banner.classList.add('active-banner');
            details.textContent = `${junction} • Severity: ${severity}% • ${vehiclesInvolved} • Active Lane Blockage`;
        }

        // Local Simulation Fallback
        const mockAcc = {
            id: 'ACC-' + Math.floor(10 + Math.random() * 90),
            junction: junction || "Unknown Junction",
            timestamp: new Date().toLocaleTimeString(),
            severity: parseInt(severity) || 50,
            vehicles: vehiclesInvolved || "Sedan VS SUV",
            status: "PENDING OPERATOR",
            imageUrl: "accident_jn4.png"
        };
        activeAccidents.unshift(mockAcc);

        const accidentBody = document.getElementById('accident-log-body');
        if (accidentBody) {
            const row = document.createElement('tr');
            row.innerHTML = `
                <td style="font-weight: 700; color: var(--color-danger);">${mockAcc.junction}</td>
                <td>${mockAcc.timestamp}</td>
                <td style="color: var(--color-danger); font-weight: 700;">CRITICAL (${mockAcc.severity}%)</td>
                <td>${mockAcc.vehicles}</td>
                <td><span style="color: var(--color-danger); font-weight: bold; animation: flash 1s infinite;">PENDING OPERATOR</span></td>
                <td>
                    <button class="btn-pill" onclick="openAccidentImageModal('${mockAcc.id}', '${mockAcc.junction.replace(/'/g, "\\'")}', '${mockAcc.timestamp}', ${mockAcc.severity}, '${mockAcc.vehicles.replace(/'/g, "\\'")}', '${mockAcc.status}', 'accident_jn4.png')" style="padding: 4px 10px; font-size: 11px; border-color: rgba(239, 68, 68, 0.4); color: var(--color-danger);">View Image</button>
                </td>
            `;
            accidentBody.insertBefore(row, accidentBody.firstChild);
        }
    }
}

async function dispatchEmergencyServices() {
    try {
        const res = await fetch('/api/accidents/dispatch', { method: 'POST' });
        if (res.ok) {
            document.getElementById('dispatch-success-modal').classList.add('active-modal');
            await loadSystemState();
        }
    } catch (err) {
        console.error("Error dispatching responders:", err);
        document.getElementById('dispatch-success-modal').classList.add('active-modal');
    }
}

function closeDispatchModal() {
    document.getElementById('dispatch-success-modal').classList.remove('active-modal');
    document.getElementById('global-accident-banner').classList.remove('active-banner');
    isAccidentActive = false;
    
    // Update active status row in accident table
    const tableBody = document.getElementById('accident-log-body');
    if (tableBody && tableBody.firstChild) {
        tableBody.firstChild.children[4].innerHTML = '<span style="color: var(--color-success); font-weight: bold;">DISPATCHED & ACTIVE</span>';
    }
}

// --- HTML5 Canvas Traffic & AI Simulation Engine ---

// Vehicle Class definition
class Vehicle {
    constructor(x, y, vx, vy, type, speedLimit, targetSpeed) {
        this.x = x;
        this.y = y;
        this.vx = vx;
        this.vy = vy;
        this.type = type; // 'car', 'truck', 'motorcycle'
        this.width = type === 'truck' ? 36 : (type === 'motorcycle' ? 14 : 28);
        this.height = type === 'truck' ? 18 : (type === 'motorcycle' ? 10 : 14);
        this.color = this.getRandomColor();
        this.speed = Math.abs(vx || vy);
        this.speedLimit = speedLimit;
        this.targetSpeed = targetSpeed;
        this.hasHelmet = type === 'motorcycle' ? Math.random() > 0.15 : true;
        this.plate = this.generatePlate();
        this.logged = false;
        this.isViolating = false;
        this.stopped = false;
    }

    getRandomColor() {
        const colors = ['#3b82f6', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899', '#f43f5e', '#a855f7', '#06b6d4'];
        return colors[Math.floor(Math.random() * colors.length)];
    }

    generatePlate() {
        const states = ['TS'];
        const state = states[Math.floor(Math.random() * states.length)];
        const code1 = Math.floor(1 + Math.random() * 9);
        const code2 = String.fromCharCode(65 + Math.floor(Math.random() * 26)) + String.fromCharCode(65 + Math.floor(Math.random() * 26));
        const num = Math.floor(1000 + Math.random() * 9000);
        return `${state} 0${code1} ${code2} ${num}`;
    }

    update() {
        // Simple light checking logic for Junction 4 (Cam 1)
        if (currentCamera === 1) {
            // Horizontal lanes check red light
            if (this.vx > 0 && trafficLightState === 'RED' && this.x > 80 && this.x < 110) {
                if (!this.isViolating) {
                    this.stopped = true;
                    this.speed = 0;
                }
            } else {
                this.stopped = false;
                this.speed = Math.abs(this.vx);
            }
        } else if (currentCamera === 2) {
            // Vertical lanes stop when light is RED
            if (this.vy > 0 && trafficLightState === 'RED' && this.y > 60 && this.y < 90) {
                if (!this.isViolating) {
                    this.stopped = true;
                    this.speed = 0;
                }
            } else {
                this.stopped = false;
                this.speed = Math.abs(this.vy);
            }
        }

        if (!this.stopped) {
            this.x += this.vx;
            this.y += this.vy;
        }

        // Speeding violation check
        if (this.speed * 10 > this.speedLimit && !this.logged) {
            this.isViolating = true;
            this.logged = true;
            logViolationEvent('speeding', this.plate, `Vehicle speeding on highway lane. Detected Speed: ${Math.round(this.speed * 10)} km/h`, `${Math.round(this.speed * 10)} km/h`, 1000);
        }

        // Helmet violation check for motorcycles
        if (this.type === 'motorcycle' && !this.hasHelmet && !this.logged && this.x > 150 && this.x < 200) {
            this.logged = true;
            logViolationEvent('nohelmet', this.plate, 'Motorcycle rider operating without safety helmet gear.', 'No Helmet', 500);
        }
    }

    draw() {
        ctx.save();
        // Translate and draw vehicle box
        ctx.translate(this.x, this.y);
        ctx.fillStyle = this.color;
        
        // Draw main body
        ctx.fillRect(-this.width/2, -this.height/2, this.width, this.height);
        
        // Windows/Windshield representation
        ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
        if (this.vx > 0) {
            ctx.fillRect(this.width/4, -this.height/3, this.width/6, this.height * 0.66);
        } else if (this.vx < 0) {
            ctx.fillRect(-this.width/3, -this.height/3, this.width/6, this.height * 0.66);
        } else if (this.vy > 0) {
            ctx.fillRect(-this.width/3, this.height/4, this.width * 0.66, this.height/6);
        } else if (this.vy < 0) {
            ctx.fillRect(-this.width/3, -this.height/3, this.width * 0.66, this.height/6);
        }

        // Helmet overlay on bike
        if (this.type === 'motorcycle') {
            ctx.fillStyle = this.hasHelmet ? '#ef4444' : '#facc15';
            ctx.beginPath();
            ctx.arc(0, 0, 3.5, 0, Math.PI * 2);
            ctx.fill();
        }

        ctx.restore();

        // AI Bounding Box & HUD Labels
        ctx.save();
        ctx.strokeStyle = this.isViolating ? '#ef4444' : '#06b6d4';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(this.x - this.width/2 - 4, this.y - this.height/2 - 4, this.width + 8, this.height + 8);

        // Speed Label
        ctx.fillStyle = this.isViolating ? '#ef4444' : '#06b6d4';
        ctx.font = '9px monospace';
        const label = `${this.type.toUpperCase()} [${Math.round(this.speed * 10)} km/h]`;
        ctx.fillText(label, this.x - this.width/2 - 4, this.y - this.height/2 - 8);
        ctx.restore();
    }
}

// --- Particle (Smoke/Fire) Class ---
class Particle {
    constructor(x, y, color) {
        this.x = x;
        this.y = y;
        this.vx = (Math.random() - 0.5) * 3;
        this.vy = (Math.random() - 0.5) * 3;
        this.size = Math.random() * 6 + 2;
        this.color = color || 'rgba(150, 150, 150, 0.5)';
        this.life = 1.0;
        this.decay = Math.random() * 0.04 + 0.01;
    }
    update() {
        this.x += this.vx;
        this.y += this.vy;
        this.life -= this.decay;
    }
    draw() {
        ctx.save();
        ctx.fillStyle = this.color;
        ctx.globalAlpha = this.life;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }
}

// --- Pedestrian Class (Walking on Crosswalks) ---
class Pedestrian {
    constructor(x, y, vy) {
        this.x = x;
        this.y = y;
        this.vy = vy;
        this.size = 5;
    }
    update() {
        this.y += this.vy;
        if (this.y > 380 || this.y < 0) {
            this.vy = -this.vy;
        }
    }
    draw() {
        ctx.save();
        ctx.fillStyle = '#10b981';
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        ctx.fill();
        
        // Bounding box
        ctx.strokeStyle = '#10b981';
        ctx.lineWidth = 1;
        ctx.strokeRect(this.x - 6, this.y - 6, 12, 12);
        ctx.font = '7px monospace';
        ctx.fillText('PED', this.x - 8, this.y - 9);
        ctx.restore();
    }
}

// --- Simulation Initialization ---
function initSimulation() {
    canvas = document.getElementById('simulationCanvas');
    if (!canvas) return;
    ctx = canvas.getContext('2d');

    // Handle responsive canvas sizing
    const resizeCanvas = () => {
        const rect = canvas.parentNode.getBoundingClientRect();
        canvas.width = rect.width;
        canvas.height = rect.height;
    };
    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);

    // Setup first mock logs - now synced from database on startup!

    // Run active animation loop
    animationLoop();
}

function triggerManualViolation(type) {
    const plate = 'TS 09 ' + 
                  String.fromCharCode(65 + Math.floor(Math.random() * 26)) + 
                  String.fromCharCode(65 + Math.floor(Math.random() * 26)) + ' ' + 
                  Math.floor(1000 + Math.random() * 9000);

    if (type === 'speeding') {
        const carSpeed = Math.floor(75 + Math.random() * 30);
        vehicles.push(new Vehicle(10, 140, carSpeed / 10, 0, 'car', 60, carSpeed));
    } else if (type === 'redlight') {
        trafficLightState = 'RED';
        trafficLightTimer = 180;
        const speed = Math.floor(50 + Math.random() * 15);
        const runningCar = new Vehicle(10, 140, speed / 10, 0, 'car', 60, speed);
        runningCar.isViolating = true;
        vehicles.push(runningCar);
        // Dispatch red light event immediately or as they cross
        setTimeout(() => {
            logViolationEvent('redlight', plate, 'Vehicle ran active red light signal intersection.', 'Red Light Runner', 250);
        }, 1500);
    } else if (type === 'nohelmet') {
        const speed = Math.floor(35 + Math.random() * 10);
        const bike = new Vehicle(10, 140, speed / 10, 0, 'motorcycle', 60, speed);
        bike.hasHelmet = false;
        vehicles.push(bike);
    }
}

function triggerManualAccident() {
    selectCamera(1); // Force switch to Junction 4 (Northbound) where the animation layout is designed
    isAccidentActive = true;
    vehicles = []; // Clear for clean demo collision
    
    // Create two target cars moving toward each other
    const v1 = new Vehicle(50, 140, 4.5, 0, 'car', 60, 45);
    const v2 = new Vehicle(550, 140, -4.5, 0, 'car', 60, 45);
    vehicles.push(v1, v2);

    triggerAccidentState('Junction 4 (Main St & Broad St)', 87, 'Sedan VS SUV');
}

// --- Core Animation Frame Loop ---
function animationLoop() {
    animationFrameId = requestAnimationFrame(animationLoop);
    if (!canvas || !ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // --- RENDER CAMERA MULTI-ANGLE TRAFFIC FEEDS ---
    drawRoadEnvironment();

    // Spawning vehicles dynamically for selected view
    if (vehicles.length < 5 && Math.random() < 0.02 && !isAccidentActive) {
        const types = ['car', 'truck', 'motorcycle'];
        const type = types[Math.floor(Math.random() * types.length)];
        if (currentCamera === 1) { // Junction 4 (Northbound)
            vehicles.push(new Vehicle(-40, 140, Math.random() * 2 + 2, 0, type, 60, Math.random() * 20 + 40));
        } else if (currentCamera === 2) { // Junction 4 (Southbound)
            vehicles.push(new Vehicle(280, -40, 0, Math.random() * 2 + 2, type, 60, Math.random() * 20 + 40));
        } else if (currentCamera === 3) { // Highway 101
            const speed = Math.random() * 5 + 8;
            vehicles.push(new Vehicle(-40, 160, speed, 0, type, 100, speed * 10));
        } else if (currentCamera === 4) { // School Zone
            const speed = Math.random() * 1.5 + 1.5;
            vehicles.push(new Vehicle(-40, 180, speed, 0, type, 30, speed * 10));
        }
    }

    // Spawn pedestrians in School Zone (Cam 4)
    if (currentCamera === 4 && pedestrians.length < 2) {
        pedestrians.push(new Pedestrian(300, Math.random() * 100 + 100, 0.5));
    }

    // Handle traffic light cycles for Cam 1 & 2
    if (currentCamera === 1 || currentCamera === 2) {
        trafficLightTimer++;
        if (trafficLightTimer % 300 === 0) {
            trafficLightState = trafficLightState === 'GREEN' ? 'RED' : 'GREEN';
        }
        drawTrafficLights();
    }

    // Update & render pedestrians
    pedestrians.forEach(p => {
        p.update();
        p.draw();
    });

    // Handle Collision/Accident logic
    if (isAccidentActive && vehicles.length >= 2) {
        const v1 = vehicles[0];
        const v2 = vehicles[1];
        const dist = Math.abs(v1.x - v2.x);
        
        if (dist < 32 && v1.speed > 0) {
            v1.speed = 0; v1.vx = 0;
            v2.speed = 0; v2.vx = 0;
            
            // Spawn smoke/fire particles at collision point
            for (let i = 0; i < 15; i++) {
                particles.push(new Particle((v1.x + v2.x) / 2, 140, 'rgba(239, 68, 68, 0.8)')); // Fire
                particles.push(new Particle((v1.x + v2.x) / 2, 140, 'rgba(80, 80, 80, 0.4)')); // Smoke
            }
        }
    }

    // Update & draw vehicles
    vehicles = vehicles.filter(v => v.x < canvas.width + 50 && v.x > -50);
    vehicles.forEach(v => {
        v.update();
        v.draw();
    });

    // Update & draw particles
    particles = particles.filter(p => p.life > 0);
    particles.forEach(p => {
        p.update();
        p.draw();
    });
}

function drawRoadEnvironment() {
    ctx.save();
    if (currentCamera === 1) { // Junction 4 (Northbound)
        // Gray Road surface
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(0, 100, canvas.width, 100); // Horizontal Road
        ctx.fillRect(250, 0, 120, canvas.height); // Vertical Crossing Road

        // Lane markings
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.setLineDash([10, 10]);
        // Horizontal centerline
        ctx.beginPath(); ctx.moveTo(0, 150); ctx.lineTo(canvas.width, 150); ctx.stroke();
        // Vertical centerline
        ctx.beginPath(); ctx.moveTo(310, 0); ctx.lineTo(310, canvas.height); ctx.stroke();

        // Crosswalk lanes (Zebra)
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 4;
        ctx.setLineDash([]);
        for (let i = 105; i < 195; i += 12) {
            ctx.beginPath(); ctx.moveTo(225, i); ctx.lineTo(245, i); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(375, i); ctx.lineTo(395, i); ctx.stroke();
        }
    } else if (currentCamera === 2) { // Junction 4 (Southbound)
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(250, 0, 120, canvas.height); // Dominant vertical road
        ctx.fillRect(0, 120, canvas.width, 100); // Horizontal crossing road

        // Lane markings
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.setLineDash([10, 10]);
        // Vertical centerline
        ctx.beginPath(); ctx.moveTo(310, 0); ctx.lineTo(310, canvas.height); ctx.stroke();
        // Horizontal centerline
        ctx.beginPath(); ctx.moveTo(0, 170); ctx.lineTo(canvas.width, 170); ctx.stroke();

        // Crosswalk lanes (Zebra)
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 4;
        ctx.setLineDash([]);
        for (let i = 255; i < 365; i += 12) {
            ctx.beginPath(); ctx.moveTo(i, 95); ctx.lineTo(i, 115); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(i, 225); ctx.lineTo(i, 245); ctx.stroke();
        }
    } else if (currentCamera === 3) { // Highway 101 Freeway
        ctx.fillStyle = '#111827';
        ctx.fillRect(0, 80, canvas.width, 180); // Wide road
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(0, 80); ctx.lineTo(canvas.width, 80); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, 260); ctx.lineTo(canvas.width, 260); ctx.stroke();

        // 3 Lanes divide
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([15, 15]);
        ctx.beginPath(); ctx.moveTo(0, 140); ctx.lineTo(canvas.width, 140); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, 200); ctx.lineTo(canvas.width, 200); ctx.stroke();
    } else if (currentCamera === 4) { // School Zone
        ctx.fillStyle = '#334155';
        ctx.fillRect(0, 110, canvas.width, 140);
        // Zebra Crosswalk
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 5;
        for (let i = 120; i < 240; i += 15) {
            ctx.beginPath(); ctx.moveTo(280, i); ctx.lineTo(320, i); ctx.stroke();
        }
    }
    ctx.restore();
}

function drawTrafficLights() {
    ctx.save();
    // Light post background box
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(215, 40, 20, 50);

    // Dynamic light color rendering
    ctx.fillStyle = trafficLightState === 'RED' ? '#ef4444' : '#1e293b';
    ctx.beginPath(); ctx.arc(225, 52, 6, 0, Math.PI * 2); ctx.fill();

    ctx.fillStyle = trafficLightState === 'GREEN' ? '#10b981' : '#1e293b';
    ctx.beginPath(); ctx.arc(225, 76, 6, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
}

// --- Rule Planner Canvas Interactive Drawing ---
function initRulePlannerCanvas() {
    rulePlannerCanvas = document.getElementById('rulesConfigCanvas');
    if (!rulePlannerCanvas) return;
    rulePlannerCtx = rulePlannerCanvas.getContext('2d');

    // Resize rule canvas
    rulePlannerCanvas.width = rulePlannerCanvas.parentNode.clientWidth;
    rulePlannerCanvas.height = rulePlannerCanvas.parentNode.clientHeight;

    // Render static camera backdrop on rules canvas
    renderRulesBackdrop();

    // Attach mouse listeners
    rulePlannerCanvas.onmousedown = (e) => {
        const rect = rulePlannerCanvas.getBoundingClientRect();
        drawStart = { x: e.clientX - rect.left, y: e.clientY - rect.top };
        isDrawingRule = true;
    };

    rulePlannerCanvas.onmousemove = (e) => {
        if (!isDrawingRule) return;
        const rect = rulePlannerCanvas.getBoundingClientRect();
        drawEnd = { x: e.clientX - rect.left, y: e.clientY - rect.top };
        
        // Re-render
        renderRulesBackdrop();
        
        // Draw active tracking line
        rulePlannerCtx.strokeStyle = '#06b6d4';
        rulePlannerCtx.lineWidth = 3;
        rulePlannerCtx.setLineDash([5, 5]);
        rulePlannerCtx.beginPath();
        rulePlannerCtx.moveTo(drawStart.x, drawStart.y);
        rulePlannerCtx.lineTo(drawEnd.x, drawEnd.y);
        rulePlannerCtx.stroke();
    };

    rulePlannerCanvas.onmouseup = () => {
        isDrawingRule = false;
        renderRulesBackdrop();
        // Prompt drawn coordinates
        rulePlannerCtx.strokeStyle = '#06b6d4';
        rulePlannerCtx.lineWidth = 3;
        rulePlannerCtx.setLineDash([]);
        rulePlannerCtx.beginPath();
        rulePlannerCtx.moveTo(drawStart.x, drawStart.y);
        rulePlannerCtx.lineTo(drawEnd.x, drawEnd.y);
        rulePlannerCtx.stroke();
    };

    renderActiveRulesList();
}

function renderRulesBackdrop() {
    rulePlannerCtx.fillStyle = '#0f172a';
    rulePlannerCtx.fillRect(0, 0, rulePlannerCanvas.width, rulePlannerCanvas.height);
    // Draw crossways
    rulePlannerCtx.fillStyle = '#1e293b';
    rulePlannerCtx.fillRect(0, 120, rulePlannerCanvas.width, 120);

    // Draw established lines
    activeRules.forEach(rule => {
        rulePlannerCtx.strokeStyle = rule.type === 'speed' ? '#ef4444' : '#f59e0b';
        rulePlannerCtx.lineWidth = 3;
        rulePlannerCtx.beginPath();
        rulePlannerCtx.moveTo(rule.p1.x, rule.p1.y);
        rulePlannerCtx.lineTo(rule.p2.x, rule.p2.y);
        rulePlannerCtx.stroke();
    });
}

async function addNewVirtualLoop() {
    const rType = document.getElementById('rule-type').value;
    const rLimit = parseInt(document.getElementById('rule-limit').value);
    
    const newRule = {
        id: 'R' + Math.floor(100 + Math.random() * 900),
        type: rType,
        limit: rLimit,
        camera: parseInt(document.getElementById('rule-camera').value),
        p1: { x: drawStart.x || 80, y: drawStart.y || 160 },
        p2: { x: drawEnd.x || 380, y: drawEnd.y || 160 }
    };

    try {
        const res = await fetch('/api/rules', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(newRule)
        });
        if (res.ok) {
            alert(`Success: Virtual ${rType.toUpperCase()} gate rule successfully deployed on active Cam feed.`);
            await loadSystemState();
        }
    } catch (err) {
        console.error("Error creating rule:", err);
        activeRules.push(newRule);
        renderRulesBackdrop();
        renderActiveRulesList();
    }
}

async function deleteRule(id) {
    try {
        const res = await fetch(`/api/rules/${id}`, { method: 'DELETE' });
        if (res.ok) {
            await loadSystemState();
        }
    } catch (err) {
        console.error("Error deleting rule:", err);
        activeRules = activeRules.filter(r => r.id !== id);
        renderRulesBackdrop();
        renderActiveRulesList();
    }
}

function renderActiveRulesList() {
    const container = document.getElementById('active-rules-container');
    if (!container) return;

    container.innerHTML = '';
    activeRules.forEach(rule => {
        const item = document.createElement('div');
        item.className = 'rule-item';
        item.innerHTML = `
            <div class="rule-info-col">
                <h5>${rule.type === 'speed' ? 'Speed Trap Gate' : 'Red-Light stop line'}</h5>
                <p>Coordinates: (${Math.round(rule.p1.x)}, ${Math.round(rule.p1.y)}) to (${Math.round(rule.p2.x)}, ${Math.round(rule.p2.y)}) • Limit: ${rule.limit}</p>
            </div>
            <button class="btn-icon-delete" onclick="deleteRule('${rule.id}')">
                <svg viewBox="0 0 24 24">
                    <polyline points="3 6 5 6 21 6"></polyline>
                    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                </svg>
            </button>
        `;
        container.appendChild(item);
    });
}

// --- Chart.js Intelligence Analytics ---
function initAnalyticsCharts() {
    const ctxVeh = document.getElementById('vehicleDistributionChart');
    const ctxVol = document.getElementById('trafficVolumeChart');
    const ctxTrend = document.getElementById('violationTrendChart');

    if (ctxVeh && !chartVehicleDist) {
        chartVehicleDist = new Chart(ctxVeh, {
            type: 'doughnut',
            data: {
                labels: ['Sedan Cars', 'SUVs', 'Trucks', 'Motorcycles'],
                datasets: [{
                    data: [42, 28, 12, 18],
                    backgroundColor: ['#06b6d4', '#8b5cf6', '#f59e0b', '#ec4899'],
                    borderWidth: 0
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { labels: { color: '#9ca3af' } } }
            }
        });
    }

    if (ctxVol && !chartTrafficVol) {
        chartTrafficVol = new Chart(ctxVol, {
            type: 'line',
            data: {
                labels: ['08:00', '10:00', '12:00', '14:00', '16:00', '18:00'],
                datasets: [
                    {
                        label: 'Highway 101 Density',
                        data: [820, 940, 710, 680, 890, 1120],
                        borderColor: '#06b6d4',
                        backgroundColor: 'rgba(6, 182, 212, 0.1)',
                        fill: true
                    },
                    {
                        label: 'Junction 4 Volume',
                        data: [410, 530, 320, 290, 480, 610],
                        borderColor: '#8b5cf6',
                        backgroundColor: 'rgba(139, 92, 246, 0.1)',
                        fill: true
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { labels: { color: '#9ca3af' } } },
                scales: {
                    x: { ticks: { color: '#6b7280' }, grid: { color: 'rgba(255,255,255,0.05)' } },
                    y: { ticks: { color: '#6b7280' }, grid: { color: 'rgba(255,255,255,0.05)' } }
                }
            }
        });
    }

    if (ctxTrend && !chartViolationTrend) {
        chartViolationTrend = new Chart(ctxTrend, {
            type: 'bar',
            data: {
                labels: ['Speeding', 'Red Light', 'No Helmet'],
                datasets: [{
                    label: 'Violations Caught',
                    data: [28, 14, 6],
                    backgroundColor: ['#ef4444', '#f59e0b', '#8b5cf6'],
                    borderWidth: 0
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { display: false } },
                scales: {
                    x: { ticks: { color: '#6b7280' }, grid: { color: 'rgba(255,255,255,0.05)' } },
                    y: { ticks: { color: '#6b7280' }, grid: { color: 'rgba(255,255,255,0.05)' } }
                }
            }
        });
    }
}

function initAccidentTrendChart() {
    const ctxAcc = document.getElementById('accidentTrendChart');
    if (ctxAcc && !chartAccidentTrend) {
        chartAccidentTrend = new Chart(ctxAcc, {
            type: 'line',
            data: {
                labels: ['Jan', 'Feb', 'Mar', 'Apr', 'May'],
                datasets: [{
                    label: 'Collisions Monthly',
                    data: [12, 9, 14, 6, 1],
                    borderColor: '#ef4444',
                    backgroundColor: 'rgba(239, 68, 68, 0.1)',
                    fill: true
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { labels: { color: '#9ca3af' } } },
                scales: {
                    x: { ticks: { color: '#6b7280' }, grid: { color: 'rgba(255,255,255,0.05)' } },
                    y: { ticks: { color: '#6b7280' }, grid: { color: 'rgba(255,255,255,0.05)' } }
                }
            }
        });
    }
}

// --- Accident Visual Proof Handlers ---
let currentOpenAccidentId = null;

function openAccidentImageModal(id, junction, timestamp, severity, vehicles, status, imageUrl) {
    currentOpenAccidentId = id;
    
    document.getElementById('accident-modal-id').textContent = id;
    document.getElementById('accident-modal-junction').textContent = junction;
    document.getElementById('accident-modal-timestamp').textContent = timestamp;
    document.getElementById('accident-modal-vehicles').textContent = vehicles;
    document.getElementById('accident-modal-severity').textContent = `${severity}% Severity`;
    
    const imgEl = document.getElementById('accident-proof-image');
    if (imgEl) {
        imgEl.src = imageUrl.startsWith('/') ? imageUrl.substring(1) : imageUrl;
    }
    
    const telemetryEl = document.getElementById('accident-proof-telemetry');
    if (telemetryEl) {
        telemetryEl.textContent = `CRITICAL COLLISION RECORDED • SEVERITY: ${severity}% • AI PROOF`;
    }

    // Ensure we start on snapshot tab
    switchEvidenceTab('accident', 'snapshot');
    
    const statusBadge = document.getElementById('accident-modal-status-badge');
    const dispatchBtn = document.getElementById('btn-modal-dispatch');
    
    if (status.includes('DISPATCHED')) {
        statusBadge.textContent = 'SERVICES ACTIVE';
        statusBadge.style.background = 'rgba(16, 185, 129, 0.1)';
        statusBadge.style.color = 'var(--color-success)';
        statusBadge.style.borderColor = 'rgba(16, 185, 129, 0.2)';
        if (dispatchBtn) dispatchBtn.style.display = 'none';
    } else {
        statusBadge.textContent = 'PENDING DISPATCH';
        statusBadge.style.background = 'rgba(239, 68, 68, 0.1)';
        statusBadge.style.color = 'var(--color-danger)';
        statusBadge.style.borderColor = 'rgba(239, 68, 68, 0.2)';
        if (dispatchBtn) dispatchBtn.style.display = 'flex';
    }
    
    document.getElementById('accident-image-modal').classList.add('active-modal');
}

function closeAccidentImageModal() {
    document.getElementById('accident-image-modal').classList.remove('active-modal');
    if (activeIncidentPlayer) {
        activeIncidentPlayer.stop();
        activeIncidentPlayer = null;
    }
}

async function dispatchFromModal() {
    closeAccidentImageModal();
    await dispatchEmergencyServices();
}

function viewLatestAccidentProof() {
    if (activeAccidents && activeAccidents.length > 0) {
        const latest = activeAccidents[0]; // Newest first
        openAccidentImageModal(latest.id, latest.junction, latest.timestamp, latest.severity, latest.vehicles, latest.status, latest.imageUrl || "accident_jn4.png");
    } else {
        openAccidentImageModal('ACC-01', 'Junction 4 (Main St & Broad St)', '12:15:30 PM', 87, 'Sedan VS SUV', 'DISPATCHED', 'accident_jn4.png');
    }
}

// --- App Bootstrap ---
window.onload = async () => {
    startClock();
    await loadSystemState();
    initSimulation();
};

// --- CCTV Incident Video Playback System ---

function switchEvidenceTab(modalType, tabType) {
    const tabPrefix = modalType === 'challan' ? 'challan' : 'accident';
    const snapshotTab = document.getElementById(`${tabPrefix}-tab-snapshot`);
    const videoTab = document.getElementById(`${tabPrefix}-tab-video`);
    const snapshotContainer = document.getElementById(`${tabPrefix}-snapshot-container`);
    const videoContainer = document.getElementById(`${tabPrefix}-video-container`);

    if (tabType === 'snapshot') {
        if (snapshotTab) snapshotTab.classList.add('active');
        if (videoTab) videoTab.classList.remove('active');
        if (snapshotContainer) snapshotContainer.style.display = 'block';
        if (videoContainer) videoContainer.style.display = 'none';
        
        if (activeIncidentPlayer) {
            activeIncidentPlayer.stop();
            activeIncidentPlayer = null;
        }
    } else {
        if (videoTab) videoTab.classList.add('active');
        if (snapshotTab) snapshotTab.classList.remove('active');
        if (snapshotContainer) snapshotContainer.style.display = 'none';
        if (videoContainer) videoContainer.style.display = 'block';
        
        if (activeIncidentPlayer) {
            activeIncidentPlayer.stop();
        }
        
        let type = 'speeding';
        let data = {};
        if (modalType === 'challan') {
            const rawType = selectedViolation.offense.toLowerCase();
            if (rawType.includes('speed')) {
                type = 'speeding';
            } else if (rawType.includes('red')) {
                type = 'redlight';
            } else {
                type = 'nohelmet';
            }
            data = {
                value: selectedViolation.value,
                plate: selectedViolation.plate
            };
            activeIncidentPlayer = new IncidentPlayer('challan-video-canvas', 'challan-video-timeline', 'challan-video-play-btn', type, data);
        } else {
            type = 'accident';
            const acc = activeAccidents.find(a => a.id === currentOpenAccidentId) || { severity: 87, vehicles: 'Sedan VS SUV' };
            data = {
                severity: acc.severity,
                vehicles: acc.vehicles
            };
            activeIncidentPlayer = new IncidentPlayer('accident-video-canvas', 'accident-video-timeline', 'accident-video-play-btn', type, data);
        }
    }
}

function togglePlayPause(modalType) {
    if (activeIncidentPlayer) {
        activeIncidentPlayer.togglePlay();
    }
}

function toggleSpeed(modalType) {
    if (activeIncidentPlayer) {
        activeIncidentPlayer.toggleSpeed();
    }
}

function toggleAIOverlay(modalType) {
    if (activeIncidentPlayer) {
        activeIncidentPlayer.toggleAI();
    }
}

function scrubVideo(modalType, value) {
    if (activeIncidentPlayer) {
        activeIncidentPlayer.scrub(parseInt(value));
    }
}

class IncidentPlayer {
    constructor(canvasId, timelineId, playBtnId, type, data) {
        this.canvas = typeof canvasId === 'string' ? document.getElementById(canvasId) : canvasId;
        this.timeline = typeof timelineId === 'string' ? document.getElementById(timelineId) : timelineId;
        this.playBtn = typeof playBtnId === 'string' ? document.getElementById(playBtnId) : playBtnId;
        this.type = type;
        this.data = data;
        
        if (!this.canvas) return;
        this.ctx = this.canvas.getContext('2d');
        
        // Explicit logical canvas size matching client layout
        this.canvas.width = this.canvas.clientWidth || this.canvas.offsetWidth || 400;
        this.canvas.height = this.canvas.clientHeight || this.canvas.offsetHeight || 180;
        
        this.currentFrame = 0;
        this.totalFrames = 180;
        this.isPlaying = true;
        this.speed = 1.0;
        this.showAI = true;
        this.isRecording = false;
        this.recorder = null;
        this.chunks = [];
        
        if (this.timeline) {
            this.timeline.value = 0;
            this.timeline.max = this.totalFrames;
        }
        this.updatePlayBtnUI();
        this.updateSpeedBtnUI();
        this.updateOverlayBtnUI();
        
        this.animationId = null;
        this.start();
    }

    start() {
        this.isPlaying = true;
        this.updatePlayBtnUI();
        
        const loop = () => {
            this.render();
            if (this.isPlaying) {
                if (this.isRecording) {
                    const prefix = this.canvas.id.split('-')[0];
                    const txt = document.getElementById(`${prefix}-record-text`);
                    if (txt) {
                        txt.textContent = `EXPORTING CLIP... ${Math.round((this.currentFrame / this.totalFrames) * 100)}%`;
                    }
                    this.currentFrame += 1;
                    if (this.currentFrame >= this.totalFrames) {
                        this.currentFrame = this.totalFrames - 1;
                        this.isRecording = false;
                        this.isPlaying = false;
                        if (this.recorder && this.recorder.state === 'recording') {
                            this.recorder.stop();
                        }
                    }
                } else {
                    this.currentFrame += this.speed;
                    if (this.currentFrame >= this.totalFrames) {
                        this.currentFrame = 0;
                    }
                }
                if (this.timeline) {
                    this.timeline.value = Math.floor(this.currentFrame);
                }
            }
            this.animationId = requestAnimationFrame(loop);
        };
        this.animationId = requestAnimationFrame(loop);
    }

    stop() {
        this.isPlaying = false;
        if (this.animationId) {
            cancelAnimationFrame(this.animationId);
            this.animationId = null;
        }
    }

    togglePlay() {
        if (this.isPlaying) {
            this.isPlaying = false;
            this.updatePlayBtnUI();
        } else {
            if (this.currentFrame >= this.totalFrames - 1) {
                this.currentFrame = 0;
            }
            this.isPlaying = true;
            this.updatePlayBtnUI();
        }
    }

    toggleSpeed() {
        this.speed = this.speed === 1.0 ? 0.5 : 1.0;
        this.updateSpeedBtnUI();
    }

    toggleAI() {
        this.showAI = !this.showAI;
        this.updateOverlayBtnUI();
        if (!this.isPlaying) {
            this.render();
        }
    }

    scrub(value) {
        this.currentFrame = value;
        this.isPlaying = false;
        this.updatePlayBtnUI();
        this.render();
    }

    updatePlayBtnUI() {
        if (!this.playBtn) return;
        const pauseIcon = this.playBtn.querySelector('.icon-pause');
        const playIcon = this.playBtn.querySelector('.icon-play');
        if (this.isPlaying) {
            if (pauseIcon) pauseIcon.style.display = 'block';
            if (playIcon) playIcon.style.display = 'none';
        } else {
            if (pauseIcon) pauseIcon.style.display = 'none';
            if (playIcon) playIcon.style.display = 'block';
        }
    }

    updateSpeedBtnUI() {
        const modalType = this.canvas.id.split('-')[0];
        const speedBtn = document.getElementById(`${modalType}-video-speed-btn`);
        if (speedBtn) {
            speedBtn.textContent = this.speed === 1.0 ? '1.0x' : '0.5x Analysis';
            if (this.speed === 0.5) {
                speedBtn.style.color = 'var(--color-warning)';
                speedBtn.style.borderColor = 'rgba(245, 158, 11, 0.4)';
            } else {
                speedBtn.style.color = '';
                speedBtn.style.borderColor = '';
            }
        }
    }

    updateOverlayBtnUI() {
        const modalType = this.canvas.id.split('-')[0];
        const overlayBtn = document.getElementById(`${modalType}-video-overlay-btn`);
        if (overlayBtn) {
            if (this.showAI) {
                overlayBtn.classList.add('active');
            } else {
                overlayBtn.classList.remove('active');
            }
        }
    }

    record() {
        if (this.isRecording) return;
        
        const prefix = this.canvas.id.split('-')[0];
        const overlay = document.getElementById(`${prefix}-record-overlay`);
        const txt = document.getElementById(`${prefix}-record-text`);
        
        this.isPlaying = false;
        this.currentFrame = 0;
        
        const stream = this.canvas.captureStream(30);
        let options = { mimeType: 'video/webm;codecs=vp9' };
        if (!MediaRecorder.isTypeSupported(options.mimeType)) {
            options = { mimeType: 'video/webm' };
        }
        
        this.recorder = new MediaRecorder(stream, options);
        this.chunks = [];
        
        this.recorder.ondataavailable = e => {
            if (e.data && e.data.size > 0) this.chunks.push(e.data);
        };
        
        this.recorder.onstop = async () => {
            if (overlay) overlay.style.display = 'none';
            
            const blob = new Blob(this.chunks, { type: 'video/webm' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            
            const id = this.data.id || this.data.refId || 'CCTV';
            const downloadName = `TraffiVision_${this.type.toUpperCase()}_${id}.webm`;
            a.download = downloadName;
            a.click();
            
            // Clean up
            URL.revokeObjectURL(url);
            
            // Log download to backend database
            try {
                const logData = {
                    incidentId: id,
                    type: this.type,
                    plate: this.data.plate || '',
                    camera: this.data.camera || (prefix === 'challan' ? 'CAM04_N' : (prefix === 'accident' ? 'CAM04' : 'ARCHIVE')),
                    filename: downloadName,
                    severity: this.data.severity || null
                };
                await fetch('/api/clips', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(logData)
                });
                
                // Refresh clips view if open
                if (currentView === 'clips') {
                    await loadClipsView();
                }
            } catch (err) {
                console.error("Error logging clip to server:", err);
            }
            
            this.isPlaying = true;
            this.updatePlayBtnUI();
        };
        
        if (overlay) overlay.style.display = 'flex';
        if (txt) txt.textContent = `EXPORTING CLIP... 0%`;
        
        this.isRecording = true;
        this.isPlaying = true;
        
        this.recorder.start();
    }

    render() {
        const w = this.canvas.width;
        const h = this.canvas.height;
        const ctx = this.ctx;
        const frame = Math.floor(this.currentFrame);
        
        ctx.clearRect(0, 0, w, h);
        
        if (this.type === 'speeding') {
            this.renderSpeeding(ctx, w, h, frame);
        } else if (this.type === 'redlight') {
            this.renderRedlight(ctx, w, h, frame);
        } else if (this.type === 'nohelmet') {
            this.renderNoHelmet(ctx, w, h, frame);
        } else if (this.type === 'accident') {
            this.renderAccident(ctx, w, h, frame);
        }
        
        ctx.fillStyle = 'rgba(255, 255, 255, 0.015)';
        for (let i = 0; i < h; i += 4) {
            ctx.fillRect(0, i, w, 1);
        }
        
        ctx.fillStyle = '#ef4444';
        ctx.font = 'bold 9px monospace';
        ctx.fillText('● PLAYBACK CCTV', 15, 20);
        
        const now = new Date();
        const timeStr = now.toLocaleDateString() + ' ' + now.toLocaleTimeString();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
        ctx.font = '9px monospace';
        ctx.fillText(timeStr, w - 150, 20);
    }

    renderSpeeding(ctx, w, h, frame) {
        ctx.fillStyle = '#111827';
        ctx.fillRect(0, h * 0.2, w, h * 0.6);
        
        ctx.strokeStyle = '#9ca3af';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(0, h * 0.2); ctx.lineTo(w, h * 0.2); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, h * 0.8); ctx.lineTo(w, h * 0.8); ctx.stroke();
        
        ctx.strokeStyle = '#facc15';
        ctx.setLineDash([8, 8]);
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(0, h * 0.5); ctx.lineTo(w, h * 0.5); ctx.stroke();
        ctx.setLineDash([]);
        
        ctx.strokeStyle = 'rgba(6, 182, 212, 0.5)';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(w * 0.5, h * 0.2); ctx.lineTo(w * 0.5, h * 0.8); ctx.stroke();
        ctx.font = '7px monospace';
        ctx.fillStyle = 'var(--color-primary)';
        ctx.fillText('GATE_A', w * 0.5 - 15, h * 0.2 - 5);
        
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(30, h * 0.2 - 10, 8, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(30, h * 0.2 - 10, 8, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = '#000000';
        ctx.font = 'bold 8px sans-serif';
        ctx.fillText('60', 25, h * 0.2 - 7);
        
        const carWidth = 32;
        const carHeight = 16;
        const startX = -carWidth;
        const endX = w + carWidth;
        const progress = Math.min(frame / 120, 1.0);
        const cx = startX + (endX - startX) * progress;
        const cy = h * 0.35;
        
        const crossedGate = cx > w * 0.5;
        
        if (progress >= 0.5 && progress <= 0.54) {
            ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
            ctx.fillRect(0, 0, w, h);
        }
        
        ctx.fillStyle = '#1e3a8a';
        ctx.fillRect(cx - carWidth / 2, cy - carHeight / 2, carWidth, carHeight);
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(cx + carWidth / 4, cy - carHeight / 3, 4, carHeight * 0.66);
        
        if (this.showAI) {
            ctx.save();
            ctx.strokeStyle = crossedGate ? 'var(--color-danger)' : 'var(--color-success)';
            ctx.lineWidth = crossedGate ? 2 : 1;
            ctx.strokeRect(cx - carWidth / 2 - 3, cy - carHeight / 2 - 3, carWidth + 6, carHeight + 6);
            
            ctx.fillStyle = crossedGate ? 'var(--color-danger)' : 'var(--color-success)';
            ctx.font = 'bold 8px monospace';
            const speedText = crossedGate ? `SPEEDING [${this.data.value}]` : 'CAR [54 km/h]';
            ctx.fillText(speedText, cx - carWidth / 2 - 3, cy - carHeight / 2 - 7);
            
            if (crossedGate) {
                ctx.fillStyle = '#ffffff';
                ctx.fillText(`OCR PLATE: [${this.data.plate}]`, cx - carWidth / 2 - 3, cy + carHeight / 2 + 10);
            }
            ctx.restore();
        }
    }

    renderRedlight(ctx, w, h, frame) {
        ctx.fillStyle = '#1f2937';
        ctx.fillRect(0, h * 0.25, w, h * 0.5);
        ctx.fillRect(w * 0.5 - 35, 0, 70, h);
        
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 4]);
        ctx.beginPath(); ctx.moveTo(0, h * 0.5); ctx.lineTo(w, h * 0.5); ctx.stroke();
        ctx.setLineDash([]);
        
        ctx.strokeStyle = 'var(--color-danger)';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(w * 0.5 - 45, h * 0.25); ctx.lineTo(w * 0.5 - 45, h * 0.75); ctx.stroke();
        
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(w * 0.5 + 40, h * 0.1, 10, 25);
        ctx.fillStyle = '#ef4444';
        ctx.beginPath(); ctx.arc(w * 0.5 + 45, h * 0.16, 4, 0, Math.PI * 2); ctx.fill();
        
        const carWidth = 32;
        const carHeight = 16;
        const startX = -carWidth;
        const endX = w + carWidth;
        const progress = Math.min(frame / 120, 1.0);
        const cx = startX + (endX - startX) * progress;
        const cy = h * 0.62;
        
        const crossedLine = cx > w * 0.5 - 45;
        
        if (progress >= 0.42 && progress <= 0.46) {
            ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
            ctx.fillRect(0, 0, w, h);
        }
        
        ctx.fillStyle = '#b91c1c';
        ctx.fillRect(cx - carWidth / 2, cy - carHeight / 2, carWidth, carHeight);
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(cx + carWidth / 4, cy - carHeight / 3, 4, carHeight * 0.66);
        
        if (this.showAI) {
            ctx.save();
            ctx.strokeStyle = crossedLine ? 'var(--color-danger)' : 'var(--color-success)';
            ctx.lineWidth = crossedLine ? 2 : 1;
            ctx.strokeRect(cx - carWidth / 2 - 3, cy - carHeight / 2 - 3, carWidth + 6, carHeight + 6);
            
            ctx.fillStyle = crossedLine ? 'var(--color-danger)' : 'var(--color-success)';
            ctx.font = 'bold 8px monospace';
            const labelText = crossedLine ? 'RED LIGHT VIOLATION' : 'CAR [42 km/h]';
            ctx.fillText(labelText, cx - carWidth / 2 - 3, cy - carHeight / 2 - 7);
            
            if (crossedLine) {
                ctx.fillStyle = '#ffffff';
                ctx.fillText(`OCR PLATE: [${this.data.plate}]`, cx - carWidth / 2 - 3, cy + carHeight / 2 + 10);
            }
            ctx.restore();
        }
    }

    renderNoHelmet(ctx, w, h, frame) {
        ctx.fillStyle = '#374151';
        ctx.fillRect(0, h * 0.3, w, h * 0.5);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(0, h * 0.3); ctx.lineTo(w, h * 0.3); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, h * 0.8); ctx.lineTo(w, h * 0.8); ctx.stroke();
        
        const bikeWidth = 24;
        const bikeHeight = 12;
        const startX = -bikeWidth;
        const endX = w + bikeWidth;
        const progress = Math.min(frame / 120, 1.0);
        const cx = startX + (endX - startX) * progress;
        const cy = h * 0.55;
        
        ctx.fillStyle = '#10b981';
        ctx.fillRect(cx - bikeWidth / 2, cy - bikeHeight / 2, bikeWidth, bikeHeight);
        ctx.fillStyle = '#000000';
        ctx.beginPath(); ctx.arc(cx - bikeWidth / 3, cy + bikeHeight / 2, 4, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(cx + bikeWidth / 3, cy + bikeHeight / 2, 4, 0, Math.PI * 2); ctx.fill();
        
        const headX = cx;
        const headY = cy - bikeHeight;
        ctx.fillStyle = '#f59e0b';
        ctx.beginPath(); ctx.arc(headX, headY, 3, 0, Math.PI * 2); ctx.fill();
        
        if (this.showAI) {
            ctx.save();
            ctx.strokeStyle = 'var(--color-primary)';
            ctx.lineWidth = 1;
            ctx.strokeRect(cx - bikeWidth / 2 - 3, headY - 4, bikeWidth + 6, cy + bikeHeight - headY + 6);
            ctx.fillStyle = 'var(--color-primary)';
            ctx.font = 'bold 8px monospace';
            ctx.fillText('MOTORCYCLE', cx - bikeWidth / 2 - 3, headY - 8);
            
            const activeDetection = cx > w * 0.3 && cx < w * 0.7;
            ctx.strokeStyle = activeDetection ? 'var(--color-danger)' : 'var(--color-warning)';
            ctx.lineWidth = 1.5;
            ctx.strokeRect(headX - 5, headY - 5, 10, 10);
            
            if (activeDetection) {
                ctx.fillStyle = 'var(--color-danger)';
                ctx.font = 'bold 7px monospace';
                ctx.fillText('NO HELMET', headX + 8, headY + 2);
                
                ctx.fillStyle = '#ffffff';
                ctx.font = '8px monospace';
                ctx.fillText(`PLATE: ${this.data.plate}`, cx - bikeWidth / 2 - 3, cy + bikeHeight / 2 + 12);
            }
            ctx.restore();
        }
    }

    renderAccident(ctx, w, h, frame) {
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(0, h * 0.25, w, h * 0.5);
        ctx.fillRect(w * 0.5 - 45, 0, 90, h);
        
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 4;
        for (let i = h * 0.28; i < h * 0.72; i += 12) {
            ctx.beginPath(); ctx.moveTo(w * 0.5 - 65, i); ctx.lineTo(w * 0.5 - 50, i); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(w * 0.5 + 50, i); ctx.lineTo(w * 0.5 + 65, i); ctx.stroke();
        }
        
        const collisionFrame = 65;
        const carWidth = 36;
        const carHeight = 18;
        
        let cx1, cy1, cx2, cy2;
        let rot1 = 0, rot2 = 0;
        
        if (frame < collisionFrame) {
            const p1 = frame / collisionFrame;
            cx1 = -carWidth / 2 + (w * 0.5 - 15 + carWidth / 2) * p1;
            cy1 = h * 0.65;
            
            cx2 = w + carWidth / 2 - (w - (w * 0.5 + 15) + carWidth / 2) * p1;
            cy2 = h * 0.38;
        } else {
            cx1 = w * 0.5 - 15;
            cy1 = h * 0.65;
            rot1 = 0.12;
            
            cx2 = w * 0.5 + 15;
            cy2 = h * 0.38;
            
            const timeAfter = frame - collisionFrame;
            cx1 += Math.min(15, timeAfter * 0.4);
            cx2 -= Math.min(15, timeAfter * 0.4);
            rot1 += Math.min(0.1, timeAfter * 0.005);
            rot2 -= Math.min(0.2, timeAfter * 0.008);
        }
        
        if (frame < collisionFrame) {
            ctx.save();
            ctx.translate(cx1, cy1);
            ctx.rotate(rot1);
            ctx.fillStyle = '#3b82f6';
            ctx.fillRect(-carWidth/2, -carHeight/2, carWidth, carHeight);
            ctx.fillStyle = 'rgba(255,255,255,0.4)';
            ctx.fillRect(carWidth/4, -carHeight/3, 4, carHeight*0.66);
            ctx.restore();
            
            ctx.save();
            ctx.translate(cx2, cy2);
            ctx.rotate(rot2);
            ctx.fillStyle = '#f59e0b';
            ctx.fillRect(-carWidth/2, -carHeight/2, carWidth, carHeight);
            ctx.fillStyle = 'rgba(255,255,255,0.4)';
            ctx.fillRect(-carWidth/3, -carHeight/3, 4, carHeight*0.66);
            ctx.restore();
        } else {
            const imgPath = this.data.imageUrl || this.data.image_url || "accident_jn4.png";
            if (!this.accidentImg) {
                this.accidentImg = new Image();
                this.accidentImg.src = imgPath;
            }
            if (this.accidentImg.complete) {
                ctx.save();
                ctx.globalAlpha = Math.min(1.0, (frame - collisionFrame) / 12);
                ctx.drawImage(this.accidentImg, 0, 0, w, h);
                ctx.restore();
            }
        }
        
        if (frame >= collisionFrame && frame < collisionFrame + 4) {
            ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
            ctx.fillRect(0, 0, w, h);
            
            ctx.fillStyle = '#ef4444';
            ctx.beginPath();
            ctx.arc(w * 0.5, h * 0.5, 45, 0, Math.PI * 2);
            ctx.fill();
        }
        
        const timeSinceCollision = frame - collisionFrame;
        if (timeSinceCollision > 0) {
            const collisionCenter = w * 0.5;
            const yCenter = h * 0.5;
            
            for (let i = 0; i < 10; i++) {
                const pAge = (timeSinceCollision + i * 18) % 90;
                const pLife = 1.0 - (pAge / 90);
                if (pAge > 0 && frame - collisionFrame > i * 4) {
                    const px = collisionCenter + Math.sin(i * 1.8 + pAge * 0.04) * 20;
                    const py = yCenter - pAge * 0.9;
                    const pSize = 5 + pAge * 0.16;
                    ctx.fillStyle = `rgba(110, 110, 120, ${pLife * 0.35})`;
                    ctx.beginPath();
                    ctx.arc(px, py, pSize, 0, Math.PI * 2);
                    ctx.fill();
                }
            }
            
            for (let i = 0; i < 6; i++) {
                const pAge = (timeSinceCollision + i * 30) % 45;
                const pLife = 1.0 - (pAge / 45);
                if (pAge > 0 && frame - collisionFrame > i * 5) {
                    const px = collisionCenter + (Math.cos(i * 2.1) * pAge * 0.8);
                    const py = yCenter - pAge * 0.5 + (Math.sin(i * 2.1) * pAge * 0.3);
                    const pSize = Math.max(1, 4.5 - pAge * 0.1);
                    ctx.fillStyle = i % 2 === 0 ? `rgba(239, 68, 68, ${pLife})` : `rgba(245, 158, 11, ${pLife})`;
                    ctx.beginPath();
                    ctx.arc(px, py, pSize, 0, Math.PI * 2);
                    ctx.fill();
                }
            }
        }
        
        if (this.showAI && frame >= collisionFrame) {
            ctx.save();
            ctx.strokeStyle = 'var(--color-danger)';
            ctx.lineWidth = 2;
            ctx.setLineDash([3, 3]);
            ctx.strokeRect(w * 0.5 - 45, h * 0.25 + 5, 90, h * 0.5 - 10);
            
            ctx.fillStyle = 'var(--color-danger)';
            ctx.font = 'bold 10px monospace';
            ctx.fillText(`COLLISION DETECTED [Severity: ${this.data.severity}%]`, w * 0.5 - 90, h * 0.2 - 2);
            ctx.restore();
        }
    }
}

// --- CCTV Clips Library Page Controller & Functions ---
function downloadCCTVClip(modalType) {
    if (activeIncidentPlayer) {
        activeIncidentPlayer.record();
    }
}

async function loadClipsView() {
    // Hide details panel, show placeholder
    const detailsPanel = document.getElementById('clips-details-panel');
    const placeholder = document.getElementById('clips-placeholder-text');
    if (detailsPanel) detailsPanel.style.display = 'none';
    if (placeholder) placeholder.style.display = 'block';
    
    // Disable timeline and player buttons
    const playBtn = document.getElementById('clips-video-play-btn');
    const timeline = document.getElementById('clips-video-timeline');
    const speedBtn = document.getElementById('clips-video-speed-btn');
    const overlayBtn = document.getElementById('clips-video-overlay-btn');
    
    [playBtn, timeline, speedBtn, overlayBtn].forEach(el => {
        if (el) {
            el.setAttribute('disabled', 'true');
            el.style.opacity = '0.5';
        }
    });

    const titleEl = document.getElementById('clips-player-title');
    if (titleEl) titleEl.textContent = 'CCTV Archive Player';
    
    const statusEl = document.getElementById('clips-player-status');
    if (statusEl) {
        statusEl.textContent = 'NO CLIP LOADED';
        statusEl.style.background = 'rgba(245,158,11,0.1)';
        statusEl.style.color = 'var(--color-warning)';
        statusEl.style.borderColor = 'rgba(245,158,11,0.2)';
    }

    try {
        const res = await fetch('/api/state');
        if (!res.ok) throw new Error();
        const db = await res.json();
        
        renderClipsArchiveList(db);
        await loadClipsDownloadHistory();
    } catch (err) {
        console.error("Failed to load clips view:", err);
        console.log("Loading fallback clips list...");
        renderClipsArchiveList(fallbackDB);
        
        const tableBody = document.getElementById('clips-history-table-body');
        if (tableBody) {
            tableBody.innerHTML = `
                <tr>
                    <td colspan="5" style="text-align: center; color: var(--text-dark); padding: 24px; font-size: 12px;">No downloaded clips recorded in offline mode.</td>
                </tr>
            `;
        }
    }
}

function renderClipsArchiveList(db) {
    const container = document.getElementById('clips-archive-list');
    if (!container) return;
    container.innerHTML = '';
    
    const allIncidents = [];
    
    // Add violations from DB
    if (db && db.violations) {
        db.violations.forEach(v => {
            allIncidents.push({
                id: v.id,
                timestamp: v.timestamp,
                type: v.type,
                plate: v.plate,
                offense: v.type === 'speeding' ? 'Speed Limit Infraction' : (v.type === 'redlight' ? 'Red Light Violation' : 'Helmet Infraction'),
                value: v.value,
                fine: v.fine,
                source: 'violation',
                camera: v.type === 'speeding' ? 'CAM101' : 'CAM04_N'
            });
        });
    }
    
    // Add accidents from DB
    if (db && db.accidents) {
        db.accidents.forEach(a => {
            allIncidents.push({
                id: a.id,
                timestamp: a.timestamp,
                type: 'accident',
                plate: '',
                offense: 'Vehicle Collision',
                value: `${a.severity}% Severity`,
                severity: a.severity,
                vehicles: a.vehicles,
                source: 'accident',
                camera: 'CAM04'
            });
        });
    }

    // Default static historical CCTV Archive clips so the list is never empty
    const staticArchiveClips = [
        {
            id: "CLIP-7023",
            timestamp: "09:14:22 AM",
            type: "speeding",
            plate: "TS 09 EU 1289",
            offense: "Historic Speed Limit Infraction",
            value: "114 km/h",
            fine: 1000,
            source: "violation",
            camera: "CAM101"
        },
        {
            id: "CLIP-4890",
            timestamp: "10:35:10 AM",
            type: "redlight",
            plate: "TS 10 FA 3045",
            offense: "Historic Red Light Violation",
            value: "Red Light Runner",
            fine: 1000,
            source: "violation",
            camera: "CAM04_N"
        },
        {
            id: "CLIP-1234",
            timestamp: "11:20:45 AM",
            type: "nohelmet",
            plate: "TS 11 GA 8092",
            offense: "Historic Helmet Infraction",
            value: "No Helmet",
            fine: 500,
            source: "violation",
            camera: "CAM04_N"
        },
        {
            id: "CLIP-9012",
            timestamp: "04:12:30 PM",
            type: "accident",
            plate: "",
            offense: "Historic Vehicle Collision",
            value: "92% Severity",
            severity: 92,
            vehicles: "Sedan VS Truck",
            source: "accident",
            camera: "CAM04"
        }
    ];

    staticArchiveClips.forEach(sac => {
        if (!allIncidents.some(inc => inc.id === sac.id)) {
            allIncidents.push(sac);
        }
    });
    
    // Sort by timestamp to keep latest first
    allIncidents.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
    
    document.getElementById('clips-available-count').textContent = `${allIncidents.length} Clips`;
    
    if (allIncidents.length === 0) {
        container.innerHTML = '<div style="text-align: center; color: var(--text-dark); padding: 20px;">No incidents caught yet.</div>';
        return;
    }
    
    allIncidents.forEach(inc => {
        const card = document.createElement('div');
        card.className = 'event-card';
        card.id = `clip-card-${inc.id}`;
        card.innerHTML = `
            <div class="event-header-row">
                <span class="event-badge ${inc.type}">${inc.type === 'nohelmet' ? 'no helmet' : inc.type}</span>
                <span class="event-time">${inc.timestamp}</span>
            </div>
            <div class="event-detail">${inc.offense} at ${inc.camera}</div>
            <div class="event-meta">
                <span>Ref: <strong>${inc.id}</strong></span>
                <span>${inc.plate ? `Plate: <strong>${inc.plate}</strong>` : `Vehicles: <strong>${inc.vehicles}</strong>`}</span>
            </div>
        `;
        
        card.onclick = () => {
            selectClipForPlayback(inc);
        };
        
        container.appendChild(card);
    });
}

function selectClipForPlayback(inc) {
    // Manage active state highlighting
    document.querySelectorAll('#clips-archive-list .event-card').forEach(card => {
        card.classList.remove('selected-clip');
    });
    const activeCard = document.getElementById(`clip-card-${inc.id}`);
    if (activeCard) activeCard.classList.add('selected-clip');

    // Show details panel
    const detailsPanel = document.getElementById('clips-details-panel');
    const placeholder = document.getElementById('clips-placeholder-text');
    if (detailsPanel) detailsPanel.style.display = 'block';
    if (placeholder) placeholder.style.display = 'none';

    // Populate details metadata
    document.getElementById('clips-meta-id').textContent = inc.id;
    document.getElementById('clips-meta-type').textContent = inc.type.toUpperCase();
    document.getElementById('clips-meta-details').textContent = inc.offense;
    document.getElementById('clips-meta-target').textContent = inc.plate || `${inc.severity}% Severity (${inc.vehicles})`;

    const titleEl = document.getElementById('clips-player-title');
    if (titleEl) titleEl.textContent = `CCTV Archive: ${inc.camera} - ${inc.offense}`;

    const statusEl = document.getElementById('clips-player-status');
    if (statusEl) {
        statusEl.textContent = 'READY';
        statusEl.style.background = 'rgba(6,182,212,0.12)';
        statusEl.style.color = 'var(--color-primary)';
        statusEl.style.borderColor = 'rgba(6,182,212,0.3)';
    }

    // Stop active player if any
    if (activeIncidentPlayer) {
        activeIncidentPlayer.stop();
    }

    // Enable player controls
    const playBtn = document.getElementById('clips-video-play-btn');
    const timeline = document.getElementById('clips-video-timeline');
    const speedBtn = document.getElementById('clips-video-speed-btn');
    const overlayBtn = document.getElementById('clips-video-overlay-btn');
    
    [playBtn, timeline, speedBtn, overlayBtn].forEach(el => {
        if (el) {
            el.removeAttribute('disabled');
            el.style.opacity = '1';
        }
    });

    let data = {};
    if (inc.source === 'violation') {
        data = {
            value: inc.value,
            plate: inc.plate,
            id: inc.id,
            camera: inc.camera
        };
    } else {
        data = {
            severity: inc.severity,
            vehicles: inc.vehicles,
            id: inc.id,
            camera: inc.camera
        };
    }

    activeIncidentPlayer = new IncidentPlayer('clips-video-canvas', 'clips-video-timeline', 'clips-video-play-btn', inc.type, data);
}

async function loadClipsDownloadHistory() {
    const tableBody = document.getElementById('clips-history-table-body');
    if (!tableBody) return;
    
    try {
        const res = await fetch('/api/clips');
        if (!res.ok) throw new Error();
        const history = await res.json();
        
        if (history.length === 0) {
            tableBody.innerHTML = `
                <tr>
                    <td colspan="5" style="text-align: center; color: var(--text-dark); padding: 24px; font-size: 12px;">No downloaded clips recorded.</td>
                </tr>
            `;
            return;
        }
        
        tableBody.innerHTML = '';
        history.forEach(clip => {
            const row = document.createElement('tr');
            row.innerHTML = `
                <td style="font-family: monospace; font-weight: 600; color: var(--color-primary);">${clip.id}</td>
                <td>${clip.timestamp}</td>
                <td><span class="event-badge ${clip.type}">${clip.type === 'nohelmet' ? 'no helmet' : clip.type}</span></td>
                <td>${clip.plate ? `Plate: ${clip.plate}` : `Severity: ${clip.severity}%`}</td>
                <td>
                    <button class="btn-pill" onclick="reDownloadClip('${clip.filename}', '${clip.type}', '${clip.incidentId}')" style="padding: 4px 10px; font-size: 11px; border-color: rgba(6, 182, 212, 0.4); color: var(--color-primary);">Re-download</button>
                </td>
            `;
            tableBody.appendChild(row);
        });
    } catch (err) {
        console.error("Failed to load clips download history:", err);
    }
}

function reDownloadClip(filename, type, incidentId) {
    fetch('/api/state')
        .then(res => res.json())
        .then(db => {
            let incident = db.violations.find(v => v.id === incidentId);
            let source = 'violation';
            let camera = '';
            if (incident) {
                camera = incident.type === 'speeding' ? 'CAM101' : 'CAM04_N';
            } else {
                incident = db.accidents.find(a => a.id === incidentId);
                source = 'accident';
                camera = 'CAM04';
            }
            
            if (incident) {
                const inc = {
                    id: incident.id,
                    timestamp: incident.timestamp,
                    type: incident.type || 'accident',
                    plate: incident.plate || '',
                    offense: incident.type === 'speeding' ? 'Speed Limit Infraction' : (incident.type === 'redlight' ? 'Red Light Violation' : (incident.type === 'nohelmet' ? 'Helmet Infraction' : 'Vehicle Collision')),
                    value: incident.value || `${incident.severity}% Severity`,
                    severity: incident.severity,
                    vehicles: incident.vehicles,
                    source: source,
                    camera: camera
                };
                
                if (currentView !== 'clips') {
                    switchView('clips');
                }
                
                selectClipForPlayback(inc);
                
                // Let the player render first, then trigger recording
                setTimeout(() => {
                    if (activeIncidentPlayer) {
                        activeIncidentPlayer.record();
                    }
                }, 500);
            } else {
                alert(`Error: Incident ${incidentId} was not found in active records.`);
            }
        });
}

function downloadClipDirectly(id, type, plate, value) {
    // Create an offscreen canvas
    const tempCanvas = document.createElement('canvas');
    tempCanvas.id = 'temp-video-canvas';
    tempCanvas.width = 400;
    tempCanvas.height = 180;
    
    // Add temp canvas to document body but keep it hidden
    tempCanvas.style.position = 'fixed';
    tempCanvas.style.left = '-9999px';
    tempCanvas.style.top = '-9999px';
    tempCanvas.style.width = '400px';
    tempCanvas.style.height = '180px';
    document.body.appendChild(tempCanvas);
    
    // Create custom overlay in UI to show background download progress
    const toast = document.createElement('div');
    toast.style.position = 'fixed';
    toast.style.bottom = '24px';
    toast.style.right = '24px';
    toast.style.background = 'rgba(13, 20, 38, 0.95)';
    toast.style.border = '1px solid var(--color-primary)';
    toast.style.boxShadow = 'var(--glow-cyan)';
    toast.style.borderRadius = '8px';
    toast.style.padding = '12px 20px';
    toast.style.color = '#ffffff';
    toast.style.fontSize = '12px';
    toast.style.fontFamily = 'var(--font-heading)';
    toast.style.zIndex = '99999';
    toast.style.display = 'flex';
    toast.style.alignItems = 'center';
    toast.style.gap = '10px';
    toast.innerHTML = `
        <div class="rec-dot" style="width: 10px; height: 10px;"></div>
        <span id="temp-record-text">PREPARING CLIP ${id}... 0%</span>
    `;
    document.body.appendChild(toast);
    
    let rawType = type.toLowerCase();
    let data = { value: value || 'Detected', plate: plate || '', id: id };
    
    // Create player
    const player = new IncidentPlayer(tempCanvas, null, null, rawType, data);
    
    // Start recording
    player.record();
    
    // Intercept recorder stop to clean up elements
    const originalOnStop = player.recorder.onstop;
    player.recorder.onstop = async () => {
        await originalOnStop();
        
        // Update toast to success
        toast.innerHTML = `
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="var(--color-success)" stroke-width="3" style="margin-right: 4px; display: inline-block; vertical-align: middle;"><polyline points="20 6 9 17 4 12"></polyline></svg>
            <span>Clip ${id} Downloaded!</span>
        `;
        toast.style.border = '1px solid var(--color-success)';
        toast.style.boxShadow = '0 0 15px rgba(16, 185, 129, 0.3)';
        
        setTimeout(() => {
            toast.remove();
            tempCanvas.remove();
        }, 2500);
    };
}

function exportEnforcementLogToCSV() {
    fetch('/api/state')
        .then(res => res.json())
        .then(db => {
            const violations = db.violations || [];
            if (violations.length === 0) {
                alert("No enforcements available to export.");
                return;
            }
            
            let csv = "Challan ID,Timestamp,Vehicle Plate,Type,Offense,Value Detected,Fine (INR),Status\r\n";
            violations.forEach(v => {
                const offense = v.type === 'speeding' ? 'Speed Limit Infraction' : (v.type === 'redlight' ? 'Red Light Violation' : 'Helmet Infraction');
                csv += `"${v.id}","${v.timestamp}","${v.plate}","${v.type}","${offense}","${v.value}","${v.fine}","${v.status}"\r\n`;
            });
            
            const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
            const url = URL.createObjectURL(blob);
            const link = document.createElement("a");
            link.setAttribute("href", url);
            link.setAttribute("download", `TraffiVision_Enforcement_Logs.csv`);
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            URL.revokeObjectURL(url);
        })
        .catch(err => {
            console.error("CSV Export Failed:", err);
            alert("Error: Failed to fetch log database for export.");
        });
}

// --- Telangana RTA Registration Lookup & Database Logic ---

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

function getClientSideRegistration(plate) {
  const cleanPlate = plate.toUpperCase().replace(/[^A-Z0-9]/g, '');
  
  // Seed-based random generator to make lookup for any plate consistent client-side
  let seed = 0;
  for (let i = 0; i < cleanPlate.length; i++) {
    seed += cleanPlate.charCodeAt(i);
  }
  
  const ownerIndex = seed % telanganaOwners.length;
  const modelIndex = (seed + 3) % vehicleModels.length;
  const regDay = 1 + (seed % 28);
  const regMonth = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][seed % 12];
  const regYear = 2016 + (seed % 9);
  
  return {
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
}

function searchRTAVehicle() {
    const input = document.getElementById('rta-search-input');
    if (!input) return;
    const plate = input.value.trim();
    if (!plate) {
        alert("Please enter a valid registration number.");
        return;
    }
    lookupVehiclePlate(plate);
}

async function lookupVehiclePlate(plate) {
    if (!plate) return;
    
    // Switch to registrations view
    switchView('registrations');
    
    // Populate search input field
    const searchInput = document.getElementById('rta-search-input');
    if (searchInput) searchInput.value = plate.toUpperCase();

    let regData = null;
    let allViolations = [];

    // Try fetching from server API first
    try {
        const res = await fetch(`/api/registrations/${encodeURIComponent(plate)}`);
        if (res.ok) {
            regData = await res.json();
        }
    } catch (err) {
        console.warn("RTA API Fetch failed. Using client-side deterministic fallback generator.", err);
    }

    // Fallback to client-side generation if server not reachable
    if (!regData) {
        regData = getClientSideRegistration(plate);
    }

    // Attempt to fetch all violations to extract challan history
    try {
        const stateRes = await fetch('/api/state');
        if (stateRes.ok) {
            const state = await stateRes.json();
            allViolations = state.violations || [];
        }
    } catch (err) {
        console.warn("Failed to fetch system state violations. Checking fallback/local state.", err);
        // Fallback to locally loaded elements or memory if API fails
        allViolations = typeof fallbackDB !== 'undefined' ? fallbackDB.violations : [];
    }

    // Populate RTA RC Card fields
    document.getElementById('rc-card-plate').textContent = regData.plate;
    document.getElementById('rc-card-owner').textContent = regData.owner;
    document.getElementById('rc-card-father').textContent = regData.fatherName;
    document.getElementById('rc-card-address').textContent = regData.address;
    document.getElementById('rc-card-date').textContent = regData.registrationDate;
    document.getElementById('rc-card-id').textContent = regData.id;

    // Populate Specs fields
    document.getElementById('rta-meta-model').textContent = `${regData.brand} ${regData.model}`;
    document.getElementById('rta-meta-class').textContent = regData.vehicleClass;
    document.getElementById('rta-meta-fuel').textContent = regData.fuelType;
    document.getElementById('rta-meta-insurance').textContent = regData.insuranceExpiry;

    // Update compliance badges
    // 1. Insurance Status
    const insuranceBadge = document.getElementById('badge-compliance-insurance');
    const insuranceText = document.getElementById('compliance-text-insurance');
    if (insuranceBadge && insuranceText) {
        let isExpired = false;
        try {
            const expiryDate = new Date(regData.insuranceExpiry);
            if (expiryDate < new Date()) {
                isExpired = true;
            }
        } catch (e) {
            isExpired = false;
        }
        
        if (isExpired) {
            insuranceText.textContent = "EXPIRED";
            insuranceBadge.className = "compliance-badge status-expired";
        } else {
            insuranceText.textContent = "VALID";
            insuranceBadge.className = "compliance-badge status-valid";
        }
    }

    // 2. Pollution Status
    const pollutionBadge = document.getElementById('badge-compliance-pollution');
    const pollutionText = document.getElementById('compliance-text-pollution');
    if (pollutionBadge && pollutionText) {
        if (regData.pollutionStatus === 'EXPIRED') {
            pollutionText.textContent = "EXPIRED";
            pollutionBadge.className = "compliance-badge status-expired";
        } else {
            pollutionText.textContent = "ACTIVE";
            pollutionBadge.className = "compliance-badge status-valid";
        }
    }

    // 3. Tax Status
    const taxBadge = document.getElementById('badge-compliance-tax');
    const taxText = document.getElementById('compliance-text-tax');
    if (taxBadge && taxText) {
        if (regData.taxStatus === 'PAID') {
            taxText.textContent = "PAID";
            taxBadge.className = "compliance-badge status-valid";
        } else {
            taxText.textContent = "UNPAID";
            taxBadge.className = "compliance-badge status-expired";
        }
    }

    // Filter violations matching this plate (ignoring spacing and case)
    const cleanSearchPlate = plate.toUpperCase().replace(/\s+/g, '');
    const plateViolations = allViolations.filter(v => v.plate.toUpperCase().replace(/\s+/g, '') === cleanSearchPlate);

    // Populate violations history list
    const violationsList = document.getElementById('rta-violations-list');
    if (violationsList) {
        violationsList.innerHTML = '';
        if (plateViolations.length === 0) {
            violationsList.innerHTML = `
                <div style="text-align: center; padding: 20px; color: var(--text-dark); font-size: 12px; border: 1px dashed var(--border-color); border-radius: 8px;">
                    No active violations or pending challans found for this vehicle.
                </div>
            `;
        } else {
            plateViolations.forEach(v => {
                const item = document.createElement('div');
                item.className = 'event-card';
                item.style.margin = '0';
                item.style.padding = '10px 14px';
                item.style.border = '1px solid var(--border-color)';
                item.style.background = 'rgba(255,255,255,0.01)';
                item.innerHTML = `
                    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px;">
                        <span class="event-badge ${v.type}">${v.type === 'nohelmet' ? 'no helmet' : v.type}</span>
                        <span style="font-size: 11px; color: var(--text-dark);">${v.timestamp}</span>
                    </div>
                    <div style="font-size: 12px; color: var(--text-muted); margin-bottom: 6px;">
                        ${v.type === 'speeding' ? `Speeding violation - detected: ${v.value}` : (v.type === 'redlight' ? 'Ran active red light intersection signal.' : 'Operator caught driving without safety helmet.')}
                    </div>
                    <div style="display: flex; justify-content: space-between; align-items: center; font-size: 11px;">
                        <span>Fine: <strong style="color: var(--color-warning);">${v.fine} INR</strong></span>
                        <span style="color: ${v.status === 'APPROVED' ? 'var(--color-success)' : 'var(--color-danger)'}; font-weight: bold;">● ${v.status}</span>
                    </div>
                `;
                violationsList.appendChild(item);
            });
        }
    }

    // Unhide panels & hide placeholder
    const cardContainer = document.getElementById('rta-card-container');
    const detailsContainer = document.getElementById('rta-details-container');
    const placeholder = document.getElementById('rta-placeholder');

    if (cardContainer) cardContainer.style.display = 'block';
    if (detailsContainer) detailsContainer.style.display = 'block';
    if (placeholder) placeholder.style.display = 'none';
}

function lookupVehiclePlateFromModal(modalType) {
    if (modalType === 'challan') {
        const plateEl = document.getElementById('challan-plate');
        if (plateEl) {
            const plate = plateEl.textContent.trim();
            closeChallanModal();
            lookupVehiclePlate(plate);
        }
    }
}

function showFinesBreakdownModal() {
    let speedCount = 0, speedFines = 0;
    let redlightCount = 0, redlightFines = 0;
    let nohelmetCount = 0, nohelmetFines = 0;
    
    allViolations.forEach(v => {
        if (v.type === 'speeding') {
            speedCount++;
            speedFines += v.fine;
        } else if (v.type === 'redlight') {
            redlightCount++;
            redlightFines += v.fine;
        } else if (v.type === 'nohelmet') {
            nohelmetCount++;
            nohelmetFines += v.fine;
        }
    });
    
    document.getElementById('fines-audit-total').textContent = totalFines.toLocaleString() + ' INR';
    document.getElementById('fines-audit-speeding-count').textContent = `${speedCount} incidents caught`;
    document.getElementById('fines-audit-speeding-amount').textContent = `${speedFines.toLocaleString()} INR`;
    document.getElementById('fines-audit-redlight-count').textContent = `${redlightCount} incidents caught`;
    document.getElementById('fines-audit-redlight-amount').textContent = `${redlightFines.toLocaleString()} INR`;
    document.getElementById('fines-audit-nohelmet-count').textContent = `${nohelmetCount} incidents caught`;
    document.getElementById('fines-audit-nohelmet-amount').textContent = `${nohelmetFines.toLocaleString()} INR`;
    
    document.getElementById('fines-breakdown-modal').classList.add('active-modal');
}

function closeFinesBreakdownModal() {
    document.getElementById('fines-breakdown-modal').classList.remove('active-modal');
}




