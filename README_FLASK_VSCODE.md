# SETU — Running the Python Flask + MySQL Version in VS Code

This workspace includes both:
1. **Live Cloud Web App** (`server.ts` + `src/` — runs on port `3000` in AI Studio).
2. **Local Python + Flask + MySQL Project** (`app.py`, `db.py`, `import_schemes.py`, `eligibility.py`, `rag.py`, `templates/`, `static/` — ready for VS Code + MySQL `setu_db`).

## Quick Setup in VS Code

1. Open the extracted ZIP folder in VS Code and open a terminal.
2. Create and activate a Python virtual environment:
   ```bash
   python -m venv venv
   # Windows:
   venv\Scripts\activate
   # macOS / Linux:
   source venv/bin/activate
   ```
3. Install dependencies:
   ```bash
   pip install -r requirements.txt
   ```
4. Copy `.env.example` to `.env` and fill in your local MySQL credentials (`MYSQL_USER`, `MYSQL_PASSWORD`, `MYSQL_DATABASE=setu_db`, and optional `GEMINI_API_KEY`):
   ```env
   MYSQL_HOST=127.0.0.1
   MYSQL_PORT=3306
   MYSQL_USER=root
   MYSQL_PASSWORD=your_mysql_password
   MYSQL_DATABASE=setu_db
   GEMINI_API_KEY=your_optional_gemini_key
   ```
5. Create the `setu_db` tables and import `data/schemes.json` & `data/channel_partners.json`:
   ```bash
   python import_schemes.py
   ```
6. Start Flask:
   ```bash
   python app.py
   ```
7. Open `http://127.0.0.1:5000` in your browser.
