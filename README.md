# FieldFlow

## 1. Supabase
Create a project. Press Connect and copy the **Session pooler** connection string. Put your database password in it. Tables are created automatically, with row level security on.

## 2. GitHub
Create an empty **private** repo, then inside this folder:

    git init && git add . && git commit -m "FieldFlow"
    git branch -M main
    git remote add origin YOUR_REPO_URL
    git push -u origin main

## 3. Coolify
1. New resource, private GitHub repo, build pack **Dockerfile**, port **3000**.
2. Environment variables: DATABASE_URL and APP_PASSWORD (long).
3. Add an https domain and deploy.
4. Open the domain. Any username, password is APP_PASSWORD.

Optional: set DB_CA to the Supabase database certificate text to verify the server.
Never commit passwords. Back up your database regularly.

## Google Maps
In Google Cloud, enable billing and the Maps JavaScript API, create a key, restrict it to your domain and that API, then set GOOGLE_MAPS_KEY in Coolify.

## AI daily plan
Get a Gemini API key from https://aistudio.google.com/api-keys and set AI_API_KEY. Optional AI_MODEL (default gemini-3.8-flash). Shop names, areas and amounts are sent to Google. On the free tier Google may use them to improve its products.
