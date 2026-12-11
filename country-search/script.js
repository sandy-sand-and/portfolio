const API = "https://restcountries.com/v3.1";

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

// 1. Load the list of countries once
async function loadCountries() {
  try {
    const response = await fetch(`${API}/all?fields=name,cca3,flags,altSpellings`);
    if (!response.ok) throw new Error("failed");
    countries = await response.json();
    countries.sort((a, b) => a.name.common.localeCompare(b.name.common));
    input.disabled = false;
    input.focus();
    message.textContent = "";
  } catch {
    message.textContent = "Could not load countries. Check your internet and refresh the page.";
  }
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
    const response = await fetch(`${API}/alpha/${country.cca3}?fields=${fields}`);
    if (!response.ok) throw new Error("failed");
    const data = await response.json();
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
