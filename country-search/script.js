
const API_KEY = "rc_live_7cfafb25e0954326beb95311592f8709";

const API = "https://api.restcountries.com/countries/v5";

// the pieces of data we ask for (keeps the answers small)
const FIELDS = [
  "names.common", "names.official", "codes.alpha_3",
  "capitals", "population", "area.kilometers",
  "region", "subregion", "languages", "currencies",
  "flag.url_svg", "flag.url_png", "links.google_maps",
].join(",");

const CACHE_KEY = "country-search-v5";
const CACHE_DAYS = 30;

const input = document.getElementById("search");
const form = document.getElementById("search-form");
const list = document.getElementById("suggestions");
const message = document.getElementById("message");
const details = document.getElementById("details");

let countries = [];   // every country, loaded once and saved in the browser
let matches = [];     // suggestions currently shown
let active = -1;      // highlighted suggestion

// keeps text from the API safe to put in the page
const esc = (text) =>
  String(text).replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[c]));

// ===== 2. TALKING TO THE API =====
async function getJSON(url) {
  const controller = new AbortController();
  const stop = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${API_KEY}` },
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.json();
  } finally {
    clearTimeout(stop);
  }
}

// the free plan gives at most 100 countries per request, so ask in pages
async function fetchAllCountries() {
  const all = [];
  let offset = 0;
  while (true) {
    const url = `${API}?limit=100&offset=${offset}&response_fields=${FIELDS}`;
    const json = await getJSON(url);
    const objects = json.data.objects;
    all.push(...objects);
    if (!json.data.meta.more || !objects.length) break;
    offset += objects.length;
  }
  return all;
}

// turn the API's shape into a simple one our page can use
function simplify(c) {
  return {
    name: c.names?.common ?? "Unknown",
    official: c.names?.official ?? "",
    code: c.codes?.alpha_3 ?? "",
    capital: (c.capitals ?? []).map((x) => x.name).join(", ") || "N/A",
    population: Number(c.population) || 0,
    area: c.area?.kilometers ? Number(c.area.kilometers) : null,
    region: c.region || "N/A",
    subregion: c.subregion || "N/A",
    languages: (c.languages ?? []).map((l) => l.name).join(", ") || "N/A",
    currencies:
      (c.currencies ?? [])
        .map((cur) => `${cur.name}${cur.symbol ? ` (${cur.symbol})` : ""}`)
        .join(", ") || "N/A",
    flag: c.flag?.url_svg || c.flag?.url_png || "",
    map: c.links?.google_maps || "",
  };
}

// ===== 3. LOADING (saved in the browser so the key is barely used) =====
function readCache() {
  try {
    const saved = JSON.parse(localStorage.getItem(CACHE_KEY));
    const fresh = saved && Date.now() - saved.time < CACHE_DAYS * 86400000;
    return fresh && saved.list.length ? saved.list : null;
  } catch {
    return null;
  }
}

function friendlyError(error) {
  const text = String(error.message);
  if (API_KEY === "PASTE_YOUR_KEY_HERE") return "Add your API key to script.js first.";
  if (text.includes("401")) return "The API key is missing or wrong. Check API_KEY in script.js.";
  if (text.includes("403")) return "The API refused this request. Add this website's address to your key's allowed hostnames, or the monthly limit may be used up.";
  if (text.includes("429")) return "Too many requests. Wait a few seconds and refresh.";
  return "Could not reach the countries service. Check your internet and refresh.";
}

async function loadCountries() {
  countries = readCache() ?? [];

  if (!countries.length) {
    message.textContent = "Loading countries...";
    try {
      countries = (await fetchAllCountries()).map(simplify);
      countries.sort((a, b) => a.name.localeCompare(b.name));
      try {
        localStorage.setItem(CACHE_KEY, JSON.stringify({ time: Date.now(), list: countries }));
      } catch { /* saving is optional */ }
    } catch (error) {
      console.error("Could not load countries:", error);
      message.textContent = friendlyError(error);
      return;
    }
  }

  message.textContent = "";
  input.disabled = false;
  input.focus();
}

// ===== 4. FINDING MATCHES =====
function findMatches(text) {
  const q = text.trim().toLowerCase();
  if (!q) return [];

  return countries
    .map((c) => {
      const name = c.name.toLowerCase();
      let rank = null;
      if (name.startsWith(q)) rank = 0;
      else if (name.split(/[\s-]+/).some((w) => w.startsWith(q))) rank = 1;
      else if (name.includes(q)) rank = 2;
      else if (c.code.toLowerCase() === q) rank = 3;
      else if (c.official.toLowerCase().includes(q)) rank = 4;
      return rank === null ? null : { country: c, rank };
    })
    .filter(Boolean)
    .sort((a, b) => a.rank - b.rank)
    .slice(0, 8)
    .map((m) => m.country);
}

// ===== 5. THE SUGGESTION LIST =====
function highlight(name, text) {
  const i = name.toLowerCase().indexOf(text.trim().toLowerCase());
  if (i === -1) return esc(name);
  const end = i + text.trim().length;
  return `${esc(name.slice(0, i))}<mark>${esc(name.slice(i, end))}</mark>${esc(name.slice(end))}`;
}

function showSuggestions() {
  const text = input.value;
  matches = findMatches(text);
  active = matches.length ? 0 : -1;

  if (!text.trim()) return closeList();

  if (!matches.length) {
    list.innerHTML = `<li class="none">No country found</li>`;
  } else {
    list.innerHTML = matches
      .map((c, i) => `
        <li role="option" data-index="${i}" class="${i === active ? "active" : ""}">
          <img src="${esc(c.flag)}" alt="">
          <span>${highlight(c.name, text)}</span>
        </li>`)
      .join("");
  }
  list.hidden = false;
  input.setAttribute("aria-expanded", "true");
}

function closeList() {
  list.hidden = true;
  input.setAttribute("aria-expanded", "false");
}

function setActive(index) {
  if (!matches.length) return;
  active = (index + matches.length) % matches.length;
  [...list.children].forEach((li, i) => li.classList.toggle("active", i === active));
  list.children[active].scrollIntoView({ block: "nearest" });
}

// ===== 6. THE DETAILS CARD =====
function choose(country) {
  input.value = country.name;
  closeList();
  showDetails(country);
}

function showDetails(c) {
  const facts = [
    ["Capital", c.capital],
    ["Region", c.region],
    ["Subregion", c.subregion],
    ["Population", c.population ? c.population.toLocaleString() : "N/A"],
    ["Area", c.area ? `${c.area.toLocaleString()} km²` : "N/A"],
    ["Languages", c.languages],
    ["Currency", c.currencies],
  ];

  details.innerHTML = `
    <article class="details-card">
      <img class="flag" src="${esc(c.flag)}" alt="Flag of ${esc(c.name)}">
      <h2>${esc(c.name)}</h2>
      <p class="official">${esc(c.official)}</p>
      <div class="facts">
        ${facts.map(([label, value]) => `
          <div class="fact"><span>${esc(label)}</span><strong>${esc(value)}</strong></div>`).join("")}
      </div>
      ${c.map
        ? `<a class="map-link" href="${esc(c.map)}" target="_blank" rel="noopener">View on Google Maps</a>`
        : ""}
    </article>`;
}

// ===== 7. EVENTS =====
input.addEventListener("input", showSuggestions);
input.addEventListener("focus", () => { if (input.value.trim()) showSuggestions(); });

input.addEventListener("keydown", (e) => {
  if (e.key === "ArrowDown") { e.preventDefault(); if (list.hidden) showSuggestions(); else setActive(active + 1); }
  else if (e.key === "ArrowUp") { e.preventDefault(); setActive(active - 1); }
  else if (e.key === "Escape") closeList();
});

form.addEventListener("submit", (e) => {
  e.preventDefault();
  if (!matches.length) matches = findMatches(input.value);
  if (matches.length) choose(matches[Math.max(active, 0)]);
  else message.textContent = "No country found. Check the spelling and try again.";
});

list.addEventListener("mousedown", (e) => {
  const li = e.target.closest("li[data-index]");
  if (!li) return;
  e.preventDefault();
  choose(matches[Number(li.dataset.index)]);
});

document.addEventListener("click", (e) => {
  if (!e.target.closest(".search-box")) closeList();
});

loadCountries();