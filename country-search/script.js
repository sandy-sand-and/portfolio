// The country data comes from a file in this folder: countries.json
// (no API, no key, nothing that can be shut down)

const DATA_FILE = "countries.json";

// flag pictures, hosted for free by jsDelivr from the same dataset
const flagUrl = (code) =>
  `https://cdn.jsdelivr.net/gh/mledoze/countries@master/data/${code.toLowerCase()}.svg`;

const input = document.getElementById("search");
const form = document.getElementById("search-form");
const list = document.getElementById("suggestions");
const message = document.getElementById("message");
const details = document.getElementById("details");

let countries = [];   // every country, loaded once
let matches = [];     // suggestions currently shown
let active = -1;      // highlighted suggestion

// keeps text from the data safe to put in the page
const esc = (text) =>
  String(text).replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[c]));

// turn one entry of the data file into a simple object for our page
function simplify(c) {
  const currencies = Object.values(c.currencies ?? {})
    .map((cur) => `${cur.name}${cur.symbol ? ` (${cur.symbol})` : ""}`)
    .join(", ");

  return {
    name: c.name.common,
    official: c.name.official ?? "",
    code: c.cca3,
    alt: (c.altSpellings ?? []).map((s) => s.toLowerCase()),
    capital: (c.capital ?? []).join(", ") || "N/A",
    region: c.region || "N/A",
    subregion: c.subregion || "N/A",
    languages: Object.values(c.languages ?? {}).join(", ") || "N/A",
    currencies: currencies || "N/A",
    area: c.area ? Number(c.area) : null,
    population: c.population ? Number(c.population) : null, // only if the file has it
    flag: flagUrl(c.cca3),
    map: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(c.name.common)}`,
  };
}

// 1. Load the data file
async function loadCountries() {
  try {
    const response = await fetch(DATA_FILE);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    countries = data.map(simplify).sort((a, b) => a.name.localeCompare(b.name));
    message.textContent = "";
    input.disabled = false;
    input.focus();
  } catch (error) {
    console.error("Could not load countries.json:", error);
    message.textContent =
      "Could not load countries.json. Make sure it is in the same folder as index.html, and open the page with Live Server.";
  }
}

// 2. Find matches for what was typed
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
      else if (c.alt.includes(q) || c.code.toLowerCase() === q) rank = 3;
      else if (c.official.toLowerCase().includes(q)) rank = 4;
      return rank === null ? null : { country: c, rank };
    })
    .filter(Boolean)
    .sort((a, b) => a.rank - b.rank)
    .slice(0, 8)
    .map((m) => m.country);
}

// 3. The suggestion list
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

// 4. The details card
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
    c.population ? ["Population", c.population.toLocaleString()] : null,
    ["Area", c.area ? `${c.area.toLocaleString()} km²` : "N/A"],
    ["Languages", c.languages],
    ["Currency", c.currencies],
  ].filter(Boolean);

  details.innerHTML = `
    <article class="details-card">
      <img class="flag" src="${esc(c.flag)}" alt="Flag of ${esc(c.name)}">
      <h2>${esc(c.name)}</h2>
      <p class="official">${esc(c.official)}</p>
      <div class="facts">
        ${facts.map(([label, value]) => `
          <div class="fact"><span>${esc(label)}</span><strong>${esc(value)}</strong></div>`).join("")}
      </div>
      <a class="map-link" href="${esc(c.map)}" target="_blank" rel="noopener">View on Google Maps</a>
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
