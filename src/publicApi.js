// Integrasi 2 Public API:
// 1. Nominatim OpenStreetMap (koordinat & alamat venue di Kota Palu)
// 2. Open-Meteo (prakiraan cuaca berdasarkan koordinat venue)

const dns = require("dns");

// Prioritaskan IPv4 agar fetch ke Nominatim tidak timeout di jaringan IPv6
dns.setDefaultResultOrder("ipv4first");

const FALLBACK_PALU_LAT = -0.8917;
const FALLBACK_PALU_LON = 119.8707;
const TIMEOUT_MS = 4000;

function terjemahkanKodeCuaca(code) {
  const peta = {
    0: "Cerah",
    1: "Cerah Berawan",
    2: "Berawan Sebagian",
    3: "Mendung",
    45: "Berkabut",
    61: "Hujan Ringan",
    63: "Hujan Sedang",
    65: "Hujan Lebat",
    80: "Hujan Lokal",
    95: "Hujan Petir"
  };
  return peta[code] || "Cuaca Berubah";
}

async function fetchDenganTimeout(url, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(url, { ...options, signal: controller.signal });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

async function cariLokasiVenue(venueName) {
  try {
    const query = encodeURIComponent(`${venueName}, Palu, Sulawesi Tengah`);
    const url = `https://nominatim.openstreetmap.org/search?q=${query}&format=json&limit=1`;
    const hasil = await fetchDenganTimeout(url, {
      headers: {
        "User-Agent": "PaluMusicFestAPI/2.0 (https://github.com/rizkyelaujeng-debug/palu-music-fest-api)"
      }
    });

    if (Array.isArray(hasil) && hasil.length > 0) {
      return {
        status: "ok",
        lat: Number(hasil[0].lat),
        lon: Number(hasil[0].lon),
        displayName: hasil[0].display_name,
        attribution: "Data © OpenStreetMap contributors"
      };
    }

    return {
      status: "not_found_fallback",
      lat: FALLBACK_PALU_LAT,
      lon: FALLBACK_PALU_LON,
      displayName: `${venueName}, Kota Palu, Sulawesi Tengah`,
      attribution: "Data © OpenStreetMap contributors"
    };
  } catch (err) {
    return {
      status: "unavailable",
      lat: FALLBACK_PALU_LAT,
      lon: FALLBACK_PALU_LON,
      displayName: `${venueName}, Kota Palu, Sulawesi Tengah`,
      note: `Nominatim fallback aktif (${err.message})`,
      attribution: "Data © OpenStreetMap contributors"
    };
  }
}

async function ambilCuacaVenue(lat, lon) {
  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,wind_speed_10m,weather_code&timezone=Asia%2FMakassar`;
    const data = await fetchDenganTimeout(url);
    const current = data.current || {};

    return {
      status: "ok",
      temperatureC: current.temperature_2m ?? null,
      windSpeedKmh: current.wind_speed_10m ?? null,
      condition: terjemahkanKodeCuaca(current.weather_code),
      observedAt: current.time ?? null,
      attribution: "Weather data by Open-Meteo.com"
    };
  } catch (err) {
    return {
      status: "unavailable",
      temperatureC: null,
      windSpeedKmh: null,
      condition: "Tidak dapat mengambil data cuaca saat ini",
      note: `Open-Meteo fallback aktif (${err.message})`,
      attribution: "Weather data by Open-Meteo.com"
    };
  }
}

async function perkayaInfoVenue(venueName) {
  const lokasi = await cariLokasiVenue(venueName);
  const cuaca = await ambilCuacaVenue(lokasi.lat, lokasi.lon);
  return {
    coordinates: {
      lat: lokasi.lat,
      lon: lokasi.lon,
      displayName: lokasi.displayName,
      status: lokasi.status,
      attribution: lokasi.attribution
    },
    weather: cuaca
  };
}

module.exports = {
  cariLokasiVenue,
  ambilCuacaVenue,
  perkayaInfoVenue
};
