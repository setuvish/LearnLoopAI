# LearnLoopAI

## Run locally

In PowerShell, from this folder:

```powershell
# Optional: enables generated AI explanations. Keep the key only in this server shell.
$env:OPENAI_API_KEY = "your-openai-api-key"
$env:OPENAI_MODEL = "gpt-6-astra"
powershell -NoProfile -ExecutionPolicy Bypass -File .\server.ps1
```

Open [http://localhost:4173](http://localhost:4173). Keep the PowerShell window open; press `Ctrl+C` to stop the server. Students can create an account with **Create account** and later return with **Sign in**. Each account stores its own selected subjects and progress. Passwords are salted and PBKDF2-SHA256 hashed in `students.json`; session cookies are HTTP-only and last 12 hours. Restarting the local server signs students out, but keeps their accounts and progress.

## Backend routes

- `POST /api/auth/register`, `POST /api/auth/login`, and `POST /api/auth/logout`
- `GET /api/me` returns the signed-in student and that student's progress
- `GET /api/progress` and `PUT /api/progress` read and save progress for the signed-in student
- `POST /api/tutor` generates personalized feedback through the OpenAI Responses API when `OPENAI_API_KEY` is configured
- `GET /api/status` reports whether an API key is configured

Without an OpenAI key, the built-in quiz explanations still work. The local account server is intended for this prototype, not deployment on a public network.
