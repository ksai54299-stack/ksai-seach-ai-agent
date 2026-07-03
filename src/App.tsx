import React, { useState, useEffect, useRef } from "react";
import { ChatSession, Message, AssistantMode } from "./types";
import Sidebar from "./components/Sidebar";
import MessageItem from "./components/MessageItem";
import logoUrl from "./assets/images/ksai_star_logo_1782998544239.jpg";
import { 
  Sparkles, Code, Globe, Compass, Binary, Menu, 
  Send, RefreshCw, AlertCircle, Trash2, HelpCircle, ArrowRight, Lock,
  Mic, MicOff, Volume2, VolumeX, Mail, CheckCircle, X, Users, ClipboardList, Database
} from "lucide-react";

// Predefined metadata or local mock placeholders for enterprise configuration
const METADATA = {
  userEmail: "ksai54299@gmail.com",
  localTime: "2026-07-02T05:18:01-07:00",
};

export default function App() {
  const [user, setUser] = useState<{ name: string; email: string; picture: string; token: string } | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
   const [input, setInput] = useState("");
  const [activeMode, setActiveMode] = useState<AssistantMode>("general");
  const [temperature, setTemperature] = useState(0.7);
  const [isGenerating, setIsGenerating] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  
  const [isVerified, setIsVerified] = useState(false);
  const [verificationError, setVerificationError] = useState<string | null>(null);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, number>>({});
  const [verifyName, setVerifyName] = useState("");
  const [verifyAge, setVerifyAge] = useState("");
  const [verifyInternet, setVerifyInternet] = useState("");
  const [isSubmittingVerification, setIsSubmittingVerification] = useState(false);
  const [showSubmissionsModal, setShowSubmissionsModal] = useState(false);
  const [submissions, setSubmissions] = useState<any[]>([]);
  const [isLoadingSubmissions, setIsLoadingSubmissions] = useState(false);
  const [showSmtpSetupModal, setShowSmtpSetupModal] = useState(false);
  const [isTestingSmtp, setIsTestingSmtp] = useState(false);
  const [smtpTestResult, setSmtpTestResult] = useState<{ success: boolean; message: string } | null>(null);
  
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const recognitionRef = useRef<any>(null);

  const speakText = (text: string) => {
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      
      const cleanContent = text
        .replace(/[*_#`~\[\]()\-]/g, " ") // replace markdown styling syntax
        .replace(/<[^>]*>/g, "") // strip html tags if any
        .replace(/\s+/g, " ") // collapse whitespace
        .trim();

      if (!cleanContent) {
        setIsSpeaking(false);
        return;
      }

      const utterance = new SpeechSynthesisUtterance(cleanContent);
      
      // Select a sweet, friendly, natural female voice if available
      const voices = window.speechSynthesis.getVoices();
      const preferredNames = [
        "Google US English", // Extremely pleasant natural voice
        "Samantha",          // macOS/iOS high-quality warm voice
        "Microsoft Zira",    // Windows standard friendly female voice
        "Microsoft Aria",    // Windows modern pleasant voice
        "Aria",
        "Zira",
        "Samantha",
      ];
      
      let selectedVoice = null;
      for (const name of preferredNames) {
        const found = voices.find(v => v.name.toLowerCase().includes(name.toLowerCase()));
        if (found) {
          selectedVoice = found;
          break;
        }
      }
      
      if (!selectedVoice) {
        // Fallback to any English female voice or any English voice
        selectedVoice = voices.find(v => 
          v.lang.toLowerCase().startsWith("en") && 
          (v.name.toLowerCase().includes("female") || v.name.toLowerCase().includes("zira") || v.name.toLowerCase().includes("samantha") || v.name.toLowerCase().includes("google") || v.name.toLowerCase().includes("aria"))
        ) || voices.find(v => v.lang.toLowerCase().startsWith("en")) || voices[0];
      }

      if (selectedVoice) {
        utterance.voice = selectedVoice;
      }
      
      // Sweet & Friendly voice parameters
      utterance.pitch = 1.15; // Slightly higher pitch for a warmer, friendly, and sweeter sound
      utterance.rate = 0.98;  // A tiny bit slower than default for absolute clarity and friendly pacing
      utterance.volume = 1.0;
      
      utterance.onend = () => {
        setIsSpeaking(false);
      };

      utterance.onerror = (e) => {
        // Ignore expected interruption or cancellation errors
        if (e.error !== "interrupted" && e.error !== "canceled") {
          console.warn("Speech synthesis notice:", e.error);
        }
        setIsSpeaking(false);
      };

      setIsSpeaking(true);
      window.speechSynthesis.speak(utterance);
    } else {
      console.warn("Text-to-speech not supported in this browser.");
    }
  };

  const stopSpeaking = () => {
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
    }
  };

  // Load authenticated user from localStorage on mount
  useEffect(() => {
    try {
      const savedUser = localStorage.getItem("ksai_auth_user");
      if (savedUser) {
        setUser(JSON.parse(savedUser));
        const verified = localStorage.getItem("ksai_auth_verified");
        if (verified === "true") {
          setIsVerified(true);
        }
      }
    } catch (e) {
      console.error("Failed to parse saved user:", e);
    } finally {
      setAuthLoading(false);
    }
  }, []);

  // Listen to Google Sign-In popup completion message
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      const origin = event.origin;
      // Accept message from same-origin or preview run.app instances
      if (!origin.endsWith(".run.app") && !origin.includes("localhost") && !origin.includes("0.0.0.0")) {
        return;
      }

      if (event.data?.type === "GOOGLE_AUTH_SUCCESS") {
        const userData = event.data.user;
        setUser(userData);
        localStorage.setItem("ksai_auth_user", JSON.stringify(userData));
        setAuthError(null);
      }
    };
    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, []);

  // Handlers for Google Login/Logout/Demo
  const handleGoogleSignIn = async () => {
    setAuthError(null);
    try {
      const res = await fetch("/api/auth/google/url");
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(
          errData.error || 
          "Google Client ID is missing. Please make sure GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are defined in the Settings > Secrets."
        );
      }
      const { url } = await res.json();

      const width = 500;
      const height = 660;
      const left = window.screen.width / 2 - width / 2;
      const top = window.screen.height / 2 - height / 2;
      const popup = window.open(
        url,
        "ksai_google_oauth",
        `width=${width},height=${height},top=${top},left=${left},scrollbars=yes,resizable=yes`
      );

      if (!popup) {
        setAuthError("Popup blocker detected. Please allow popups for this site to complete your Google Sign-In.");
      }
    } catch (err: any) {
      console.error("Initiating Google Sign-In failed:", err);
      setAuthError(err.message || "Could not start Google Sign-In. Verify server configuration.");
    }
  };

  const handleDemoSignIn = () => {
    const demoUser = {
      name: "Sai Krish Guest",
      email: "guest@ksaisearch.demo",
      picture: "https://www.gravatar.com/avatar/placeholder?d=mp",
      token: "demo_bypass_token"
    };
    setUser(demoUser);
    localStorage.setItem("ksai_auth_user", JSON.stringify(demoUser));
    setAuthError(null);
  };

  const handleLogout = () => {
    setUser(null);
    setIsVerified(false);
    setSelectedAnswers({});
    setVerifyName("");
    setVerifyAge("");
    setVerifyInternet("");
    setVerificationError(null);
    localStorage.removeItem("ksai_auth_user");
    localStorage.removeItem("ksai_auth_verified");
  };

  const fetchSubmissions = async () => {
    if (!user?.email) return;
    setIsLoadingSubmissions(true);
    try {
      const response = await fetch(`/api/submissions?email=${encodeURIComponent(user.email)}`);
      const data = await response.json();
      if (response.ok && data.success) {
        setSubmissions(data.submissions || []);
      } else {
        setSubmissions([]);
      }
    } catch (err) {
      console.error("Failed to fetch submissions:", err);
    } finally {
      setIsLoadingSubmissions(false);
    }
  };

  const handleClearSubmissions = async () => {
    if (!user?.email) return;
    if (!window.confirm("Are you sure you want to clear your logged submissions? This action cannot be undone.")) {
      return;
    }
    try {
      const response = await fetch("/api/clear-submissions", { 
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: user.email })
      });
      const data = await response.json();
      if (response.ok && data.success) {
        setSubmissions([]);
      } else {
        alert(data.error || "Failed to clear submissions");
      }
    } catch (err) {
      console.error("Failed to clear submissions:", err);
    }
  };

  useEffect(() => {
    if (showSubmissionsModal) {
      fetchSubmissions();
    }
  }, [showSubmissionsModal]);

  const toggleListening = () => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      alert("Voice input is not supported in this browser. Please try using Google Chrome, Safari, or Microsoft Edge.");
      return;
    }

    if (isListening) {
      if (recognitionRef.current) {
        recognitionRef.current.stop();
      }
      setIsListening(false);
      return;
    }

    try {
      const recognition = new SpeechRecognition();
      recognition.continuous = false;
      recognition.interimResults = false;
      recognition.lang = "en-US";

      recognition.onstart = () => {
        setIsListening(true);
        stopSpeaking();
      };

      recognition.onerror = (event: any) => {
        console.error("Speech recognition error:", event.error);
        setIsListening(false);
        if (event.error === "not-allowed") {
          alert("Microphone permission was blocked or denied.\n\nTip: Since this application is currently running inside an iframe preview, browsers sometimes restrict microphone access.\n\nTo fix this easily:\n1. Click 'Open in new tab' at the top-right of the screen to open the app fully.\n2. Ensure you grant microphone access in your browser address bar when prompted.");
        }
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognition.onresult = (event: any) => {
        const transcript = event.results[0][0].transcript;
        if (transcript) {
          if (autoSpeak) {
            setInput(transcript);
            handleSendMessage(transcript);
          } else {
            setInput((prev) => {
              const trimmed = prev.trim();
              return trimmed ? `${trimmed} ${transcript}` : transcript;
            });
          }
        }
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch (err) {
      console.error("Failed to start Speech Recognition:", err);
      setIsListening(false);
    }
  };

  // Clean up speech engine on unmount
  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        recognitionRef.current.stop();
      }
      if ("speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  // Load chats from localStorage on mount
  useEffect(() => {
    try {
      const saved = localStorage.getItem("ksai_search_sessions");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setSessions(parsed);
          setActiveSessionId(parsed[0].id);
          setActiveMode(parsed[0].mode);
        }
      }
    } catch (e) {
      console.error("Error reading sessions from localStorage:", e);
    }
  }, []);

  // Save chats to localStorage on change
  useEffect(() => {
    if (sessions.length > 0) {
      localStorage.setItem("ksai_search_sessions", JSON.stringify(sessions));
    } else {
      localStorage.removeItem("ksai_search_sessions");
    }
  }, [sessions]);

  // Auto-scroll to bottom of chat
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [sessions, isGenerating]);

  // Handle textarea auto-resize
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 200)}px`;
    }
  }, [input]);

  // Sync mode state with active session mode
  const handleSelectSession = (id: string) => {
    setActiveSessionId(id);
    const session = sessions.find((s) => s.id === id);
    if (session) {
      setActiveMode(session.mode);
    }
  };

  const handleCreateSession = (mode: AssistantMode = "general") => {
    const newSessionId = Date.now().toString();
    const newSession: ChatSession = {
      id: newSessionId,
      title: `New Chat (${mode === "general" ? "Ksai Search" : mode.toUpperCase()})`,
      messages: [],
      mode: mode,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    setSessions((prev) => [newSession, ...prev]);
    setActiveSessionId(newSessionId);
    setActiveMode(mode);
  };

  const handleDeleteSession = (id: string) => {
    setSessions((prev) => prev.filter((s) => s.id !== id));
    if (activeSessionId === id) {
      const remaining = sessions.filter((s) => s.id !== id);
      if (remaining.length > 0) {
        setActiveSessionId(remaining[0].id);
        setActiveMode(remaining[0].mode);
      } else {
        setActiveSessionId(null);
      }
    }
  };

  const handleRenameSession = (id: string, newTitle: string) => {
    setSessions((prev) =>
      prev.map((s) => (s.id === id ? { ...s, title: newTitle, updatedAt: new Date().toISOString() } : s))
    );
  };

  const handleClearAllSessions = () => {
    setSessions([]);
    setActiveSessionId(null);
  };

  const handleModeChange = (mode: AssistantMode) => {
    setActiveMode(mode);
    // If we have an active session, update its mode
    if (activeSessionId) {
      setSessions((prev) =>
        prev.map((s) =>
          s.id === activeSessionId
            ? { ...s, mode, updatedAt: new Date().toISOString() }
            : s
        )
      );
    }
  };

  // Submit current input query
  const handleSendMessage = async (textToSend?: string) => {
    const queryText = (textToSend || input).trim();
    if (!queryText || isGenerating) return;

    // Stop speaking if something is playing
    stopSpeaking();

    // Reset input field if we sent the message from the main input
    if (!textToSend) {
      setInput("");
    }

    // Identify/Create target session
    let targetSessionId = activeSessionId;
    let currentSession = sessions.find((s) => s.id === activeSessionId);

    if (!currentSession) {
      const newSessionId = Date.now().toString();
      const newSession: ChatSession = {
        id: newSessionId,
        title: queryText.length > 35 ? queryText.substring(0, 35) + "..." : queryText,
        messages: [],
        mode: activeMode,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      setSessions((prev) => [newSession, ...prev]);
      setActiveSessionId(newSessionId);
      currentSession = newSession;
      targetSessionId = newSessionId;
    }

    // Create user message object
    const userMsg: Message = {
      id: Date.now().toString(),
      role: "user",
      content: queryText,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    };

    // Update state synchronously with user message
    setSessions((prev) =>
      prev.map((s) => {
        if (s.id === targetSessionId) {
          const isFirstMessage = s.messages.length === 0;
          return {
            ...s,
            messages: [...s.messages, userMsg],
            updatedAt: new Date().toISOString(),
            title: isFirstMessage
              ? queryText.length > 35
                ? queryText.substring(0, 35) + "..."
                : queryText
              : s.title,
          };
        }
        return s;
      })
    );

    setIsGenerating(true);

    try {
      // Gather conversation history from state
      const updatedSession = sessions.find((s) => s.id === targetSessionId) || currentSession;
      const historyToSend = [...updatedSession.messages, userMsg].map((m) => ({
        role: m.role,
        content: m.content,
      }));

      // Call our secure full-stack backend
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messages: historyToSend,
          mode: activeMode,
          temperature,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || "Failed to receive response from KSAI Search AI.");
      }

      // Read response body stream for real-time text delivery
      const reader = response.body?.getReader();
      const decoder = new TextDecoder("utf-8");
      if (!reader) {
        throw new Error("Response body is not readable.");
      }

      // Pre-create the assistant message in local state
      const assistantMsgId = (Date.now() + 1).toString();
      const assistantMsg: Message = {
        id: assistantMsgId,
        role: "assistant",
        content: "",
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      };

      setSessions((prev) =>
        prev.map((s) => {
          if (s.id === targetSessionId) {
            return {
              ...s,
              messages: [...s.messages, assistantMsg],
              updatedAt: new Date().toISOString(),
            };
          }
          return s;
        })
      );

      let accumulatedText = "";
      let accumulatedGrounding = null;
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || ""; // keep any incomplete line in the buffer

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed || !trimmed.startsWith("data: ")) continue;

          const dataStr = trimmed.slice(6);
          if (dataStr === "[DONE]") continue;

          try {
            const parsed = JSON.parse(dataStr);
            if (parsed.error) {
              throw new Error(parsed.error);
            }
            if (parsed.text) {
              accumulatedText += parsed.text;
              
              setSessions((prev) =>
                prev.map((s) => {
                  if (s.id === targetSessionId) {
                    return {
                      ...s,
                      messages: s.messages.map((m) =>
                        m.id === assistantMsgId ? { ...m, content: accumulatedText } : m
                      ),
                    };
                  }
                  return s;
                })
              );
            }
            if (parsed.grounding) {
              accumulatedGrounding = parsed.grounding;
              setSessions((prev) =>
                prev.map((s) => {
                  if (s.id === targetSessionId) {
                    return {
                      ...s,
                      messages: s.messages.map((m) =>
                        m.id === assistantMsgId ? { ...m, grounding: accumulatedGrounding } : m
                      ),
                    };
                  }
                  return s;
                })
              );
            }
          } catch (e: any) {
            console.warn("Failed to parse SSE line:", trimmed, e);
          }
        }
      }

      // If Auto-Speak (Voice-to-Voice) mode is active, read the text aloud!
      if (autoSpeak && accumulatedText) {
        speakText(accumulatedText);
      }
    } catch (err: any) {
      console.error("Communication error with KSAI Search AI backend:", err);
      const errorMsg: Message = {
        id: (Date.now() + 1).toString(),
        role: "assistant",
        content: err.message || "Unable to reach KSAI Search AI service. Please make sure that your server is running and your GEMINI_API_KEY environment variable is configured in the AI Studio Settings panel.",
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        error: true,
      };

      setSessions((prev) =>
        prev.map((s) => {
          if (s.id === targetSessionId) {
            return {
              ...s,
              messages: [...s.messages, errorMsg],
              updatedAt: new Date().toISOString(),
            };
          }
          return s;
        })
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  const activeSession = sessions.find((s) => s.id === activeSessionId);

  // Quick Starter Prompts matching each Assistant Mode
  const STARTER_PROMPTS = [
    {
      mode: "general" as AssistantMode,
      title: "Ksai Search",
      desc: "Describe quantum computing in simple language.",
      prompt: "Explain quantum computing in simple terms for a beginner, using a simple analogy.",
      accent: "border-indigo-500/30 hover:border-indigo-400 hover:bg-indigo-950/20 hover:shadow-indigo-500/10 hover:shadow-lg",
      badge: "bg-indigo-500/20 text-indigo-300 border-indigo-500/40",
    },
    {
      mode: "code" as AssistantMode,
      title: "Coding Help",
      desc: "TypeScript array filters helper.",
      prompt: "Can you write a clean, well-commented TypeScript utility function that removes duplicate objects from an array based on a specific property value?",
      accent: "border-emerald-500/30 hover:border-emerald-400 hover:bg-emerald-950/20 hover:shadow-emerald-500/10 hover:shadow-lg",
      badge: "bg-emerald-500/20 text-emerald-300 border-emerald-500/40",
    },
    {
      mode: "search" as AssistantMode,
      title: "Live Web Search",
      desc: "Latest deep space exploration milestones.",
      prompt: "What are the most recent major discoveries or milestones in deep space exploration within the past few months? Please search the web and provide direct source citations.",
      accent: "border-cyan-500/30 hover:border-cyan-400 hover:bg-cyan-950/20 hover:shadow-cyan-500/10 hover:shadow-lg",
      badge: "bg-cyan-500/20 text-cyan-300 border-cyan-500/40",
    },
    {
      mode: "creative" as AssistantMode,
      title: "Creative Writing",
      desc: "Draft a polite email asking for extensions.",
      prompt: "Please draft a highly polite, professional email to a project manager requesting a 3-day extension on a software delivery deadline. Include clear, realistic reasons.",
      accent: "border-pink-500/30 hover:border-pink-400 hover:bg-pink-950/20 hover:shadow-pink-500/10 hover:shadow-lg",
      badge: "bg-pink-500/20 text-pink-300 border-pink-500/40",
    },
    {
      mode: "math" as AssistantMode,
      title: "Math Step-by-Step",
      desc: "Solve step-by-step quadratic equation.",
      prompt: "Solve the quadratic equation 2x^2 - 11x + 15 = 0 step-by-step. Show all factoring or quadratic formula work clearly with explanation of each step.",
      accent: "border-amber-500/30 hover:border-amber-400 hover:bg-amber-950/20 hover:shadow-amber-500/10 hover:shadow-lg",
      badge: "bg-amber-500/20 text-amber-300 border-amber-500/40",
    },
  ];

  // Map active mode to clean, modern mode-specific color themes
  const getThemeClasses = () => {
    switch (activeMode) {
      case "code":
        return {
          glow: "from-emerald-500/15 via-teal-500/5 to-transparent",
          border: "border-slate-850 focus-within:border-emerald-500/50 focus-within:ring-emerald-500/10",
          text: "text-emerald-400",
          bgGradient: "from-emerald-400 to-emerald-500",
          btn: "bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm shadow-emerald-950/10",
          accentColor: "emerald"
        };
      case "search":
        return {
          glow: "from-blue-500/15 via-indigo-500/5 to-transparent",
          border: "border-slate-850 focus-within:border-blue-500/50 focus-within:ring-blue-500/10",
          text: "text-blue-400",
          bgGradient: "from-blue-400 to-blue-500",
          btn: "bg-blue-600 hover:bg-blue-500 text-white shadow-sm shadow-blue-950/10",
          accentColor: "blue"
        };
      case "creative":
        return {
          glow: "from-pink-500/15 via-purple-500/5 to-transparent",
          border: "border-slate-850 focus-within:border-pink-500/50 focus-within:ring-pink-500/10",
          text: "text-pink-400",
          bgGradient: "from-pink-400 to-pink-500",
          btn: "bg-pink-600 hover:bg-pink-500 text-white shadow-sm shadow-pink-950/10",
          accentColor: "pink"
        };
      case "math":
        return {
          glow: "from-amber-500/15 via-orange-500/5 to-transparent",
          border: "border-slate-850 focus-within:border-amber-500/50 focus-within:ring-amber-500/10",
          text: "text-amber-400",
          bgGradient: "from-amber-400 to-amber-500",
          btn: "bg-amber-600 hover:bg-amber-500 text-white shadow-sm shadow-amber-950/10",
          accentColor: "amber"
        };
      default:
        return {
          glow: "from-indigo-500/15 via-purple-500/5 to-transparent",
          border: "border-slate-850 focus-within:border-indigo-500/50 focus-within:ring-indigo-500/10",
          text: "text-indigo-400",
          bgGradient: "from-indigo-400 to-purple-500",
          btn: "bg-indigo-600 hover:bg-indigo-500 text-white shadow-sm shadow-indigo-950/10",
          accentColor: "indigo"
        };
    }
  };

  const theme = getThemeClasses();

  if (authLoading) {
    return (
      <div className="flex flex-col h-screen bg-slate-950 font-sans text-slate-100 items-center justify-center relative overflow-hidden">
        <div className="relative flex flex-col items-center space-y-4 z-10">
          <div className="relative w-16 h-16">
            <img src={logoUrl} alt="Logo" className="relative w-16 h-16 rounded-2xl object-cover border border-slate-850 shadow-md" />
          </div>
          <div className="flex items-center gap-2">
            <RefreshCw size={16} className="text-slate-400 animate-spin" />
            <span className="text-xs font-mono text-slate-400 tracking-wider">Establishing Session...</span>
          </div>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex flex-col min-h-screen bg-[#06030e] bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-[#110729] via-[#04020a] to-[#010103] font-sans text-slate-100 items-center justify-center p-4 relative overflow-hidden">
        {/* Soft, rich multi-colored ambient glows */}
        <div className="absolute top-[-10%] right-[-10%] w-[60%] h-[60%] rounded-full bg-gradient-to-tr from-purple-500/10 via-pink-500/5 to-transparent opacity-70 blur-[130px] pointer-events-none animate-pulse" style={{ animationDuration: "8s" }}></div>
        <div className="absolute bottom-[-15%] left-[-10%] w-[60%] h-[60%] rounded-full bg-gradient-to-bl from-indigo-500/10 via-purple-900/10 to-transparent opacity-60 blur-[140px] pointer-events-none"></div>

        {/* Clean, minimalist cosmic card container */}
        <div className="relative max-w-md w-full bg-[#090516]/95 border border-purple-950/45 p-8 md:p-10 rounded-2xl shadow-[0_0_50px_rgba(139,92,246,0.15)] space-y-6 flex flex-col items-center text-center overflow-hidden">
          
          {/* Decorative multi-color top border line */}
          <div className="absolute top-0 inset-x-0 h-[3px] bg-gradient-to-r from-indigo-500 via-purple-500 to-pink-500"></div>

          {/* Simple, crisp logo indicator */}
          <div className="relative group">
            <div className="absolute -inset-1 rounded-2xl bg-gradient-to-r from-indigo-500 to-purple-500 opacity-35 blur-sm transition duration-300 group-hover:opacity-60"></div>
            <img
              src={logoUrl}
              alt="KSAI Search AI Logo"
              className="relative w-16 h-16 rounded-2xl object-cover border border-purple-500/30 shadow-md transition-transform duration-300 group-hover:scale-105"
              referrerPolicy="no-referrer"
            />
          </div>

          {/* Simple, professional headers */}
          <div className="space-y-2">
            <h1 className="text-2xl font-bold tracking-tight text-white bg-clip-text bg-gradient-to-b from-white via-slate-100 to-slate-300">
              KSAI Search AI
            </h1>
            <p className="text-[10px] text-purple-300 font-bold tracking-widest uppercase font-mono bg-gradient-to-r from-purple-500/10 via-indigo-500/10 to-pink-500/10 px-3.5 py-1 rounded-full border border-purple-500/30 inline-block shadow-[0_0_15px_rgba(168,85,247,0.1)]">
              Cognitive Search Suite
            </p>
          </div>

          {/* Minimalist Profile Details Card for Founder Sai Krish with beautifully themed options */}
          <div className="p-4 bg-[#0c0720]/50 rounded-xl border border-purple-950/40 text-left space-y-2.5 text-slate-300 w-full">
            <div className="flex items-center gap-1.5 border-b border-purple-950/30 pb-1.5">
              <span className="text-purple-400 text-xs animate-ping">●</span>
              <span className="text-[10px] font-bold text-slate-400 tracking-wider font-mono uppercase">FOUNDER & DEVELOPER</span>
            </div>
            <p className="text-[11px] leading-relaxed font-sans text-slate-400">
              Sai Krish is the founder of KSAI Search AI Agent. Sai Krish is a young, creative professional from Parigi, India, passionate about Video Editing, Website Design, and Artificial Intelligence.
            </p>
            <div className="grid grid-cols-3 gap-2 pt-1">
              <a
                href="https://www.instagram.com/stylish_boy_saikrish/"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[9px] text-center font-bold font-mono py-1.5 bg-pink-950/10 hover:bg-pink-950/30 border border-pink-500/30 hover:border-pink-500 rounded-lg text-pink-300 transition-all text-ellipsis overflow-hidden whitespace-nowrap shadow-[0_2px_8px_rgba(236,72,153,0.05)] hover:shadow-[0_2px_12px_rgba(236,72,153,0.15)] hover:scale-[1.03]"
              >
                Instagram
              </a>
              <a
                href="https://www.linkedin.com/in/stylish-boy-sai-krish-world-28574a419/"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[9px] text-center font-bold font-mono py-1.5 bg-blue-950/10 hover:bg-blue-950/30 border border-blue-500/30 hover:border-blue-500 rounded-lg text-blue-300 transition-all text-ellipsis overflow-hidden whitespace-nowrap shadow-[0_2px_8px_rgba(59,130,246,0.05)] hover:shadow-[0_2px_12px_rgba(59,130,246,0.15)] hover:scale-[1.03]"
              >
                LinkedIn
              </a>
              <a
                href="https://stylishboysaikrish.blogspot.com/"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[9px] text-center font-bold font-mono py-1.5 bg-emerald-950/10 hover:bg-emerald-950/30 border border-emerald-500/30 hover:border-emerald-500 rounded-lg text-emerald-300 transition-all text-ellipsis overflow-hidden whitespace-nowrap shadow-[0_2px_8px_rgba(16,185,129,0.05)] hover:shadow-[0_2px_12px_rgba(16,185,129,0.15)] hover:scale-[1.03]"
                title="stylishboysaikrish.blogspot.com"
              >
                Website
              </a>
            </div>
          </div>

          {/* Error Message */}
          {authError && (
            <div className="flex items-start gap-2 p-3 bg-red-950/20 border border-red-900/40 rounded-lg text-red-200 text-xs text-left w-full leading-normal">
              <AlertCircle size={14} className="text-red-400 flex-shrink-0 mt-0.5" />
              <p className="font-medium">{authError}</p>
            </div>
          )}

          {/* Minimalist Login & Guest Controls */}
          <div className="space-y-3.5 w-full">
            <button
              onClick={handleGoogleSignIn}
              className="w-full py-3 px-4 bg-gradient-to-r from-indigo-600 via-purple-600 to-pink-600 hover:from-indigo-500 hover:via-purple-500 hover:to-pink-500 text-white font-bold text-xs uppercase tracking-wider rounded-lg transition-all flex items-center justify-center gap-2.5 shadow-[0_4px_20px_rgba(168,85,247,0.3)] hover:shadow-[0_4px_25px_rgba(168,85,247,0.45)] hover:scale-[1.02] active:scale-[0.98]"
            >
              <div className="bg-white p-0.5 rounded shadow-sm flex items-center justify-center">
                <svg className="w-3.5 h-3.5 flex-shrink-0" viewBox="0 0 24 24">
                  <path
                    fill="#EA4335"
                    d="M12.24 10.285V14.4h6.887c-.275 1.565-1.88 4.604-6.887 4.604-4.33 0-7.859-3.578-7.859-8s3.529-8 7.859-8c2.46 0 4.105 1.025 5.047 1.926l3.227-3.11C18.281 1.155 15.485 0 12.24 0 5.58 0 0 5.37 0 12s5.58 12 12.24 12c6.96 0 11.57-4.89 11.57-11.79 0-.795-.085-1.4-.195-1.925H12.24z"
                  />
                </svg>
              </div>
              <span className="font-bold tracking-wider text-[11px]">Continue to Ksai Search Ai</span>
            </button>

            <div className="relative flex py-1 items-center">
              <div className="flex-grow border-t border-purple-950/30"></div>
              <span className="flex-shrink mx-3 text-[9px] text-purple-500/50 font-mono tracking-wider uppercase">or guest entry</span>
              <div className="flex-grow border-t border-purple-950/30"></div>
            </div>

            <button
              onClick={handleDemoSignIn}
              className="w-full py-2.5 px-4 bg-[#1c1106]/45 hover:bg-[#2c1a09]/60 text-amber-300 font-bold text-xs uppercase tracking-wider rounded-lg transition-all border border-amber-900/50 hover:border-amber-500/60 shadow-[0_2px_10px_rgba(245,158,11,0.05)] hover:scale-[1.01] active:scale-[0.99]"
            >
              Enter as Guest
            </button>
          </div>

          {/* Secure token footer indicator */}
          <div className="text-[9px] text-purple-500/40 font-mono flex items-center justify-center gap-1.5 pt-1">
            <span className="inline-block w-1.5 h-1.5 rounded-full bg-indigo-500 animate-pulse"></span>
            <span>Secure authentication active</span>
          </div>
        </div>
      </div>
    );
  }

  const handleTestSmtp = async () => {
    setIsTestingSmtp(true);
    setSmtpTestResult(null);
    try {
      const response = await fetch("/api/test-smtp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          testEmail: user?.email || ""
        }),
      });
      const data = await response.json();
      if (response.ok) {
        setSmtpTestResult({ success: true, message: data.message || "Test email sent successfully!" });
      } else {
        setSmtpTestResult({ success: false, message: data.error || "Failed to send test email." });
      }
    } catch (err: any) {
      console.error("Test SMTP failed:", err);
      setSmtpTestResult({ success: false, message: "Server connection failed. Make sure the dev server is fully active." });
    } finally {
      setIsTestingSmtp(false);
    }
  };

  if (user && !isVerified) {
    const founderOptions = [
      "Sai Krish (stylish boy Sai Krish)",
      "Anshul Sharma",
      "Aditya Kumar",
      "Karan Singh"
    ];

    const handleSubmitVerification = async (e: React.FormEvent) => {
      e.preventDefault();
      
      if (!verifyName.trim()) {
        setVerificationError("Please answer Q1: What is your name : ");
        return;
      }
      if (!verifyAge.trim()) {
        setVerificationError("Please answer Q2: What is your age : ");
        return;
      }
      if (!verifyInternet.trim()) {
        setVerificationError("Please answer Q3: What is our internet : ");
        return;
      }
      if (selectedAnswers[3] === undefined) {
        setVerificationError("Please answer Q4: Who is the owner and founder of KSAI Search AI ?");
        return;
      }

      const isFounderCorrect = selectedAnswers[3] === 0;

      if (!isFounderCorrect) {
        setVerificationError("Verification failed. The founder details of KSAI Search AI are incorrect!");
        return;
      }

      setVerificationError(null);
      setIsSubmittingVerification(true);

      try {
        const response = await fetch("/api/verify-form", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            name: verifyName.trim(),
            age: verifyAge.trim(),
            internet: verifyInternet.trim(),
            founder: founderOptions[selectedAnswers[3]],
            googleUser: {
              name: user.name,
              email: user.email
            }
          })
        });

        const data = await response.json();
        
        if (response.ok) {
          setIsVerified(true);
          localStorage.setItem("ksai_auth_verified", "true");
        } else {
          setVerificationError(data.error || "Form submission failed. Please try again.");
        }
      } catch (err: any) {
        console.error("Failed to send verification form to server:", err);
        // Fallback so the user is not blocked if server is offline or restarting
        setIsVerified(true);
        localStorage.setItem("ksai_auth_verified", "true");
      } finally {
        setIsSubmittingVerification(false);
      }
    };

    return (
      <div className="flex flex-col min-h-screen bg-[#06030e] bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-[#110729] via-[#04020a] to-[#010103] font-sans text-slate-100 items-center justify-center p-4 relative overflow-hidden">
        {/* Sleek Minimal Ambient Glows */}
        <div className="absolute top-[-5%] right-[-5%] w-[50%] h-[50%] rounded-full bg-gradient-to-tr from-purple-500/10 via-pink-500/5 to-transparent opacity-60 blur-[130px] pointer-events-none"></div>
        <div className="absolute bottom-[-10%] left-[-10%] w-[50%] h-[50%] rounded-full bg-indigo-500/10 blur-[140px] pointer-events-none"></div>

        <div className="relative max-w-xl w-full bg-[#090516]/95 border border-purple-950/45 p-6 md:p-8 rounded-2xl shadow-2xl space-y-6 flex flex-col items-center overflow-y-auto max-h-[90vh] custom-scrollbar">
          
          <div className="text-center space-y-2">
            <div className="relative inline-block group">
              <div className="absolute -inset-1 rounded-2xl bg-purple-600/30 opacity-50 blur-sm transition duration-300"></div>
              <img
                src={logoUrl}
                alt="Ksai Search AI Agent Logo"
                className="relative w-16 h-16 rounded-2xl object-cover border border-purple-900/40 shadow-xl mx-auto"
                referrerPolicy="no-referrer"
              />
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-white mt-4 bg-clip-text bg-gradient-to-b from-white to-slate-300">
              Identity Verification
            </h1>
            <p className="text-[10px] text-purple-300 font-bold tracking-wider uppercase font-mono bg-[#0c0720] px-3 py-1.5 rounded-full border border-purple-950/50 inline-block">
              Security Firewall Challenge
            </p>
            <p className="text-xs text-slate-400 max-w-sm mx-auto">
              Welcome, <span className="text-purple-300 font-semibold">{user.name}</span>! Please answer these four verification questions to proceed. The response is securely dispatched to the administrator.
            </p>
          </div>

          <form onSubmit={handleSubmitVerification} className="w-full space-y-5">
            
            {/* Question 1: Name */}
            <div className="p-4 rounded-xl border border-indigo-950/40 bg-[#0c0720]/25 space-y-3 shadow-[0_2px_10px_rgba(99,102,241,0.05)] focus-within:border-indigo-500/50 transition-all duration-300">
              <p className="text-xs font-semibold text-slate-200 flex items-center gap-2">
                <span className="text-indigo-400 font-mono font-bold">Q1.</span> 
                <span>What is your name :</span>
              </p>
              <input
                type="text"
                value={verifyName}
                onChange={(e) => {
                  setVerifyName(e.target.value);
                  setVerificationError(null);
                }}
                placeholder="Enter your response..."
                className="w-full bg-[#05030a]/60 border border-indigo-950/50 focus:border-indigo-500/70 rounded-xl p-3 text-xs focus:outline-none text-slate-200 font-sans shadow-inner transition-all duration-300"
              />
            </div>

            {/* Question 2: Age */}
            <div className="p-4 rounded-xl border border-emerald-950/40 bg-[#0c0720]/25 space-y-3 shadow-[0_2px_10px_rgba(16,185,129,0.05)] focus-within:border-emerald-500/50 transition-all duration-300">
              <p className="text-xs font-semibold text-slate-200 flex items-center gap-2">
                <span className="text-emerald-400 font-mono font-bold">Q2.</span> 
                <span>What is your age :</span>
              </p>
              <input
                type="text"
                value={verifyAge}
                onChange={(e) => {
                  setVerifyAge(e.target.value);
                  setVerificationError(null);
                }}
                placeholder="Enter your response..."
                className="w-full bg-[#05030a]/60 border border-emerald-950/50 focus:border-emerald-500/70 rounded-xl p-3 text-xs focus:outline-none text-slate-200 font-sans shadow-inner transition-all duration-300"
              />
            </div>

            {/* Question 3: Internet */}
            <div className="p-4 rounded-xl border border-pink-950/40 bg-[#0c0720]/25 space-y-3 shadow-[0_2px_10px_rgba(236,72,153,0.05)] focus-within:border-pink-500/50 transition-all duration-300">
              <p className="text-xs font-semibold text-slate-200 flex items-center gap-2">
                <span className="text-pink-400 font-mono font-bold">Q3.</span> 
                <span>What is our internet :</span>
              </p>
              <input
                type="text"
                value={verifyInternet}
                onChange={(e) => {
                  setVerifyInternet(e.target.value);
                  setVerificationError(null);
                }}
                placeholder="Enter your response..."
                className="w-full bg-[#05030a]/60 border border-pink-950/50 focus:border-pink-500/70 rounded-xl p-3 text-xs focus:outline-none text-slate-200 font-sans shadow-inner transition-all duration-300"
              />
            </div>

            {/* Question 4: Founder (Select Option) */}
            <div className="p-4 rounded-xl border border-amber-950/40 bg-[#0c0720]/25 space-y-3 shadow-[0_2px_10px_rgba(245,158,11,0.05)] transition-all duration-300">
              <p className="text-xs font-semibold text-slate-200 flex items-center gap-2">
                <span className="text-amber-400 font-mono font-bold">Q4.</span> 
                <span>Who is the owner and founder of KSAI Search AI ?</span>
              </p>
              <div className="grid gap-2">
                {founderOptions.map((option, oIdx) => {
                  const isSelected = selectedAnswers[3] === oIdx;
                  return (
                    <button
                      type="button"
                      key={oIdx}
                      onClick={() => {
                        setSelectedAnswers(prev => ({ ...prev, 3: oIdx }));
                        setVerificationError(null);
                      }}
                      className={`w-full text-left p-2.5 rounded-lg border text-xs transition-all flex items-center justify-between ${
                        isSelected
                          ? "bg-amber-950/30 border-amber-500/50 text-amber-200 font-medium shadow-[inset_1px_0_0_rgba(245,158,11,0.1)]"
                          : "bg-[#05030a]/40 border-purple-950/20 text-slate-400 hover:border-amber-900/30 hover:bg-[#0c0720]/25"
                      }`}
                    >
                      <span>{option}</span>
                      <div className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center ${
                        isSelected ? "border-amber-500 bg-amber-500" : "border-slate-700 bg-transparent"
                      }`}>
                        {isSelected && <span className="w-1.5 h-1.5 rounded-full bg-white"></span>}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {verificationError && (
              <div className="flex items-start gap-2.5 p-3.5 bg-red-950/20 border border-red-900/40 rounded-xl text-red-200 text-xs">
                <AlertCircle size={14} className="mt-0.5 flex-shrink-0 text-red-400" />
                <span>{verificationError}</span>
              </div>
            )}

            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={handleLogout}
                className="flex-1 py-2.5 px-4 bg-[#0c0720]/30 hover:bg-[#120a2e]/50 border border-purple-950/40 hover:border-purple-900/50 text-slate-300 font-bold text-xs uppercase tracking-wider rounded-lg transition-all"
              >
                Log Out
              </button>
              <button
                type="submit"
                disabled={isSubmittingVerification}
                className="flex-1 py-2.5 px-4 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-bold text-xs uppercase tracking-wider rounded-lg transition-all shadow-md shadow-purple-950/20 flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {isSubmittingVerification ? "Sending Log..." : "Verify Identity"}
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen bg-[#06030e] bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-[#110729] via-[#04020a] to-[#010103] font-sans text-slate-100 overflow-hidden relative">
      {/* Sleek Minimal Ambient Glows */}
      <div className={`absolute top-[-5%] right-[-5%] w-[50%] h-[50%] rounded-full bg-gradient-to-tr ${theme.glow} opacity-60 blur-[130px] pointer-events-none transition-all duration-500`}></div>
      <div className="absolute bottom-[-10%] left-[-10%] w-[50%] h-[50%] rounded-full bg-purple-900/10 blur-[140px] pointer-events-none"></div>

      {/* Sidebar Component */}
      <Sidebar
        sessions={sessions}
        activeSessionId={activeSessionId}
        onSelectSession={handleSelectSession}
        onCreateSession={handleCreateSession}
        onDeleteSession={handleDeleteSession}
        onRenameSession={handleRenameSession}
        onClearAllSessions={handleClearAllSessions}
        temperature={temperature}
        onTemperatureChange={setTemperature}
        sidebarOpen={sidebarOpen}
        setSidebarOpen={setSidebarOpen}
        userEmail={user ? user.email : METADATA.userEmail}
        localTime={METADATA.localTime}
        user={user}
        onLogout={handleLogout}
      />

      {/* Main Chat Workspace Container */}
      <div className="flex-1 flex flex-col h-full relative min-w-0 bg-transparent z-10">
        
        {/* Workspace Top Header */}
        <header className="h-16 border-b border-purple-950/40 px-4 flex items-center justify-between bg-[#060410]/80 backdrop-blur-xl sticky top-0 z-30 shadow-sm">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSidebarOpen(true)}
              className="p-1.5 rounded-lg bg-[#0e0824] hover:bg-[#150c38] border border-purple-900/30 text-slate-300 md:hidden transition-all"
            >
              <Menu size={18} />
            </button>
            
            {/* Mode Indicator & Title */}
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 font-mono hidden sm:inline">Active Mode:</span>
              <div className="flex items-center gap-2 bg-[#030109]/90 border border-purple-900/35 px-3 py-1.5 rounded-full text-xs font-bold text-slate-100 shadow-inner">
                {activeMode === "general" && (
                  <>
                    <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-pulse"></span>
                    <Sparkles size={12} className="text-indigo-400" />
                    <span className="text-slate-200 text-[11px]">KSAI Assistant</span>
                  </>
                )}
                {activeMode === "code" && (
                  <>
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                    <Code size={12} className="text-emerald-400" />
                    <span className="text-slate-200 text-[11px]">KSAI Coding</span>
                  </>
                )}
                {activeMode === "search" && (
                  <>
                    <span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse"></span>
                    <Globe size={12} className="text-blue-400" />
                    <span className="text-slate-200 text-[11px]">Web Search</span>
                  </>
                )}
                {activeMode === "creative" && (
                  <>
                    <span className="w-1.5 h-1.5 rounded-full bg-pink-500 animate-pulse"></span>
                    <Compass size={12} className="text-pink-400" />
                    <span className="text-slate-200 text-[11px]">Creative & Writing</span>
                  </>
                )}
                {activeMode === "math" && (
                  <>
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse"></span>
                    <Binary size={12} className="text-amber-400" />
                    <span className="text-slate-200 text-[11px]">Math Step-by-Step</span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 text-xs text-slate-400">
            {user?.email && user.email.toLowerCase() === "ksai54299@gmail.com" && (
              <button
                onClick={() => setShowSubmissionsModal(true)}
                className="flex items-center gap-1.5 bg-purple-950/40 hover:bg-purple-900/50 border border-purple-850/40 hover:border-purple-500/50 px-3 py-1.5 rounded-full text-[10px] text-purple-200 font-semibold font-mono tracking-wide transition-all shadow-md cursor-pointer hover:scale-[1.02] active:scale-[0.98]"
                title="View verification form responses submitted by users"
              >
                <ClipboardList size={11} className="text-purple-400" />
                <span>Form Submissions</span>
              </button>
            )}
            <div className="flex items-center gap-2 bg-[#030109]/90 border border-purple-900/35 px-3 py-1.5 rounded-full shadow-inner">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
              <span className="text-slate-300 font-bold font-mono text-[9px] tracking-wider uppercase">KSAI ENGINE LIVE</span>
            </div>
          </div>
        </header>

        {/* Conversation Message List View */}
        <div className="flex-1 overflow-y-auto dark-scroll relative">
          {!activeSession || activeSession.messages.length === 0 ? (
            
            /* Home / Hero Screen when session has no messages */
            <div className="max-w-3xl mx-auto px-4 py-12 md:py-16 space-y-10 relative z-10">
              
              {/* Central Branding Logo & Welcome */}
              <div className="text-center space-y-6">
                 <div className="relative inline-block group">
                  <div className="absolute -inset-1 rounded-2xl bg-purple-600/30 opacity-50 blur-sm transition duration-300"></div>
                  <img
                    src={logoUrl}
                    alt="Ksai Search AI Agent Logo"
                    className="relative w-24 h-24 rounded-2xl object-cover border border-purple-900/40 shadow-xl"
                    referrerPolicy="no-referrer"
                  />
                </div>

                <div className="space-y-4">
                  <h1 className="text-4xl md:text-5xl font-bold tracking-tight leading-tight">
                    <span className="text-slate-100">Discover with </span>
                    <span className="text-slate-200 font-extrabold block mt-1">
                      KSAI Search AI
                    </span>
                  </h1>
                  <p className="text-[10px] text-purple-300 font-bold tracking-wider uppercase font-mono bg-[#0c0720] px-3 py-1.5 rounded-full border border-purple-950/50 inline-block">
                    Ksai Search Ai
                  </p>
                  <p className="text-sm md:text-base text-slate-300 max-w-xl mx-auto leading-relaxed font-sans font-normal">
                    Welcome to Sai Krish's elite cognitive workspace. Execute grounded searches, write clean code, craft prose, or solve mathematical problems with extreme speed and precision.
                  </p>
                </div>
              </div>

              {/* Mode Selection Grid (Simple and Elegant Slate Theme) */}
              <div className="space-y-3">
                <div className="flex items-center justify-between border-b border-purple-950/40 pb-2">
                  <span className="text-xs font-bold text-slate-500 uppercase tracking-wider font-mono">Cognitive Assistant Modes</span>
                </div>
                
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                  {(["general", "code", "search", "creative", "math"] as AssistantMode[]).map((m) => {
                    const isActive = activeMode === m;
                    
                    const cardThemes = {
                      general: {
                        borderColor: isActive ? "border-indigo-500 bg-indigo-950/30 shadow-[0_0_15px_rgba(99,102,241,0.2)]" : "border-purple-950/40 hover:border-indigo-500/50 hover:bg-[#0c0720]/20",
                        textColor: isActive ? "text-indigo-300 font-bold" : "text-slate-400 hover:text-indigo-200",
                        iconColor: "text-indigo-400",
                        iconBg: isActive ? "bg-indigo-950/80 border-indigo-500/40" : "bg-[#05030a] border-purple-950/40",
                        label: "General"
                      },
                      code: {
                        borderColor: isActive ? "border-emerald-500 bg-emerald-950/30 shadow-[0_0_15px_rgba(16,185,129,0.2)]" : "border-purple-950/40 hover:border-emerald-500/50 hover:bg-[#0c0720]/20",
                        textColor: isActive ? "text-emerald-300 font-bold" : "text-slate-400 hover:text-emerald-200",
                        iconColor: "text-emerald-400",
                        iconBg: isActive ? "bg-emerald-950/80 border-emerald-500/40" : "bg-[#05030a] border-purple-950/40",
                        label: "Coding"
                      },
                      search: {
                        borderColor: isActive ? "border-blue-500 bg-blue-950/30 shadow-[0_0_15px_rgba(59,130,246,0.2)]" : "border-purple-950/40 hover:border-blue-500/50 hover:bg-[#0c0720]/20",
                        textColor: isActive ? "text-blue-300 font-bold" : "text-slate-400 hover:text-blue-200",
                        iconColor: "text-blue-400",
                        iconBg: isActive ? "bg-blue-950/80 border-blue-500/40" : "bg-[#05030a] border-purple-950/40",
                        label: "Web Search"
                      },
                      creative: {
                        borderColor: isActive ? "border-pink-500 bg-pink-950/30 shadow-[0_0_15px_rgba(236,72,153,0.2)]" : "border-purple-950/40 hover:border-pink-500/50 hover:bg-[#0c0720]/20",
                        textColor: isActive ? "text-pink-300 font-bold" : "text-slate-400 hover:text-pink-200",
                        iconColor: "text-pink-400",
                        iconBg: isActive ? "bg-pink-950/80 border-pink-500/40" : "bg-[#05030a] border-purple-950/40",
                        label: "Creative"
                      },
                      math: {
                        borderColor: isActive ? "border-amber-500 bg-amber-950/30 shadow-[0_0_15px_rgba(245,158,11,0.2)]" : "border-purple-950/40 hover:border-amber-500/50 hover:bg-[#0c0720]/20",
                        textColor: isActive ? "text-amber-300 font-bold" : "text-slate-400 hover:text-amber-200",
                        iconColor: "text-amber-400",
                        iconBg: isActive ? "bg-amber-950/80 border-amber-500/40" : "bg-[#05030a] border-purple-950/40",
                        label: "Math Steps"
                      }
                    }[m];

                    return (
                      <button
                        key={m}
                        onClick={() => handleModeChange(m)}
                        className={`flex flex-col items-center justify-center p-3 rounded-xl border bg-[#080415]/25 backdrop-blur-md transition-all duration-300 text-center ${cardThemes.borderColor} ${cardThemes.textColor}`}
                      >
                        <div className={`p-2 rounded-lg border mb-1.5 transition-all duration-300 ${cardThemes.iconBg}`}>
                          {m === "general" && <Sparkles size={16} className={cardThemes.iconColor} />}
                          {m === "code" && <Code size={16} className={cardThemes.iconColor} />}
                          {m === "search" && <Globe size={16} className={cardThemes.iconColor} />}
                          {m === "creative" && <Compass size={16} className={cardThemes.iconColor} />}
                          {m === "math" && <Binary size={16} className={cardThemes.iconColor} />}
                        </div>
                        <span className="text-[11px] font-bold mt-1">{cardThemes.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Starter Quick Cards */}
              <div className="space-y-3">
                <div className="flex items-center justify-between border-b border-purple-950/40 pb-2">
                  <span className="text-xs font-bold text-slate-500 uppercase tracking-wider font-mono">Explore Prompts</span>
                </div>
                
                <div className="grid sm:grid-cols-2 gap-3.5">
                  {STARTER_PROMPTS.map((card, idx) => {
                    const textColorMap = {
                      general: "text-indigo-400 hover:text-indigo-300",
                      code: "text-emerald-400 hover:text-emerald-300",
                      search: "text-cyan-400 hover:text-cyan-300",
                      creative: "text-pink-400 hover:text-pink-300",
                      math: "text-amber-400 hover:text-amber-300",
                    }[card.mode] || "text-purple-400 hover:text-purple-300";

                    return (
                      <button
                        key={idx}
                        onClick={() => {
                          handleModeChange(card.mode);
                          handleSendMessage(card.prompt);
                        }}
                        className={`text-left p-4 rounded-xl border bg-[#0c0720]/15 transition-all duration-300 flex flex-col justify-between h-28 shadow-sm ${card.accent}`}
                      >
                        <div className="space-y-1 w-full">
                          <span className={`inline-block text-[9px] font-mono font-bold px-2 py-0.5 rounded border ${card.badge}`}>
                            {card.title}
                          </span>
                          <p className="text-xs text-slate-300 leading-normal mt-2 line-clamp-2 font-light">
                            {card.desc}
                          </p>
                        </div>
                        <div className={`flex items-center gap-1 text-[10px] font-bold self-end mt-1 ${textColorMap}`}>
                          <span>Send Prompt</span>
                          <ArrowRight size={11} />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

            </div>
          ) : (
            
            /* Chat message logs */
            <div className="w-full divide-y divide-purple-950/20 bg-transparent relative z-10">
              {activeSession.messages.map((message) => (
                <MessageItem key={message.id} message={message} />
              ))}
              
              {/* Animating Loading Indicator */}
              {isGenerating && (
                <div className="flex gap-4 p-5 md:p-7 bg-[#0c0720]/20 border-y border-purple-950/30 animate-pulse">
                  <div className="flex-shrink-0">
                    <img
                      src={logoUrl}
                      alt="Thinking..."
                      className="w-9 h-9 rounded-lg object-cover border border-purple-900/40"
                      referrerPolicy="no-referrer"
                    />
                  </div>
                  <div className="flex-grow space-y-2.5">
                    <span className="font-semibold text-xs text-purple-300 font-mono tracking-wider">KSAI IS THINKING...</span>
                    <div className="space-y-2 max-w-md">
                      <div className="h-2 bg-purple-950/40 border border-purple-900/10 rounded w-11/12"></div>
                      <div className="h-2 bg-purple-950/40 border border-purple-900/10 rounded w-3/4"></div>
                    </div>
                  </div>
                </div>
              )}
              
              <div ref={messagesEndRef} />
            </div>
          )}
        </div>

        {/* Input Control Area */}
        <div className="p-4 border-t border-purple-950/40 bg-[#06030e]/95 backdrop-blur-lg sticky bottom-0 z-20">
          <div className="max-w-3xl mx-auto space-y-3">
            
            {/* Inline mode selector tabs directly above input */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-[#030109] p-1.5 rounded-xl border border-purple-950/40">
              <div className="flex flex-wrap items-center gap-1">
                {(["general", "code", "search", "creative", "math"] as AssistantMode[]).map((m) => {
                  const isSelected = activeMode === m;
                  
                  const tabColors = {
                    general: "border-purple-500/45 bg-purple-950/20 text-purple-300",
                    code: "border-emerald-500/30 bg-emerald-950/20 text-emerald-300",
                    search: "border-blue-500/30 bg-blue-950/20 text-blue-300",
                    creative: "border-pink-500/30 bg-pink-950/20 text-pink-300",
                    math: "border-amber-500/30 bg-amber-950/20 text-amber-300",
                  }[m];

                  return (
                    <button
                      key={m}
                      onClick={() => handleModeChange(m)}
                      className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold transition-all border ${
                        isSelected
                          ? `${tabColors} shadow-sm`
                          : "text-slate-500 bg-transparent border-transparent hover:text-slate-300"
                      }`}
                    >
                      {m === "general" && <Sparkles size={11} className={isSelected ? "text-purple-300" : "text-slate-500"} />}
                      {m === "code" && <Code size={11} className={isSelected ? "text-emerald-300" : "text-slate-500"} />}
                      {m === "search" && <Globe size={11} className={isSelected ? "text-blue-300" : "text-slate-500"} />}
                      {m === "creative" && <Compass size={11} className={isSelected ? "text-pink-300" : "text-slate-500"} />}
                      {m === "math" && <Binary size={11} className={isSelected ? "text-amber-300" : "text-slate-500"} />}
                      <span className="capitalize">{m === "general" ? "Ksai Search" : m === "code" ? "Coding" : m === "search" ? "Search" : m === "creative" ? "Creative" : "Math"}</span>
                    </button>
                  );
                })}
              </div>

              {/* Voice to Voice control toggle */}
              <button
                type="button"
                onClick={() => {
                  const newState = !autoSpeak;
                  setAutoSpeak(newState);
                  if (!newState) {
                    stopSpeaking();
                  }
                }}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] font-bold font-mono transition-all border self-start sm:self-auto ${
                  autoSpeak
                    ? "bg-purple-950/30 border-purple-900/40 text-purple-300"
                    : "bg-transparent border-transparent text-slate-500 hover:text-slate-350"
                }`}
                title={autoSpeak ? "Disable auto Voice response" : "Enable auto Voice response"}
              >
                {autoSpeak ? (
                  <>
                    <Volume2 size={11} className="text-purple-300" />
                    <span>VOICE OUT: ON</span>
                  </>
                ) : (
                  <>
                    <VolumeX size={11} className="text-slate-500" />
                    <span>VOICE OUT: OFF</span>
                  </>
                )}
              </button>
            </div>

            {/* Input Form container with mode-dependent glowing border */}
            <div className={`relative border rounded-xl bg-[#030109]/95 focus-within:ring-1 focus-within:ring-purple-500/20 overflow-hidden transition-all duration-200 shadow-sm ${theme.border}`}>
              
              {/* Dynamic Speech Waveform Overlay */}
              {isListening && (
                <div className="absolute inset-y-0 left-0 right-28 bg-[#030109] flex items-center justify-start pl-4 gap-2 text-purple-400 font-semibold text-xs pointer-events-none z-10">
                  <div className="flex items-center gap-1 h-4">
                    <span className="w-0.5 h-2 bg-purple-400 rounded-full animate-bounce" style={{ animationDelay: "0.1s" }}></span>
                    <span className="w-0.5 h-4 bg-purple-400 rounded-full animate-bounce" style={{ animationDelay: "0.3s" }}></span>
                    <span className="w-0.5 h-3 bg-purple-400 rounded-full animate-bounce" style={{ animationDelay: "0.5s" }}></span>
                  </div>
                  <span className="animate-pulse font-mono tracking-wide text-[10px]">LISTENING...</span>
                </div>
              )}

              <textarea
                ref={textareaRef}
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={
                  activeMode === "search" 
                    ? "Ask anything... (Google Search is active for live news)" 
                    : activeMode === "code"
                      ? "Describe your code task or paste code..."
                      : "Type your query here..."
                }
                disabled={isGenerating}
                className="w-full py-3.5 pl-4 pr-24 bg-transparent outline-none border-none resize-none text-slate-100 placeholder-slate-600 text-sm leading-relaxed dark-scroll focus:ring-0"
                style={{ minHeight: "48px" }}
              />

              {/* Action buttons inside the input container */}
              <div className="absolute right-2 bottom-2.5 flex items-center gap-1.5 z-20">
                <button
                  type="button"
                  onClick={toggleListening}
                  className={`w-8 h-8 rounded-lg flex items-center justify-center transition-all ${
                    isListening
                      ? "bg-red-950/50 border border-red-500 text-red-200 animate-pulse"
                      : "bg-[#0b071d] hover:bg-[#150c38] text-purple-400 hover:text-purple-200 border border-purple-900/35"
                  }`}
                  title={isListening ? "Stop listening" : "Voice input"}
                >
                  {isListening ? (
                    <MicOff size={13} />
                  ) : (
                    <Mic size={13} />
                  )}
                </button>

                <button
                  onClick={() => handleSendMessage()}
                  disabled={!input.trim() || isGenerating}
                  className={`w-8 h-8 rounded-lg disabled:bg-[#030109] disabled:text-purple-950/50 disabled:border disabled:border-purple-950/20 flex items-center justify-center text-white transition-all ${theme.btn}`}
                  title="Send message"
                >
                  <Send size={13} />
                </button>
              </div>
            </div>

            {/* Disclaimer & system alerts */}
            <div className="flex items-center justify-between text-[9px] text-purple-500/50 px-1 font-mono">
              <span className="flex items-center gap-1">
                <span>Powered by Gemini 1.5 Flash • KSAI Search AI</span>
              </span>
              <span>Press Enter to send • Shift+Enter for newlines</span>
            </div>
          </div>
        </div>

      </div>

      {showSubmissionsModal && (
        <div className="fixed inset-0 bg-black/85 backdrop-blur-md z-50 flex items-center justify-center p-4">
          <div className="bg-[#0b061d] border border-purple-900/50 rounded-2xl max-w-3xl w-full max-h-[85vh] p-6 space-y-5 shadow-2xl flex flex-col relative overflow-hidden animate-in fade-in zoom-in duration-200">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-purple-950/40 pb-3 flex-shrink-0">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-purple-950/50 border border-purple-500/30 flex items-center justify-center">
                  <Database size={16} className="text-purple-400" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">Security Verification Logs</h3>
                  <p className="text-[10px] text-purple-400 font-mono">Real-time submissions from users</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={fetchSubmissions}
                  className="p-1.5 rounded-lg bg-purple-950/20 hover:bg-purple-900/30 border border-purple-900/30 text-purple-300 hover:text-white transition-all cursor-pointer flex items-center gap-1 text-[11px] font-mono px-2.5"
                  title="Refresh logs"
                >
                  <RefreshCw size={11} className={isLoadingSubmissions ? "animate-spin" : ""} />
                  <span>Refresh</span>
                </button>
                {submissions.length > 0 && (
                  <button
                    type="button"
                    onClick={handleClearSubmissions}
                    className="p-1.5 rounded-lg bg-red-950/20 hover:bg-red-900/30 border border-red-900/30 text-red-350 hover:text-red-200 transition-all cursor-pointer flex items-center gap-1 text-[11px] font-mono px-2.5"
                    title="Clear all logs"
                  >
                    <Trash2 size={11} />
                    <span>Clear All</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowSubmissionsModal(false)}
                  className="p-1.5 rounded-lg bg-purple-950/20 hover:bg-purple-900/30 border border-purple-950/30 text-slate-400 hover:text-slate-100 transition-all cursor-pointer"
                >
                  <X size={14} />
                </button>
              </div>
            </div>

            {/* List container */}
            <div className="flex-1 overflow-y-auto custom-scrollbar space-y-4 pr-1">
              {isLoadingSubmissions ? (
                <div className="flex flex-col items-center justify-center py-16 space-y-3">
                  <RefreshCw size={24} className="text-purple-400 animate-spin" />
                  <span className="text-xs text-slate-400 font-mono">Retrieving verification logs...</span>
                </div>
              ) : submissions.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 text-center space-y-3">
                  <ClipboardList size={32} className="text-purple-900/60" />
                  <div className="space-y-1">
                    <p className="text-xs font-bold text-slate-400">No verification submissions registered</p>
                    <p className="text-[10.5px] text-slate-500 max-w-sm leading-relaxed">
                      Once a user logs in and completes the firewall verification, their security responses and Google account credentials will be logged here.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4">
                  {submissions.map((sub: any, idx: number) => (
                    <div key={idx} className="bg-[#11092a]/60 border border-purple-950/60 rounded-xl p-4 space-y-3.5 hover:border-purple-800/40 transition-all shadow-md">
                      {/* Sub Header */}
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-purple-950/30 pb-2">
                        <div className="flex items-center gap-2">
                          <div className="w-5 h-5 rounded bg-purple-900/30 border border-purple-750 flex items-center justify-center text-[9px] font-bold font-mono text-purple-300">
                            #{submissions.length - idx}
                          </div>
                          <div>
                            <span className="text-xs font-bold text-white block">
                              {sub.googleUser?.name || sub.name || "Anonymous User"}
                            </span>
                            <span className="text-[10px] text-purple-400 font-mono">
                              {sub.googleUser?.email || "No email provided"}
                            </span>
                          </div>
                        </div>
                        <span className="text-[9px] text-slate-500 font-mono bg-purple-950/20 px-2 py-0.5 rounded border border-purple-950/10">
                          {new Date(sub.timestamp).toLocaleString()}
                        </span>
                      </div>

                      {/* Submitted Answers */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                        <div className="bg-[#070415] rounded-lg p-2.5 border border-purple-950/30">
                          <span className="text-[9px] font-bold text-indigo-400 font-mono uppercase block mb-1">
                            Q1. User's Name:
                          </span>
                          <span className="text-slate-200 font-medium block">
                            {sub.name || "N/A"}
                          </span>
                        </div>
                        <div className="bg-[#070415] rounded-lg p-2.5 border border-purple-950/30">
                          <span className="text-[9px] font-bold text-emerald-400 font-mono uppercase block mb-1">
                            Q2. User's Age:
                          </span>
                          <span className="text-slate-200 font-medium block">
                            {sub.age || "N/A"}
                          </span>
                        </div>
                        <div className="bg-[#070415] rounded-lg p-2.5 border border-purple-950/30">
                          <span className="text-[9px] font-bold text-pink-400 font-mono uppercase block mb-1">
                            Q3. Internet Speed/Type:
                          </span>
                          <span className="text-slate-200 font-medium block">
                            {sub.internet || "N/A"}
                          </span>
                        </div>
                        <div className="bg-[#070415] rounded-lg p-2.5 border border-purple-950/30">
                          <span className="text-[9px] font-bold text-amber-400 font-mono uppercase block mb-1">
                            Q4. Founder Answer:
                          </span>
                          <span className="text-slate-200 font-medium block">
                            {sub.founder || "N/A"}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="border-t border-purple-950/40 pt-3 text-[10px] text-slate-500 font-mono flex items-center justify-between flex-shrink-0">
              <span>Owner/Founder: Sai Krish (Parigi, India)</span>
              <span>Total records: {submissions.length}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
