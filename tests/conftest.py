import os
import sys
from pathlib import Path

os.environ.setdefault("DATA_BACKEND", "csv")
os.environ.setdefault("FORECAST_ENGINE", "baseline")  # tests rapides ; Timestral testé à part (marqueur slow)
os.environ["MISTRAL_API_KEY"] = ""
os.environ["LANGFUSE_PUBLIC_KEY"] = ""
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
