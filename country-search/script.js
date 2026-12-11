const form = document.getElementById("search-form");
const input = document.getElementById("search");
const results = document.getElementById("results");
const message = document.getElementById("message");

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const name = input.value.trim();
  if (!name) return;

  results.innerHTML = "";
  message.textContent = "Searching...";

  try {
    const url = `https://restcountries.com/v3.1/name/${encodeURIComponent(name)}?fields=name,flags,capital,population,region`;
    const response = await fetch(url);
    if (!response.ok) throw new Error("not found");
    const countries = await response.json();

    message.textContent = `${countries.length} result(s)`;
    results.innerHTML = countries.map((c) => `
      <article class="country">
        <img src="${c.flags.svg}" alt="Flag of ${c.name.common}">
        <h2>${c.name.common}</h2>
        <p>Capital: ${c.capital?.[0] ?? "N/A"}</p>
        <p>Region: ${c.region}</p>
        <p>Population: ${c.population.toLocaleString()}</p>
      </article>
    `).join("");
  } catch {
    message.textContent = "No country found. Check the spelling and try again.";
  }
});