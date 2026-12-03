// PM2 keeps both processes running and restarts them after a crash or reboot.
// Ports are local only (127.0.0.1); Apache (cPanel) or nginx is the only thing facing the internet.
// Blockdeck on the same server uses 3000/8787; CalScan uses 3001/8788.
// BLOCKDECK_NODE (name kept from the Blockdeck scripts) comes from deploy/node.sh: Node 22, without touching the system Node.
const APP_DIR = process.env.BLOCKDECK_DIR || "/var/www/calscan";
const NODE = process.env.BLOCKDECK_NODE || "node";

module.exports = {
  apps: [
    {
      name: "calscan-api",
      cwd: `${APP_DIR}/server`,
      script: "dist/index.js",
      interpreter: NODE,
      node_args: "--env-file=.env",
      env: { NODE_ENV: "production" },
      max_memory_restart: "600M",
      kill_timeout: 5000,
      time: true,
    },
    {
      name: "calscan-site",
      cwd: `${APP_DIR}/site`,
      // npm workspaces install Next.js in the repo root node_modules
      script: "../node_modules/next/dist/bin/next",
      args: "start -p 3001 -H 127.0.0.1",
      interpreter: NODE,
      env: { NODE_ENV: "production", INTERNAL_API: "http://127.0.0.1:8788", SITE_URL: "https://calscanai.app", NEXT_TELEMETRY_DISABLED: "1" },
      max_memory_restart: "800M",
      time: true,
    },
  ],
};
