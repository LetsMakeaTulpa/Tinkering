import json
from pathlib import Path

from flask import Flask, jsonify

app = Flask(__name__)

ABANDONED_DATA = json.loads(
    Path(__file__).with_name("abandoned_buildings.json").read_text(encoding="utf-8")
)


@app.route("/")
def hello():
    return "Hello, World!"


@app.route("/abandoned")
def abandoned():
    return jsonify(ABANDONED_DATA)


if __name__ == "__main__":
    import os

    port = int(os.environ.get("PORT", 5000))
    app.run(host="0.0.0.0", port=port)
