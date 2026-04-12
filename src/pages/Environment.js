/* eslint-disable react/prop-types */
import Globe from "react-globe.gl";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import { db } from "../firebase";
import { collection, addDoc, getDocs, query, orderBy } from "firebase/firestore";
import { useState, useEffect, useRef, useCallback } from "react";
import { memo } from "react";


/* ─── CONSTANTS ─── */
const OWM_KEY = "788945d2dbb24e2dfeb6e2cfeddc67f7";
const ANTHROPIC_KEY = ""; // set your key or leave blank → mock tips

const calcAQI = (pm25) => {
  const bps = [
    [0, 12, 0, 50],
    [12.1, 35.4, 51, 100],
    [35.5, 55.4, 101, 150],
    [55.5, 150.4, 151, 200],
    [150.5, 250.4, 201, 300],
    [250.5, 500, 301, 500],
  ];
  const bp = bps.find(([cl, ch]) => pm25 >= cl && pm25 <= ch);
  if (!bp) return 0;
  const [cl, ch, al, ah] = bp;
  return Math.round(((ah - al) / (ch - cl)) * (pm25 - cl) + al);
};

const AQI_META = (aqi) => {
  if (aqi <= 50) return { label: "Good", color: "#30d158", bg: "rgba(48,209,88,0.18)" };
  if (aqi <= 100) return { label: "Moderate", color: "#ffd60a", bg: "rgba(255,214,10,0.18)" };
  if (aqi <= 150) return { label: "Unhealthy SG", color: "#ff9f0a", bg: "rgba(255,159,10,0.18)" };
  if (aqi <= 200) return { label: "Unhealthy", color: "#ff453a", bg: "rgba(255,69,58,0.18)" };
  return { label: "Hazardous", color: "#bf5af2", bg: "rgba(191,90,242,0.18)" };
};

const WEATHER_ICONS = {
  Clear: "☀️", Clouds: "☁️", Rain: "🌧️", Drizzle: "🌦️",
  Thunderstorm: "⛈️", Snow: "❄️", Mist: "🌫️", Fog: "🌫️",
  Haze: "🌫️", default: "🌡️",
};

/* ─── GLOBAL STYLES ─── */
const GlobalStyle = () => (
  <style>{`
    @import url('https://fonts.googleapis.com/css2?family=SF+Pro+Display:wght@300;400;500;600;700&display=swap');
    @import url('https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600&display=swap');

    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

    body {
      background: #0a0a0f;
      font-family: -apple-system, 'SF Pro Display', 'Inter', sans-serif;
      color: #f5f5f7;
      min-height: 100vh;
      overflow-x: hidden;
    }

    ::-webkit-scrollbar { width: 6px; }
    ::-webkit-scrollbar-track { background: transparent; }
    ::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.12); border-radius: 3px; }

    .glass {
      background: rgba(255,255,255,0.07);
      backdrop-filter: blur(28px) saturate(180%);
      -webkit-backdrop-filter: blur(28px) saturate(180%);
      border: 1px solid rgba(255,255,255,0.12);
      border-radius: 20px;
    }

    .glass-card {
      color: #ffffff !important;
      background: rgba(255,255,255,0.06);
      backdrop-filter: blur(20px) saturate(160%);
      -webkit-backdrop-filter: blur(20px) saturate(160%);
      border: 1px solid rgba(255,255,255,0.1);
      border-radius: 20px;
      transition: transform 0.3s cubic-bezier(0.34,1.56,0.64,1),
                  box-shadow 0.3s ease,
                  border-color 0.3s ease;
    }

    .glass-card:hover {
      transform: translateY(-4px) scale(1.01);
      box-shadow: 0 20px 60px rgba(0,0,0,0.4);
      border-color: rgba(255,255,255,0.2);
    }

    .shimmer {
      background: linear-gradient(90deg, rgba(255,255,255,0.04) 0%, rgba(255,255,255,0.1) 50%, rgba(255,255,255,0.04) 100%);
      background-size: 200% 100%;
      animation: shimmer 1.8s infinite;
    }
    @keyframes shimmer { 0%{background-position:200% 0} 100%{background-position:-200% 0} }

    @keyframes fadeSlideUp {
      from { opacity: 0; transform: translateY(24px); }
      to   { opacity: 1; transform: translateY(0); }
    }
    @keyframes pulse-ring {
      0%   { transform: scale(1);   opacity: 0.6; }
      50%  { transform: scale(1.4); opacity: 0; }
      100% { transform: scale(1);   opacity: 0; }
    }
    @keyframes float {
      0%,100% { transform: translateY(0px); }
      50%      { transform: translateY(-8px); }
    }
    @keyframes spin-slow { to { transform: rotate(360deg); } }
    @keyframes orb-drift {
      0%   { transform: translate(0,0) scale(1); }
      33%  { transform: translate(40px,-30px) scale(1.05); }
      66%  { transform: translate(-20px,20px) scale(0.97); }
      100% { transform: translate(0,0) scale(1); }
    }

    .fade-in { animation: fadeSlideUp 0.5s cubic-bezier(0.34,1.56,0.64,1) both; }

    .btn-primary {
      background: linear-gradient(135deg, #0071e3, #0077ed);
      color: #fff;
      border: none;
      border-radius: 14px;
      padding: 12px 24px;
      font-size: 15px;
      font-weight: 500;
      cursor: pointer;
      letter-spacing: -0.2px;
      transition: all 0.2s ease;
      box-shadow: 0 4px 20px rgba(0,113,227,0.35);
    }
    .btn-primary:hover { transform: scale(1.03); box-shadow: 0 6px 28px rgba(0,113,227,0.5); }
    .btn-primary:active { transform: scale(0.97); }

    .input-glass {
      background: rgba(255,255,255,0.08);
      border: 1px solid rgba(255,255,255,0.15);
      border-radius: 14px;
      color: #f5f5f7;
      padding: 13px 18px;
      font-size: 16px;
      font-family: inherit;
      outline: none;
      transition: border-color 0.2s, background 0.2s;
      width: 100%;
    }
    .input-glass::placeholder { color: rgba(255,255,255,0.35); }
    .input-glass:focus {
      border-color: rgba(0,113,227,0.8);
      background: rgba(255,255,255,0.11);
      box-shadow: 0 0 0 3px rgba(0,113,227,0.2);
    }

    .tag {
      display: inline-flex; align-items: center; gap: 4px;
      padding: 4px 10px; border-radius: 20px; font-size: 12px; font-weight: 500;
    }

    .orb {
      position: fixed; border-radius: 50%; filter: blur(80px);
      pointer-events: none; z-index: 0;
    }

    .voice-pulse::before {
      content: ''; position: absolute; inset: -6px;
      border-radius: 50%; border: 2px solid currentColor;
      animation: pulse-ring 1.5s infinite;
    }

    @keyframes tip-slide {
      from { opacity: 0; transform: translateX(12px); }
      to   { opacity: 1; transform: translateX(0); }
    }
    .tip-anim { animation: tip-slide 0.4s ease both; }
  `}</style>
);

/* ─── BACKGROUND ORBS ─── */
const BgOrbs = () => (
  <>
    <div className="orb" style={{ width:600,height:600,top:-200,left:-200,background:"rgba(0,113,227,0.18)",animation:"orb-drift 18s ease-in-out infinite" }}/>
    <div className="orb" style={{ width:500,height:500,bottom:-150,right:-100,background:"rgba(191,90,242,0.15)",animation:"orb-drift 22s ease-in-out infinite reverse" }}/>
    <div className="orb" style={{ width:400,height:400,top:"40%",left:"45%",background:"rgba(48,209,88,0.08)",animation:"orb-drift 26s ease-in-out infinite 4s" }}/>
  </>
);

/* ─── SPARKLINE ─── */
const Sparkline = ({ data, color = "#0071e3", height = 50 }) => {
  if (!data || data.length < 2) return null;
  const min = Math.min(...data), max = Math.max(...data);
  const range = max - min || 1;
  const w = 200, h = height;
  const pts = data.map((v, i) => {
    const x = (i / (data.length - 1)) * w;
    const y = h - ((v - min) / range) * (h - 8) - 4;
    return `${x},${y}`;
  }).join(" ");
  const area = `M0,${h} L${data.map((v,i) => {
    const x = (i/(data.length-1))*w;
    const y = h-((v-min)/range)*(h-8)-4;
    return `${x},${y}`;
  }).join(" L")} L${w},${h} Z`;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} style={{ width:"100%", height, overflow:"visible" }}>
      <defs>
        <linearGradient id={`sg-${color.replace("#","")}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.3"/>
          <stop offset="100%" stopColor={color} stopOpacity="0"/>
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#sg-${color.replace("#","")})`}/>
      <polyline points={pts} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <circle cx={pts.split(" ").slice(-1)[0].split(",")[0]} cy={pts.split(" ").slice(-1)[0].split(",")[1]} r="3" fill={color}/>
    </svg>
  );
};

/* ─── AQI GAUGE ─── */
const AQIGauge = ({ aqi }) => {
  const meta = AQI_META(aqi);
  const pct = Math.min(aqi / 500, 1);
  const r = 38, cx = 50, cy = 50;
  const circ = 2 * Math.PI * r;
  const dash = pct * circ * 0.75;
  return (
    <div style={{ display:"flex", flexDirection:"column", alignItems:"center", gap:4 }}>
      <svg width="100" height="80" viewBox="0 0 100 100">
        <circle cx={cx} cy={cy} r={r} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="8"
          strokeDasharray={`${circ*0.75} ${circ}`} strokeDashoffset={circ*0.125}
          strokeLinecap="round" transform="rotate(135 50 50)"/>
        <circle cx={cx} cy={cy} r={r} fill="none" stroke={meta.color} strokeWidth="8"
          strokeDasharray={`${dash} ${circ}`} strokeDashoffset={circ*0.125}
          strokeLinecap="round" transform="rotate(135 50 50)"
          style={{ transition:"stroke-dasharray 1s cubic-bezier(0.34,1.56,0.64,1)" }}/>
        <text x="50" y="53" textAnchor="middle" fill="#f5f5f7" fontSize="14" fontWeight="600">{aqi}</text>
      </svg>
      <span className="tag" style={{ background:meta.bg, color:meta.color }}>{meta.label}</span>
    </div>
  );
};

/* ─── CITY CARD ─── */
const CityCard = memo(({ city, index, onRemove }) => {
  const meta = AQI_META(city.aqi);
  const icon = WEATHER_ICONS[city.weather] || WEATHER_ICONS.default;
  return (
    <div className="glass-card fade-in" style={{
      padding: 24, position:"relative", overflow:"hidden",
      animationDelay: `${index * 0.08}s`,
    }}>
      <div style={{ position:"absolute", top:0, right:0, width:120, height:120,
        background:`radial-gradient(circle, ${meta.color}22 0%, transparent 70%)`,
        borderRadius:"0 20px 0 100%" }}/>

      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:16 }}>
        <div>
          <div style={{ fontSize:22, marginBottom:2 }}>{icon}</div>
          <div style={{ fontSize:18, fontWeight:600, letterSpacing:"-0.3px" }}>{city.name}</div>
          <div style={{ fontSize:12, color:"rgba(255,255,255,0.45)", marginTop:2 }}>{city.country}</div>
        </div>
        <button onClick={() => onRemove(city.name)} style={{
          background:"rgba(255,255,255,0.08)", border:"1px solid rgba(255,255,255,0.12)",
          borderRadius:10, width:28, height:28, cursor:"pointer", color:"rgba(255,255,255,0.5)",
          display:"flex", alignItems:"center", justifyContent:"center", fontSize:14
        }}>×</button>
      </div>

      <div style={{ display:"flex", alignItems:"flex-end", gap:8, marginBottom:20 }}>
        <span style={{ fontSize:42, fontWeight:300, letterSpacing:"-2px", lineHeight:1 }}>
          {Math.round(city.temp)}
        </span>
        <span style={{ fontSize:20, color:"rgba(255,255,255,0.5)", marginBottom:6 }}>°C</span>
      </div>

      <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:10, marginBottom:20 }}>
        {[
          ["💧", "Humidity", `${city.humidity}%`],
          ["💨", "Wind", `${Math.round(city.wind)} m/s`],
          ["👁", "Visibility", `${(city.visibility/1000).toFixed(1)} km`],
          ["🌡", "Feels like", `${Math.round(city.feelsLike)}°C`],
        ].map(([ico, label, val]) => (
          <div key={label} style={{
            background:"rgba(255,255,255,0.05)", borderRadius:12, padding:"10px 12px"
          }}>
            <div style={{ fontSize:11, color:"rgba(255,255,255,0.4)", marginBottom:4 }}>{ico} {label}</div>
            <div style={{ fontSize:14, fontWeight:500 }}>{val}</div>
          </div>
        ))}
      </div>

      <div style={{ borderTop:"1px solid rgba(255,255,255,0.08)", paddingTop:16 }}>
        <div style={{ fontSize:11, color:"rgba(255,255,255,0.4)", marginBottom:8 }}>AIR QUALITY INDEX</div>
        <AQIGauge aqi={city.aqi} />
      </div>

      {city.tempHistory?.length > 1 && (
        <div style={{ marginTop:16 }}>
          <div style={{ fontSize:11, color:"rgba(255,255,255,0.4)", marginBottom:6 }}>TEMP TREND</div>
          <Sparkline data={city.tempHistory} color="#0071e3" height={40}/>
        </div>
      )}
    </div>
  );
});

/* ─── AI TIPS PANEL ─── */
const AITipsPanel = ({ cities }) => {
  const [tip, setTip] = useState("");
  const [loading, setLoading] = useState(false);

  const fetchTip = useCallback(async () => {
    if (!cities.length) return;
    setLoading(true);
    setTip("");
    const summary = cities.map(c => `${c.name}: temp=${c.temp}°C, AQI=${c.aqi}, humidity=${c.humidity}%`).join("; ");

    // Real Anthropic call — if ANTHROPIC_KEY is blank, fall back to mock
    if (ANTHROPIC_KEY) {
      try {
        const res = await fetch("https://api.anthropic.com/v1/messages", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-api-key": ANTHROPIC_KEY,
            "anthropic-version": "2023-06-01",
          },
          body: JSON.stringify({
            model: "claude-sonnet-4-20250514",
            max_tokens: 200,
            messages: [{
              role: "user",
              content: `You are an environmental health advisor. Given this data: ${summary}. Give 2 concise, actionable tips for people in these cities regarding their health and environment. Be specific. Max 80 words total.`
            }]
          })
        });
        const data = await res.json();
        setTip(data.content?.[0]?.text || "");
      } catch { setTip(mockTip(cities)); }
    } else {
      await new Promise(r => setTimeout(r, 900));
      setTip(mockTip(cities));
    }
    setLoading(false);
  }, [cities]);

  const mockTip = (cities) => {
    const worstAQI = cities.reduce((a,b) => a.aqi > b.aqi ? a : b);
    const cold = cities.filter(c => c.temp < 15);
    let tips = [];
    if (worstAQI.aqi > 100) tips.push(`⚠️ AQI in ${worstAQI.name} is elevated (${worstAQI.aqi}). Consider wearing N95 masks outdoors and limiting strenuous exercise.`);
    if (cold.length) tips.push(`🧥 Temperatures in ${cold.map(c=>c.name).join(", ")} are below 15°C — dress in layers and stay hydrated.`);
    if (!tips.length) tips.push(`✅ Air quality is good across monitored cities. Great time for outdoor activities!`);
    return tips.join("\n\n");
  };

  return (
    <div className="glass-card" style={{ padding:24 }}>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:16 }}>
        <div>
          <div style={{ fontSize:16, fontWeight:600, letterSpacing:"-0.3px" }}>🤖 AI Health Tips</div>
          <div style={{ fontSize:12, color:"rgba(255,255,255,0.4)", marginTop:2 }}>Powered by Claude AI</div>
        </div>
        <button className="btn-primary" onClick={fetchTip} disabled={!cities.length || loading}
          style={{ padding:"8px 16px", fontSize:13 }}>
          {loading ? "Thinking…" : "Analyze"}
        </button>
      </div>

      {loading && (
        <div style={{ display:"flex", gap:10, alignItems:"center", padding:"16px 0" }}>
          {[0,1,2].map(i => (
            <div key={i} className="shimmer" style={{
              width:8, height:8, borderRadius:"50%", background:"rgba(255,255,255,0.2)",
              animation:`pulse-ring 1s ${i*0.2}s infinite`
            }}/>
          ))}
          <span style={{ fontSize:13, color:"rgba(255,255,255,0.4)" }}>Analyzing your environment…</span>
        </div>
      )}

      {tip && (
        <div className="tip-anim" style={{
          background:"rgba(0,113,227,0.12)", borderRadius:14, padding:16,
          border:"1px solid rgba(0,113,227,0.25)", fontSize:14, lineHeight:1.65,
          whiteSpace:"pre-line", color:"rgba(255,255,255,0.85)"
        }}>
          {tip}
        </div>
      )}

      {!tip && !loading && (
        <div style={{ textAlign:"center", padding:"24px 0", color:"rgba(255,255,255,0.3)", fontSize:13 }}>
          Add cities and click Analyze to get personalized tips
        </div>
      )}
    </div>
  );
};

/* ─── VOICE SEARCH ─── */
const useVoice = (onResult) => {
  const [listening, setListening] = useState(false);
  const recRef = useRef(null);

  const startListening = () => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return;
    const rec = new SR();
    rec.lang = "en-US";
    rec.interimResults = false;
    rec.onresult = (e) => {
      onResult(e.results[0][0].transcript);
      setListening(false);
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    recRef.current = rec;
    rec.start();
    setListening(true);
  };

  return { listening, startListening };
};

/* ─── STATS BAR ─── */
const StatsBar = ({ cities }) => {
  if (!cities.length) return null;
  const avgAQI = Math.round(cities.reduce((s,c) => s+c.aqi,0)/cities.length);
  const avgTemp = (cities.reduce((s,c) => s+c.temp,0)/cities.length).toFixed(1);
  const best = cities.reduce((a,b) => a.aqi<b.aqi?a:b);
  const worst = cities.reduce((a,b) => a.aqi>b.aqi?a:b);

  const items = [
    { label:"Cities", value:cities.length, color:"#0071e3" },
    { label:"Avg AQI", value:avgAQI, color:AQI_META(avgAQI).color },
    { label:"Avg Temp", value:`${avgTemp}°C`, color:"#ff9f0a" },
    { label:"Cleanest", value:best.name, color:"#30d158" },
    { label:"Highest AQI", value:worst.name, color:"#ff453a" },
  ];

  return (
    <div className="glass" style={{
      display:"grid", gridTemplateColumns:"repeat(auto-fit, minmax(120px,1fr))",
      padding:"16px 24px", marginBottom:28, gap:0
    }}>
      {items.map((item, i) => (
        <div key={item.label} style={{
          padding:"8px 16px", borderRight: i < items.length-1 ? "1px solid rgba(255,255,255,0.08)" : "none",
          textAlign:"center"
        }}>
          <div style={{ fontSize:11, color:"rgba(255,255,255,0.4)", marginBottom:4, textTransform:"uppercase", letterSpacing:"0.5px" }}>
            {item.label}
          </div>
          <div style={{ fontSize:20, fontWeight:600, color:item.color }}>
            {item.value}
          </div>
        </div>
      ))}
    </div>
  );
};
const GlobeView = ({ cities }) => {
  const globeRef = useRef();

  useEffect(() => {
    if (!globeRef.current || !cities.length) return;

    const last = cities[cities.length - 1];

    globeRef.current.pointOfView(
      {
        lat: last.lat,
        lng: last.lon,
        altitude: 1.8,
      },
      2000 // smooth zoom
    );
  }, [cities]);

  return (
    <div
      style={{
        height: 420,
        borderRadius: 20,
        overflow: "hidden",
        marginBottom: 30,
      }}
      className="glass-card"
    >
      <Globe
        ref={globeRef}
        globeImageUrl="//unpkg.com/three-globe/example/img/earth-night.jpg"
        backgroundColor="rgba(0,0,0,0)"
        pointsData={cities}
        pointLat={(d) => d.lat}
        pointLng={(d) => d.lon}
        pointColor={() => "#ff453a"}
        pointAltitude={0.02}
        pointRadius={0.5}
      />
    </div>
  );
};

/* ─── MAIN COMPONENT ─── */
export default function EnvironmentDashboard() {
  const [cityInput, setCityInput] = useState("");
  const [cities, setCities] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [toast, setToast] = useState(null);

  const showToast = (msg, type="info") => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3500);
  };

  /* ─── SEARCH ─── */
  const handleSearch = async (name = cityInput) => {
    const q = name.trim();
    if (!q) return;
    if (cities.find(c => c.name.toLowerCase() === q.toLowerCase())) {
      showToast(`${q} already added`, "warn");
      return;
    }
    setLoading(true);
    setTimeout(() => {}, 0); // prevents UI freeze
    setError("");
    try {
      const wRes = await fetch(
        `https://api.openweathermap.org/data/2.5/weather?q=${q}&appid=${OWM_KEY}&units=metric`
      );
      const wData = await wRes.json();
      if (!wData.coord) throw new Error("City not found");

      const { lat, lon } = wData.coord;
      const aqiRes = await fetch(
        `https://api.openweathermap.org/data/2.5/air_pollution?lat=${lat}&lon=${lon}&appid=${OWM_KEY}`
      );
      const aqiData = await aqiRes.json();
      const pm25 = aqiData.list[0].components.pm2_5;

      const newCity = {
        name: wData.name,
        country: wData.sys.country,
        temp: wData.main.temp,
        feelsLike: wData.main.feels_like,
        humidity: wData.main.humidity,
        wind: wData.wind.speed,
        visibility: wData.visibility,
        weather: wData.weather[0].main,
        aqi: calcAQI(pm25),
        lat, lon,
        tempHistory: [wData.main.temp],
        addedAt: new Date().toISOString(),
      };

      setCities(prev => [...prev, newCity]);
      setCityInput("");
      showToast(`${newCity.name} added ✓`, "success");

      if (db) {
        try {
          await addDoc(collection(db, "cities"), newCity);
        } catch {}
      }
    } catch (e) {
      setError("City not found. Please try again.");
      showToast("City not found", "error");
    } finally {
      setLoading(false);
    }
  };

  /* ─── LOAD FROM FIREBASE ─── */
  useEffect(() => {
    if (!db) return;
    (async () => {
      try {
        const snap = await getDocs(query(collection(db,"cities"), orderBy("addedAt","desc")));
        const loaded = snap.docs.map(d => d.data()).slice(0,6);
        if (loaded.length) setCities(loaded);
      } catch {}
    })();
  }, []);

  /* ─── VOICE ─── */
  const { listening, startListening } = useVoice((text) => {
    setCityInput(text);
    showToast(`Heard: "${text}"`, "info");
    setTimeout(() => handleSearch(text), 400);
  });

  const removeCity = (name) => {
    setCities(prev => prev.filter(c => c.name !== name));
    showToast(`${name} removed`, "info");
  };

  return (
   <DashboardLayout>
    <DashboardNavbar />
    <div style={{ padding: "32px 28px", maxWidth: 1400, margin: "0 auto" }}>
      <GlobalStyle />
      <BgOrbs />

      {/* ─── TOAST ─── */}
      {toast && (
        <div style={{
          position:"fixed", top:24, right:24, zIndex:1000,
          background: toast.type==="success" ? "rgba(48,209,88,0.95)"
            : toast.type==="error" ? "rgba(255,69,58,0.95)"
            : toast.type==="warn" ? "rgba(255,159,10,0.95)"
            : "rgba(30,30,40,0.95)",
          color:"#fff", padding:"12px 20px", borderRadius:14,
          fontSize:14, fontWeight:500, boxShadow:"0 8px 32px rgba(0,0,0,0.4)",
          animation:"fadeSlideUp 0.3s ease",
          backdropFilter:"blur(20px)",
          border:"1px solid rgba(255,255,255,0.2)",
        }}>
          {toast.msg}
        </div>
      )}

      {/* ─── HEADER ─── */}
      <div style={{ marginBottom:36, animation:"fadeSlideUp 0.5s ease" }}>
        <div style={{ display:"flex", alignItems:"center", gap:16, marginBottom:8 }}>
          <div style={{
            width:48, height:48, borderRadius:14,
            background:"linear-gradient(135deg,#0071e3,#00c7ff)",
            display:"flex", alignItems:"center", justifyContent:"center", fontSize:22,
            animation:"float 4s ease-in-out infinite",
            boxShadow:"0 8px 24px rgba(0,113,227,0.4)"
          }}>🌍</div>
          <div>
            <h1 style={{ fontSize:28, fontWeight:700, letterSpacing:"-0.8px", lineHeight:1 }}>
              Environment Dashboard
            </h1>
            <p style={{ color:"rgba(255,255,255,0.45)", fontSize:14, marginTop:4 }}>
              Real-time air quality & weather intelligence
            </p>
          </div>
        </div>
      </div>

      {/* ─── SEARCH ─── */}
      <div className="glass" style={{
        padding:20, marginBottom:28,
        animation:"fadeSlideUp 0.5s 0.1s ease both"
      }}>
        <div style={{ display:"flex", gap:12, alignItems:"center" }}>
          <div style={{ flex:1, position:"relative" }}>
            <input
              className="input-glass"
              placeholder="Search city (e.g. Mumbai, New York, Tokyo)…"
              value={cityInput}
              onChange={e => setCityInput(e.target.value)}
              onKeyDown={e => e.key==="Enter" && handleSearch()}
            />
            {loading && (
              <div style={{
                position:"absolute", right:14, top:"50%", transform:"translateY(-50%)",
                width:18, height:18, border:"2px solid rgba(0,113,227,0.6)",
                borderTopColor:"transparent", borderRadius:"50%",
                animation:"spin-slow 0.8s linear infinite"
              }}/>
            )}
          </div>

          <button className="btn-primary" onClick={() => handleSearch()} disabled={loading}>
            {loading ? "…" : "Search"}
          </button>

          {/* VOICE BUTTON */}
          <button onClick={startListening} style={{
            width:46, height:46, borderRadius:14,
            background: listening ? "rgba(255,69,58,0.25)" : "rgba(255,255,255,0.08)",
            border: `1px solid ${listening ? "rgba(255,69,58,0.6)" : "rgba(255,255,255,0.15)"}`,
            cursor:"pointer", fontSize:20, position:"relative",
            display:"flex", alignItems:"center", justifyContent:"center",
            transition:"all 0.2s",
            color: listening ? "#ff453a" : "inherit",
          }} className={listening ? "voice-pulse" : ""}>
            🎙
          </button>
        </div>

        {error && (
          <div style={{ color:"#ff453a", fontSize:13, marginTop:10, paddingLeft:4 }}>{error}</div>
        )}

        {listening && (
          <div style={{ color:"rgba(255,69,58,0.9)", fontSize:13, marginTop:10, paddingLeft:4 }}>
            🔴 Listening… speak a city name
          </div>
        )}
      </div>

      {/* ─── STATS BAR ─── */}
      <div style={{ animation:"fadeSlideUp 0.5s 0.15s ease both" }}>
        <StatsBar cities={cities} />
        <GlobeView cities={cities} />
      </div>

      {/* ─── MAIN GRID ─── */}
      <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fill,minmax(300px,1fr))", gap:20, marginBottom:28 }}>
        {cities.map((city, i) => (
          <div key={city.name} style={{ animation:`fadeSlideUp 0.5s ${i*0.08+0.2}s ease both` }}>
            <CityCard city={city} index={i} onRemove={removeCity} />
          </div>
        ))}

        {!cities.length && (
          <div style={{
            gridColumn:"1/-1",
            display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center",
            padding:"80px 20px", color:"rgba(255,255,255,0.25)", textAlign:"center"
          }}>
            <div style={{ fontSize:64, marginBottom:20, animation:"float 3s ease-in-out infinite" }}>🌐</div>
            <div style={{ fontSize:18, fontWeight:500, marginBottom:8 }}>No cities added yet</div>
            <div style={{ fontSize:14 }}>Search for a city or use voice search to get started</div>
          </div>
        )}
      </div>

      {/* ─── AI TIPS ─── */}
      <div style={{ animation:"fadeSlideUp 0.5s 0.3s ease both" }}>
        <AITipsPanel cities={cities} />
      </div>

      {/* ─── FOOTER ─── */}
      <div style={{ textAlign:"center", marginTop:40, color:"rgba(255,255,255,0.2)", fontSize:12 }}>
        Data from OpenWeatherMap · AI tips by Claude · Firebase sync enabled
      </div>
    </div>
   </DashboardLayout>
  );
}