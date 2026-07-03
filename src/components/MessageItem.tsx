import React, { useState, useEffect } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Message } from "../types";
import logoUrl from "../assets/images/ksai_star_logo_1782998544239.jpg";
import { Copy, Check, ExternalLink, Globe, Code, Sparkles, Brain, Compass, Binary, AlertCircle, Volume2, VolumeX } from "lucide-react";

interface MessageItemProps {
  message: Message;
}

export default function MessageItem({ message }: MessageItemProps) {
  const [copied, setCopied] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);

  useEffect(() => {
    return () => {
      if (isSpeaking) {
        window.speechSynthesis.cancel();
      }
    };
  }, [isSpeaking]);

  const handleSpeak = () => {
    if ("speechSynthesis" in window) {
      if (isSpeaking) {
        window.speechSynthesis.cancel();
        setIsSpeaking(false);
        return;
      }

      window.speechSynthesis.cancel();

      // Clean markdown characters from the content to make speech flow beautifully
      const cleanContent = message.content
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
      alert("Text-to-speech is not supported in this browser.");
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error("Failed to copy text:", err);
    }
  };

  const isAssistant = message.role === "assistant";

  // Get matching assistant icon based on the content or mode
  const getAssistantIcon = () => {
    return (
      <img
        src={logoUrl}
        alt="KSAI Logo"
        className="w-8 h-8 rounded-lg object-cover border border-slate-800 shadow-sm"
        referrerPolicy="no-referrer"
      />
    );
  };

  return (
    <div
      className={`flex gap-4 p-5 md:p-6 transition-all duration-150 ${
        isAssistant 
          ? "bg-[#0c0720]/40 border-y border-purple-950/30" 
          : "bg-transparent hover:bg-purple-950/10"
      }`}
    >
      {/* Avatar Icon */}
      <div className="flex-shrink-0">
        {isAssistant ? (
          <div className="relative">
            {getAssistantIcon()}
          </div>
        ) : (
          <div className="w-8 h-8 rounded-lg bg-[#130b2c] flex items-center justify-center text-purple-300 font-bold text-xs border border-purple-900/30">
            ME
          </div>
        )}
      </div>

      {/* Message Content Container */}
      <div className="flex-grow min-w-0 space-y-3">
        {/* Header (Role & Timestamp) */}
        <div className="flex items-center justify-between">
          <span className={`font-bold tracking-tight text-sm ${isAssistant ? "text-purple-200" : "text-slate-400"}`}>
            {isAssistant ? "KSAI Search AI" : "You"}
          </span>
          <span className="text-[9px] text-slate-500 font-mono bg-[#030109] px-2 py-0.5 rounded border border-purple-950/40">
            {message.timestamp}
          </span>
        </div>

        {/* Message Bubble Body */}
        <div className="text-slate-300 break-words leading-relaxed text-sm">
          {message.error ? (
            <div className="flex items-start gap-2.5 p-3.5 bg-red-950/20 border border-red-900/40 rounded-xl text-red-200 text-xs font-mono">
              <AlertCircle size={14} className="mt-0.5 flex-shrink-0 text-red-400" />
              <span>{message.content}</span>
            </div>
          ) : (
            <div className="markdown-body">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>
                {message.content}
              </ReactMarkdown>
            </div>
          )}
        </div>

        {/* Search Grounding Details with simple clean indicators */}
        {isAssistant && message.grounding && (
          <div className="mt-4 pt-3.5 border-t border-purple-950/30 space-y-2.5 bg-[#030109]/95 p-3 rounded-xl border border-purple-950/40">
            {/* Search Queries */}
            {message.grounding.queries && message.grounding.queries.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] font-bold text-slate-500 flex items-center gap-1 font-mono uppercase">
                  <Globe size={11} className="text-slate-500" /> Search:
                </span>
                {message.grounding.queries.map((q, idx) => (
                  <span
                    key={idx}
                    className="text-[10px] px-2 py-0.5 bg-[#0e0825] border border-purple-900/30 rounded text-purple-300 font-mono"
                  >
                    "{q}"
                  </span>
                ))}
              </div>
            )}

            {/* Citations/Links */}
            {message.grounding.chunks && message.grounding.chunks.length > 0 && (
              <div className="space-y-1.5">
                <span className="text-[9px] font-bold text-slate-500 font-mono uppercase">
                  Sources & Citations:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {message.grounding.chunks.map((chunk, idx) => (
                    <a
                      key={idx}
                      href={chunk.uri}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#0e0825] hover:bg-[#150c38] border border-purple-900/30 hover:border-purple-800/40 rounded text-[11px] text-slate-300 transition-colors"
                    >
                      <span className="font-semibold truncate max-w-[150px]">
                        {chunk.title || "Web Source"}
                      </span>
                      <ExternalLink size={10} className="text-slate-400" />
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Action Controls */}
        {!message.error && (
          <div className="flex items-center gap-2 pt-1">
            <button
              onClick={handleCopy}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#0e0825] hover:bg-[#150c38] border border-purple-900/30 hover:border-purple-800/40 text-[10px] text-slate-400 hover:text-slate-200 transition-all font-mono"
              title="Copy message content"
            >
              {copied ? (
                <>
                  <Check size={11} className="text-emerald-400" />
                  <span className="text-emerald-400 font-bold">COPIED!</span>
                </>
              ) : (
                <>
                  <Copy size={11} />
                  <span>COPY</span>
                </>
              )}
            </button>

            {isAssistant && (
              <button
                onClick={handleSpeak}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded border text-[10px] transition-all font-mono ${
                  isSpeaking
                    ? "bg-purple-950/40 border-purple-900/40 text-purple-200"
                    : "bg-[#0e0825] hover:bg-[#150c38] border border-purple-900/30 hover:border-purple-800/40 text-slate-400 hover:text-slate-200"
                }`}
                title={isSpeaking ? "Stop speaking" : "Speak answer"}
              >
                {isSpeaking ? (
                  <>
                    <VolumeX size={11} className="text-slate-400" />
                    <span className="text-slate-200 font-bold">STOP VOICE</span>
                  </>
                ) : (
                  <>
                    <Volume2 size={11} />
                    <span>SPEAK</span>
                  </>
                )}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
