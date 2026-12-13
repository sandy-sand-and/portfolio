const API_KEY = "rc_live_7cfafb25e0954326beb95311592f8709";
  .then(function (response) { return response.json(); })
  .then(function (data) { console.log(data); });

const input = document.getElementById("search");
const form = document.getElementById("search-form");
const list = document.getElementById("suggestions");
const message = document.getElementById("message");
const details = document.getElementById("details");

let countries = [];   // every country, loaded once
let matches = [];     // suggestions currently shown
let active = -1;      // highlighted suggestion

// keeps text from the API safe to put in the page
const esc = (text) =>
  String(text).replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[c]));

let liveMode = false; // true if the full list could not be loaded
let timer;

// fetch JSON with a time limit and one retry
async function getJSON(url, tries = 2) {
  let lastError;
  for (let i = 0; i < tries; i++) {
    try {
      const controller = new AbortController();
      const stop = setTimeout(() => controller.abort(), 10000);
      const response = await fetch(url, { signal: controller.signal });
      clearTimeout(stop);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return await response.json();
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError;
}

// 1. Load the list of countries once
async function loadCountries() {
  try {
    countries = await getJSON(`${API}/all?fields=name,cca3,flags`);
    countries.sort((a, b) => a.name.common.localeCompare(b.name.common));
    message.textContent = "";
  } catch (error) {
    // fall back to searching the API live as the user types
    console.error("Could not load the country list:", error);
    liveMode = true;
    message.textContent = "";
  }
  input.disabled = false;
  input.focus();
}

// 2. Find matches for what was typed
function findMatches(text) {
  const q = text.trim().toLowerCase();
  if (!q) return [];

  return countries
    .map((c) => {
      const common = c.name.common.toLowerCase();
      const official = c.name.official.toLowerCase();
      const others = (c.altSpellings || []).map((s) => s.toLowerCase());

      let rank = null;
      if (common.startsWith(q)) rank = 0;
      else if (common.split(/[\s-]+/).some((w) => w.startsWith(q))) rank = 1;
      else if (common.includes(q)) rank = 2;
      else if (others.includes(q)) rank = 3;
      else if (official.includes(q)) rank = 4;
      return rank === null ? null : { country: c, rank };
    })
    .filter(Boolean)
    .sort((a, b) => a.rank - b.rank)
    .slice(0, 8)
    .map((m) => m.country);
}

// 3. Show the suggestion list
function highlight(name, text) {
  const i = name.toLowerCase().indexOf(text.trim().toLowerCase());
  if (i === -1) return esc(name);
  const end = i + text.trim().length;
  return `${esc(name.slice(0, i))}<mark>${esc(name.slice(i, end))}</mark>${esc(name.slice(end))}`;
}

function showSuggestions() {
  if (liveMode) return searchLive();
  renderSuggestions(findMatches(input.value));
}

// live search: ask the API for matches after the user pauses typing
function searchLive() {
  clearTimeout(timer);
  const text = input.value.trim();
  if (!text) return closeList();

  timer = setTimeout(async () => {
    let found = [];
    try {
      const data = await getJSON(`${API}/name/${encodeURIComponent(text)}?fields=name,cca3,flags`, 1);
      const q = text.toLowerCase();
      found = data
        .sort((a, b) =>
          Number(b.name.common.toLowerCase().startsWith(q)) -
          Number(a.name.common.toLowerCase().startsWith(q)) ||
          a.name.common.localeCompare(b.name.common))
        .slice(0, 8);
    } catch (error) {
      if (!String(error.message).includes("404")) {
        message.textContent = "Could not reach the countries service. Check your internet and try again.";
      }
    }
    if (input.value.trim() === text) renderSuggestions(found); // ignore outdated answers
  }, 300);
}

function renderSuggestions(found) {
  const text = input.value;
  matches = found;
  active = matches.length ? 0 : -1;
  if (matches.length) message.textContent = "";

  if (!text.trim()) return closeList();

  if (!matches.length) {
    list.innerHTML = `<li class="none">No country found</li>`;
  } else {
    list.innerHTML = matches
      .map((c, i) => `
        <li role="option" data-index="${i}" class="${i === active ? "active" : ""}">
          <img src="${esc(c.flags.svg || c.flags.png)}" alt="">
          <span>${highlight(c.name.common, text)}</span>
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

// 4. Choose a country and load its details
async function choose(country) {
  input.value = country.name.common;
  closeList();
  details.innerHTML = "";
  message.textContent = "Loading details...";

  try {
    const fields = "name,flags,capital,population,region,subregion,languages,currencies,area,maps";
    const data = await getJSON(`${API}/alpha/${country.cca3}?fields=${fields}`);
    showDetails(Array.isArray(data) ? data[0] : data);
    message.textContent = "";
  } catch {
    message.textContent = "Could not load details. Please try again.";
  }
}

function showDetails(c) {
  const languages = c.languages ? Object.values(c.languages).join(", ") : "N/A";
  const currencies = c.currencies
    ? Object.values(c.currencies)
        .map((cur) => `${cur.name}${cur.symbol ? ` (${cur.symbol})` : ""}`)
        .join(", ")
    : "N/A";
  const capital = c.capital && c.capital.length ? c.capital.join(", ") : "N/A";
  const area = c.area ? `${c.area.toLocaleString()} km²` : "N/A";

  const facts = [
    ["Capital", capital],
    ["Region", c.region || "N/A"],
    ["Subregion", c.subregion || "N/A"],
    ["Population", c.population.toLocaleString()],
    ["Area", area],
    ["Languages", languages],
    ["Currency", currencies],
  ];

  details.innerHTML = `
    <article class="details-card">
      <img class="flag" src="${esc(c.flags.svg || c.flags.png)}" alt="Flag of ${esc(c.name.common)}">
      <h2>${esc(c.name.common)}</h2>
      <p class="official">${esc(c.name.official)}</p>
      <div class="facts">
        ${facts.map(([label, value]) => `
          <div class="fact"><span>${esc(label)}</span><strong>${esc(value)}</strong></div>`).join("")}
      </div>
      ${c.maps && c.maps.googleMaps
        ? `<a class="map-link" href="${esc(c.maps.googleMaps)}" target="_blank" rel="noopener">View on Google Maps</a>`
        : ""}
    </article>`;
}

// 5. Events
input.addEventListener("input", showSuggestions);
input.addEventListener("focus", () => { if (input.value.trim()) showSuggestions(); });

input.addEventListener("keydown", (e) => {
  if (e.key === "ArrowDown") { e.preventDefault(); if (list.hidden) showSuggestions(); else setActive(active + 1); }
  else if (e.key === "ArrowUp") { e.preventDefault(); setActive(active - 1); }
  else if (e.key === "Escape") closeList();
});

// Enter picks the highlighted suggestion
form.addEventListener("submit", (e) => {
  e.preventDefault();
  if (!matches.length) matches = findMatches(input.value);
  if (matches.length) choose(matches[Math.max(active, 0)]);
  else message.textContent = "No country found. Check the spelling and try again.";
});

// mousedown fires before the input loses focus, so the click isn't lost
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
