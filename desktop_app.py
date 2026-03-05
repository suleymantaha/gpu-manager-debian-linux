#!/usr/bin/env python3
import os
import sys
import subprocess
import time

DIR = os.path.dirname(os.path.abspath(__file__))
SERVER_SCRIPT = os.path.join(DIR, "server.py")
URL = "http://localhost:7878/api/health"
APP_URL = "file://" + os.path.join(DIR, "index.html")

def wait_for_server():
    import urllib.request
    for _ in range(20):
        try:
            r = urllib.request.urlopen(URL, timeout=1)
            if r.getcode() == 200:
                return True
        except Exception:
            pass
        time.sleep(0.2)
    return False

def open_with_chrome():
    chrome_cmds = ["google-chrome", "chromium", "chromium-browser"]
    for cmd in chrome_cmds:
        if subprocess.call(["which", cmd], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL) == 0:
            print(f"Opening with {cmd} in app mode...")
            return subprocess.Popen([cmd, f"--app={APP_URL}", "--window-size=1200,800"])
    return None

def main():
    print("Starting GPU Manager Backend...")
    server_process = subprocess.Popen(["python3", SERVER_SCRIPT])
    
    if not wait_for_server():
        print("Backend failed to start.")
        server_process.kill()
        sys.exit(1)
        
    try:
        import webview
        print("Opening with pywebview...")
        window = webview.create_window(
            'GPU Manager', 
            APP_URL,
            width=1200, 
            height=800,
            background_color="#18181b"
        )
        webview.start()
        # when window closes, code resumes here
    except ImportError:
        print("pywebview not installed. Falling back to Chrome App Mode.")
        browser_process = open_with_chrome()
        if browser_process:
            browser_process.wait()
        else:
            print("Chrome not found. Opening default browser.")
            subprocess.Popen(["xdg-open", APP_URL]).wait()
    except Exception as e:
        print(f"Error starting pywebview: {e}. Falling back to Chrome.")
        browser_process = open_with_chrome()
        if browser_process:
            browser_process.wait()

    print("Desktop window closed. Terminating backend...")
    server_process.terminate()
    server_process.wait()

if __name__ == "__main__":
    main()
