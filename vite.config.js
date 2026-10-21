import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// In dev, run the exact same /api/*.js serverless functions that Vercel runs
// in production, so local behaviour == deployed behaviour.
function localApi() {
  return {
    name: "local-api",
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url.startsWith("/api/")) return next();
        try {
          const url = new URL(req.url, "http://localhost");
          const name = url.pathname.replace(/^\/api\//, "").replace(/\/$/, "");
          if (!/^[a-z0-9-]+$/i.test(name) || name.startsWith("_")) return next();

          const mod = await server.ssrLoadModule(`/api/${name}.js`);
          req.query = Object.fromEntries(url.searchParams);
          res.status = (code) => {
            res.statusCode = code;
            return res;
          };
          res.json = (body) => {
            res.setHeader("Content-Type", "application/json");
            res.end(JSON.stringify(body));
          };
          await mod.default(req, res);
        } catch (err) {
          res.statusCode = 500;
          res.setHeader("Content-Type", "application/json");
          res.end(JSON.stringify({ error: err.message }));
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), localApi()],
});
