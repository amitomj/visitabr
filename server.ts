import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = 3000;

  console.log("[SERVER] Iniciando servidor no porto", PORT);

  app.use(express.json());

  // Logging middleware
  app.use((req, res, next) => {
    console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
    next();
  });

  // APIs
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok", timestamp: new Date().toISOString() });
  });

  const distPath = path.join(process.cwd(), "dist");
  const publicPath = path.join(process.cwd(), "public");

  // API Routes first
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok", timestamp: new Date().toISOString() });
  });

  app.get("/api/debug", (req, res) => {
    const distExists = fs.existsSync(distPath);
    const indexExists = fs.existsSync(path.join(distPath, "index.html"));
    res.json({
      env: process.env.NODE_ENV,
      cwd: process.cwd(),
      distPath,
      distExists,
      indexExists,
      files: distExists ? fs.readdirSync(distPath) : []
    });
  });

  if (process.env.NODE_ENV === "production" || fs.existsSync(path.join(distPath, "index.html"))) {
    console.log(`[SERVER] Modo Produção: Servindo do diretório ${distPath}`);
    
    // Serve static files
    app.use(express.static(distPath, { index: false }));

    // SPA Fallback
    app.get("*", (req, res) => {
      console.log(`[SERVER] Fallback Prod: ${req.url}`);
      if (req.path.startsWith('/api')) {
        return res.status(404).json({ error: 'API route not found' });
      }
      
      const indexPath = path.join(distPath, "index.html");
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        console.error(`[SERVER] Erro crítico: index.html não encontrado em ${indexPath}`);
        res.status(500).send("Erro interno: Arquivos de build não encontrados.");
      }
    });
  } else {
    console.log("[SERVER] Modo Desenvolvimento: Iniciando Vite...");
    const vite = await createViteServer({
      server: { middlewareMode: true, host: '0.0.0.0', port: 3000 },
      appType: "spa",
    });
    
    app.use(vite.middlewares);

    // Fallback for dev mode
    app.get("*", async (req, res, next) => {
      if (req.path.startsWith('/api')) return next();
      
      console.log(`[SERVER] Fallback Dev: ${req.url}`);
      try {
        const rootIndex = path.join(process.cwd(), "index.html");
        if (!fs.existsSync(rootIndex)) {
            return res.status(404).send("index.html não encontrado na raiz.");
        }
        const template = fs.readFileSync(rootIndex, "utf-8");
        const html = await vite.transformIndexHtml(req.url, template);
        res.status(200).set({ "Content-Type": "text/html" }).end(html);
      } catch (e) {
        vite.ssrFixStacktrace(e as Error);
        next(e);
      }
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`[SERVER] Rodando em http://0.0.0.0:${PORT}`);
  });
}

startServer().catch(err => {
  console.error("[SERVER] Erro crítico:", err);
  process.exit(1);
});
