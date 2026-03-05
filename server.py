#!/usr/bin/env python3
"""
GPU Yöneticisi — Backend API
nvidia-smi tabanlı GPU izleme sunucusu (http://localhost:7878)
"""

import subprocess, json, re, os, signal
from http.server import HTTPServer, BaseHTTPRequestHandler
from urllib.parse import urlparse

PORT = 7878

# ── nvidia-smi helpers ────────────────────────────────────────────────

QUERY_FIELDS = [
    "index", "name", "uuid",
    "temperature.gpu", "fan.speed",
    "utilization.gpu",
    "memory.total", "memory.used", "memory.free",
    "power.draw", "power.limit",
    "clocks.sm", "clocks.mem",
    "pcie.link.gen.current",
    "driver_version",
]


def run(cmd):
    try:
        r = subprocess.run(cmd, capture_output=True, text=True, timeout=8)
        return r.stdout.strip()
    except Exception:
        return ""


def get_cuda_version():
    """Parse CUDA version from nvidia-smi header line."""
    out = run(["nvidia-smi"])
    m = re.search(r"CUDA Version:\s*([\d.]+)", out)
    return m.group(1) if m else None


def parse_val(v, cast=None):
    """Strip units and cast."""
    if v in ("N/A", "[N/A]", "", None):
        return None
    v = v.strip().split()[0]   # "85 W" → "85"
    if cast:
        try:
            return cast(v)
        except Exception:
            return None
    return v


def get_gpu_info():
    fields = ",".join(QUERY_FIELDS)
    out = run(["nvidia-smi",
               f"--query-gpu={fields}",
               "--format=csv,noheader,nounits"])
    if not out:
        return None, None, None

    gpus = []
    driver = None

    for line in out.splitlines():
        parts = [p.strip() for p in line.split(",")]
        if len(parts) < len(QUERY_FIELDS):
            continue

        (idx, name, uuid,
         temp, fan,
         util_gpu,
         mem_total, mem_used, mem_free,
         pwr_draw, pwr_limit,
         clk_sm, clk_mem,
         pcie_gen,
         drv) = parts[:len(QUERY_FIELDS)]

        if driver is None:
            driver = drv

        gpus.append({
            "index":          parse_val(idx, int),
            "name":           name,
            "uuid":           uuid,
            "temperature":    parse_val(temp, float),
            "fan_speed":      parse_val(fan, float),
            "utilization_gpu":parse_val(util_gpu, float),
            "memory_total":   parse_val(mem_total, float),
            "memory_used":    parse_val(mem_used, float),
            "memory_free":    parse_val(mem_free, float),
            "power_draw":     parse_val(pwr_draw, float),
            "power_limit":    parse_val(pwr_limit, float),
            "clocks_sm":      parse_val(clk_sm, int),
            "clocks_mem":     parse_val(clk_mem, int),
            "pcie_gen":       parse_val(pcie_gen, int),
        })

    cuda = get_cuda_version()
    return gpus, driver, cuda


def get_processes():
    # Query by gpu_uuid (gpu_index is not a valid field in this driver version)
    out = run(["nvidia-smi",
               "--query-compute-apps=gpu_uuid,pid,used_gpu_memory,name",
               "--format=csv,noheader,nounits"])
    procs = []
    if not out:
        return procs

    # Build uuid → index map from GPU list
    uuid_to_index = {}
    gpu_out = run(["nvidia-smi",
                   "--query-gpu=index,uuid",
                   "--format=csv,noheader,nounits"])
    for line in gpu_out.splitlines():
        parts = [p.strip() for p in line.split(",")]
        if len(parts) >= 2:
            uuid_to_index[parts[1]] = int(parts[0])

    for line in out.splitlines():
        line = line.strip()
        if not line:
            continue
        parts = [p.strip() for p in line.split(",")]
        if len(parts) < 4:
            continue
        gpu_uuid, pid, mem, pname = parts[0], parts[1], parts[2], ",".join(parts[3:]).strip()
        gpu_idx = uuid_to_index.get(gpu_uuid, 0)
        username = _get_username(pid)
        procs.append({
            "gpu_index":    gpu_idx,
            "pid":          parse_val(pid, int),
            "used_memory":  parse_val(mem, float),
            "name":         pname,
            "username":     username,
        })
    return procs



def _get_username(pid):
    try:
        out = subprocess.run(
            ["ps", "-o", "user=", "-p", str(pid)],
            capture_output=True, text=True, timeout=3
        ).stdout.strip()
        return out or "?"
    except Exception:
        return "?"


# ── HTTP Handler ──────────────────────────────────────────────────────

class Handler(BaseHTTPRequestHandler):

    def log_message(self, fmt, *args):
        pass  # Sessiz log

    def send_json(self, code, obj):
        body = json.dumps(obj, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Access-Control-Allow-Origin", "*")
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.end_headers()

    def do_GET(self):
        path = urlparse(self.path).path

        if path == "/api/gpus":
            gpus, driver, cuda = get_gpu_info()
            if gpus is None:
                self.send_json(503, {"error": "nvidia-smi bulunamadı veya GPU yok"})
                return
            self.send_json(200, {
                "gpus": gpus,
                "driver_version": driver,
                "cuda_version": cuda,
            })

        elif path == "/api/processes":
            procs = get_processes()
            self.send_json(200, {"processes": procs})

        elif path == "/api/health":
            self.send_json(200, {"status": "ok"})

        else:
            self.send_json(404, {"error": "Endpoint bulunamadı"})

    def do_POST(self):
        path = urlparse(self.path).path
        m = re.match(r"^/api/kill/(\d+)$", path)
        if m:
            pid = int(m.group(1))
            try:
                os.kill(pid, signal.SIGTERM)
                self.send_json(200, {"killed": pid})
            except ProcessLookupError:
                self.send_json(404, {"error": "Süreç bulunamadı"})
            except PermissionError:
                self.send_json(403, {"error": "İzin reddedildi (sudo gerekebilir)"})
            return

        m2 = re.match(r"^/api/gpu/(\d+)/fan$", path)
        if m2:
            gpu_idx = int(m2.group(1))
            try:
                length = int(self.headers.get("Content-Length", 0))
                if length == 0:
                    self.send_json(400, {"error": "Gövde eksik"})
                    return
                body = self.rfile.read(length).decode("utf-8")
                data = json.loads(body)
                mode = data.get("mode") # "auto" veya "manual"
                
                if mode == "auto":
                    subprocess.run(["nvidia-settings", "-a", f"[gpu:{gpu_idx}]/GPUFanControlState=0"], check=False)
                    self.send_json(200, {"success": True, "mode": "auto"})
                elif mode == "manual":
                    speed = int(data.get("speed", 50))
                    speed = max(0, min(100, speed))
                    subprocess.run(["nvidia-settings", "-a", f"[gpu:{gpu_idx}]/GPUFanControlState=1"], check=False)
                    subprocess.run(["nvidia-settings", "-a", f"[fan:{gpu_idx}]/GPUTargetFanSpeed={speed}"], check=False)
                    self.send_json(200, {"success": True, "mode": "manual", "speed": speed})
                else:
                    self.send_json(400, {"error": "Geçersiz mod"})
            except Exception as e:
                self.send_json(500, {"error": str(e)})
            return

        self.send_json(404, {"error": "Endpoint bulunamadı"})


# ── Entry point ───────────────────────────────────────────────────────

if __name__ == "__main__":
    server = HTTPServer(("0.0.0.0", PORT), Handler)
    print(f"""
┌─────────────────────────────────────────────┐
│  ⚡  GPU Yöneticisi Backend                   │
│     http://localhost:{PORT}/api/gpus           │
│  Durdurmak için: Ctrl+C                       │
└─────────────────────────────────────────────┘
""")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nSunucu durduruldu.")
        server.server_close()
