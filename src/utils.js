const fs = require("fs/promises");
const path = require("path");

const DATA_DIR = path.join(__dirname, "..", "data");
const EVENTS_FILE = path.join(DATA_DIR, "events.json");
const TICKETS_FILE = path.join(DATA_DIR, "tickets.json");

function buatError(statusCode, pesan) {
  const err = new Error(pesan);
  err.statusCode = statusCode;
  return err;
}

function kirimJSON(res, statusCode, data) {
  const body = JSON.stringify(data, null, 2);
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body)
  });
  res.end(body);
}

function kirimError(res, statusCode, pesan) {
  kirimJSON(res, statusCode, { error: pesan });
}

function bacaBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
    });
    req.on("end", () => {
      if (body === "") return resolve(null);
      try {
        resolve(JSON.parse(body));
      } catch {
        reject(buatError(400, "Body request bukan JSON yang valid"));
      }
    });
    req.on("error", reject);
  });
}

async function bacaEvents() {
  const isi = await fs.readFile(EVENTS_FILE, "utf8");
  return JSON.parse(isi);
}

async function simpanEvents(data) {
  await fs.writeFile(EVENTS_FILE, JSON.stringify(data, null, 2));
}

async function bacaTickets() {
  const isi = await fs.readFile(TICKETS_FILE, "utf8");
  return JSON.parse(isi);
}

async function simpanTickets(data) {
  await fs.writeFile(TICKETS_FILE, JSON.stringify(data, null, 2));
}

module.exports = {
  DATA_DIR,
  buatError,
  kirimJSON,
  kirimError,
  bacaBody,
  bacaEvents,
  simpanEvents,
  bacaTickets,
  simpanTickets
};
