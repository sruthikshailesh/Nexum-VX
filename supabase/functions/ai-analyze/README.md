# ai-analyze

Edge Function for NEXUM Phase 5 AI layer.

Secrets (set in Supabase dashboard or CLI):
- AI_API_KEY
- AI_BASE_URL (OpenAI-compatible, e.g. https://api.prod.adaptionlabs.ai/api/v1)
- AI_MODEL_FAST
- AI_MODEL_STRONG

Deploy:
```
npm run sync:engine
supabase functions deploy ai-analyze
```

Contract:
- OPTIONS -> 204 with CORS
- POST { ping: true } -> { ok, provider_configured, model_fast, model_strong, models_contain_fast, models_contain_strong }
- POST { project_id, mode: "estimate"|"run" } with Authorization header

JSON mode: requests response_format json_object; if unsupported, parses tolerantly.