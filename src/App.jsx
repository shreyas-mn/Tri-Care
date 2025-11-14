import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { initializeApp } from 'firebase/app';
import { getAuth, signInAnonymously, signInWithCustomToken, onAuthStateChanged } from 'firebase/auth';
import { getFirestore, doc, setDoc, updateDoc, onSnapshot, collection, query, orderBy, limit, serverTimestamp } from 'firebase/firestore';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, BarChart, Bar, ResponsiveContainer } from 'recharts';
import { Line as RechartsLine } from 'recharts'; 
import { Package, CheckCircle, XCircle, Clock, TrendingUp, Cpu, Bell, Lock, LogOut, DollarSign, PackageOpen, Zap, Wrench, MessageSquare, Send, Bot, Scan, X, Volume2, Mic, Settings, VolumeX, Users } from 'lucide-react';

// --- Configuration Setup (Please keep your custom keys here) ---
const FIREBASE_CONFIG = { apiKey: "AIzaSyADtUM11MICCeMVFcKzJdOtmLFbdjG4a3g", authDomain: "studio-32791505-89a74.firebaseapp.com", projectId: "studio-32791505-89a74" };
const APP_ID = 'default-app-id'; 
const GEMINI_API_KEY = "AIzaSyAvkBTFAFBBedO83riW6BsVdWHf6-QXxo0"; 
const GEMINI_API_URL = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-09-2025:generateContent?key=${GEMINI_API_KEY}`;


// Utility Functions
const getPublicPath = (collectionName) => `/artifacts/${APP_ID}/public/data/${collectionName}`;

// --- CORE FIREBASE HOOK ---
const useFirebase = () => {
    const [db, setDb] = useState(null);
    const [isAuthReady, setIsAuthReady] = useState(false);
    const [error, setError] = useState(null);

    useEffect(() => {
        let app, auth, firestore;
        try {
            app = initializeApp(FIREBASE_CONFIG);
            auth = getAuth(app);
            firestore = getFirestore(app);
            setDb(firestore);

            const attemptAuth = async () => {
                const initialAuthToken = typeof __initial_auth_token !== 'undefined' ? __initial_auth_token : null;
                if (initialAuthToken) {
                    await signInWithCustomToken(auth, initialAuthToken);
                } else {
                    await signInAnonymously(auth);
                }
            };
            attemptAuth().catch(e => {
                console.error("Firebase Sign-In Error:", e);
                setError("Firebase auth failed.");
            });

            onAuthStateChanged(auth, () => {
                setIsAuthReady(true);
            });
        } catch (e) {
            console.error("Initialization error:", e);
            setError("Failed to initialize Firebase.");
        }
    }, []);

    return { db, isAuthReady, error };
};

// --- GLOBAL STYLES & DATA ---
const COLORS = {
    primary: '#46878F', // Deep Cyan
    background: '#E0F4F7', // Light Cyan
    accent: '#7FBED9', // Pale Blue
    text: '#1F2937',
    success: '#10B981',
    failure: '#EF4444'
};
const PRODUCT_DATA = {
    // ID: { name, category, cost, slot, icon, free, imageUrl }
    napkin: { name: "Sanitary Napkins", category: "Women", cost: 5, slot: 'B1', icon: PackageOpen, free: true, imageUrl: 'https://placehold.co/100x100/46878F/E0F4F7?text=NAPKINS' },
    balm: { name: "Pain Relief Balm", category: "Senior", cost: 10, slot: 'A1', icon: Zap, free: false, imageUrl: 'https://placehold.co/100x100/EF4444/FFFFFF?text=BALM' },
    ors: { name: "ORS Packets", category: "Senior", cost: 5, slot: 'A2', icon: Zap, free: false, imageUrl: 'https://placehold.co/100x100/7FBED9/1F2937?text=ORS' },
    diaper: { name: "Baby Diapers", category: "Children", cost: 15, slot: 'C1', icon: Package, free: false, imageUrl: 'https://placehold.co/100x100/10B981/FFFFFF?text=DIAPER' },
};
const STOCK_MOCK_DATA = { napkin: 18, balm: 15, ors: 15, diaper: 10 };

const PROJECT_MEMBERS = [
    { name: "H M Chandan", usn: "[1BY23EE401]" },
    { name: "Niqhat S Kotwal", usn: "[1BY23EE402]" },
    { name: "Pradeep P Ugar", usn: "[1BY23EE403]" },
    { name: "Shreyas M N", usn: "[1BY23EE404]" },
];


// --- GEMINI API UTILITY ---
const generateContent = async (systemPrompt, userQuery) => {
    const payload = {
        contents: [{ parts: [{ text: userQuery }] }],
        tools: [{ "google_search": {} }],
        systemInstruction: { parts: [{ text: systemPrompt }] },
    };

    try {
        const response = await fetch(GEMINI_API_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        const result = await response.json();
        const text = result.candidates?.[0]?.content?.parts?.[0]?.text || "Error: Could not generate advice.";
        return text;

    } catch (error) {
        console.error("Gemini API call failed:", error);
        return "Sorry, I couldn't connect to the AI service right now.";
    }
};


// --- TTS AUDIO UTILITY (Required for Voice Feedback) ---

// Base64 to ArrayBuffer helper (required for PCM to WAV conversion)
const base64ToArrayBuffer = (base64) => {
    const binaryString = atob(base64);
    const len = binaryString.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
        bytes[i] = binaryString.charCodeAt(i);
    }
    return bytes.buffer;
};

// PCM to WAV helper (required because the API returns raw PCM audio data)
const pcmToWav = (pcm16, sampleRate = 16000) => {
    const pcmData = pcm16.buffer;
    const wavData = new ArrayBuffer(44 + pcmData.byteLength);
    const view = new DataView(wavData);
    const sampleBits = 16;
    const channelCount = 1;
    const byteRate = sampleRate * channelCount * sampleBits / 8;

    // RIFF chunk
    view.setUint32(0, 0x52494646, false); // "RIFF"
    view.setUint32(4, 36 + pcmData.byteLength, true);
    view.setUint32(8, 0x57415645, false); // "WAVE"

    // FMT chunk
    view.setUint32(12, 0x666d7420, false); // "fmt "
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true); // PCM format
    view.setUint16(22, channelCount, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, byteRate, true);
    view.setUint16(32, channelCount * sampleBits / 8, true);
    view.setUint16(34, sampleBits, true);

    // Data chunk
    view.setUint32(36, 0x64617461, false); // "data"
    view.setUint32(40, pcmData.byteLength, true);

    // Write PCM data
    const pcmBytes = new Uint8Array(pcmData);
    const wavBytes = new Uint8Array(wavData);
    wavBytes.set(pcmBytes, 44);

    return new Blob([wavData], { type: 'audio/wav' });
};

const useTTS = (isVoiceEnabled) => {
    const [audioUrl, setAudioUrl] = useState(null);
    const [audioLoading, setAudioLoading] = useState(false);
    const [isSpeaking, setIsSpeaking] = useState(false); // New state to track if audio is actively playing
    const VOICE_NAME = "Kore"; 

    const playAudio = useCallback(async (text) => {
        // --- GUARD: Exit if voice is disabled, currently loading, or speaking ---
        if (!isVoiceEnabled || isSpeaking || audioLoading) {
            if (!isVoiceEnabled) console.log("Audio skipped: Voice disabled by user.");
            else console.log("Audio skipped: Already speaking or loading.");
            return;
        }

        setAudioLoading(true);

        const audio = new Audio();
        audio.oncanplay = () => {
            audio.play().catch(e => console.log("Audio playback blocked", e));
            setIsSpeaking(true); // Set speaking status once playback starts
        };
        audio.onended = () => {
            setIsSpeaking(false); // Reset speaking status once playback ends
        };
        
        try {
            const payload = {
                contents: [{ parts: [{ text: text }] }],
                generationConfig: {
                    responseModalities: ["AUDIO"],
                    speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: VOICE_NAME } } }
                },
                model: "gemini-2.5-flash-preview-tts"
            };
            
            const apiKey = ""; 
            const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent?key=${apiKey}`;

            const response = await fetch(apiUrl, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
            
            if (!response.ok) throw new Error(`API error: ${response.statusText}`);
            
            const result = await response.json();
            const part = result?.candidates?.[0]?.content?.parts?.[0];
            const audioData = part?.inlineData?.data;
            const mimeType = part?.inlineData?.mimeType;

            if (audioData && mimeType && mimeType.startsWith("audio/")) {
                const sampleRateMatch = mimeType.match(/rate=(\d+)/);
                const sampleRate = sampleRateMatch ? parseInt(sampleRateMatch[1], 10) : 16000;
                
                const pcmData = base64ToArrayBuffer(audioData);
                const pcm16 = new Int16Array(pcmData);
                const wavBlob = pcmToWav(pcm16, sampleRate);
                const url = URL.createObjectURL(wavBlob);
                setAudioUrl(url);
                
                audio.src = url;
            } else {
                console.error("TTS response missing audio data or invalid MIME type.");
            }

        } catch (e) {
            console.error("TTS Fetch Error:", e);
        } finally {
            setAudioLoading(false);
        }
    }, [isSpeaking, audioLoading, isVoiceEnabled]); // Dependencies updated

    return { playAudio, audioLoading, isSpeaking, audioUrl }; // Export isSpeaking
}

// --- Status Indicator Component (Moved to top for global access) ---
const StatusIndicator = ({ status }) => {
    let colorClass = 'bg-gray-400';
    if (status === 'ONLINE' || status === 'EXCELLENT') {
        colorClass = 'bg-green-500';
    } else if (status === 'WARNING' || status === 'WATCH') {
        colorClass = 'bg-yellow-500';
    } else if (status === 'CRITICAL' || status === 'POOR') {
        colorClass = 'bg-red-500';
    }

    return (
        <div className={`w-3 h-3 rounded-full ${colorClass} mr-2 animate-pulse`}></div>
    );
};


// --- CHATBOT COMPONENT ---
const HealthChatbot = ({ productName, onClose }) => {
    const [messages, setMessages] = useState([
        { sender: 'bot', text: `Hi! I'm the Tri-Care Health Assistant. How can I help you use your ${productName} safely?` }
    ]);
    const [input, setInput] = useState('');
    const [loading, setLoading] = useState(false);

    const handleSend = async () => {
        if (!input.trim() || loading) return;

        const userMessage = input;
        setMessages(prev => [...prev, { sender: 'user', text: userMessage }]);
        setInput('');
        setLoading(true);

        const systemPrompt = `You are a friendly, non-diagnostic health assistant for a rural vending machine. Based on the user's query about the dispensed product, ${productName}, provide concise, general health advice or usage instructions. NEVER diagnose or suggest dosages.`;
        
        try {
            const responseText = await generateContent(systemPrompt, `I just got ${productName}. ${userMessage}`);
            setMessages(prev => [...prev, { sender: 'bot', text: responseText }]);
        } catch (e) {
            setMessages(prev => [...prev, { sender: 'bot', text: "Service error. Please check your internet connection." }]);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="fixed bottom-0 right-0 m-4 w-80 h-96 bg-white rounded-xl shadow-2xl border-t-4" style={{ borderColor: COLORS.primary, zIndex: 1000 }}>
            <div className="p-3 font-bold text-white flex items-center rounded-t-xl justify-between" style={{ backgroundColor: COLORS.primary }}>
                <div className='flex items-center'><Bot className="w-5 h-5 mr-2" /> Health Assistant ✨</div>
                <button onClick={onClose} className='p-1 rounded-full hover:bg-white/20'><X className='w-4 h-4'/></button>
            </div>
            <div className="p-3 overflow-y-auto h-64 space-y-3">
                {messages.map((msg, index) => (
                    <div key={index} className={`flex ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}>
                        <div className={`max-w-[75%] p-2 rounded-lg text-sm ${
                            msg.sender === 'user' ? 'bg-blue-100' : 'bg-gray-100'
                        }`}>
                            {msg.text}
                        </div>
                    </div>
                ))}
                {loading && <div className="text-center text-xs text-gray-500">Assistant is thinking...</div>}
            </div>
            <div className="flex p-3 border-t">
                <input 
                    type="text" 
                    value={input} 
                    onChange={(e) => setInput(e.target.value)}
                    onKeyPress={(e) => e.key === 'Enter' && handleSend()}
                    placeholder="Ask about usage..."
                    className="flex-grow p-2 border rounded-l-lg outline-none text-sm"
                    disabled={loading}
                />
                <button 
                    onClick={handleSend}
                    disabled={loading || !input.trim()}
                    className="p-2 text-white rounded-r-lg transition-colors"
                    style={{ backgroundColor: COLORS.primary }}
                >
                    <Send className="w-5 h-5" />
                </button>
            </div>
        </div>
    );
};

// --- PRODUCT INFO MODAL ---
const ProductInfoModal = ({ productName, info, onClose }) => (
    <div className="fixed inset-0 flex items-center justify-center z-50 bg-black bg-opacity-40">
        <div className="bg-white p-6 rounded-xl shadow-2xl w-full max-w-sm border-t-4" style={{ borderColor: COLORS.primary }}>
            <div className="flex justify-between items-center mb-4">
                <h3 className="text-lg font-bold" style={{ color: COLORS.primary }}>
                    Benefits of {productName} ✨
                </h3>
                <button onClick={onClose} className="p-1 rounded-full text-gray-500 hover:bg-gray-100">
                    <X className="w-5 h-5" />
                </button>
            </div>
            <p className="text-sm text-gray-700 whitespace-pre-wrap">{info}</p>
        </div>
    </div>
);

// --- PROJECT DONE DETAILS MODAL ---
const ProjectDetailsModal = ({ onClose }) => (
    <div className="fixed inset-0 flex items-center justify-center z-50 bg-black bg-opacity-40">
        <div className="bg-white p-6 rounded-xl shadow-2xl w-full max-w-md border-t-4" style={{ borderColor: COLORS.primary }}>
            <div className="flex justify-between items-center mb-4">
                <h3 className="text-xl font-bold" style={{ color: COLORS.primary }}>
                    Project Done Details <Users className='w-5 h-5 inline ml-1'/>
                </h3>
                <button onClick={onClose} className="p-1 rounded-full text-gray-500 hover:bg-gray-100">
                    <X className="w-5 h-5" />
                </button>
            </div>
            <p className="text-sm text-gray-600 mb-4">
                Project: **Tri-Care Smart Vending Machine**
            </p>
            <div className="space-y-3 max-h-60 overflow-y-auto">
                {PROJECT_MEMBERS.map((member, index) => (
                    <div key={index} className="flex justify-between border-b pb-2">
                        <span className="font-semibold text-gray-800">{member.name}</span>
                        <span className="text-sm text-gray-600">{member.usn}</span>
                    </div>
                ))}
            </div>
            <p className="text-xs text-center text-gray-500 mt-4">
                Under the Guidance of: **Prof. H D Kattimani**
            </p>
        </div>
    </div>
);


// --- 1. USER VIEW (Public Interface) ---

const UserView = ({ db, inventory, machineStatus, playAudio, isSpeaking, isVoiceEnabled, toggleVoice }) => { 
    const [statusMessage, setStatusMessage] = useState("Welcome. Select a product to view access options.");
    const [statusColor, setStatusColor] = useState(COLORS.primary);
    const [selectedProductKey, setSelectedProductKey] = useState(null);
    const [isProcessing, setIsProcessing] = useState(false);
    const [showChatbot, setShowChatbot] = useState(false);
    const [dispensedProductName, setDispensedProductName] = useState('');
    const [showProjectDetails, setShowProjectDetails] = useState(false);

    // --- New State for Dynamic Info (LLM) ---
    const [productInfo, setProductInfo] = useState('');
    const [showProductInfo, setShowProductInfo] = useState(false);
    const [isGeneratingInfo, setIsGeneratingInfo] = useState(false);
    
    // Voice prompt on selection, processing, etc.
    const handleVoicePrompt = useCallback((message) => {
        setStatusMessage(message);
        playAudio(message);
    }, [playAudio]);

    // Initial load prompt (only runs once and respects the toggle)
    useEffect(() => {
        // Ensure this only runs once and respects voice toggle
        if (isVoiceEnabled) {
             handleVoicePrompt("Welcome to the Tri-Care Smart Vending Machine. Please select a product to begin.");
        }
    }, [isVoiceEnabled]);


    const handleGenerateProductInfo = async (productKey) => {
        if (isGeneratingInfo) return;
        setIsGeneratingInfo(true);
        setShowProductInfo(true);
        setProductInfo('Generating personalized advice...');
        handleVoicePrompt(`Generating quick benefits for ${PRODUCT_DATA[productKey].name}.`);

        const productName = PRODUCT_DATA[productKey].name;
        
        const systemPrompt = `You are a public health education bot for a rural area. Provide a concise, 3-sentence summary of the main benefits and simple usage instructions for ${productName}. Use clear, accessible language.`;
        
        try {
            const responseText = await generateContent(systemPrompt, `What are the top benefits of ${productName} for a person in a rural area?`);
            setProductInfo(responseText);
        } catch (e) {
            setProductInfo("Error: Could not fetch product information.");
        } finally {
            setIsGeneratingInfo(false);
        }
    };


    const handleDispense = async (productKey, isFreeAccess = false) => {
        if (isProcessing) return;
        if (!db) {
            handleVoicePrompt("SYSTEM ERROR: Database not connected. Cannot process transaction.");
            setStatusColor(COLORS.failure);
            return; 
        }

        setIsProcessing(true);
        setSelectedProductKey(productKey);
        const product = PRODUCT_DATA[productKey];
        setDispensedProductName(product.name);
        setShowChatbot(false); // Hide chat during transaction
        setShowProductInfo(false); // Hide info during transaction

        if (inventory[productKey] <= 0) {
            handleVoicePrompt(`OUT OF STOCK: ${product.name}. Please select another item.`);
            setStatusColor(COLORS.failure);
            setIsProcessing(false);
            return;
        }

        // Mock Transaction ID based on timestamp
        const txId = Date.now().toString();

        try {
            // Step 1: Simulate Motor Activation
            handleVoicePrompt(`Activating motor for ${product.name}...`);
            setStatusColor(COLORS.accent);
            await new Promise(resolve => setTimeout(resolve, 1500));

            // Simulate IR Sensor Check (Random success/failure for demo)
            const success = Math.random() > 0.1; // 90% success rate
            let retries = 0;
            
            if (!success) {
                // Simulate Retry Logic
                handleVoicePrompt(`IR Sensor failed. Retrying dispense (Attempt 1/3)...`);
                await new Promise(resolve => setTimeout(resolve, 1500));
                retries = 1;
            }

            if (success || (retries === 1 && Math.random() > 0.5)) {
                // SUCCESS PATH
                handleVoicePrompt(`DISPENSE SUCCESS: Item dropped (Confirmed by IR Sensor). Thank you!`);
                setStatusColor(COLORS.success);
                
                // Show chatbot only for medicine/health items
                if (productKey !== 'napkin' && productKey !== 'diaper') {
                     setShowChatbot(true);
                }

                // Firebase Logging and Inventory Update
                await setDoc(doc(db, getPublicPath('transactions'), txId), {
                    timestamp: serverTimestamp(), 
                    status: 'SUCCESS',
                    slotId: product.slot,
                    product: product.name,
                    cost: isFreeAccess ? 0 : product.cost,
                    is_free_access: isFreeAccess,
                    retries: retries,
                });
                
                // --- CRITICAL FIX: Use setDoc with merge: true to update inventory ---
                const newStock = (inventory[productKey] || 1) - 1;
                await setDoc(doc(db, getPublicPath('inventory'), 'stock'), {
                    [productKey]: newStock,
                }, { merge: true }); // Use setDoc to ensure the document exists

            } else {
                // FAILURE PATH
                retries = 3; 
                handleVoicePrompt(`CRITICAL FAULT: Mechanical Jam Detected. Please request refund/assistance.`);
                setStatusColor(COLORS.failure);
                
                 await setDoc(doc(db, getPublicPath('transactions'), txId), {
                    timestamp: serverTimestamp(), 
                    status: 'FAILURE',
                    slotId: product.slot,
                    product: product.name,
                    cost: isFreeAccess ? 0 : product.cost,
                    is_free_access: isFreeAccess,
                    retries: retries,
                });
            }

            await new Promise(resolve => setTimeout(resolve, 5000));

        } catch (e) {
            console.error("Dispensing error:", e);
            handleVoicePrompt("SYSTEM ERROR. Contact Maintenance.");
            setStatusColor(COLORS.failure);
        }
        setIsProcessing(false);
        setSelectedProductKey(null);
    };

    const handleBiometricAccess = async () => {
        if (isProcessing) return;
        
        handleVoicePrompt("Scanning Fingerprint... Please wait.");
        setStatusColor(COLORS.accent);
        await new Promise(resolve => setTimeout(resolve, 2000));
        
        // Mock Biometric check (70% success)
        if (Math.random() > 0.3) {
            // Successful Biometric Auth
            handleVoicePrompt("Access Granted (Free Cycle). Dispensing Sanitary Napkins.");
            setStatusColor(COLORS.success);
            await new Promise(resolve => setTimeout(resolve, 1000));
            handleDispense('napkin', true);
        } else {
            handleVoicePrompt("Biometric Mismatch/Cycle Limit Reached. Use UPI Payment.");
            setStatusColor(COLORS.failure);
            await new Promise(resolve => setTimeout(resolve, 3000));
             handleVoicePrompt("Welcome. Select Category or Scan Fingerprint.");
             setStatusColor(COLORS.primary);
        }
    };

    const handleUpiStart = () => {
        if (!selectedProductKey) return;
        handleVoicePrompt(`Awaiting UPI Payment for ₹${PRODUCT_DATA[selectedProductKey].cost}... Please scan the QR Code.`);
        setStatusColor(COLORS.accent);
        // Change screen to UPI flow
        // The actual dispensing happens on handleUpiConfirmed click
        
    };

    const handleUpiConfirmed = () => {
        if (!selectedProductKey) return;
        if (isProcessing) return;

        handleVoicePrompt("Payment confirmed! Initiating dispense sequence.");
        setStatusColor(COLORS.success);
        
        // Immediately trigger dispense after confirmation
        handleDispense(selectedProductKey, false);
    };


    const handleProductSelect = (key) => {
        setSelectedProductKey(key);
        handleVoicePrompt(`Selected ${PRODUCT_DATA[key].name}. Choose access method below.`);
    };


    return (
        <div className="p-8 h-screen flex flex-col justify-center items-center" style={{ backgroundColor: COLORS.background, fontFamily: 'PT Sans, sans-serif' }}>
            {/* --- TOP BANNER (ATTRACTIVE HOME PAGE FEATURE) --- */}
            <div className="w-full max-w-lg bg-white rounded-t-2xl shadow-xl p-3 border-b-4 border-cyan-500 flex justify-between items-center" style={{ borderColor: COLORS.primary }}>
                <div className="flex items-center">
                    <Mic className={`w-6 h-6 mr-3 ${isProcessing ? 'animate-pulse' : 'text-gray-400'}`} style={{ color: COLORS.primary }} />
                    <h2 className="text-xl font-bold" style={{ color: COLORS.primary }}>LIVE MACHINE STATUS</h2>
                </div>
                <div className="text-right">
                     <div className="flex items-center text-sm font-semibold" style={{ color: COLORS.text }}>
                        <StatusIndicator status={machineStatus.overall} />
                        <span className='ml-1'>{machineStatus.overall}</span>
                    </div>
                    <p className='text-xs text-gray-500'>{machineStatus.message}</p>
                </div>
            </div>

            <div className="bg-white rounded-b-2xl shadow-2xl w-full max-w-lg p-6 border-x-4 border-b-4" style={{ borderColor: COLORS.primary }}>
                
                {/* Header & LCD Simulation */}
                <div className="text-center mb-4">
                    <h1 className="text-2xl font-bold" style={{ color: COLORS.primary }}>
                        Tri-Care Smart Vending Machine
                    </h1>
                    <div className="mt-3 p-3 font-mono text-lg font-bold rounded-lg shadow-inner border border-gray-300" style={{ backgroundColor: COLORS.text, color: COLORS.background }}>
                        {statusMessage}
                    </div>
                </div>
                
                {/* --- Voice & Accessibility Controls --- */}
                <div className="flex justify-between items-center mb-6 pt-2">
                     <button 
                        onClick={() => playAudio(statusMessage)}
                        disabled={isProcessing || isSpeaking}
                        className={`flex items-center p-2 text-xs font-medium rounded-lg transition-colors hover:bg-gray-100 ${isSpeaking ? 'opacity-50' : ''}`}
                        style={{ color: COLORS.primary }}
                     >
                        <Volume2 className='w-4 h-4 mr-1'/> Repeat Prompt
                     </button>
                     
                      <button 
                        onClick={() => toggleVoice()}
                        disabled={isProcessing}
                        className='flex items-center p-2 text-xs font-medium rounded-lg transition-colors hover:bg-gray-100'
                        style={{ color: COLORS.primary }}
                     >
                        {isVoiceEnabled ? <Volume2 className='w-4 h-4 mr-1'/> : <VolumeX className='w-4 h-4 mr-1'/>} 
                        Voice {isVoiceEnabled ? 'ON' : 'OFF'}
                     </button>
                     
                     <button 
                        onClick={() => setShowChatbot(prev => !prev)}
                        disabled={isProcessing}
                        className='flex items-center p-2 text-xs font-medium rounded-lg transition-colors hover:bg-gray-100'
                        style={{ color: COLORS.primary }}
                     >
                        <Bot className='w-4 h-4 mr-1'/> {showChatbot ? 'Hide Chat' : 'Help Chatbot'}
                     </button>
                </div>

                {/* --- 1. Product Selection Grid --- */}
                <div className="grid grid-cols-2 gap-4 mb-6">
                    {Object.keys(PRODUCT_DATA).map(key => {
                        const p = PRODUCT_DATA[key];
                        const isSelected = selectedProductKey === key;
                        const isAvailable = (inventory[key] || 0) > 0;
                        
                        return (
                            <button
                                key={key}
                                onClick={() => handleProductSelect(key)}
                                disabled={isProcessing || !isAvailable}
                                className={`p-4 rounded-xl shadow-md transition-all duration-200 
                                    ${isAvailable ? (isSelected ? 'ring-4 ring-offset-2' : 'hover:shadow-lg') : 'opacity-50 cursor-not-allowed'}
                                    ${isSelected ? `ring-4 ring-offset-2 ring-blue-500` : ''}`}
                                style={{ 
                                    backgroundColor: isSelected ? COLORS.accent : COLORS.background,
                                    borderColor: COLORS.primary,
                                    color: isAvailable ? COLORS.text : COLORS.failure
                                }}
                            >
                                {/* --- REALISTIC PRODUCT IMAGE --- */}
                                <img src={p.imageUrl} alt={p.name} className="w-12 h-12 mx-auto mb-1 object-cover rounded-md border" onError={(e) => { e.target.onerror = null; e.target.src = "https://placehold.co/100x100/CCCCCC/000000?text=Image"; }}/>
                                
                                <span className="font-semibold text-sm block">{p.name}</span>
                                <span className="text-xs">{p.free ? 'FREE / ₹5' : `₹${p.cost}`} ({inventory[key] || 0} left)</span>
                            </button>
                        );
                    })}
                </div>

                {/* --- Dynamic Info Button (LLM Feature) --- */}
                {selectedProductKey && (
                    <div className="text-center mb-4">
                        <button
                            onClick={() => handleGenerateProductInfo(selectedProductKey)}
                            disabled={isGeneratingInfo || isProcessing}
                            className="text-sm font-medium text-white p-3 rounded-xl transition-colors hover:opacity-90 flex items-center justify-center mx-auto"
                            style={{ backgroundColor: COLORS.primary }}
                        >
                            <MessageSquare className="w-4 h-4 mr-2" /> 
                            {isGeneratingInfo ? 'Generating Benefits...' : 'Read Product Benefits ✨ (LLM)'}
                        </button>
                    </div>
                )}


                {/* --- 2. Security & Payment Infographic --- */}
                {selectedProductKey && (
                     <div className="flex justify-around items-center p-4 bg-gray-50 rounded-xl shadow-inner border border-gray-200">
                        
                        {/* Biometric Access (Only for Napkins if selected) */}
                        {PRODUCT_DATA[selectedProductKey]?.free && selectedProductKey === 'napkin' && (
                            <div className="text-center">
                                <button 
                                    onClick={handleBiometricAccess}
                                    disabled={isProcessing}
                                    className={`p-3 rounded-full transition-transform ${isProcessing ? 'animate-pulse' : 'hover:scale-105'}`} 
                                    style={{ backgroundColor: COLORS.primary, color: COLORS.background }}
                                >
                                    <Scan className="w-8 h-8"/>
                                </button>
                                <p className="text-xs mt-1 font-medium" style={{ color: COLORS.primary }}>FREE Access (Biometric)</p>
                            </div>
                        )}
                        
                        {PRODUCT_DATA[selectedProductKey]?.free && selectedProductKey === 'napkin' && <div className="w-px h-16 bg-gray-300"></div>}

                        {/* UPI Payment (Always available after selection) */}
                        <div className="text-center">
                            <button 
                                onClick={handleUpiStart}
                                disabled={isProcessing}
                                className={`p-3 rounded-full transition-transform ${isProcessing ? 'animate-pulse' : 'hover:scale-105'}`} 
                                style={{ backgroundColor: COLORS.success, color: COLORS.background }}
                            >
                                <DollarSign className="w-8 h-8"/>
                            </button>
                            <p className="text-xs mt-1 font-medium" style={{ color: COLORS.text }}>Pay ₹{PRODUCT_DATA[selectedProductKey]?.cost} (UPI)</p>
                        </div>
                    </div>
                )}
                
                {/* --- Project Details Footer --- */}
                <div className="text-center pt-4">
                    <button onClick={() => setShowProjectDetails(true)} className="text-xs text-gray-500 hover:text-gray-700 transition duration-150 flex items-center mx-auto">
                        <Users className='w-3 h-3 mr-1'/> View Project Done Details
                    </button>
                </div>
                
            </div>
            
            {/* --- UPI QR MODAL --- */}
            {selectedProductKey && isProcessing === false && statusMessage.includes("Awaiting UPI Payment") && (
                <div className="fixed inset-0 flex items-center justify-center z-50 bg-black bg-opacity-40">
                    <div className="bg-white p-6 rounded-xl shadow-2xl w-full max-w-xs border-t-4 text-center" style={{ borderColor: COLORS.success }}>
                        <h3 className="text-lg font-bold mb-3" style={{ color: COLORS.success }}>
                            Scan UPI QR Code
                        </h3>
                        <p className="text-sm text-gray-600 mb-4">Amount: ₹{PRODUCT_DATA[selectedProductKey]?.cost}</p>
                        
                        {/* --- UPI QR CODE IMAGE --- */}
                        <img 
                            src="https://47q6yupgfl7eetkhug1zi6iax7qfstahgaf0njcmqk389g15cm-h828801762.scf.usercontent.goog/WhatsApp%20Image%202025-11-14%20at%2013.27.37_0118621d.jpg-ea56e4f6-5a6c-48b9-8229-ee5c9e532e02"
                            alt="UPI Payment QR Code"
                            className="w-48 h-48 mx-auto p-2 border-2"
                        />
                        
                        <p className="text-xs text-gray-500 mt-2">@TRICARE\_UPIBOT</p>
                        
                        <button 
                            onClick={handleUpiConfirmed} 
                            className="w-full p-3 mt-4 text-white font-bold rounded-lg transition-colors hover:bg-green-700"
                            style={{backgroundColor: COLORS.success}}
                            disabled={isProcessing}
                        >
                            Payment Completed / Dispense
                        </button>
                        
                        <button 
                            onClick={() => { setSelectedProductKey(null); setStatusMessage("Payment cancelled. Select a product to begin."); playAudio("Payment cancelled."); }}
                            className="w-full p-2 mt-2 text-gray-700 text-sm font-medium rounded-lg border border-gray-300 hover:bg-gray-100"
                        >
                            Cancel Transaction
                        </button>
                    </div>
                </div>
            )}
            
            {showChatbot && dispensedProductName && <HealthChatbot productName={dispensedProductName} onClose={() => setShowChatbot(false)} />}
            {showProductInfo && productInfo && <ProductInfoModal productName={PRODUCT_DATA[selectedProductKey].name} info={productInfo} onClose={() => setShowProductInfo(false)} />}
            {showProjectDetails && <ProjectDetailsModal onClose={() => setShowProjectDetails(false)} />}
        </div>
    );
};

// --- 2. ADMIN VIEW (Gated Dashboard) ---

const AdminView = ({ db, transactions, alerts, inventory, isAuthReady, logout }) => {
    const [actionPlan, setActionPlan] = useState("");
    const [isGenerating, setIsGenerating] = useState(false);
    
    // Hardcoded Keys for Display Mapping
    const stockKeys = { 
        napkin: "Sanitary Napkins", 
        balm: "Pain Relief Balm", 
        ors: "ORS Packets", 
        diaper: "Baby Diapers" 
    };

    // --- Predictive and Analytical Calculations (Client-Side Mock) ---
    const { lowStockAlerts, demandForecast, machineHealth } = useMemo(() => {
        let totalStock = 0;
        let lowStockAlerts = [];
        
        // 1. Stock Checks and Alerts
        for (const key in inventory) {
            const level = inventory[key] || 0;
            totalStock += level;
            
            if (level < 5 && level > 0) {
                lowStockAlerts.push({ product: stockKeys[key], level: level, type: 'CRITICAL LOW' });
            } else if (level === 0) {
                 lowStockAlerts.push({ product: stockKeys[key], level: level, type: 'OUT OF STOCK' });
            }
        }

        // 2. Failure Rate Calculation
        const totalAttempts = transactions.length;
        const faults = transactions.filter(t => t.status === 'FAILURE' && t.retries > 0);
        const failureRate = totalAttempts > 0 ? (faults.length / totalAttempts) * 100 : 0;
        const healthStatus = failureRate > 10 ? 'POOR' : failureRate > 2 ? 'WATCH' : 'EXCELLENT';
        
        // 3. Mock Demand Forecast 
        const recentSuccesses = transactions.filter(t => t.status === 'SUCCESS').length;
        const projectedSales = [
            { day: 'Day 1', sales: Math.round(recentSuccesses * 0.8), fill: COLORS.accent }, 
            { day: 'Day 2', sales: Math.round(recentSuccesses * 1.1), fill: COLORS.primary }, 
            { day: 'Day 3', sales: Math.round(recentSuccesses * 0.9), fill: COLORS.accent }
        ];

        return { 
            lowStockAlerts: lowStockAlerts, 
            demandForecast: projectedSales, 
            machineHealth: { rate: failureRate.toFixed(1), status: healthStatus, totalAttempts, faults, totalStock } 
        };
    }, [inventory, transactions]);

    // --- Gemini LLM Feature: Generate Action Plan ---
    const generateMaintenancePlan = async () => {
        setIsGenerating(true);
        setActionPlan("Generating intelligent action plan...");

        // Combine recent critical faults into a concise string for the LLM
        const faultDetails = machineHealth.faults.map(f => 
            `Fault: Slot ${f.slotId} (${f.product}), Status: ${f.status}, Retries: ${f.retries}`
        ).join('; ') || "No recent mechanical faults detected.";
        
        const restockNeeds = lowStockAlerts.map(a => 
            `${a.product} (Current Stock: ${a.level})`
        ).join('; ') || "No immediate restocking needed.";

        const systemPrompt = `You are an expert field service engineer for the Tri-Care Vending Machine. Generate a concise, prioritized 4-step action plan based on the following machine status data. Focus on critical mechanical jams first, then restocking.`;
        
        const userQuery = `Current Status: \n1. Mechanical Faults: ${faultDetails} \n2. Restock Needs: ${restockNeeds} \n\nOutput the prioritized action plan immediately.`;

        try {
            const response = await generateContent(systemPrompt, userQuery);
            setActionPlan(response);
        } catch (e) {
            setActionPlan("Error generating plan. Check connection.");
        } finally {
            setIsGenerating(false);
        }
    };


    const Card = ({ title, value, icon: Icon, className = "", children }) => (
        <div className={`bg-white p-5 rounded-xl shadow-lg border-b-4 border-cyan-800 ${className}`} style={{borderColor: COLORS.primary}}>
            <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-gray-500 uppercase">{title}</h3>
                {Icon && <Icon className="w-5 h-5" style={{ color: COLORS.primary }} />}
            </div>
            {value !== undefined && <p className="text-3xl font-extrabold mt-1 text-gray-800">{value}</p>}
            {children}
        </div>
    );

    const ChartCard = ({ title, children, span = 1 }) => (
        <div className={`bg-white p-5 rounded-xl shadow-lg border-b-4 lg:col-span-${span}`} style={{borderColor: COLORS.primary}}>
            <h3 className="text-sm font-semibold text-gray-500 uppercase mb-3">{title}</h3>
            <div style={{ width: '100%', height: 250 }}>
                {children}
            </div>
        </div>
    );

    return (
        <div className="min-h-screen p-6" style={{ backgroundColor: COLORS.background, fontFamily: 'PT Sans, sans-serif' }}>
            <div className="max-w-7xl mx-auto">
                <div className="flex justify-between items-center mb-6">
                    <h1 className="text-3xl font-bold" style={{ color: COLORS.primary }}>
                        Admin Dashboard (Predictive Analytics)
                    </h1>
                    <button onClick={logout} className="flex items-center text-sm font-medium text-white p-2 rounded-lg transition-colors hover:opacity-80" style={{backgroundColor: COLORS.failure}}>
                        <LogOut className="w-4 h-4 mr-1" /> Logout
                    </button>
                </div>

                {/* --- Row 1: Key Metrics --- */}
                <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-6">
                    <Card 
                        title="Machine Health" 
                        value={machineHealth.status} 
                        icon={Cpu} 
                        className={machineHealth.status === 'EXCELLENT' ? 'border-green-500' : 'border-red-500'}
                    />
                    <Card title="Mechanical Fault Rate" value={`${machineHealth.rate}%`} icon={Wrench}>
                        <p className="text-xs text-gray-500 mt-2">Failures / Last {machineHealth.totalAttempts} Attempts</p>
                    </Card>
                    <Card title="Active Alerts" value={alerts.length + machineHealth.faults.length + lowStockAlerts.length} icon={Bell}>
                         <p className="text-xs text-gray-500 mt-2">Cloud & Predictive Alerts</p>
                    </Card>
                    <Card title="Total Units Remaining" value={machineHealth.totalStock} icon={Package}>
                        <p className="text-xs text-gray-500 mt-2">Inventory Stock Sum</p>
                    </Card>
                </div>

                {/* --- Row 2: Charts --- */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
                    <ChartCard title="Current Stock Levels" span={1}>
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={Object.keys(inventory).map(key => ({ name: stockKeys[key], stock: inventory[key], fill: COLORS.primary }))}>
                                <CartesianGrid strokeDasharray="3 3" />
                                <XAxis dataKey="name" interval={0} angle={-25} textAnchor="end" height={50} style={{fontSize: '10px'}}/>
                                <YAxis />
                                <Tooltip />
                                <Bar dataKey="stock" />
                            </BarChart>
                        </ResponsiveContainer>
                    </ChartCard>

                    <ChartCard title="Demand Forecast (Next 3 Days)">
                         <ResponsiveContainer width="100%" height="100%">
                            <LineChart data={demandForecast}>
                                <CartesianGrid strokeDasharray="3 3" />
                                <XAxis dataKey="day" />
                                <YAxis />
                                <Tooltip />
                                <RechartsLine type="monotone" dataKey="sales" name="Projected Sales" stroke={COLORS.primary} strokeWidth={3} activeDot={{ r: 8 }} />
                            </LineChart>
                        </ResponsiveContainer>
                        <p className="text-xs text-gray-500 text-center mt-[-10px]"><TrendingUp className="inline w-3 h-3"/> AI predicts continuous demand.</p>
                    </ChartCard>
                </div>

                {/* --- Row 3: Maintenance Plan & Log --- */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    
                    {/* Gemini Action Plan */}
                    <div className="space-y-4">
                        <div className="flex justify-between items-center">
                            <h2 className="text-xl font-bold" style={{ color: COLORS.primary }}><MessageSquare className="inline w-5 h-5 mr-2"/> Action Plan ✨</h2>
                            <button 
                                onClick={generateMaintenancePlan}
                                disabled={isGenerating}
                                className={`flex items-center text-xs font-medium text-white p-2 rounded-lg transition-colors ${isGenerating ? 'opacity-60 cursor-not-allowed' : 'hover:bg-cyan-700'}`}
                                style={{ backgroundColor: COLORS.primary }}
                            >
                                {isGenerating ? 'Generating...' : 'Generate AI Plan'}
                            </button>
                        </div>
                        
                        <div className="bg-white p-4 rounded-xl shadow-lg space-y-3 min-h-[180px] max-h-[350px] overflow-y-auto border border-gray-300">
                             {actionPlan ? (
                                <p className={`whitespace-pre-wrap text-sm ${isGenerating ? 'text-gray-500 animate-pulse' : 'text-gray-800'}`}>
                                    {actionPlan}
                                </p>
                            ) : (
                                <p className="text-gray-500 text-sm p-4 text-center">Click "Generate AI Plan" to get a prioritized maintenance schedule based on current machine data.</p>
                            )}
                        </div>
                         <div className="space-y-3">
                            <h3 className="font-bold text-sm" style={{ color: COLORS.primary }}>Active Machine Faults:</h3>
                            {/* Detailed Faults/Alerts List */}
                            {[...machineHealth.faults, ...lowStockAlerts].map((alert, index) => (
                                <div key={alert.id || index} className={`flex items-start p-2 rounded-lg border text-xs
                                    ${(alert.status === 'FAILURE' || alert.type === 'MECHANICAL_JAM') ? 'bg-red-100 border-red-300' : 'bg-yellow-100 border-yellow-300'}`}
                                >
                                    {(alert.status === 'FAILURE' || alert.type === 'MECHANICAL_JAM') ? <XCircle className="w-4 h-4 text-red-600 mr-2 mt-0.5"/> : <Package className="w-4 h-4 text-yellow-600 mr-2 mt-0.5"/>}
                                    <span className="font-semibold text-gray-800">
                                        {alert.type || 'MECH. JAM'}: {alert.product || `Slot ${alert.slotId}`} - Level: {alert.level || alert.retries}
                                    </span>
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Transaction History */}
                    <div className="space-y-4">
                        <h2 className="text-xl font-bold" style={{ color: COLORS.primary }}><Clock className="inline w-5 h-5 mr-2"/> Recent Activity Log</h2>
                        <div className="bg-white p-4 rounded-xl shadow-lg space-y-2 max-h-[500px] overflow-y-auto">
                            {transactions.map((tx) => (
                                <div key={tx.id} className={`flex justify-between items-center text-sm p-2 rounded-lg ${tx.status === 'SUCCESS' ? 'bg-green-50' : 'bg-red-50'}`}>
                                    <div className="flex items-center">
                                        {tx.status === 'SUCCESS' ? <CheckCircle className="w-4 h-4 text-green-600 mr-2"/> : <XCircle className="w-4 h-4 text-red-600 mr-2"/>}
                                        <span className="font-medium">{tx.product}</span>
                                    </div>
                                    <div className="text-right">
                                        <span className="text-xs text-gray-500 block">{tx.status} {tx.is_free_access ? '(FREE)' : `(₹${tx.cost || 0})`}</span>
                                        <span className="text-xs text-gray-500 block">{new Date(tx.timestamp?.toDate ? tx.timestamp.toDate() : tx.timestamp).toLocaleTimeString()}</span>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

// --- 3. UNIFIED APP ENTRY POINT ---

const TriCareUnifiedApp = () => {
    const { db, isAuthReady, error } = useFirebase();
    const [isVoiceEnabled, setIsVoiceEnabled] = useState(true); // New state for voice toggle
    const { playAudio, audioLoading, isSpeaking } = useTTS(isVoiceEnabled); 
    const [view, setView] = useState('user'); // 'user', 'login', or 'admin'
    
    // Mock Admin Credentials (for demo purposes)
    const ADMIN_USER = 'admin';
    const ADMIN_PASS = 'bmsit'; 

    // --- Firebase Data Collection (Shared between views) ---
    // Aggressively initialize with mock data to ensure UI loads even if auth fails
    const [inventory, setInventory] = useState(STOCK_MOCK_DATA); 
    const [transactions, setTransactions] = useState([]);
    const [alerts, setAlerts] = useState([]);
    const [isDataReady, setIsDataReady] = useState(false); // New state to guard UI rendering

    const machineStatus = useMemo(() => {
        // Use local inventory data for status calculation
        const stock = inventory || {};
        let totalStock = 0;
        let lowStockCount = 0;

        for (const key in stock) {
            totalStock += stock[key];
            if (stock[key] < 5) { lowStockCount++; }
        }
        
        if (totalStock === 0) return { overall: 'CRITICAL', message: 'Machine Empty.' };
        if (lowStockCount > 0) return { overall: 'WARNING', message: `Low stock in ${lowStockCount} slot(s).` };
        
        return { overall: 'ONLINE', message: 'Ready for Transaction.' };
    }, [inventory]);

    useEffect(() => {
        if (!isAuthReady || !db) return;

        let inventoryUnsub, transactionsUnsub, alertsUnsub;
        let fetchCount = 0;
        const totalFetches = 3;

        const checkReady = () => {
            fetchCount++;
            if (fetchCount === totalFetches) {
                setIsDataReady(true);
            }
        };

        inventoryUnsub = onSnapshot(doc(db, getPublicPath('inventory'), 'stock'), (docSnapshot) => {
            if (docSnapshot.exists()) { 
                setInventory(docSnapshot.data()); 
            } else {
                setInventory(STOCK_MOCK_DATA); 
            }
            checkReady();
        }, (e) => {
            console.error("Inventory fetch error:", e);
            setInventory(STOCK_MOCK_DATA); 
            checkReady();
        });

        const qTx = query(collection(db, getPublicPath('transactions')), orderBy("timestamp", "desc"), limit(15));
        transactionsUnsub = onSnapshot(qTx, (snapshot) => {
            setTransactions(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
            checkReady();
        }, (e) => {
            console.error("Transactions fetch error:", e);
            setTransactions([]); 
            checkReady();
        });

        const qAlerts = query(collection(db, getPublicPath('alerts')), orderBy("timestamp", "desc"), limit(5));
        alertsUnsub = onSnapshot(qAlerts, (snapshot) => {
            setAlerts(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
            checkReady();
        }, (e) => {
            console.error("Alerts fetch error:", e);
            setAlerts([]);
            checkReady();
        });

        return () => {
            if (inventoryUnsub) inventoryUnsub();
            if (transactionsUnsub) transactionsUnsub();
            if (alertsUnsub) alertsUnsub();
        };
        
    }, [isAuthReady, db]);

    // --- Login Handler ---
    const handleLogin = (username, password) => {
        if (username === ADMIN_USER && password === ADMIN_PASS) {
            setView('admin');
        } else {
            alert("Invalid Credentials. Mock: U/P is admin/bmsit");
        }
    };

    const handleLogout = () => {
        setView('user');
    };
    
    // --- Initial Voice Prompt ---
    useEffect(() => {
        // Only run initial prompt if voice is enabled and auth is ready
        if (isAuthReady && isVoiceEnabled) {
            playAudio("Welcome to the Tri-Care Smart Vending Machine. Please select a product to begin.");
        }
    }, [isAuthReady, isVoiceEnabled]);


    // --- RENDER LOGIC ---
    if (error) return <div className="text-center p-8 text-red-600">Initialization Error: {error}</div>;
    
    // Use isDataReady to determine if the UI should be rendered
    if (!isDataReady) return <div className="text-center p-8 text-gray-500">Connecting to Firebase and loading data...</div>;
    
    if (view === 'admin') {
        return <AdminView db={db} transactions={transactions} alerts={alerts} inventory={inventory} isAuthReady={isAuthReady} logout={handleLogout} />;
    }
    
    if (view === 'login') {
        return (
            <LoginScreen onLogin={handleLogin} onCancel={() => setView('user')} />
        );
    }
    
    // Default or User View
    return (
        <div className="relative">
            <UserView 
                db={db} 
                inventory={inventory} 
                machineStatus={machineStatus}
                playAudio={playAudio}
                isSpeaking={isSpeaking}
                isVoiceEnabled={isVoiceEnabled}
                toggleVoice={() => setIsVoiceEnabled(prev => !prev)}
            />
            {audioLoading && (
                <div className="fixed top-4 left-4 p-2 bg-white rounded-full shadow-xl flex items-center text-sm" style={{color: COLORS.primary}}>
                    <Mic className='w-4 h-4 mr-1 animate-pulse'/> Speaking...
                </div>
            )}
            <button 
                onClick={() => setView('login')}
                className="absolute top-4 right-4 p-2 rounded-full text-white shadow-lg transition-colors hover:opacity-80"
                style={{backgroundColor: COLORS.primary}}
                title="Admin Login"
            >
                <Lock className="w-5 h-5"/>
            </button>
        </div>
    );
};


export default TriCareUnifiedApp;