import Docker from "dockerode";

import getDockerArguments from "utils/config/docker";
import createLogger from "utils/logger";

const logger = createLogger("dockerContainers");

// TECH-DEBT: Health ze Status stringu je křehké; inspect() N+1 je správný fix
// ale vyžaduje jedno HTTP volání navíc per container.
// Pořadí checků je záměrné — exit kód "(1)" musí být vyloučen dříve
// než obecný substring "healthy" / "unhealthy".
function parseHealth(status = "") {
  if (/\(healthy\)/i.test(status)) return "healthy";
  if (/\(unhealthy\)/i.test(status)) return "unhealthy";
  if (/starting/i.test(status)) return "starting";
  if (/exited/i.test(status)) return "exited";
  return "unknown";
}

const ALLOWED_ACTIONS = ["start", "stop", "restart"];

// TECH-DEBT: Žádná autentizace na POST/DELETE routes. Veřejné nasazení musí
// být za reverse proxy nebo VPN s vlastní autentizací.
export default async function handler(req, res) {
  const { params = [], server, showAll } = req.query;

  try {
    const dockerArgs = getDockerArguments(server);
    const docker = new Docker(dockerArgs?.conn);

    // GET /api/docker/containers — seznam kontejnerů
    if (req.method === "GET" && params.length === 0) {
      const containers = await docker.listContainers({ all: showAll === "true" });

      // bad docker connections can result in a <Buffer ...> object
      if (!Array.isArray(containers)) {
        return res.status(500).json({ error: "query failed" });
      }

      const result = containers.map((c) => ({
        id: c.Id,
        name: (c.Names[0] ?? "").replace(/^\//, ""),
        image: c.Image,
        state: c.State,
        health: parseHealth(c.Status),
        status: c.Status,
        uptime: c.Status,
        ports: c.Ports.map((p) =>
          p.PublicPort ? `${p.PrivatePort}/${p.Type} → ${p.PublicPort}` : `${p.PrivatePort}/${p.Type}`,
        ),
        // TECH-DEBT: composeProject vrácen pro budoucí v2 grouping UI
        composeProject: c.Labels?.["com.docker.compose.project"] ?? null,
      }));

      return res.status(200).json(result.sort((a, b) => a.name.localeCompare(b.name)));
    }

    // POST /api/docker/containers/[id]/action — start / stop / restart
    if (req.method === "POST" && params.length === 2 && params[1] === "action") {
      const [id] = params;
      const { action } = req.body;

      if (!ALLOWED_ACTIONS.includes(action)) {
        return res.status(400).json({ error: "invalid action" });
      }

      const container = docker.getContainer(id);
      await container[action]();
      return res.status(200).json({ ok: true });
    }

    // DELETE /api/docker/containers/[id] — remove (force)
    if (req.method === "DELETE" && params.length === 1) {
      const [id] = params;
      const container = docker.getContainer(id);
      await container.remove({ force: true });
      return res.status(200).json({ ok: true });
    }

    // Nepokrytá délka params nebo metoda
    return res.status(params?.length > 2 ? 404 : 405).json({ error: "not allowed" });
  } catch (e) {
    if (e) logger.error(e);
    return res.status(500).json({ error: { message: e?.message ?? "Unknown error" } });
  }
}
