const { spawn } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");

// Use the dedicated Python 3.12 venv that has TensorFlow/OpenCV/PyAV support.
// Falls back to the system 'python' if the venv doesn't exist yet.
const venvPython =
  process.platform === "win32"
    ? path.join(root, ".interview_venv", "Scripts", "python.exe")
    : path.join(root, ".interview_venv", "bin", "python");

const python = fs.existsSync(venvPython) ? venvPython : "python";
const worker = path.join(root, "ai_engine", "interview_worker.py");

const child = spawn(python, [worker], {
  cwd: root,
  env: process.env,
  stdio: "inherit",
});

child.on("exit", (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }
  process.exit(code ?? 0);
});

child.on("error", (error) => {
  console.error(`Failed to start interview AI with ${python}: ${error.message}`);
  process.exit(1);
});
