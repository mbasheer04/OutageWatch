"""App-wide settings.

Plain constants for now. When the database and Redis arrive (steps 2-5),
connection strings move to environment variables via pydantic-settings.
"""

# Must match the frontend's reporting/config.ts.
NEARBY_RADIUS_M = 1000
MAX_NOTE_LENGTH = 280

# Origins allowed to call the API from a browser (the Vite dev server).
CORS_ORIGINS = ["http://localhost:5173"]
