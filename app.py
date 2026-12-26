"""
AI Crisis Intelligence & Master Strategy
Main Flask application entry point.
"""

from flask import Flask, jsonify, render_template
from config import Config
from db import init_db, get_db_mode
from services.ai_service import get_ai_mode
from routes.incidents import incidents_bp
from routes.resources import resources_bp
from routes.actions import actions_bp
from routes.reports import reports_bp
from routes.planner import planner_bp


def create_app():
    app = Flask(__name__, template_folder="templates", static_folder="static")

    # Initialize MySQL (or SQLite dev fallback if MySQL is not running locally)
    db_mode = init_db()
    ai_mode = get_ai_mode()
    print(f"[Crisis Command] Database mode: {db_mode.upper()} | AI mode: {ai_mode.upper()}")

    # Register REST API blueprints
    app.register_blueprint(incidents_bp)
    app.register_blueprint(resources_bp)
    app.register_blueprint(actions_bp)
    app.register_blueprint(reports_bp)
    app.register_blueprint(planner_bp)

    @app.get("/")
    def index():
        return render_template("index.html")

    @app.get("/api/health")
    def health():
        return jsonify(
            {
                "status": "ok",
                "db_mode": get_db_mode(),
                "ai_mode": get_ai_mode(),
                "is_demo_seeded": True,
            }
        )

    @app.errorhandler(404)
    def handle_404(_err):
        return jsonify({"error": "Endpoint not found."}), 404

    @app.errorhandler(500)
    def handle_500(_err):
        return jsonify({"error": "Internal server error."}), 500

    return app


app = create_app()

if __name__ == "__main__":
    app.run(host="127.0.0.1", port=Config.PORT, debug=Config.DEBUG)
