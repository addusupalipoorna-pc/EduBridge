import os
from pathlib import Path

from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parent / ".env")

from edubridge_api import create_app

app = create_app()

if __name__ == "__main__":
    port = int(os.getenv("PORT", "4000"))
    debug = os.getenv("FLASK_DEBUG", "0") == "1"
    reload_enabled = os.getenv("FLASK_RELOAD", "0") == "1"
    print(f"EduBridge AI Flask backend running on http://localhost:{port}")
    app.run(host="0.0.0.0", port=port, debug=debug, use_reloader=reload_enabled, threaded=True)
