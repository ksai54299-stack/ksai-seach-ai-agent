import React, { useState } from "react";
import { ChatSession, AssistantMode } from "../types";
import logoUrl from "../assets/images/ksai_star_logo_1782998544239.jpg";
import { 
  MessageSquare, Plus, Trash2, Edit2, Check, X, 
  Settings, Sliders, Sparkles, Code, Globe, Compass, 
  Binary, Clock, RefreshCw, LogOut 
} from "lucide-react";

interface SidebarProps {
  sessions: ChatSession[];
  activeSessionId: string | null;
  onSelectSession: (id: string) => void;
  onCreateSession: (mode: AssistantMode) => void;
  onDeleteSession: (id: string) => void;
  onRenameSession: (id: string, newTitle: string) => void;
  onClearAllSessions: () => void;
  temperature: number;
  onTemperatureChange: (temp: number) => void;
  sidebarOpen: boolean;
  setSidebarOpen: (open: boolean) => void;
  userEmail?: string;
  localTime?: string;
  user?: { name: string; email: string; picture: string; token: string } | null;
  onLogout?: () => void;
}

export default function Sidebar({
  sessions,
  activeSessionId,
  onSelectSession,
  onCreateSession,
  onDeleteSession,
  onRenameSession,
  onClearAllSessions,
  temperature,
  onTemperatureChange,
  sidebarOpen,
  setSidebarOpen,
  userEmail,
  localTime,
  user,
  onLogout,
}: SidebarProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [showConfirmClear, setShowConfirmClear] = useState(false);
  const [showSettings, setShowSettings] = useState(false);

  const startRename = (e: React.MouseEvent, session: ChatSession) => {
    e.stopPropagation();
    setEditingId(session.id);
    setEditTitle(session.title);
  };

  const handleRename = (id: string) => {
    if (editTitle.trim()) {
      onRenameSession(id, editTitle.trim());
    }
    setEditingId(null);
  };

  const cancelRename = (e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingId(null);
  };

  const getModeIcon = (mode: AssistantMode) => {
    switch (mode) {
      case "code":
        return <Code size={14} className="text-emerald-400" />;
      case "search":
        return <Globe size={14} className="text-blue-400" />;
      case "creative":
        return <Compass size={14} className="text-pink-400" />;
      case "math":
        return <Binary size={14} className="text-amber-400" />;
      default:
        return <Sparkles size={14} className="text-purple-400" />;
    }
  };

  // Mode-specific styling for session history list item
  const getSessionStyles = (mode: AssistantMode, isActive: boolean) => {
    if (!isActive) {
      return "text-slate-400 hover:bg-[#130b2c]/60 hover:text-slate-200 border-l-2 border-transparent";
    }
    switch (mode) {
      case "code":
        return "bg-emerald-950/20 text-emerald-300 border-l-2 border-emerald-500 font-semibold shadow-[inset_1px_0_0_rgba(16,185,129,0.1)]";
      case "search":
        return "bg-blue-950/20 text-blue-300 border-l-2 border-blue-500 font-semibold shadow-[inset_1px_0_0_rgba(59,130,246,0.1)]";
      case "creative":
        return "bg-pink-950/20 text-pink-300 border-l-2 border-pink-500 font-semibold shadow-[inset_1px_0_0_rgba(236,72,153,0.1)]";
      case "math":
        return "bg-amber-950/20 text-amber-300 border-l-2 border-amber-500 font-semibold shadow-[inset_1px_0_0_rgba(245,158,11,0.1)]";
      default:
        return "bg-indigo-950/20 text-indigo-300 border-l-2 border-indigo-500 font-semibold shadow-[inset_1px_0_0_rgba(99,102,241,0.1)]";
    }
  };

  return (
    <div
      className={`fixed md:relative inset-y-0 left-0 z-40 w-72 bg-[#04020a]/95 backdrop-blur-xl border-r border-purple-950/40 flex flex-col transition-transform duration-300 transform ${
        sidebarOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"
      }`}
    >
      {/* Brand Header */}
      <div className="p-4 border-b border-purple-950/40 flex items-center justify-between bg-[#090516]">
        <div className="flex items-center gap-2.5">
          <div className="relative group">
            <img
              src={logoUrl}
              alt="Ksai Search AI Agent Logo"
              className="relative w-8 h-8 rounded-lg object-cover border border-purple-900/30"
              referrerPolicy="no-referrer"
            />
          </div>
          <div>
            <span className="font-bold text-slate-100 tracking-wide text-sm block">KSAI Search AI</span>
            <span className="text-[10px] text-slate-400 font-mono">Workspace</span>
          </div>
        </div>
        <button
          onClick={() => setSidebarOpen(false)}
          className="p-1.5 rounded-lg bg-[#0e0825] hover:bg-[#150c38] text-slate-400 hover:text-slate-250 md:hidden transition-all border border-purple-900/30"
        >
          <X size={16} />
        </button>
      </div>

      {/* Main Action - New Chat selection */}
      <div className="p-4 space-y-2">
        <button
          onClick={() => {
            onCreateSession("general");
            if (window.innerWidth < 768) setSidebarOpen(false);
          }}
          className="w-full flex items-center justify-center gap-2 py-2.5 px-4 bg-[#0e0825] hover:bg-[#150c38] text-slate-100 border border-purple-900/30 font-bold text-xs uppercase tracking-wider rounded-lg transition-all shadow-sm active:scale-[0.98] group"
        >
          <Plus size={14} className="transition-transform group-hover:rotate-90 stroke-[2.5]" />
          <span>New Conversation</span>
        </button>
      </div>

      {/* History List */}
      <div className="flex-1 overflow-y-auto px-3 py-1 space-y-1 dark-scroll">
        <div className="flex items-center justify-between px-2 mb-1.5">
          <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest font-mono">
            Chat Logs
          </span>
          <span className="text-[9px] bg-slate-950 text-slate-400 px-1.5 py-0.5 rounded border border-slate-800 font-mono">
            {sessions.length} chats
          </span>
        </div>

        {sessions.length === 0 ? (
          <div className="p-5 text-center text-xs text-slate-500 font-mono italic bg-slate-950/30 rounded-lg border border-dashed border-slate-800">
            No active chats. Start one above!
          </div>
        ) : (
          sessions.map((session) => {
            const isActive = session.id === activeSessionId;
            const isEditing = session.id === editingId;

            return (
              <div
                key={session.id}
                onClick={() => {
                  if (!isEditing) {
                    onSelectSession(session.id);
                    if (window.innerWidth < 768) setSidebarOpen(false);
                  }
                }}
                className={`group flex items-center justify-between p-2.5 rounded-lg text-xs cursor-pointer transition-all duration-150 ${getSessionStyles(session.mode, isActive)}`}
              >
                <div className="flex items-center gap-2 min-w-0 flex-grow">
                  <div className="flex-shrink-0">
                    {getModeIcon(session.mode)}
                  </div>

                  {isEditing ? (
                    <input
                      type="text"
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") handleRename(session.id);
                        if (e.key === "Escape") setEditingId(null);
                      }}
                      className="bg-slate-950 border border-slate-800 rounded px-2 py-0.5 text-xs text-slate-200 focus:outline-none focus:ring-1 focus:ring-slate-700 min-w-0 w-full font-mono"
                      autoFocus
                      onClick={(e) => e.stopPropagation()}
                    />
                  ) : (
                    <span className="truncate block font-medium select-none text-slate-100">
                      {session.title}
                    </span>
                  )}
                </div>

                {/* Session Actions (Rename / Delete) */}
                {!isEditing && (
                  <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity ml-1.5">
                    <button
                      onClick={(e) => startRename(e, session)}
                      className="p-1 hover:bg-slate-800 rounded text-slate-500 hover:text-slate-300"
                      title="Rename chat"
                    >
                      <Edit2 size={10} />
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteSession(session.id);
                      }}
                      className="p-1 hover:bg-slate-800 rounded text-slate-500 hover:text-red-400"
                      title="Delete chat"
                    >
                      <Trash2 size={10} />
                    </button>
                  </div>
                )}

                {isEditing && (
                  <div className="flex items-center gap-1 ml-1.5">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleRename(session.id);
                      }}
                      className="p-1 bg-slate-800 hover:bg-slate-700 rounded text-slate-300"
                    >
                      <Check size={10} />
                    </button>
                    <button
                      onClick={cancelRename}
                      className="p-1 bg-slate-800 hover:bg-slate-750 rounded text-red-400"
                    >
                      <X size={10} />
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Founder Profile Spotlight Card (Sai Krish) */}
      <div className="mx-3 my-2 p-3 rounded-xl bg-[#0c0720]/80 border border-purple-900/30 shadow-md relative overflow-hidden group">
        <div className="relative space-y-2">
          <div className="flex items-center gap-1.5">
            <span className="flex h-1.5 w-1.5 rounded-full bg-purple-500 animate-pulse"></span>
            <span className="text-[9px] font-bold text-slate-500 tracking-wider uppercase font-mono">FOUNDER SPOTLIGHT</span>
          </div>
          <div>
            <h4 className="text-xs font-bold text-slate-200">Sai Krish</h4>
            <p className="text-[10px] text-slate-400 leading-normal font-sans font-light mt-0.5">
              He is the founder of KSAI Search AI Agent. Sai Krish is a young, creative professional from Parigi, India, passionate about Video Editing, Website Design, and AI.
            </p>
          </div>
                 {/* Social Icons / Buttons */}
          <div className="grid grid-cols-3 gap-1 pt-1">
            <a
              href="https://www.instagram.com/stylish_boy_saikrish/"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[9px] text-center font-bold font-mono py-1 px-1 bg-[#130b2c] hover:bg-[#1a0f3d] border border-purple-900/30 rounded text-slate-300 transition-colors"
            >
              Instagram
            </a>
            <a
              href="https://www.linkedin.com/in/stylish-boy-sai-krish-world-28574a419/"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[9px] text-center font-bold font-mono py-1 px-1 bg-[#130b2c] hover:bg-[#1a0f3d] border border-purple-900/30 rounded text-slate-300 transition-colors"
            >
              LinkedIn
            </a>
            <a
              href="https://stylishboysaikrish.blogspot.com/"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[9px] text-center font-bold font-mono py-1 px-1 bg-[#130b2c] hover:bg-[#1a0f3d] border border-purple-900/30 rounded text-slate-300 transition-colors truncate"
              title="stylishboysaikrish.blogspot.com"
            >
              Website
            </a>
          </div>
        </div>
      </div>

      {/* Control Drawer / Settings Toggle */}
      <div className="border-t border-purple-950/40 p-4 space-y-2 bg-[#090516]">
        <button
          onClick={() => setShowSettings(!showSettings)}
          className="w-full flex items-center justify-between text-xs text-slate-400 hover:text-slate-250 font-medium py-1 transition-colors"
        >
          <span className="flex items-center gap-1.5 font-bold">
            <Sliders size={13} className="text-slate-400" /> Control Parameters
          </span>
          <span className="text-[9px] px-1.5 py-0.5 bg-[#130b2c] rounded border border-purple-900/30 font-mono text-slate-300">
            {showSettings ? "Hide" : "Setup"}
          </span>
        </button>

        {showSettings && (
          <div className="space-y-2.5 bg-[#130b2c] p-3 rounded-lg border border-purple-900/30 text-xs">
            {/* Temperature Slider */}
            <div className="space-y-1">
              <div className="flex justify-between items-center text-[10px]">
                <span className="text-slate-400 font-medium">Temperature</span>
                <span className="font-mono text-slate-300 font-bold">{temperature}</span>
              </div>
              <input
                type="range"
                min="0.1"
                max="1.0"
                step="0.05"
                value={temperature}
                onChange={(e) => onTemperatureChange(parseFloat(e.target.value))}
                className="w-full h-1 bg-[#130b2c] rounded-lg appearance-none cursor-pointer accent-purple-500"
              />
              <span className="text-[9px] text-slate-500 block leading-tight">
                Lower values are focused; higher are creative.
              </span>
            </div>

            {/* Model Info */}
            <div className="pt-2 border-t border-purple-950/40 flex items-center justify-between text-[10px] text-slate-400">
              <span>Model engine:</span>
              <span className="font-mono text-slate-300 font-bold flex items-center gap-1">
                <span className="w-1 h-1 rounded-full bg-emerald-500 inline-block animate-pulse"></span>
                gemini-1.5-flash
              </span>
            </div>
          </div>
        )}

        {/* Clear All Chats action */}
        {sessions.length > 0 && (
          <div>
            {showConfirmClear ? (
              <div className="bg-red-950/20 border border-red-900/40 p-2 rounded-lg text-center space-y-1.5">
                <span className="text-[10px] text-red-300 block font-semibold">Are you sure?</span>
                <div className="flex items-center justify-center gap-2">
                  <button
                    onClick={() => {
                      onClearAllSessions();
                      setShowConfirmClear(false);
                    }}
                    className="px-2 py-0.5 bg-red-600 hover:bg-red-500 text-white font-bold text-[9px] rounded transition-colors"
                  >
                    Confirm
                  </button>
                  <button
                    onClick={() => setShowConfirmClear(false)}
                    className="px-2 py-0.5 bg-[#130b2c] hover:bg-[#1a0f3d] text-slate-300 font-medium text-[9px] rounded transition-colors border border-purple-900/30"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <button
                onClick={() => setShowConfirmClear(true)}
                className="w-full flex items-center justify-center gap-1 py-1.5 px-3 hover:bg-red-950/20 border border-transparent hover:border-red-900/30 text-red-400 hover:text-red-300 text-xs rounded-lg transition-all"
              >
                <Trash2 size={12} />
                <span>Clear All Logs</span>
              </button>
            )}
          </div>
        )}

        {/* Footer Identity */}
        <div className="pt-2 border-t border-purple-950/40 text-[9px] text-slate-500 space-y-1">
          {user ? (
            <div className="bg-[#130b2c] p-2 rounded-lg border border-purple-900/30 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <img 
                  src={user.picture || "https://www.gravatar.com/avatar?d=mp"} 
                  alt={user.name} 
                  className="w-6 h-6 rounded-full border border-purple-900/30 object-cover"
                />
                <div className="min-w-0">
                  <span className="block text-[10px] font-bold text-slate-300 truncate">{user.name}</span>
                  <span className="block text-[8px] text-slate-500 font-mono truncate">{user.email}</span>
                </div>
              </div>
              <button
                onClick={onLogout}
                className="p-1 bg-slate-955/20 hover:bg-[#1a0f3d] border border-purple-900/30 hover:border-purple-500/30 rounded text-slate-400 hover:text-red-400 transition-all flex-shrink-0"
                title="Log Out"
              >
                <LogOut size={10} />
              </button>
            </div>
          ) : (
            userEmail && (
              <div className="flex items-center justify-between truncate font-mono bg-[#130b2c] px-2 py-1 rounded border border-purple-900/30">
                <span className="text-slate-500 font-bold text-[8px]">ACCOUNT:</span>
                <span className="text-slate-400 truncate ml-1 text-[8px]">{userEmail}</span>
              </div>
            )
          )}
          {localTime && (
            <div className="flex items-center justify-between font-mono bg-[#130b2c] px-2 py-1 rounded border border-purple-900/30">
              <span className="text-slate-500 font-bold text-[8px]">TIME:</span>
              <span className="text-slate-400 text-[8px]">{new Date(localTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
