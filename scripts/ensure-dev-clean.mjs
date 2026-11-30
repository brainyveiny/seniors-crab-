import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const projectDir = process.cwd();
const lockPath = path.join(projectDir, ".next", "dev", "lock");
const normalizedDir = projectDir.toLowerCase();

function killLingeringWindowsNextDev() {
  try {
    const psCmd =
      "Get-CimInstance Win32_Process -Filter \"Name='node.exe'\" | Select-Object ProcessId,CommandLine | ConvertTo-Json -Compress";
    const raw = execFileSync("powershell.exe", ["-NoProfile", "-Command", psCmd], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
    if (!raw) return;

    const parsed = JSON.parse(raw);
    const list = Array.isArray(parsed) ? parsed : [parsed];
    for (const proc of list) {
      const pid = Number(proc?.ProcessId);
      const cmd = String(proc?.CommandLine ?? "");
      if (!pid || pid === process.pid) continue;

      const lowerCmd = cmd.toLowerCase();
      const isNextDev =
        lowerCmd.includes("next") &&
        (lowerCmd.includes("next dev") ||
          lowerCmd.includes("next\\dist\\bin\\next") ||
          lowerCmd.includes("next/dist/bin/next") ||
          lowerCmd.includes("start-server.js"));

      if (isNextDev && lowerCmd.includes(normalizedDir)) {
        try {
          execFileSync("taskkill", ["/PID", String(pid), "/T", "/F"], {
            stdio: "ignore",
          });
          console.log(`[dev-clean] Stopped lingering Next.js dev process (PID ${pid}).`);
        } catch {
          // Process may have already exited.
        }
      }
    }
  } catch {
    // Non-fatal: continue to lock cleanup.
  }
}

if (process.platform === "win32") {
  killLingeringWindowsNextDev();
}

if (fs.existsSync(lockPath)) {
  try {
    fs.rmSync(lockPath, { force: true });
  } catch {
    // If still locked by an external process, Next.js will report it.
  }
}
