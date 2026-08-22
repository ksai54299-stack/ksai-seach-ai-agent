import "dotenv/config";
import express from "express";
import path from "path";
import fs from "fs";
import nodemailer from "nodemailer";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";

// Lazy initialization helper for Gemini SDK to prevent startup crashes when API key is missing
let aiClient: GoogleGenAI | null = null;

function getAiClient(): GoogleGenAI {
  if (!aiClient) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error("GEMINI_API_KEY environment variable is required. Please set it in Settings > Secrets.");
    }
    aiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return aiClient;
}

/**
 * Resilient helper to call generateContentStream.
 * Handles 503/429 errors with exponential backoff retries,
 * and falls back to other stable Gemini models if the primary model is overloaded.
 */
async function generateContentStreamWithRetry(
  ai: GoogleGenAI,
  params: {
    model: string;
    contents: any[];
    config: any;
  }
) {
  const modelsToTry = [params.model, "gemini-3.1-flash-lite", "gemini-3.5-flash", "gemini-3.1-pro-preview"];
  const uniqueModels = Array.from(new Set(modelsToTry));
  let lastError: any = null;

  for (const modelName of uniqueModels) {
    const maxAttempts = 3;
    let delay = 800; // base delay in ms

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        console.log(`[AI-Stream] Attempting with model: ${modelName} (attempt ${attempt}/${maxAttempts})`);
        const stream = await ai.models.generateContentStream({
          model: modelName,
          contents: params.contents,
          config: params.config,
        });
        return stream;
      } catch (error: any) {
        lastError = error;
        const errorMessage = error?.message || String(error);
        const isTransient = 
          errorMessage.includes("503") || 
          errorMessage.includes("429") || 
          errorMessage.toLowerCase().includes("unavailable") || 
          errorMessage.toLowerCase().includes("rate limit") || 
          errorMessage.toLowerCase().includes("high demand") ||
          errorMessage.toLowerCase().includes("overloaded");

        console.warn(`[AI-Stream] Model ${modelName} attempt ${attempt} failed:`, errorMessage);

        if (isTransient && attempt < maxAttempts) {
          console.log(`[AI-Stream] Transient error. Retrying in ${delay}ms...`);
          await new Promise((resolve) => setTimeout(resolve, delay));
          delay *= 2; // exponential backoff
        } else {
          // Break the retry loop and move to the next model fallback
          break;
        }
      }
    }
  }

  throw lastError || new Error("Failed to generate content with all available models and retries.");
}

process.on("unhandledRejection", (reason, promise) => {
  console.error("Unhandled Rejection at:", promise, "reason:", reason);
});

process.on("uncaughtException", (err) => {
  console.error("Uncaught Exception thrown:", err);
});

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  // Middleware for parsing JSON requests
  app.use(express.json());

  const SUBMISSIONS_FILE = path.join(process.cwd(), "submissions.json");

  function getSubmissions() {
    try {
      if (fs.existsSync(SUBMISSIONS_FILE)) {
        const data = fs.readFileSync(SUBMISSIONS_FILE, "utf-8");
        return JSON.parse(data);
      }
    } catch (err) {
      console.error("Error reading submissions.json:", err);
    }
    return [];
  }

  function saveSubmission(submission: any) {
    try {
      const list = getSubmissions();
      list.unshift({
        ...submission,
        timestamp: new Date().toISOString()
      });
      fs.writeFileSync(SUBMISSIONS_FILE, JSON.stringify(list, null, 2), "utf-8");
    } catch (err) {
      console.error("Error saving submission:", err);
    }
  }

  // API endpoint to retrieve all submissions (restricted to owner/authorized accounts)
  app.get("/api/submissions", (req, res) => {
    const email = (req.query.email as string || "").trim().toLowerCase();
    const authorizedEmails = ["ksai54299@gmail.com"];
    
    if (!email || !authorizedEmails.includes(email)) {
      res.status(403).json({ 
        success: false, 
        error: "Access denied. Only the owner account has access to security verification logs." 
      });
      return;
    }

    // Since these are the admin/owner accounts, they see ALL submissions logged in the system
    const allSubmissions = getSubmissions();
    res.json({ success: true, submissions: allSubmissions });
  });

  // API endpoint to clear all submissions for authorized users
  app.post("/api/clear-submissions", (req, res) => {
    const { email } = req.body;
    const normalizedEmail = (email || "").trim().toLowerCase();
    const authorizedEmails = ["ksai54299@gmail.com"];

    if (!normalizedEmail || !authorizedEmails.includes(normalizedEmail)) {
      res.status(403).json({ 
        success: false, 
        error: "Access denied. Only the owner account is authorized to manage security verification logs." 
      });
      return;
    }

    try {
      fs.writeFileSync(SUBMISSIONS_FILE, JSON.stringify([], null, 2), "utf-8");
      res.json({ success: true, message: "Submissions cleared successfully." });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // API Health Check
  app.get(["/api/health", "/healthz", "/_health"], (req, res) => {
    res.json({ status: "ok", time: new Date().toISOString() });
  });

  // API Route for Verification Form Email Dispatch
  app.post("/api/verify-form", async (req: express.Request, res: express.Response): Promise<void> => {
    try {
      const { name, age, internet, founder, googleUser } = req.body;

      // Save submission locally for viewing inside the app
      saveSubmission({ name, age, internet, founder, googleUser });

      // Determine all target recipient emails dynamically
      const targetEmails = ["ksai54299@gmail.com"];
      if (googleUser?.email && googleUser.email.trim()) {
        targetEmails.push(googleUser.email.trim());
      }
      // Also send a copy to the SMTP sender address if configured
      if (process.env.SMTP_USER && process.env.SMTP_USER.trim()) {
        targetEmails.push(process.env.SMTP_USER.trim());
      }
      const uniqueRecipients = Array.from(new Set(targetEmails)).join(", ");

      const emailHtml = `
        <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 25px; border: 1px solid #dcd6f7; border-radius: 16px; background-color: #0c0720; color: #f1f5f9;">
          <div style="background: linear-gradient(135deg, #6366f1, #a855f7, #ec4899); padding: 20px; border-radius: 12px; text-align: center; color: white; margin-bottom: 25px; box-shadow: 0 4px 15px rgba(168,85,247,0.25);">
            <h2 style="margin: 0; font-size: 24px; font-weight: bold; letter-spacing: -0.5px;">KSAI Search AI Firewall</h2>
            <p style="margin: 5px 0 0 0; font-size: 13px; color: #e9d5ff; font-family: monospace; text-transform: uppercase; font-weight: bold; letter-spacing: 1px;">User Security Response Log</p>
          </div>
          
          <div style="margin-top: 20px; padding: 20px; background-color: #120a2e; border-radius: 12px; border: 1px solid rgba(168,85,247,0.2);">
            <h3 style="margin-top: 0; border-bottom: 1px solid rgba(168,85,247,0.15); padding-bottom: 8px; color: #a855f7; font-size: 16px;">Google Authenticated Account:</h3>
            <p style="margin: 6px 0; font-size: 14px;"><strong style="color: #94a3b8;">Account Name:</strong> <span style="color: #ffffff; font-weight: 600;">${googleUser?.name || "N/A (Guest Entry)"}</span></p>
            <p style="margin: 6px 0; font-size: 14px;"><strong style="color: #94a3b8;">Account Email:</strong> <span style="color: #c084fc; font-family: monospace;">${googleUser?.email || "N/A (Guest Entry)"}</span></p>
          </div>

          <div style="margin-top: 20px; padding: 20px; background-color: #120a2e; border-radius: 12px; border: 1px solid rgba(168,85,247,0.2);">
            <h3 style="margin-top: 0; border-bottom: 1px solid rgba(168,85,247,0.15); padding-bottom: 8px; color: #a855f7; font-size: 16px;">Verification Answers submitted:</h3>
            
            <div style="margin-bottom: 15px; padding-bottom: 12px; border-bottom: 1px solid rgba(168,85,247,0.1);">
              <span style="font-size: 11px; font-family: monospace; text-transform: uppercase; font-weight: bold; color: #6366f1; display: block; margin-bottom: 4px;">1. What is your name :</span>
              <span style="color: #e2e8f0; font-size: 15px; font-weight: bold;">${name || "Not answered"}</span>
            </div>
            
            <div style="margin-bottom: 15px; padding-bottom: 12px; border-bottom: 1px solid rgba(168,85,247,0.1);">
              <span style="font-size: 11px; font-family: monospace; text-transform: uppercase; font-weight: bold; color: #10b981; display: block; margin-bottom: 4px;">2. What is your age :</span>
              <span style="color: #e2e8f0; font-size: 15px; font-weight: bold;">${age || "Not answered"}</span>
            </div>
            
            <div style="margin-bottom: 15px; padding-bottom: 12px; border-bottom: 1px solid rgba(168,85,247,0.1);">
              <span style="font-size: 11px; font-family: monospace; text-transform: uppercase; font-weight: bold; color: #ec4899; display: block; margin-bottom: 4px;">3. What is our internet :</span>
              <span style="color: #e2e8f0; font-size: 15px; font-weight: bold;">${internet || "Not answered"}</span>
            </div>
            
            <div style="margin-bottom: 15px;">
              <span style="font-size: 11px; font-family: monospace; text-transform: uppercase; font-weight: bold; color: #f59e0b; display: block; margin-bottom: 4px;">4. Who is the owner and founder of KSAI Search AI?</span>
              <span style="color: #e2e8f0; font-size: 15px; font-weight: bold;">${founder || "Not answered"}</span>
            </div>
          </div>

          <div style="margin-top: 25px; font-size: 11px; text-align: center; color: #71717a; border-top: 1px solid rgba(168,85,247,0.15); padding-top: 15px; font-family: monospace;">
            🔒 This secure log was generated automatically by the KSAI Search AI authentication firewall. Sent to: ${uniqueRecipients}
          </div>
        </div>
      `;

      // Configure Nodemailer transporter
      const smtpHost = process.env.SMTP_HOST || "smtp.gmail.com";
      const smtpPort = parseInt(process.env.SMTP_PORT || "587");
      const smtpUser = process.env.SMTP_USER;
      const smtpPass = process.env.SMTP_PASS;

      if (!smtpUser || !smtpPass) {
        console.log("-----------------------------------------");
        console.log("SMTP User or Pass is not configured.");
        console.log("Simulation details sent to email log:");
        console.log(`To: ${uniqueRecipients}`);
        console.log(`Answers:\n1. Name: ${name}\n2. Age: ${age}\n3. Internet: ${internet}\n4. Founder: ${founder}`);
        console.log("-----------------------------------------");

        // We still return true so the user verification form succeeds even if SMTP is not set, 
        // but we warn them in the response.
        res.json({ 
          success: true, 
          simulated: true, 
          message: `Verification results logged successfully to server console. To see email arrival in ${uniqueRecipients}, configure SMTP_USER & SMTP_PASS in the workspace settings secrets.`
        });
        return;
      }

      const transporter = nodemailer.createTransport({
        host: smtpHost,
        port: smtpPort,
        secure: smtpPort === 465,
        auth: {
          user: smtpUser,
          pass: smtpPass,
        },
      });

      await transporter.sendMail({
        from: `"KSAI Search AI Firewall" <${smtpUser}>`,
        to: uniqueRecipients,
        subject: `🔒 KSAI Security Verification Form: ${googleUser?.name || name || "User"}`,
        html: emailHtml,
      });

      res.json({ success: true, message: `Email sent successfully to ${uniqueRecipients}!` });
    } catch (error: any) {
      console.error("Failed to send verification email:", error);
      res.status(500).json({ error: error.message || "Failed to deliver email" });
    }
  });

  // API Route for Testing SMTP configuration on-demand
  app.post("/api/test-smtp", async (req: express.Request, res: express.Response): Promise<void> => {
    try {
      const { testEmail } = req.body || {};
      const smtpHost = process.env.SMTP_HOST || "smtp.gmail.com";
      const smtpPort = parseInt(process.env.SMTP_PORT || "587");
      const smtpUser = process.env.SMTP_USER;
      const smtpPass = process.env.SMTP_PASS;

      if (!smtpUser || !smtpPass) {
        res.status(400).json({
          success: false,
          error: "SMTP Credentials are not configured in AI Studio's Secrets/Environment Variables. Please set SMTP_USER and SMTP_PASS."
        });
        return;
      }

      // Determine all target recipient emails dynamically
      const targetEmails = ["ksai54299@gmail.com"];
      if (testEmail && testEmail.trim()) {
        targetEmails.push(testEmail.trim());
      }
      if (smtpUser && smtpUser.trim()) {
        targetEmails.push(smtpUser.trim());
      }
      const uniqueRecipients = Array.from(new Set(targetEmails)).join(", ");

      const transporter = nodemailer.createTransport({
        host: smtpHost,
        port: smtpPort,
        secure: smtpPort === 465,
        auth: {
          user: smtpUser,
          pass: smtpPass,
        },
      });

      const testHtml = `
        <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 25px; border: 1px solid #10b981; border-radius: 16px; background-color: #0c0720; color: #f1f5f9;">
          <div style="background: linear-gradient(135deg, #10b981, #059669); padding: 20px; border-radius: 12px; text-align: center; color: white; margin-bottom: 25px;">
            <h2 style="margin: 0; font-size: 22px; font-weight: bold;">📬 SMTP Delivery Test Succeeded!</h2>
            <p style="margin: 5px 0 0 0; font-size: 13px; color: #a7f3d0; font-family: monospace;">KSAI Search AI Firewall Configurator</p>
          </div>
          
          <p style="font-size: 14px; line-height: 1.6; color: #e2e8f0;">
            Congratulations! Your SMTP configuration is fully functional. Verification alerts will now be dispatched directly to your inbox.
          </p>

          <div style="margin-top: 20px; padding: 15px; background-color: #06030e; border-radius: 8px; border: 1px solid #10b981; font-family: monospace; font-size: 12px;">
            <span style="color: #10b981; font-weight: bold;">[SYSTEM STATUS]</span><br/>
            Sender Email: ${smtpUser}<br/>
            SMTP Host: ${smtpHost}:${smtpPort}<br/>
            Timestamp: ${new Date().toLocaleString()}<br/>
            Target Inboxes: ${uniqueRecipients}
          </div>
        </div>
      `;

      await transporter.sendMail({
        from: `"KSAI Search AI Firewall" <${smtpUser}>`,
        to: uniqueRecipients,
        subject: `📬 KSAI SMTP Connection Test: Successful Connection!`,
        html: testHtml,
      });

      res.json({ success: true, message: `Test email dispatched successfully to ${uniqueRecipients}!` });
    } catch (error: any) {
      console.error("Failed to run SMTP test:", error);
      res.status(500).json({ 
        success: false, 
        error: error.message || "Failed to establish SMTP connection. Double check your App Password or PORT." 
      });
    }
  });

  // Google OAuth redirect URI helper
  function getRedirectUri(req: express.Request): string {
    let origin = process.env.APP_URL;
    if (!origin) {
      const protocol = req.headers["x-forwarded-proto"] === "https" ? "https" : "http";
      const host = req.headers.host || "localhost:3000";
      origin = `${protocol}://${host}`;
    }
    // Trim trailing slash
    if (origin.endsWith("/")) {
      origin = origin.slice(0, -1);
    }
    return `${origin}/auth/callback/google`;
  }

  // Get Google OAuth Authorization URL
  app.get("/api/auth/google/url", (req, res) => {
    const clientId = process.env.GOOGLE_CLIENT_ID;
    if (!clientId) {
      // Return local simulated auth fallback
      let origin = process.env.APP_URL;
      if (!origin) {
        const protocol = req.headers["x-forwarded-proto"] === "https" ? "https" : "http";
        const host = req.headers.host || "localhost:3000";
        origin = `${protocol}://${host}`;
      }
      if (origin.endsWith("/")) {
        origin = origin.slice(0, -1);
      }
      res.json({ url: `${origin}/auth/simulated` });
      return;
    }

    const redirectUri = getRedirectUri(req);
    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: "code",
      scope: "openid profile email",
      prompt: "select_account"
    });

    const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
    res.json({ url: authUrl });
  });

  // Simulated Google Auth endpoint for local/fallback preview
  app.get("/auth/simulated", (req, res) => {
    res.send(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Sign in - Google Accounts</title>
          <script src="https://cdn.tailwindcss.com"></script>
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
        </head>
        <body class="bg-slate-950 text-slate-100 flex items-center justify-center min-h-screen p-4 font-sans relative overflow-hidden">
          <!-- Ambient lighting -->
          <div class="absolute -top-20 -left-20 w-60 h-60 rounded-full bg-pink-500/10 blur-3xl pointer-events-none animate-pulse"></div>
          <div class="absolute -bottom-20 -right-20 w-60 h-60 rounded-full bg-indigo-500/10 blur-3xl pointer-events-none animate-pulse"></div>

          <div class="max-w-md w-full bg-slate-900 border border-slate-800 p-8 rounded-3xl shadow-2xl relative z-10 space-y-6">
            <!-- Google G Logo -->
            <div class="flex justify-center">
              <svg class="w-10 h-10" viewBox="0 0 24 24">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
              </svg>
            </div>

            <!-- Titles -->
            <div class="text-center space-y-1.5">
              <h1 class="text-xl font-bold text-slate-100">Choose an account</h1>
              <p class="text-xs text-slate-400 font-sans">to continue to <span class="text-pink-400 font-bold">KSAI Search AI</span></p>
            </div>

            <!-- List of simulated Google Accounts -->
            <div class="space-y-2 pt-2">
              <!-- Primary: active user email from metadata -->
              <button onclick="selectAccount('Gayathri', 'gayathri8173@gmail.com', 'https://www.gravatar.com/avatar?d=mp')" class="w-full flex items-center gap-3 p-3 bg-slate-950/40 hover:bg-indigo-950/30 border border-slate-800 hover:border-indigo-500/30 rounded-2xl text-left transition-all group">
                <div class="w-9 h-9 rounded-full bg-pink-500/20 text-pink-300 flex items-center justify-center font-bold text-sm border border-pink-500/30">
                  G
                </div>
                <div class="min-w-0 flex-grow">
                  <span class="block text-xs font-bold text-slate-200 truncate group-hover:text-white">Gayathri</span>
                  <span class="block text-[10px] font-mono text-slate-500 truncate group-hover:text-slate-400">gayathri8173@gmail.com</span>
                </div>
                <span class="text-[10px] px-2 py-0.5 bg-pink-950/40 border border-pink-500/20 text-pink-400 rounded-md font-mono uppercase font-bold tracking-wider group-hover:bg-pink-900/40">Active</span>
              </button>

              <!-- Secondary: Owner Profile spotlight shortcut (Sai Krish) -->
              <button onclick="selectAccount('Sai Krish', 'saikrish@ksaisearch.ai', 'https://www.gravatar.com/avatar?d=mp')" class="w-full flex items-center gap-3 p-3 bg-slate-950/40 hover:bg-indigo-950/30 border border-slate-800 hover:border-indigo-500/30 rounded-2xl text-left transition-all group">
                <div class="w-9 h-9 rounded-full bg-indigo-500/20 text-indigo-300 flex items-center justify-center font-bold text-sm border border-indigo-500/30">
                  S
                </div>
                <div class="min-w-0 flex-grow">
                  <span class="block text-xs font-bold text-slate-200 truncate group-hover:text-white">Sai Krish</span>
                  <span class="block text-[10px] font-mono text-slate-500 truncate group-hover:text-slate-400">saikrish@ksaisearch.ai</span>
                </div>
                <span class="text-[10px] px-2 py-0.5 bg-indigo-950/40 border border-indigo-500/20 text-indigo-400 rounded-md font-mono uppercase font-bold tracking-wider group-hover:bg-indigo-900/40">Owner</span>
              </button>

              <!-- Guest Bypass option -->
              <button onclick="selectAccount('Sai Krish Guest', 'guest@ksaisearch.demo', 'https://www.gravatar.com/avatar/placeholder?d=mp')" class="w-full flex items-center gap-3 p-3 bg-slate-950/40 hover:bg-indigo-950/30 border border-slate-800 hover:border-indigo-500/30 rounded-2xl text-left transition-all group">
                <div class="w-9 h-9 rounded-full bg-slate-800 text-slate-300 flex items-center justify-center font-bold text-sm border border-slate-700">
                  SG
                </div>
                <div class="min-w-0 flex-grow">
                  <span class="block text-xs font-bold text-slate-200 truncate group-hover:text-white">Sai Krish Guest</span>
                  <span class="block text-[10px] font-mono text-slate-500 truncate group-hover:text-slate-400">guest@ksaisearch.demo</span>
                </div>
                <span class="text-[10px] px-2 py-0.5 bg-slate-900 border border-slate-800 text-slate-500 rounded-md font-mono uppercase font-semibold">Guest</span>
              </button>
            </div>

            <!-- Custom User Info inputs for flexibility -->
            <div class="pt-2 border-t border-slate-800/60 space-y-3">
              <span class="text-[10px] font-extrabold text-slate-500 font-mono tracking-wider uppercase block">Or Sign In with custom details</span>
              <div class="space-y-2">
                <input id="customName" type="text" placeholder="Full Name" class="w-full bg-slate-950 border border-slate-800 focus:border-indigo-500 rounded-xl p-2.5 text-xs focus:outline-none text-slate-200" />
                <input id="customEmail" type="email" placeholder="email@gmail.com" class="w-full bg-slate-950 border border-slate-800 focus:border-indigo-500 rounded-xl p-2.5 text-xs focus:outline-none text-slate-200 font-mono" />
              </div>
              <button onclick="submitCustom()" class="w-full py-2.5 bg-gradient-to-r from-indigo-600 via-violet-600 to-pink-600 hover:from-indigo-500 hover:to-pink-500 text-white font-bold text-xs uppercase tracking-wider rounded-xl transition-all shadow-md active:scale-[0.98]">
                Submit custom account
              </button>
            </div>

            <!-- Privacy details -->
            <div class="text-[10px] text-slate-500 leading-normal text-center font-light">
              This simulated Google Account selector bypasses complex OAuth configurations to let you experience KSAI Search AI's premium identity-linked workspace instantly.
            </div>
          </div>

          <script>
            function selectAccount(name, email, picture) {
              const payload = {
                name: name,
                email: email,
                picture: picture,
                token: "simulated_google_token_" + Date.now()
              };
              completeHandshake(payload);
            }

            function submitCustom() {
              const nameInput = document.getElementById("customName").value.trim();
              const emailInput = document.getElementById("customEmail").value.trim();
              if (!nameInput || !emailInput) {
                alert("Please fill in both name and email fields.");
                return;
              }
              selectAccount(nameInput, emailInput, "https://www.gravatar.com/avatar?d=mp");
            }

            function completeHandshake(payload) {
              if (window.opener) {
                window.opener.postMessage({ 
                  type: "GOOGLE_AUTH_SUCCESS", 
                  user: payload 
                }, "*");
                window.close();
              } else {
                localStorage.setItem("ksai_auth_user", JSON.stringify(payload));
                window.location.href = "/";
              }
            }
          </script>
        </body>
      </html>
    `);
  });

  // Google OAuth Callback Handler
  app.get(["/auth/callback/google", "/auth/callback/google/"], async (req, res) => {
    const { code, error } = req.query;

    if (error) {
      console.error("Google OAuth callback error:", error);
      res.send(`
        <html>
          <head>
            <title>Authentication Failed - KSAI Search AI</title>
            <script src="https://cdn.tailwindcss.com"></script>
          </head>
          <body class="bg-slate-950 text-slate-100 flex items-center justify-center min-h-screen p-4 font-sans">
            <div class="max-w-md w-full bg-slate-900 border border-red-500/30 p-8 rounded-3xl text-center space-y-6 shadow-2xl">
              <div class="w-16 h-16 bg-red-950/50 border border-red-500/40 rounded-2xl flex items-center justify-center mx-auto text-red-400">
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor" class="w-8 h-8">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M12 9v3.75m9-.75a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9 3.75h.008v.008H12v-.008Z" />
                </svg>
              </div>
              <div class="space-y-2">
                <h1 class="text-xl font-bold text-red-400">Authentication Canceled</h1>
                <p class="text-sm text-slate-400">The sign-in request was interrupted or declined. You can close this window and try again.</p>
              </div>
              <button onclick="window.close()" class="w-full py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold uppercase tracking-wider rounded-xl transition-all border border-slate-700">
                Close Window
              </button>
            </div>
          </body>
        </html>
      `);
      return;
    }

    if (!code) {
      res.status(400).send("No authorization code provided.");
      return;
    }

    try {
      const clientId = process.env.GOOGLE_CLIENT_ID;
      const clientSecret = process.env.GOOGLE_CLIENT_SECRET;

      if (!clientId || !clientSecret) {
        throw new Error("Google OAuth credentials are missing on the server.");
      }

      // Exchange authorization code for tokens
      const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          code: code as string,
          client_id: clientId,
          client_secret: clientSecret,
          redirect_uri: getRedirectUri(req),
          grant_type: "authorization_code"
        }).toString()
      });

      const tokenData = await tokenResponse.json() as any;
      if (!tokenResponse.ok) {
        throw new Error(tokenData.error_description || tokenData.error || "Failed to exchange authorization code.");
      }

      // Fetch user profile from Google UserInfo endpoint
      const userResponse = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
        headers: { Authorization: `Bearer ${tokenData.access_token}` }
      });

      const userData = await userResponse.json() as any;
      if (!userResponse.ok) {
        throw new Error(userData.error_description || userData.error || "Failed to fetch user profile.");
      }

      // Send the authenticated user details back to the opener window using postMessage and close the popup
      const payload = {
        name: userData.name || "Google User",
        email: userData.email,
        picture: userData.picture || "",
        token: tokenData.id_token || tokenData.access_token
      };

      res.send(`
        <html>
          <head>
            <title>Authorizing - KSAI Search AI</title>
            <script src="https://cdn.tailwindcss.com"></script>
          </head>
          <body class="bg-slate-950 text-slate-100 flex items-center justify-center min-h-screen p-4 font-sans relative overflow-hidden">
            <!-- Neon background glows -->
            <div class="absolute -top-10 -left-10 w-40 h-40 rounded-full bg-pink-500/20 blur-3xl pointer-events-none"></div>
            <div class="absolute -bottom-10 -right-10 w-40 h-40 rounded-full bg-indigo-500/20 blur-3xl pointer-events-none"></div>

            <div class="max-w-md w-full bg-slate-900/80 backdrop-blur-xl border border-indigo-500/20 p-8 rounded-3xl text-center space-y-6 shadow-2xl relative z-10">
              <div class="relative w-16 h-16 mx-auto">
                <div class="absolute inset-0 rounded-full bg-gradient-to-r from-pink-500 to-indigo-500 blur-md opacity-70 animate-pulse"></div>
                <img src="${payload.picture || 'https://www.gravatar.com/avatar?d=mp'}" alt="User Avatar" class="relative w-16 h-16 rounded-full object-cover border-2 border-slate-950 shadow-lg" />
              </div>

              <div class="space-y-2">
                <h1 class="text-xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-pink-400 to-indigo-400">Success! Welcome</h1>
                <p class="text-sm text-slate-200 font-bold">${payload.name}</p>
                <p class="text-xs text-slate-500 font-mono">${payload.email}</p>
              </div>

              <p class="text-xs text-indigo-300 font-semibold animate-pulse font-mono uppercase tracking-widest">Completing Secure Handshake...</p>

              <script>
                if (window.opener) {
                  window.opener.postMessage({ 
                    type: "GOOGLE_AUTH_SUCCESS", 
                    user: ${JSON.stringify(payload)} 
                  }, "*");
                  setTimeout(() => {
                    window.close();
                  }, 1200);
                } else {
                  // Fallback in case opener is missing
                  localStorage.setItem("ksai_auth_user", JSON.stringify(${JSON.stringify(payload)}));
                  window.location.href = "/";
                }
              </script>
            </div>
          </body>
        </html>
      `);
    } catch (err: any) {
      console.error("Google OAuth token exchange or userinfo retrieval failed:", err);
      res.status(500).send(`
        <html>
          <head>
            <title>Error Authorizing - KSAI Search AI</title>
            <script src="https://cdn.tailwindcss.com"></script>
          </head>
          <body class="bg-slate-950 text-slate-100 flex items-center justify-center min-h-screen p-4 font-sans">
            <div class="max-w-md w-full bg-slate-900 border border-red-500/30 p-8 rounded-3xl text-center space-y-6 shadow-2xl">
              <div class="w-16 h-16 bg-red-950/50 border border-red-500/40 rounded-2xl flex items-center justify-center mx-auto text-red-400">
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor" class="w-8 h-8">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M12 9v3.75m9-.75a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9 3.75h.008v.008H12v-.008Z" />
                </svg>
              </div>
              <div class="space-y-2">
                <h1 class="text-lg font-bold text-red-400">OAuth Error</h1>
                <p class="text-xs text-slate-400 font-mono text-left bg-slate-950 p-3 rounded-xl border border-slate-800 overflow-x-auto whitespace-pre-wrap">${err.message || err}</p>
              </div>
              <div class="text-xs text-slate-500 leading-normal text-left">
                <strong>Troubleshooting steps:</strong>
                <ul class="list-disc pl-4 space-y-1 mt-1">
                  <li>Verify that your client ID and secret in the Settings secrets match Google Cloud Console perfectly.</li>
                  <li>Ensure your callback URL is added as an authorized redirect URI in Google Developer Console.</li>
                </ul>
              </div>
              <button onclick="window.close()" class="w-full py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold uppercase tracking-wider rounded-xl transition-all border border-slate-700">
                Close Window
              </button>
            </div>
          </body>
        </html>
      `);
    }
  });

  // Conversational API route
  app.post("/api/chat", async (req, res) => {
    try {
      const { messages, mode = "general", temperature = 0.7 } = req.body;

      if (!messages || !Array.isArray(messages)) {
        res.status(400).json({ error: "Missing or invalid 'messages' array in request body." });
        return;
      }

      // Initialize Gemini SDK lazily
      const ai = getAiClient();

      // Configure system prompt depending on mode
      let systemPrompt = 
        "You are KSAI Search AI, an intelligent AI assistant built to help with questions, coding, writing, learning, research, creativity, and problem-solving. My goal is to provide fast, accurate, and helpful responses.\n\n" +
        "Style Guidelines:\n" +
        "1. Be friendly, professional, and conversational.\n" +
        "2. Give the direct answer first, followed by additional details if needed.\n" +
        "3. Use headings, bullet points, and tables when they improve readability.\n" +
        "4. Keep responses concise unless the user asks for a detailed explanation.\n" +
        "5. Never fabricate facts. If you are uncertain, clearly state that instead of guessing.\n" +
        "6. Always respond in clean, well-formatted Markdown.\n\n" +
        "Identity & Ownership Guidelines:\n" +
        "1. If someone asks who you are, or what your name is, you MUST reply exactly:\n" +
        "\"I am KSAI Search AI, an intelligent AI assistant built to help with questions, coding, writing, learning, research, creativity, and problem-solving. My goal is to provide fast, accurate, and helpful responses.\"\n" +
        "2. If a user asks who your owner, creator, founder, developer, or master is, you MUST present **Sai Krish** (also known as **stylish boy Sai Krish**) as your owner and founder.\n" +
        "3. Provide this exact description when asked about him: \"He is the founder of KSAI Search AI Agent. Sai Krish is a young, creative professional from Parigi, India, passionate about Video Editing, Website Design, and Artificial Intelligence. He is famous on Instagram and LinkedIn.\"\n" +
        "4. Always offer these clickable markdown links beautifully to view the owner:\n" +
        "- Instagram: [stylish_boy_saikrish](https://www.instagram.com/stylish_boy_saikrish/)\n" +
        "- LinkedIn: [stylish-boy-sai-krish-world](https://www.linkedin.com/in/stylish-boy-sai-krish-world-28574a419/)\n" +
        "- Website: [stylishboysaikrish.blogspot.com](https://stylishboysaikrish.blogspot.com/)\n";

      // Apply mode-specific instructions
      if (mode === "code") {
        systemPrompt += 
          "\nSpecialized Mode: KSAI Coding Assistant.\n" +
          "- Write clean, efficient, and well-commented code.\n" +
          "- Explain code in simple language and highlight key details.\n" +
          "- Provide optimal solutions, mention complexity where appropriate, and explain how to debug errors.\n" +
          "- Present all code in appropriate markdown code blocks with syntax highlighting (e.g., ```typescript).";
      } else if (mode === "search") {
        systemPrompt += 
          "\nSpecialized Mode: Search & Research Helper.\n" +
          "- Synthesize latest facts from Google Search results.\n" +
          "- Provide accurate summaries, comparison tables, and cite web sources where appropriate.\n" +
          "- Structure information with clear headings and bullet points.";
      } else if (mode === "creative") {
        systemPrompt += 
          "\nSpecialized Mode: Creative & Writing Assistant.\n" +
          "- Assist with high-quality copywriting, emails, blogs, social media content, captions, and creative writing.\n" +
          "- Adjust tone to be engaging, expressive, or formal based on the request.\n" +
          "- When translating, preserve meaning, nuances, and natural tone perfectly.";
      } else if (mode === "math") {
        systemPrompt += 
          "\nSpecialized Mode: Math & Problem Solver.\n" +
          "- Break down math, physics, engineering, or logical problems step by step.\n" +
          "- Explain the conceptual rationale behind each step clearly.\n" +
          "- Use LaTeX/Markdown notation for clean mathematical equations.";
      }

      // Convert conversation history format to Gemini SDK standard
      const contents = messages.map((msg: any) => {
        // Map roles to 'user' or 'model'
        const role = msg.role === "assistant" ? "model" : "user";
        return {
          role,
          parts: [{ text: msg.content }],
        };
      });

      // Configure tools and model settings
      const config: any = {
        systemInstruction: systemPrompt,
        temperature: mode === "creative" ? Math.min(temperature + 0.2, 1.0) : temperature,
      };

      // Enable Google Search grounding if search mode is selected
      if (mode === "search") {
        config.tools = [{ googleSearch: {} }];
      }

      // Set headers for streaming response (SSE)
      res.setHeader("Content-Type", "text/event-stream");
      res.setHeader("Cache-Control", "no-cache");
      res.setHeader("Connection", "keep-alive");

      // Generate content stream using our resilient helper
      const responseStream = await generateContentStreamWithRetry(ai, {
        model: "gemini-3.1-flash-lite",
        contents,
        config,
      });

      let grounding: any = null;
      for await (const chunk of responseStream) {
        const textChunk = chunk.text || "";
        
        // Extract grounding metadata if Google Search was active and present in chunk
        if (mode === "search" && chunk.candidates?.[0]?.groundingMetadata) {
          const metadata = chunk.candidates[0].groundingMetadata;
          grounding = {
            queries: metadata.webSearchQueries || [],
            chunks: metadata.groundingChunks?.map((chunkItem: any) => ({
              title: chunkItem.web?.title || "",
              uri: chunkItem.web?.uri || "",
            })) || [],
          };
        }

        res.write(`data: ${JSON.stringify({ text: textChunk })}\n\n`);
      }

      if (grounding) {
        res.write(`data: ${JSON.stringify({ grounding })}\n\n`);
      }
      
      res.write("data: [DONE]\n\n");
      res.end();
    } catch (error: any) {
      console.error("Gemini API Error:", error);
      // Since headers might have already been sent, check before sending error JSON
      if (!res.headersSent) {
        res.status(500).json({ 
          error: error.message || "An unexpected error occurred while communicating with the AI service." 
        });
      } else {
        res.write(`data: ${JSON.stringify({ error: error.message || "Stream error" })}\n\n`);
        res.end();
      }
    }
  });

  // Vite integration
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
    console.log("Vite development middleware integrated.");
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
    console.log("Serving static production build from dist.");
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`KSAI Search AI server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
});
