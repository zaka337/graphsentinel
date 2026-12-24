import { execSync } from "node:child_process";

export default function teardown() {
  const python = process.env.PYTHON ?? (process.platform === "win32" ? ".venv\\Scripts\\python" : ".venv/bin/python");
  execSync(`${python} tests/browser_server.py --drop`, { cwd: "../backend", stdio: "inherit" });
}
