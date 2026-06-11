import React, { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { 
  Shield, Activity, Database, AlertTriangle, Eye, Navigation, 
  Settings, BarChart2, Plus, Trash2, Search, Clock, LogIn, LogOut,
  Camera, Zap, Users, Download, Play, CheckCircle
} from "lucide-react";
import { Chart as ChartJS, registerables } from 'chart.js';
import { Doughnut, Line, Bar } from 'react-chartjs-2';
import Traffic3D from './Traffic3D';


ChartJS.register(...registerables);

// --- App State Config ---
const BACKEND_URL = "http://localhost:8000/api";

export default function App() {
  const [currentView, setCurrentView] = useState("landing"); // landing, dashboard, enforcement, accidents, analytics, rules, admin
  const [currentCamera, setCurrentCamera] = useState(1);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [searchPlate, setSearchPlate] = useState("");
  
  // Real-time Database state
  const [kpis, setKpis] = useState({ fines: 15450, violations: 50, accidents: 1 });
  const [violations, setViolations] = useState([]);
  const [rules, setRules] = useState([]);
  const [accidents, setAccidents] = useState([]);
  const [cameras, setCameras] = useState([]);

  // Modals & Banners state
  const [isAccidentActive, setIsAccidentActive] = useState(false);
  const [latestAccident, setLatestAccident] = useState(null);
  const [selectedViolation, setSelectedViolation] = useState(null);
  const [selectedAccident, setSelectedAccident] = useState(null);
  const [showDispatchSuccess, setShowDispatchSuccess] = useState(false);
  const [showFinesBreakdown, setShowFinesBreakdown] = useState(false);

  // Simulation Canvas ref
  const canvasRef = useRef(null);
  const animationIdRef = useRef(null);
  const vehiclesRef = useRef([]);
  const particlesRef = useRef([]);

  // Rule planner drawing state
  const ruleCanvasRef = useRef(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [drawStart, setDrawStart] = useState({ x: 0, y: 0 });
  const [drawEnd, setDrawEnd] = useState({ x: 0, y: 0 });
  const [ruleType, setRuleType] = useState("speed");
  const [ruleLimit, setRuleLimit] = useState(60);
  const [ruleCamera, setRuleCamera] = useState(1);

  // Clock state
  const [timeStr, setTimeStr] = useState("");

  // WebSocket Connection
  useEffect(() => {
    const ws = new WebSocket("ws://localhost:8000/ws/alerts");
    ws.onmessage = (event) => {
      try {
        const payload = JSON.parse(event.data);
        if (payload.event === "violation") {
          fetchSystemState();
        } else if (payload.event === "accident") {
          setIsAccidentActive(true);
          setLatestAccident(payload.data);
          fetchSystemState();
        }
      } catch (err) {
        console.error("WebSocket payload error:", err);
      }
    };
    return () => ws.close();
  }, []);

  // System Clock
  useEffect(() => {
    const timer = setInterval(() => {
      setTimeStr(new Date().toLocaleTimeString());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Fetch API State
  const fetchSystemState = async () => {
    try {
      const res = await fetch(`${BACKEND_URL}/state`);
      if (res.ok) {
        const db = await res.json();
        setKpis(db.kpis);
        setViolations(db.violations);
        setRules(db.rules);
        setAccidents(db.accidents);
      }
      
      const camRes = await fetch(`${BACKEND_URL}/cameras`);
      if (camRes.ok) {
        setCameras(await camRes.json());
      }
    } catch (err) {
      console.warn("FastAPI backend not running. Simulating local records.");
    }
  };

  useEffect(() => {
    fetchSystemState();
  }, [currentView]);

  // Handle manual simulated violation
  const handleTriggerViolation = async (type) => {
    const plate = `TS 09 ${String.fromCharCode(65+Math.floor(Math.random()*26))}${String.fromCharCode(65+Math.floor(Math.random()*26))} ${Math.floor(1000+Math.random()*9000)}`;
    const refId = `CH-${Math.floor(10000+Math.random()*90000)}`;
    const val = type === "speeding" ? `${Math.floor(75+Math.random()*30)} km/h` : (type === "redlight" ? "Red Light Runner" : "No Helmet");
    const fine = type === "speeding" ? 1000 : (type === "redlight" ? 250 : 500);

    const payload = { id: refId, plate, type, value: val, fine };

    try {
      await fetch(`${BACKEND_URL}/violations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      fetchSystemState();
    } catch {
      // Local Simulation Fallback
      const mockV = { ...payload, timestamp: new Date().toLocaleTimeString(), status: "PENDING" };
      setViolations(prev => [mockV, ...prev]);
      setKpis(prev => ({ ...prev, violations: prev.violations + 1, fines: prev.fines + fine }));
    }
  };

  // Handle simulated accident
  const handleTriggerAccident = async () => {
    const payload = {
      junction: currentCamera === 3 ? "Highway 101 Freeway" : "Junction 4 Intersection",
      severity: 85 + Math.floor(Math.random()*15),
      vehicles: "Sedan VS SUV"
    };
    try {
      await fetch(`${BACKEND_URL}/accidents`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      fetchSystemState();
    } catch {
      setIsAccidentActive(true);
      const mockAcc = {
        id: `ACC-${Math.floor(10+Math.random()*90)}`,
        ...payload,
        timestamp: new Date().toLocaleTimeString(),
        status: "PENDING OPERATOR",
        image_url: "accident_jn4.png"
      };
      setAccidents(prev => [mockAcc, ...prev]);
      setKpis(prev => ({ ...prev, accidents: prev.accidents + 1 }));
    }
  };

  // Dispatch Emergency Services
  const handleDispatchEmergency = async () => {
    try {
      await fetch(`${BACKEND_URL}/accidents/dispatch`, { method: "POST" });
    } catch (e) {
      console.warn("Local dispatch mock applied.");
    }
    setIsAccidentActive(false);
    setShowDispatchSuccess(true);
    fetchSystemState();
  };

  // E-Challan Ticket Submission Approval
  const handleApproveChallan = async (id) => {
    try {
      await fetch(`${BACKEND_URL}/violations/approve/${id}`, { method: "POST" });
      fetchSystemState();
    } catch (e) {
      setViolations(prev => prev.map(v => v.id === id ? { ...v, status: "APPROVED" } : v));
    }
    setSelectedViolation(null);
  };

  // Interactive Virtual Rule Drawing
  const handleRuleCanvasMouseDown = (e) => {
    const rect = ruleCanvasRef.current.getBoundingClientRect();
    setDrawStart({ x: e.clientX - rect.left, y: e.clientY - rect.top });
    setIsDrawing(true);
  };

  const handleRuleCanvasMouseMove = (e) => {
    if (!isDrawing) return;
    const rect = ruleCanvasRef.current.getBoundingClientRect();
    setDrawEnd({ x: e.clientX - rect.left, y: e.clientY - rect.top });
  };

  const handleRuleCanvasMouseUp = () => {
    setIsDrawing(false);
  };

  const handleSaveVirtualRule = async () => {
    const newRule = {
      id: `R${Math.floor(100+Math.random()*900)}`,
      type: ruleType,
      limit: parseInt(ruleLimit),
      camera_id: parseInt(ruleCamera),
      p1: drawStart,
      p2: drawEnd
    };
    try {
      await fetch(`${BACKEND_URL}/rules`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newRule)
      });
      fetchSystemState();
    } catch {
      setRules(prev => [...prev, newRule]);
    }
    alert("Virtual safety rule successfully deployed.");
  };

  const handleDeleteRule = async (id) => {
    try {
      await fetch(`${BACKEND_URL}/rules/${id}`, { method: "DELETE" });
      fetchSystemState();
    } catch {
      setRules(prev => prev.filter(r => r.id !== id));
    }
  };

  // Canvas Traffic Simulator Animation Loop
  useEffect(() => {
    if (currentView !== "dashboard" || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    
    const resizeCanvas = () => {
      canvas.width = canvas.parentNode.clientWidth;
      canvas.height = 380;
    };
    resizeCanvas();

    class SimVehicle {
      constructor() {
        this.type = ["car", "truck", "motorcycle"][Math.floor(Math.random()*3)];
        this.x = -40;
        this.y = currentCamera === 3 ? 140 : 160;
        this.vx = Math.random() * 2 + 2;
        this.speed = Math.round(this.vx * 20);
        this.width = this.type === "truck" ? 36 : (this.type === "motorcycle" ? 14 : 28);
        this.height = this.type === "truck" ? 18 : (this.type === "motorcycle" ? 10 : 14);
        this.color = ["#3b82f6", "#10b981", "#f59e0b", "#ec4899", "#06b6d4"][Math.floor(Math.random()*5)];
      }
      update() {
        this.x += this.vx;
      }
      draw() {
        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.fillStyle = this.color;
        ctx.fillRect(-this.width/2, -this.height/2, this.width, this.height);
        ctx.restore();

        // Bbox
        ctx.strokeStyle = "#06b6d4";
        ctx.lineWidth = 1.5;
        ctx.strokeRect(this.x - this.width/2 - 4, this.y - this.height/2 - 4, this.width + 8, this.height + 8);
        
        ctx.fillStyle = "#06b6d4";
        ctx.font = "9px monospace";
        ctx.fillText(`${this.type.toUpperCase()} [${this.speed} km/h]`, this.x - this.width/2 - 4, this.y - this.height/2 - 8);
      }
    }

    const animate = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      
      // Draw Road Environment
      ctx.fillStyle = "#1e293b";
      ctx.fillRect(0, 100, canvas.width, 140);
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2;
      ctx.setLineDash([15, 15]);
      ctx.beginPath(); ctx.moveTo(0, 170); ctx.lineTo(canvas.width, 170); ctx.stroke();

      // Update vehicles
      if (vehiclesRef.current.length < 4 && Math.random() < 0.02) {
        vehiclesRef.current.push(new SimVehicle());
      }
      vehiclesRef.current = vehiclesRef.current.filter(v => v.x < canvas.width + 50);
      vehiclesRef.current.forEach(v => {
        v.update();
        v.draw();
      });

      animationIdRef.current = requestAnimationFrame(animate);
    };
    animate();

    return () => cancelAnimationFrame(animationIdRef.current);
  }, [currentView, currentCamera]);

  // Rules Configurator Canvas Drawing Loop
  useEffect(() => {
    if (currentView !== "rules" || !ruleCanvasRef.current) return;
    const canvas = ruleCanvasRef.current;
    const ctx = canvas.getContext("2d");
    
    const resizeCanvas = () => {
      if (canvas.parentNode) {
        canvas.width = canvas.parentNode.clientWidth;
        canvas.height = 380;
      }
    };
    resizeCanvas();

    const drawRules = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      
      // Draw background/roadways placeholder
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(0, 120, canvas.width, 120); // Horizontal roadway
      
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.moveTo(0, 180);
      ctx.lineTo(canvas.width, 180);
      ctx.stroke();
      ctx.setLineDash([]);
      
      // Draw existing rules from database
      rules.forEach(rule => {
        ctx.strokeStyle = rule.type === 'speed' ? '#ef4444' : (rule.type === 'redlight' ? '#f59e0b' : '#10b981');
        ctx.lineWidth = 3;
        ctx.beginPath();
        const x1 = rule.p1?.x ?? rule.p1_x ?? 80;
        const y1 = rule.p1?.y ?? rule.p1_y ?? 160;
        const x2 = rule.p2?.x ?? rule.p2_x ?? 380;
        const y2 = rule.p2?.y ?? rule.p2_y ?? 160;
        
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
        
        // Label the rule
        ctx.fillStyle = '#ffffff';
        ctx.font = '10px monospace';
        ctx.fillText(`${rule.id} [${rule.type.toUpperCase()}]`, x1, y1 - 8);
      });
      
      // Draw active drawing line
      if (isDrawing) {
        ctx.strokeStyle = '#06b6d4';
        ctx.lineWidth = 3;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.moveTo(drawStart.x, drawStart.y);
        ctx.lineTo(drawEnd.x, drawEnd.y);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    };
    
    drawRules();
  }, [currentView, rules, isDrawing, drawStart, drawEnd]);


  // Analytics Chart Data Configuration
  const doughnutData = {
    labels: ['Sedan Cars', 'SUVs', 'Trucks', 'Motorcycles'],
    datasets: [{
      data: [42, 28, 12, 18],
      backgroundColor: ['#06b6d4', '#8b5cf6', '#f59e0b', '#ec4899'],
      borderWidth: 0
    }]
  };

  const lineData = {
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
  };

  const barData = {
    labels: ['Speeding', 'Red Light', 'No Helmet', 'Wrong Way'],
    datasets: [{
      label: 'Infractions Enforced',
      data: [28, 14, 8, 3],
      backgroundColor: ['#ef4444', '#f59e0b', '#8b5cf6', '#06b6d4'],
      borderWidth: 0
    }]
  };

  const getFinesBreakdown = () => {
    let speedCount = 0, speedFines = 0;
    let redlightCount = 0, redlightFines = 0;
    let nohelmetCount = 0, nohelmetFines = 0;
    
    violations.forEach(v => {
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
    
    return {
      speedCount,
      speedFines,
      redlightCount,
      redlightFines,
      nohelmetCount,
      nohelmetFines,
      totalFines: kpis.fines
    };
  };

  const breakdown = getFinesBreakdown();

  return (
    <div className="flex h-screen w-screen bg-[#070a13] text-gray-100 overflow-hidden relative font-body">
      <AnimatePresence>
        {/* --- VIEW 1: LANDING PAGE --- */}
        {currentView === "landing" && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-50 flex flex-col justify-center items-center bg-[#070a13] px-6 text-center"
          >
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(6,182,212,0.1)_0%,transparent_60%)] pointer-events-none" />
            <motion.div 
              initial={{ y: -20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.2 }}
              className="flex items-center gap-3 mb-6"
            >
              <div className="w-12 h-12 bg-gradient-to-tr from-cyber-primary to-cyber-secondary rounded-xl flex items-center justify-center shadow-cyan">
                <Shield className="w-7 h-7 text-white" />
              </div>
              <h1 className="text-4xl md:text-5xl font-extrabold font-heading tracking-wide bg-gradient-to-r from-white to-blue-300 bg-clip-text text-transparent">
                TraffiVision
              </h1>
            </motion.div>
            <motion.p 
              initial={{ y: 20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.4 }}
              className="text-lg text-gray-400 max-w-2xl mb-12"
            >
              Next-Generation Intelligent Vision-Based Traffic Enforcement & Accident Detection Command Console. Leveraging AI, Computer Vision, and Real-Time Telemetry to Safeguard Smart Cities.
            </motion.p>
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ delay: 0.6 }}
              className="flex flex-col sm:flex-row gap-4 justify-center"
            >
              <button 
                onClick={() => setCurrentView("dashboard")}
                className="btn-primary bg-cyber-primary text-cyber-bg px-8 py-3 rounded-xl font-bold flex items-center gap-2 hover:bg-[#0ea5e9] transition shadow-cyan"
              >
                <Play className="w-5 h-5 fill-current" /> Initialize Command Dashboard
              </button>
              <button 
                onClick={() => setCurrentView("analytics")}
                className="bg-white/5 border border-white/10 hover:border-cyber-primary/40 text-white px-8 py-3 rounded-xl font-bold flex items-center gap-2 transition"
              >
                <BarChart2 className="w-5 h-5" /> Intelligence Analytics
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* --- SIDEBAR NAVIGATION --- */}
      <aside className="w-[260px] bg-cyber-sidebar border-r border-cyber-border backdrop-blur-xl flex flex-col p-6 shrink-0 z-20">
        <div className="flex items-center gap-3 mb-10 cursor-pointer" onClick={() => setCurrentView("landing")}>
          <div className="w-10 h-10 bg-gradient-to-tr from-cyber-primary to-cyber-secondary rounded-xl flex items-center justify-center shadow-cyan">
            <Shield className="w-6 h-6 text-white" />
          </div>
          <div>
            <h1 className="font-heading font-extrabold text-lg leading-tight bg-gradient-to-r from-white to-blue-200 bg-clip-text text-transparent">TraffiVision</h1>
            <span className="text-[10px] text-cyber-primary font-bold tracking-[2px] uppercase">AI Enforcement</span>
          </div>
        </div>

        <nav className="flex flex-col gap-2 flex-grow">
          {[
            { id: "dashboard", label: "Dashboard", icon: Activity },
            { id: "enforcement", label: "Enforcement Logs", icon: Database },
            { id: "accidents", label: "Accident Board", icon: AlertTriangle },
            { id: "analytics", label: "Analytics Suite", icon: BarChart2 },
            { id: "admin", label: "Admin Console", icon: Settings }
          ].map(item => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                onClick={() => setCurrentView(item.id)}
                className={`flex items-center gap-4 px-4 py-3 rounded-xl text-sm font-semibold transition-all ${
                  currentView === item.id 
                    ? "text-white bg-cyber-primary/10 border border-cyber-border-active shadow-cyan/10" 
                    : "text-gray-400 hover:text-white hover:bg-white/[0.02]"
                }`}
              >
                <Icon className={`w-5 h-5 ${currentView === item.id ? "text-cyber-primary" : ""}`} />
                {item.label}
              </button>
            )
          })}
        </nav>

        {/* Health Panel */}
        <div className="bg-white/[0.02] border border-cyber-border rounded-xl p-4 mt-auto">
          <div className="flex justify-between items-center text-xs mb-2">
            <span className="text-gray-400">AI Inference</span>
            <span className="flex items-center gap-1 font-bold text-cyber-success">
              <span className="w-2 h-2 rounded-full bg-cyber-success animate-ping" /> ACTIVE
            </span>
          </div>
          <div className="flex justify-between items-center text-xs mb-2">
            <span className="text-gray-400">Active Cameras</span>
            <span className="font-bold text-white">4 / 4</span>
          </div>
          <div className="flex justify-between items-center text-xs">
            <span className="text-gray-400">FPS Rate</span>
            <span className="font-bold text-white">30.2 FPS</span>
          </div>
        </div>
      </aside>

      {/* --- MAIN DISPLAY WORKSPACE --- */}
      <main className="flex-grow flex flex-col h-screen overflow-y-auto relative z-10">
        <header className="h-[70px] border-b border-cyber-border flex items-center justify-between px-8 bg-cyber-bg/40 backdrop-blur-md sticky top-0 shrink-0">
          <h2 className="font-heading font-semibold text-xl capitalize">{currentView} Command Dashboard</h2>
          <div className="flex items-center gap-4 text-sm font-mono text-gray-400 bg-white/[0.03] border border-cyber-border px-4 py-2 rounded-lg">
            <Clock className="w-4 h-4 text-cyber-primary" /> {timeStr || "12:00:00 PM"}
          </div>
        </header>

        {/* Global Pulsing Red Alert Banner */}
        {isAccidentActive && (
          <div className="m-6 border border-cyber-danger bg-cyber-danger/10 shadow-red p-4 rounded-xl flex items-center justify-between active-hazard-border">
            <div className="flex items-center gap-4">
              <div className="w-10 h-10 bg-cyber-danger rounded-full flex items-center justify-center animate-bounce">
                <AlertTriangle className="w-5 h-5 text-white" />
              </div>
              <div>
                <h4 className="font-heading font-extrabold text-white text-md">CRITICAL ACCIDENT COLLISION DETECTED</h4>
                <p className="text-sm text-gray-300">
                  {latestAccident?.junction || "Junction 4"} • Severity Score: {latestAccident?.severity || 87}% • Lane 2 Blocked
                </p>
              </div>
            </div>
            <div className="flex gap-3">
              <button 
                onClick={() => setSelectedAccident(latestAccident || { id: "ACC-01", junction: "Junction 4", timestamp: "12:15:30 PM", severity: 87, vehicles: "Sedan VS SUV", status: "PENDING OPERATOR" })}
                className="bg-white/5 hover:bg-white/10 text-white px-4 py-2 rounded-lg font-semibold flex items-center gap-2 border border-white/10"
              >
                <Eye className="w-4 h-4" /> View Live Proof
              </button>
              <button 
                onClick={handleDispatchEmergency}
                className="bg-cyber-danger text-white hover:bg-red-600 px-4 py-2 rounded-lg font-semibold flex items-center gap-2"
              >
                <CheckCircle className="w-4 h-4" /> Dispatch Services
              </button>
            </div>
          </div>
        )}

        <div className="p-8 flex flex-col gap-8">
          {/* --- DASHBOARD VIEW --- */}
          {currentView === "dashboard" && (
            <>
              {/* KPIs Summary */}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                {[
                  { id: "fines", label: "Enforced Fines", value: `${kpis.fines.toLocaleString()} INR`, change: "↑ 14% vs yesterday", color: "cyan" },
                  { id: "cameras", label: "Active Cameras", value: "4 / 4", change: "100% Uptime", color: "purple" },
                  { id: "violations", label: "Violations Caught", value: kpis.violations, change: "↑ 4 incidents today", color: "amber" },
                  { id: "accidents", label: "Accidents Detected", value: kpis.accidents, change: "Resolved: 100%", color: "red" }
                ].map((card, idx) => (
                  <div 
                    key={idx} 
                    onClick={() => card.id === "fines" && setShowFinesBreakdown(true)}
                    style={card.id === "fines" ? { cursor: "pointer" } : {}}
                    title={card.id === "fines" ? "Click to view breakdown of fines" : undefined}
                    className="glass-card glass-card-hover p-6 flex items-center gap-4"
                  >
                    <div className={`w-12 h-12 rounded-xl flex items-center justify-center bg-cyber-primary/10 border border-cyber-primary/20 ${card.color === 'red' ? 'text-cyber-danger border-cyber-danger/20 bg-cyber-danger/10' : (card.color === 'amber' ? 'text-cyber-warning border-cyber-warning/20 bg-cyber-warning/10' : 'text-cyber-primary')}`}>
                      <Activity className="w-6 h-6" />
                    </div>
                    <div>
                      <h4 className="text-xs text-gray-400 font-medium uppercase tracking-wide">{card.label}</h4>
                      <div className="text-2xl font-heading font-extrabold text-white my-1">{card.value}</div>
                      <span className="text-[10px] text-cyber-success font-semibold">{card.change}</span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Feed Grid */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="lg:col-span-2 glass-card p-6">
                  <div className="flex justify-between items-center mb-4">
                    <h3 className="font-heading font-bold text-lg">Live Vision Feed: Camera {currentCamera}</h3>
                    <div className="flex gap-2">
                      {[1, 2, 3, 4].map(idx => (
                        <button 
                          key={idx} 
                          onClick={() => setCurrentCamera(idx)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${currentCamera === idx ? "bg-cyber-primary/10 text-cyber-primary border border-cyber-primary/30" : "bg-white/[0.03] text-gray-400 border border-white/5"}`}
                        >
                          CAM 0{idx}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="relative h-[380px] bg-black rounded-xl overflow-hidden border border-white/5">
                    <Traffic3D />
                    <div className="absolute top-4 left-4 bg-black/70 border border-white/10 px-3 py-1 rounded-lg text-[10px] font-mono text-cyber-primary">
                      CAM04_N • NORTHBOUND
                    </div>
                    <div className="absolute top-4 right-4 bg-black/70 border border-white/10 px-3 py-1 rounded-lg text-[10px] font-mono text-cyber-success">
                      LIMIT: 60 KM/H
                    </div>
                  </div>
                  {/* Manual Sim Triggers */}
                  <div className="mt-6 flex flex-wrap gap-3 items-center">
                    <span className="text-xs font-bold text-gray-400">Manual Triggers:</span>
                    <button onClick={() => handleTriggerViolation("speeding")} className="bg-white/5 border border-white/5 hover:border-cyber-primary/30 text-xs text-white px-3 py-1.5 rounded-lg font-semibold transition">Speeding Car</button>
                    <button onClick={() => handleTriggerViolation("redlight")} className="bg-white/5 border border-white/5 hover:border-cyber-primary/30 text-xs text-white px-3 py-1.5 rounded-lg font-semibold transition">Red-Light Runner</button>
                    <button onClick={() => handleTriggerViolation("nohelmet")} className="bg-white/5 border border-white/5 hover:border-cyber-primary/30 text-xs text-white px-3 py-1.5 rounded-lg font-semibold transition">No Helmet</button>
                    <button onClick={handleTriggerAccident} className="bg-cyber-danger/10 border border-cyber-danger/30 text-xs text-cyber-danger px-3 py-1.5 rounded-lg font-semibold hover:bg-cyber-danger/20 transition">Trigger Accident</button>
                  </div>
                </div>

                {/* Sidebar Event Log */}
                <div className="glass-card p-6 flex flex-col h-[500px]">
                  <h3 className="font-heading font-bold text-lg mb-4">AI Violation Log</h3>
                  <div className="flex-grow overflow-y-auto flex flex-col gap-4">
                    {violations.slice(0, 10).map((v, idx) => (
                      <div 
                        key={idx} 
                        onClick={() => setSelectedViolation(v)}
                        className="bg-white/[0.015] border border-white/5 hover:border-white/15 cursor-pointer p-4 rounded-xl flex flex-col gap-2 transition"
                      >
                        <div className="flex justify-between items-center">
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded uppercase ${v.type === 'speeding' ? 'bg-cyber-warning/10 text-cyber-warning' : 'bg-cyber-danger/10 text-cyber-danger'}`}>
                            {v.type}
                          </span>
                          <span className="text-[10px] font-mono text-gray-500">{v.timestamp}</span>
                        </div>
                        <p className="text-sm font-semibold">Infraction committed on Camera feed 01.</p>
                        <div className="flex justify-between items-center text-xs text-gray-400">
                          <span>Plate: <strong className="text-white">{v.plate}</strong></span>
                          <span className="text-cyber-warning font-bold">{v.fine} INR</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </>
          )}

          {/* --- ENFORCEMENT LOGS VIEW --- */}
          {currentView === "enforcement" && (
            <div className="glass-card p-6">
              <div className="flex flex-col sm:flex-row justify-between items-center gap-4 mb-6">
                <h3 className="font-heading font-bold text-lg">E-Challan Enforcements Log</h3>
                <div className="relative w-full sm:w-[280px]">
                  <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input 
                    type="text" 
                    placeholder="Search plate..." 
                    value={searchPlate}
                    onChange={(e) => setSearchPlate(e.target.value)}
                    className="input-field pl-10 w-full text-sm"
                  />
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-white/5 text-xs text-gray-400 uppercase tracking-wider">
                      <th className="py-4">ID</th>
                      <th className="py-4">Timestamp</th>
                      <th className="py-4">Vehicle Plate</th>
                      <th className="py-4">Offense</th>
                      <th className="py-4">Fine</th>
                      <th className="py-4">Status</th>
                      <th className="py-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5 text-sm">
                    {violations.filter(v => v.plate.toLowerCase().includes(searchPlate.toLowerCase())).map((v, idx) => (
                      <tr key={idx} className="hover:bg-white/[0.01]">
                        <td className="py-4 font-mono font-bold text-cyber-primary">{v.id}</td>
                        <td className="py-4 text-gray-400">{v.timestamp}</td>
                        <td className="py-4 font-mono font-bold text-white">{v.plate}</td>
                        <td className="py-4 capitalize">{v.type}</td>
                        <td className="py-4 text-cyber-warning font-bold">{v.fine} INR</td>
                        <td className="py-4">
                          <span className={`text-[11px] font-bold ${v.status === 'APPROVED' ? 'text-cyber-success' : 'text-cyber-danger'}`}>
                            ● {v.status}
                          </span>
                        </td>
                        <td className="py-4 text-right">
                          <button 
                            onClick={() => setSelectedViolation(v)}
                            className="bg-cyber-primary/10 text-cyber-primary border border-cyber-primary/20 hover:bg-cyber-primary/20 px-3 py-1 rounded-lg text-xs font-semibold"
                          >
                            Challan
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* --- ACCIDENTS BOARD VIEW --- */}
          {currentView === "accidents" && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="glass-card p-6 h-fit">
                <h3 className="font-heading font-bold text-lg mb-6">Accident Telemetry & Board</h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-white/5 text-xs text-gray-400 uppercase">
                        <th className="py-4">Junction</th>
                        <th className="py-4">Time</th>
                        <th className="py-4">Severity</th>
                        <th className="py-4">Status</th>
                        <th className="py-4 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5 text-sm">
                      {accidents.map((a, idx) => (
                        <tr key={idx} className="hover:bg-white/[0.01]">
                          <td className="py-4 font-bold text-cyber-danger">{a.junction}</td>
                          <td className="py-4 text-gray-400">{a.timestamp}</td>
                          <td className="py-4 font-bold text-cyber-danger">{a.severity}%</td>
                          <td className="py-4">
                            <span className={`text-[11px] font-bold ${(a.status || '').includes('DISPATCHED') ? 'text-cyber-success' : 'text-cyber-danger animate-pulse'}`}>
                              {a.status}
                            </span>
                          </td>
                          <td className="py-4 text-right">
                            <button 
                              onClick={() => setSelectedAccident(a)}
                              className="bg-cyber-danger/10 text-cyber-danger border border-cyber-danger/20 hover:bg-cyber-danger/20 px-3 py-1 rounded-lg text-xs font-semibold"
                            >
                              Proof
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Accident Trend */}
              <div className="glass-card p-6 h-fit">
                <h3 className="font-heading font-bold text-lg mb-6">Accident Severity Trends</h3>
                <div className="h-[280px]">
                  <Line 
                    data={lineData} 
                    options={{
                      responsive: true,
                      maintainAspectRatio: false,
                      plugins: { legend: { labels: { color: '#9ca3af' } } },
                      scales: {
                        x: { ticks: { color: '#6b7280' }, grid: { color: 'rgba(255,255,255,0.05)' } },
                        y: { ticks: { color: '#6b7280' }, grid: { color: 'rgba(255,255,255,0.05)' } }
                      }
                    }} 
                  />
                </div>
              </div>
            </div>
          )}

          {/* --- ANALYTICS SUITE VIEW --- */}
          {currentView === "analytics" && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="glass-card p-6">
                <h3 className="font-heading font-bold text-lg mb-4">Vehicle Demographics</h3>
                <div className="h-[250px] flex items-center justify-center">
                  <Doughnut data={doughnutData} options={{ responsive: true, maintainAspectRatio: false, plugins: { legend: { labels: { color: '#9ca3af' } } } }} />
                </div>
              </div>

              <div className="glass-card p-6">
                <h3 className="font-heading font-bold text-lg mb-4">Traffic Congestion Flow</h3>
                <div className="h-[250px]">
                  <Line 
                    data={lineData} 
                    options={{
                      responsive: true,
                      maintainAspectRatio: false,
                      plugins: { legend: { labels: { color: '#9ca3af' } } },
                      scales: {
                        x: { ticks: { color: '#6b7280' }, grid: { color: 'rgba(255,255,255,0.05)' } },
                        y: { ticks: { color: '#6b7280' }, grid: { color: 'rgba(255,255,255,0.05)' } }
                      }
                    }} 
                  />
                </div>
              </div>

              <div className="lg:col-span-2 glass-card p-6">
                <h3 className="font-heading font-bold text-lg mb-4">Hourly Violation Trends</h3>
                <div className="h-[280px]">
                  <Bar 
                    data={barData} 
                    options={{
                      responsive: true,
                      maintainAspectRatio: false,
                      plugins: { legend: { display: false } },
                      scales: {
                        x: { ticks: { color: '#6b7280' }, grid: { color: 'rgba(255,255,255,0.05)' } },
                        y: { ticks: { color: '#6b7280' }, grid: { color: 'rgba(255,255,255,0.05)' } }
                      }
                    }} 
                  />
                </div>
              </div>
            </div>
          )}



          {/* --- ADMIN PANEL VIEW --- */}
          {currentView === "admin" && (
            <div className="max-w-2xl mx-auto glass-card p-8 flex flex-col gap-6">
              <h3 className="font-heading font-extrabold text-xl mb-4 border-b border-white/5 pb-4">Operator Security Administration</h3>
              {!isLoggedIn ? (
                <div className="flex flex-col gap-4">
                  <div className="flex flex-col gap-2">
                    <label className="text-xs text-gray-400 font-semibold">Operator Username</label>
                    <input 
                      type="text" 
                      value={username} 
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="admin"
                      className="input-field text-sm" 
                    />
                  </div>
                  <div className="flex flex-col gap-2">
                    <label className="text-xs text-gray-400 font-semibold">Access Password</label>
                    <input 
                      type="password" 
                      value={password} 
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="input-field text-sm" 
                    />
                  </div>
                  <button 
                    onClick={() => {
                      if (username === "admin" || username === "operator") {
                        setIsLoggedIn(true);
                      } else {
                        alert("Invalid credentials.");
                      }
                    }}
                    className="bg-cyber-primary text-cyber-bg hover:bg-[#0ea5e9] py-3 rounded-lg font-bold flex items-center justify-center gap-2 transition"
                  >
                    <LogIn className="w-5 h-5" /> Authenticate Session
                  </button>
                </div>
              ) : (
                <div className="flex flex-col gap-6">
                  <div className="flex justify-between items-center">
                    <div>
                      <p className="text-sm font-semibold">Session Status: <span className="text-cyber-success font-bold">AUTHENTICATED OPERATOR</span></p>
                      <p className="text-xs text-gray-400">Credentials assigned to municipality division.</p>
                    </div>
                    <button 
                      onClick={() => setIsLoggedIn(false)}
                      className="bg-white/5 border border-white/10 hover:border-cyber-danger/30 text-xs text-cyber-danger px-4 py-2 rounded-lg font-bold flex items-center gap-2"
                    >
                      <LogOut className="w-4 h-4" /> De-authorize
                    </button>
                  </div>
                  
                  {/* Camera Configurator Manager */}
                  <div className="border-t border-white/5 pt-6 flex flex-col gap-4">
                    <h4 className="font-heading font-bold text-md">Surveillance Stream Management</h4>
                    <div className="flex flex-col gap-4">
                      {cameras.map((cam, idx) => (
                        <div key={idx} className="bg-white/[0.015] border border-white/5 p-4 rounded-xl flex justify-between items-center">
                          <div className="flex items-center gap-3">
                            <Camera className="w-5 h-5 text-cyber-primary" />
                            <div>
                              <h5 className="text-sm font-semibold">{cam.name}</h5>
                              <p className="text-xs text-gray-400">Stream IP: {cam.stream_url} • {cam.resolution}</p>
                            </div>
                          </div>
                          <span className="text-xs font-bold text-cyber-success">● ACTIVE</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </main>

      {/* --- MODAL 1: E-CHALLAN MODAL --- */}
      {selectedViolation && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-6 backdrop-blur-sm">
          <div className="glass-card max-w-[480px] w-full p-6 relative">
            <div className="flex justify-between items-center border-b border-white/5 pb-4 mb-6">
              <div className="flex items-center gap-3">
                <Shield className="w-6 h-6 text-cyber-primary" />
                <div>
                  <h4 className="font-heading font-extrabold text-white text-md">TraffiVision AI Ticket</h4>
                  <span className="text-[10px] text-gray-400 tracking-wide">DEPARTMENT OF TRAFFIC ENFORCEMENT</span>
                </div>
              </div>
              <span className="bg-cyber-primary/10 text-cyber-primary border border-cyber-primary/20 text-xs font-bold px-3 py-1 rounded-lg">
                E-Challan ticket
              </span>
            </div>

            <div className="flex flex-col gap-4">
              <div className="relative h-[180px] bg-[#02040a] rounded-lg border border-white/5 overflow-hidden flex items-center justify-center">
                <div className="absolute top-4 left-4 bg-black/70 border border-cyber-danger/30 text-cyber-danger text-[10px] font-mono px-2 py-0.5 rounded uppercase">
                  AI Infraction crop
                </div>
                {/* Simulated Plate Overlay */}
                <div className="flex flex-col items-center">
                  <div className="w-[180px] h-[90px] bg-slate-800 rounded-lg flex items-center justify-center border border-white/10 shadow-lg relative">
                    <div className="absolute bottom-2 bg-yellow-400 border-2 border-black text-black font-mono font-bold text-xs px-2 py-0.5 rounded shadow">
                      {selectedViolation.plate}
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 text-xs">
                <div>
                  <span className="text-gray-400 block mb-1">Challan Reference</span>
                  <p className="font-mono font-bold text-white text-sm">{selectedViolation.id}</p>
                </div>
                <div>
                  <span className="text-gray-400 block mb-1">Violation Timestamp</span>
                  <p className="text-white text-sm">{selectedViolation.timestamp}</p>
                </div>
                <div>
                  <span className="text-gray-400 block mb-1">License Plate</span>
                  <p className="font-mono font-bold text-white text-sm">{selectedViolation.plate}</p>
                </div>
                <div>
                  <span className="text-gray-400 block mb-1">Offense Type</span>
                  <p className="text-white text-sm capitalize">{selectedViolation.type}</p>
                </div>
              </div>

              <div className="bg-white/[0.015] border border-white/5 p-4 rounded-xl flex justify-between items-center my-2">
                <span className="text-xs text-gray-400 font-semibold uppercase">Calculated Penalty Fee</span>
                <span className="text-xl font-heading font-extrabold text-cyber-warning">{selectedViolation.fine.toLocaleString()} INR</span>
              </div>

              <div className="flex justify-end gap-3 mt-4">
                <button 
                  onClick={() => setSelectedViolation(null)}
                  className="bg-white/5 hover:bg-white/10 text-white px-4 py-2 rounded-lg font-semibold border border-white/10"
                >
                  Cancel
                </button>
                <button 
                  onClick={() => handleApproveChallan(selectedViolation.id)}
                  className="bg-cyber-primary text-cyber-bg hover:bg-[#0ea5e9] px-4 py-2 rounded-lg font-semibold flex items-center gap-2"
                >
                  <CheckCircle className="w-4 h-4" /> Approve & Issue Challan
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* --- MODAL 2: ACCIDENT EVIDENCE PROOF MODAL --- */}
      {selectedAccident && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-6 backdrop-blur-sm">
          <div className="glass-card max-w-[480px] w-full p-6 relative border-cyber-danger/30 shadow-red">
            <div className="flex justify-between items-center border-b border-white/5 pb-4 mb-6">
              <div className="flex items-center gap-3">
                <AlertTriangle className="w-6 h-6 text-cyber-danger" />
                <div>
                  <h4 className="font-heading font-extrabold text-cyber-danger text-md">Accident Evidence Snapshot</h4>
                  <span className="text-[10px] text-gray-400 tracking-wide">AI COLLISION EVIDENCE snapshot</span>
                </div>
              </div>
              <span className="bg-cyber-danger text-white text-xs font-bold px-3 py-1 rounded-lg">
                CRITICAL
              </span>
            </div>

            <div className="flex flex-col gap-4">
              <div className="relative h-[220px] bg-[#02040a] rounded-lg border border-white/5 overflow-hidden flex items-center justify-center">
                <div className="absolute top-4 left-4 bg-black/70 border border-cyber-danger/30 text-cyber-danger text-[10px] font-mono px-2 py-0.5 rounded uppercase">
                  AI Snapshot proof
                </div>
                {/* Visual Evidence mock */}
                <div className="w-full h-full flex items-center justify-center bg-slate-900 text-gray-500 font-mono text-xs">
                  [ HIGH-IMPACT COLLISION SNAPSHOT EVIDENCE ]
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 text-xs">
                <div>
                  <span className="text-gray-400 block mb-1">Incident ID</span>
                  <p className="font-mono font-bold text-white text-sm">{selectedAccident.id}</p>
                </div>
                <div>
                  <span className="text-gray-400 block mb-1">Collision Time</span>
                  <p className="text-white text-sm">{selectedAccident.timestamp}</p>
                </div>
                <div>
                  <span className="text-gray-400 block mb-1">Location</span>
                  <p className="text-white text-sm font-bold">{selectedAccident.junction}</p>
                </div>
                <div>
                  <span className="text-gray-400 block mb-1">Involved Vehicles</span>
                  <p className="text-white text-sm">{selectedAccident.vehicles}</p>
                </div>
              </div>

              <div className="flex justify-between items-center my-2 p-4 bg-white/[0.015] border border-white/5 rounded-xl">
                <div>
                  <span className="text-xs text-gray-400 block uppercase">Collision Severity</span>
                  <strong className="text-lg text-cyber-danger font-heading">{selectedAccident.severity}% Severity</strong>
                </div>
                <span className="text-xs font-bold text-cyber-danger bg-cyber-danger/10 border border-cyber-danger/20 px-3 py-1 rounded-lg">
                  {selectedAccident.status}
                </span>
              </div>

              <div className="flex justify-end gap-3 mt-4">
                <button 
                  onClick={() => setSelectedAccident(null)}
                  className="bg-white/5 hover:bg-white/10 text-white px-4 py-2 rounded-lg font-semibold border border-white/10"
                >
                  Close Proof
                </button>
                {selectedAccident.status.includes('PENDING') && (
                  <button 
                    onClick={() => {
                      setSelectedAccident(null);
                      handleDispatchEmergency();
                    }}
                    className="bg-cyber-danger text-white hover:bg-red-600 px-4 py-2 rounded-lg font-semibold flex items-center gap-2"
                  >
                    <CheckCircle className="w-4 h-4" /> Dispatch Responders
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* --- MODAL 3: DISPATCH EMERGENCY SUCCESS --- */}
      {showDispatchSuccess && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-6 backdrop-blur-sm">
          <div className="glass-card max-w-[400px] w-full p-8 text-center flex flex-col items-center gap-6">
            <div className="w-16 h-16 bg-cyber-success/15 border border-cyber-success/30 rounded-full flex items-center justify-center">
              <CheckCircle className="w-10 h-10 text-cyber-success" />
            </div>
            <div>
              <h4 className="font-heading font-extrabold text-white text-xl mb-2">Emergency Units Dispatched</h4>
              <p className="text-sm text-gray-300">
                Police patrol unit (P-42) and Medical Ambulance services have been successfully routed to the incident junction scene. Traffic signal shifted to hazard safety config.
              </p>
            </div>
            <button 
              onClick={() => setShowDispatchSuccess(false)}
              className="bg-cyber-primary text-cyber-bg hover:bg-[#0ea5e9] px-6 py-2 rounded-lg font-bold transition w-full"
            >
              Acknowledge Dispatch
            </button>
          </div>
        </div>
      )}
      {/* --- MODAL 4: FINES AUDIT BREAKDOWN MODAL --- */}
      {showFinesBreakdown && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-6 backdrop-blur-sm">
          <div className="glass-card max-w-[480px] w-full p-6 relative border-cyber-primary/30 shadow-cyan">
            <div className="flex justify-between items-center border-b border-white/5 pb-4 mb-6">
              <div className="flex items-center gap-3">
                <Database className="w-6 h-6 text-cyber-primary" />
                <div>
                  <h4 className="font-heading font-extrabold text-white text-md">Enforced Fines Audit</h4>
                  <span className="text-[10px] text-gray-400 tracking-wide">MUNICIPAL FINANCE TELEMETRY</span>
                </div>
              </div>
              <span className="bg-cyber-primary/10 text-cyber-primary border border-cyber-primary/20 text-xs font-bold px-3 py-1 rounded-lg">
                Audit Report
              </span>
            </div>

            <div className="flex flex-col gap-4">
              <div className="text-center mb-4 p-4 bg-white/[0.015] border border-dashed border-white/10 rounded-xl">
                <span className="text-xs text-gray-400 block mb-1">TOTAL ENFORCED FINES</span>
                <strong className="text-3xl font-heading font-extrabold text-cyber-primary">
                  {breakdown.totalFines.toLocaleString()} INR
                </strong>
              </div>

              <h4 className="text-xs text-gray-400 font-bold uppercase tracking-wider mb-2">Breakdown by Offense Type</h4>
              <div className="flex flex-col gap-3">
                {/* Speeding */}
                <div className="flex justify-between items-center p-3 bg-cyber-warning/5 border border-cyber-warning/20 rounded-xl">
                  <div>
                    <span className="font-bold text-cyber-warning block text-sm">🏎️ Speeding violations</span>
                    <span className="text-[10px] text-gray-400">{breakdown.speedCount} incidents caught</span>
                  </div>
                  <strong className="text-cyber-warning font-heading font-bold text-md">
                    {breakdown.speedFines.toLocaleString()} INR
                  </strong>
                </div>

                {/* Red Light */}
                <div className="flex justify-between items-center p-3 bg-cyber-danger/5 border border-cyber-danger/20 rounded-xl">
                  <div>
                    <span className="font-bold text-cyber-danger block text-sm">🚦 Red Light Running</span>
                    <span className="text-[10px] text-gray-400">{breakdown.redlightCount} incidents caught</span>
                  </div>
                  <strong className="text-cyber-danger font-heading font-bold text-md">
                    {breakdown.redlightFines.toLocaleString()} INR
                  </strong>
                </div>

                {/* No Helmet */}
                <div className="flex justify-between items-center p-3 bg-purple-500/5 border border-purple-500/20 rounded-xl">
                  <div>
                    <span className="font-bold text-purple-400 block text-sm">🪖 No Helmet offenses</span>
                    <span className="text-[10px] text-gray-400">{breakdown.nohelmetCount} incidents caught</span>
                  </div>
                  <strong className="text-purple-400 font-heading font-bold text-md">
                    {breakdown.nohelmetFines.toLocaleString()} INR
                  </strong>
                </div>
              </div>

              <div className="flex justify-center mt-6">
                <button 
                  onClick={() => setShowFinesBreakdown(false)}
                  className="bg-cyber-primary text-cyber-bg hover:bg-[#0ea5e9] px-6 py-2 rounded-lg font-bold transition w-full"
                >
                  Close Audit Details
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
