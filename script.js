const API_KEY  = "d8r43c1r01quatdc9of0d8r43c1r01quatdc9ofg";
const BASE_URL = "https://finnhub.io/api/v1";

let portfolio = [];


// ─────────────────────────────────────────────
// Fetch live price from Finnhub
// Full URL looks like:
// https://finnhub.io/api/v1/quote?symbol=AAPL&token=YOUR_KEY
// Response: { c: 182.32, h: 184.00, l: 180.10, o: 181.50 }
// ─────────────────────────────────────────────
async function fetchLivePrice(symbol) {
  try {
    const url = `${BASE_URL}/quote?symbol=${symbol}&token=${API_KEY}`;

    // Print the exact URL being called — open F12 > Console to see this
    console.log("Calling URL:", url);

    const response = await fetch(url);

    console.log("HTTP status:", response.status);

    // 401 = bad API key, 403 = no permission, 404 = wrong URL
    if (response.status === 401 || response.status === 403) {
      setStatus("⚠️ API key rejected (401/403). Go to finnhub.io → dashboard and copy your key again.");
      return null;
    }
    if (response.status === 404) {
      setStatus("⚠️ 404 — API endpoint not found. Your key may not be activated yet. Check finnhub.io dashboard.");
      return null;
    }
    if (!response.ok) {
      setStatus(`⚠️ HTTP error ${response.status} from Finnhub.`);
      return null;
    }

    const data = await response.json();
    console.log("Finnhub response for", symbol, ":", data);

    // data.c = current price. 0 means market closed or symbol not found.
    if (data.c && data.c > 0) {
      return data.c;
    }

    // data.error appears if the symbol is wrong
    if (data.error) {
      setStatus(`⚠️ Finnhub says: "${data.error}"`);
      return null;
    }

    // c === 0 usually means market is closed — use previous close instead
    if (data.pc && data.pc > 0) {
      setStatus(`ℹ️ Market closed — showing previous close price for ${symbol}`);
      return data.pc;
    }

    setStatus(`⚠️ No price returned for "${symbol}". Check if the ticker is correct (e.g. AAPL, TSLA, GOOGL).`);
    return null;

  } catch (error) {
    console.error("Fetch error:", error);
    setStatus(`⚠️ Network error: ${error.message}`);
    return null;
  }
}


// ─────────────────────────────────────────────
// Handle "Add Stock" button click
// ─────────────────────────────────────────────
async function handleAdd() {
  const symbol   = document.getElementById("inp-symbol").value.trim().toUpperCase();
  const qty      = parseFloat(document.getElementById("inp-qty").value);
  const avgPrice = parseFloat(document.getElementById("inp-avgprice").value);

  if (!symbol) {
    setStatus("⚠️ Please enter a stock symbol.");
    return;
  }
  if (isNaN(qty) || qty <= 0) {
    setStatus("⚠️ Please enter a valid quantity.");
    return;
  }
  if (isNaN(avgPrice) || avgPrice <= 0) {
    setStatus("⚠️ Please enter a valid buy price.");
    return;
  }

  const alreadyExists = portfolio.find(function (stock) {
    return stock.symbol === symbol;
  });
  if (alreadyExists) {
    setStatus(`⚠️ ${symbol} is already in your portfolio.`);
    return;
  }

  setStatus(`Fetching price for ${symbol}…`);
  const livePrice = await fetchLivePrice(symbol);

  portfolio.push({
    symbol:   symbol,
    qty:      qty,
    avgPrice: avgPrice,
    price:    livePrice
  });

  document.getElementById("inp-symbol").value   = "";
  document.getElementById("inp-qty").value      = "";
  document.getElementById("inp-avgprice").value = "";

  renderTable();

  if (livePrice) {
    setStatus(`✅ Added ${symbol} — live price $${livePrice.toFixed(2)}`);
  }
}


// ─────────────────────────────────────────────
// Remove a stock
// ─────────────────────────────────────────────
function removeStock(symbol) {
  portfolio = portfolio.filter(function (stock) {
    return stock.symbol !== symbol;
  });
  renderTable();
  setStatus(`Removed ${symbol}.`);
}


// ─────────────────────────────────────────────
// Refresh all live prices
// ─────────────────────────────────────────────
async function handleRefresh() {
  if (portfolio.length === 0) {
    setStatus("Nothing to refresh yet.");
    return;
  }
  setStatus("Refreshing prices…");
  for (let i = 0; i < portfolio.length; i++) {
    const stock    = portfolio[i];
    const newPrice = await fetchLivePrice(stock.symbol);
    if (newPrice !== null) stock.price = newPrice;
    await delay(300);
  }
  renderTable();
  setStatus("✅ Refreshed at " + new Date().toLocaleTimeString());
}


// ─────────────────────────────────────────────
// Render table rows
// ─────────────────────────────────────────────
function renderTable() {
  const tbody = document.getElementById("table-body");

  if (portfolio.length === 0) {
    tbody.innerHTML = `
      <tr class="empty-row">
        <td colspan="7">No holdings yet. Add a stock above.</td>
      </tr>`;
    updateSummaryCards(0, 0);
    return;
  }

  let tableHTML     = "";
  let totalValue    = 0;
  let totalInvested = 0;

  for (let stock of portfolio) {
    const invested     = stock.qty * stock.avgPrice;
    const currentValue = stock.price !== null ? stock.qty * stock.price : null;
    const pnl          = currentValue !== null ? currentValue - invested : null;
    const pnlPercent   = pnl !== null ? (pnl / invested) * 100 : null;

    if (currentValue !== null) totalValue += currentValue;
    totalInvested += invested;

    tableHTML += `
      <tr>
        <td><strong>${stock.symbol}</strong></td>
        <td>${stock.qty}</td>
        <td>${formatMoney(stock.avgPrice)}</td>
        <td>${stock.price !== null ? formatMoney(stock.price) : "—"}</td>
        <td>${currentValue !== null ? formatMoney(currentValue) : "—"}</td>
        <td>${pnl !== null ? pnlBadge(pnl, pnlPercent) : "—"}</td>
        <td>
          <button class="btn-remove" onclick="removeStock('${stock.symbol}')" title="Remove">✕</button>
        </td>
      </tr>`;
  }

  tbody.innerHTML = tableHTML;
  updateSummaryCards(totalValue, totalInvested);
}


// ─────────────────────────────────────────────
// Update summary cards
// ─────────────────────────────────────────────
function updateSummaryCards(totalValue, totalInvested) {
  const totalPnl   = totalValue - totalInvested;
  const pnlPercent = totalInvested > 0 ? (totalPnl / totalInvested) * 100 : 0;
  const isProfit   = totalPnl >= 0;

  document.getElementById("card-total").textContent    = formatMoney(totalValue);
  document.getElementById("card-invested").textContent = formatMoney(totalInvested);
  document.getElementById("card-count").textContent    = portfolio.length;

  const pnlEl      = document.getElementById("card-pnl");
  pnlEl.textContent = (isProfit ? "+" : "-") + "$" +
                       Math.abs(totalPnl).toFixed(2) +
                       " (" + Math.abs(pnlPercent).toFixed(1) + "%)";
  pnlEl.className   = "card-value " + (isProfit ? "green" : "red");
}


// ─────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────
function formatMoney(amount) {
  if (amount == null || isNaN(amount)) return "—";
  return "$" + amount.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

function pnlBadge(pnl, pct) {
  const isProfit = pnl >= 0;
  return `<span class="badge ${isProfit ? "green" : "red"}">
    ${isProfit ? "▲ +" : "▼ -"}$${Math.abs(pnl).toFixed(2)} (${Math.abs(pct).toFixed(1)}%)
  </span>`;
}

function setStatus(message) {
  document.getElementById("status").textContent = message;
}

function delay(ms) {
  return new Promise(function (resolve) { setTimeout(resolve, ms); });
}

renderTable();