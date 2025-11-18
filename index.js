const express = require("express");
const fetch = require("node-fetch");
const cors = require("cors");

const app = express();
const PORT = process.env.PORT || 3000;

const EMPORIA_EMAIL = process.env.EMPORIA_EMAIL;
const EMPORIA_PASSWORD = process.env.EMPORIA_PASSWORD;

const BASE_URL = "https://emporia-connect.xyt.co.za/api";

let cache = {
  deviceId: null,
  powerLast: null,
  energyTodayLast: null,
  tsLast: null
};

app.use(cors());

function getAuthHeader() {
  const token = Buffer.from(`${EMPORIA_EMAIL}:${EMPORIA_PASSWORD}`).toString("base64");
  return "Basic " + token;
}

async function pollEmporia() {
  try {
    const authHeader = getAuthHeader();

    if (!cache.deviceId) {
      const devResp = await fetch(`${BASE_URL}/devices`, {
        headers: { Authorization: authHeader }
      });

      if (!devResp.ok) {
        console.error("Errore lettura devices:", devResp.status);
        return;
      }

      const dev = await devResp.json();
      console.log("Devices ricevuti:", dev);

      cache.deviceId = dev[0].id;
      console.log("Userò deviceId:", cache.deviceId);
    }

    const usageResp = await fetch(
      `${BASE_URL}/devices/${cache.deviceId}/usage/realtime`,
      { headers: { Authorization: authHeader } }
    );

    if (!usageResp.ok) {
      console.error("Errore lettura usage:", usageResp.status);
      return;
    }

    const usage = await usageResp.json();
    console.log("Usage grezzo:", usage);

    cache.powerLast = usage.power;
    cache.energyTodayLast = usage.energyToday;
    cache.tsLast = Date.now();

    console.log("Cache aggiornata:", cache);
  } catch (err) {
    console.error("Errore pollEmporia:", err);
  }
}

setInterval(pollEmporia, 40000);
pollEmporia();

app.get("/api/emporia/realtime", (req, res) => {
  if (!cache.tsLast || cache.powerLast == null) {
    return res.status(503).json({ error: "Dati non ancora disponibili" });
  }

  const now = Date.now();
  const deltaSec = (now - cache.tsLast) / 1000;

  const powerEstimated = cache.powerLast;

  let energyEstimated = cache.energyTodayLast;
  if (energyEstimated != null) {
    const deltaHours = deltaSec / 3600;
    energyEstimated =
      cache.energyTodayLast + (powerEstimated / 1000) * deltaHours;
  }

  res.json({
    powerEstimated,
    energyTodayEstimated: energyEstimated,
    lastReal: cache.tsLast,
    now
  });
});

app.listen(PORT, () => {
  console.log("Server Emporia in ascolto sulla porta", PORT);
});
