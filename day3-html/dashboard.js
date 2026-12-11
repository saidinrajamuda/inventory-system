// ===== DASHBOARD - WITH WAREHOUSE FILTER & SMART INSIGHTS =====

const API_ITEMS = `${window.API_BASE_URL}/api/items`;
const API_VERIFICATIONS = `${window.API_BASE_URL}/api/verifications`;
const API_WAREHOUSES = `${window.API_BASE_URL}/api/warehouses`;

let allItems = [];
let allWarehouses = [];
let alertsDismissed = false;

function dismissAlerts() {
    alertsDismissed = true;
    const alertsContainer = document.getElementById("alertsContainer");
    if (alertsContainer) alertsContainer.innerHTML = "";
}

// ===== INITIALIZE (Pupunta muna sa loadAllDashboardData) =====
async function loadAllDashboardData() {
    const selectedWarehouseId = document.getElementById("dashboardWarehouseFilter").value;
    
    try {
        // 1. Kunin lahat ng data (Items at Warehouses)
        const [itemsRes, whRes] = await Promise.all([
            fetch(API_ITEMS, { headers: authHeaders() }),
            fetch(API_WAREHOUSES, { headers: authHeaders() })
        ]);

        const itemsResult = await itemsRes.json();
        const whResult = await whRes.json();

        if (!itemsResult.success || !whResult.success) return;

        allItems = itemsResult.data;
        allWarehouses = whResult.data;

        // 2. I-populate ang dropdown kung wala pang laman
        const filter = document.getElementById("dashboardWarehouseFilter");
        if (filter.options.length <= 1) {
            allWarehouses.forEach(w => {
                const opt = document.createElement("option");
                opt.value = w.id;
                opt.textContent = w.name;
                filter.appendChild(opt);
            });
        }

        // 3. I-filter ang items base sa napiling warehouse
        let filteredItems = allItems;
        if (selectedWarehouseId !== "All") {
            filteredItems = allItems.filter(i => i.warehouse_id == selectedWarehouseId);
        }

        // 4. I-render ang Stats
        renderStats(filteredItems);

        // 5. Generate Smart Insights
        generateSmartInsights(filteredItems);

        // 6. I-render ang Budget Monitoring
        renderBudgetMonitoring(selectedWarehouseId);
        
        // 7. I-load ang Recent Verifications
        loadVerifications();

        document.getElementById("lastUpdated").textContent = `Updated: ${new Date().toLocaleTimeString()}`;

    } catch (error) {
        console.error("Error loading dashboard:", error);
    }
}

// ===== SMART INSIGHTS =====
function generateSmartInsights(items) {
    if (!items || items.length === 0) {
        document.getElementById("insightHealth").textContent = "No items in inventory yet.";
        document.getElementById("insightRisk").textContent = "No data available.";
        document.getElementById("insightDistribution").textContent = "No warehouse data.";
        document.getElementById("insightValue").textContent = "No values to analyze.";
        return;
    }

    // 1. Health Analysis
    const totalItems = items.length;
    const lowStock = items.filter(i => i.quantity > 0 && i.quantity <= i.reorder_level).length;
    const outOfStock = items.filter(i => i.quantity === 0).length;
    
    let healthMsg = "";
    if (outOfStock > 0) {
        healthMsg = `⚠️ ${outOfStock} item(s) are out of stock. Immediate action needed.`;
    } else if (lowStock > totalItems * 0.2) {
        healthMsg = `📉 ${lowStock} of ${totalItems} items are low in stock (${Math.round(lowStock/totalItems*100)}%). Consider restocking.`;
    } else if (lowStock > 0) {
        healthMsg = `✅ Inventory is mostly healthy. Only ${lowStock} item(s) need restocking.`;
    } else {
        healthMsg = "🌟 Excellent! All items are well-stocked.";
    }
    document.getElementById("insightHealth").textContent = healthMsg;

    // 2. Top Risk Item
    let riskMsg = "";
    if (lowStock > 0) {
        const riskiestItem = items
            .filter(i => i.quantity > 0 && i.quantity <= i.reorder_level)
            .sort((a, b) => (a.quantity / (a.reorder_level || 1)) - (b.quantity / (b.reorder_level || 1)))[0];
        if (riskiestItem) {
            riskMsg = `📦 "${riskiestItem.name}" is critical (${riskiestItem.quantity} left, reorder at ${riskiestItem.reorder_level}).`;
        } else {
            riskMsg = "No immediate stock risks detected.";
        }
    } else {
        riskMsg = "No immediate stock risks detected.";
    }
    document.getElementById("insightRisk").textContent = riskMsg;

    // 3. Distribution Analysis
    let distMsg = "";
    const warehouseCounts = {};
    items.forEach(i => {
        const whName = i.warehouse_name || "Unassigned";
        warehouseCounts[whName] = (warehouseCounts[whName] || 0) + i.quantity;
    });
    
    const sortedWarehouses = Object.entries(warehouseCounts).sort((a, b) => b[1] - a[1]);
    if (sortedWarehouses.length > 0) {
        const [topWh, topCount] = sortedWarehouses[0];
        distMsg = `Most items are in "${topWh}" (${topCount} units). `;
        if (sortedWarehouses.length > 1) {
            distMsg += `${sortedWarehouses.length} warehouses are active.`;
        }
    } else {
        distMsg = "No warehouse data available.";
    }
    document.getElementById("insightDistribution").textContent = distMsg;

    // 4. Value Analysis
    let valueMsg = "";
    const totalValue = items.reduce((sum, i) => sum + (i.quantity * (parseFloat(i.unit_price) || 0)), 0);
    
    if (totalValue > 0) {
        valueMsg = `Total inventory value: ₱${totalValue.toLocaleString('en-US', {minimumFractionDigits: 2})}. `;
        if (totalValue > 1000000) {
            valueMsg += "High-value inventory. Ensure strict monitoring.";
        } else {
            valueMsg += "Moderate inventory value.";
        }
    } else {
        valueMsg = "Item prices are not yet set. Update item prices for accurate valuation.";
    }
    document.getElementById("insightValue").textContent = valueMsg;
}

// ===== RENDER STATS =====
function renderStats(items) {
    document.getElementById("totalItems").textContent = items.length;
    const available = items.filter(i => i.condition === "Available").length;
    document.getElementById("availableItems").textContent = available;
    const lowStockCount = items.filter(i => i.quantity > 0 && i.quantity <= i.reorder_level).length;
    document.getElementById("lowStock").textContent = lowStockCount;

    // Alerts Logic
    const alertsContainer = document.getElementById("alertsContainer");
    if (alertsContainer && !alertsDismissed) {
        let alertHTML = "";
        const outOfStock = items.filter(i => i.quantity === 0);
        if (outOfStock.length > 0) {
            alertHTML += `
                <div class="alert-card alert-danger">
                    <div class="alert-icon">🚨</div>
                    <div class="alert-content">
                        <h4>Out of Stock Alert (${outOfStock.length})</h4>
                        <p>${outOfStock.slice(0, 2).map(i => `${i.name} (${i.code})`).join(', ')} ${outOfStock.length > 2 ? 'and others...' : 'is out of stock.'}</p>
                    </div>
                    <button class="alert-close" onclick="dismissAlerts()">&times;</button>
                </div>
            `;
        }
        const lowStockList = items.filter(i => i.quantity > 0 && i.quantity <= i.reorder_level);
        if (lowStockList.length > 0) {
            alertHTML += `
                <div class="alert-card alert-warning">
                    <div class="alert-icon">⚠️</div>
                    <div class="alert-content">
                        <h4>Low Stock Warning (${lowStockList.length})</h4>
                        <p>${lowStockList.slice(0, 2).map(i => `${i.name} (${i.quantity} left)`).join(', ')} ${lowStockList.length > 2 ? 'and others are running low.' : 'is running low.'}</p>
                    </div>
                    <button class="alert-close" onclick="dismissAlerts()">&times;</button>
                </div>
            `;
        }
        alertsContainer.innerHTML = alertHTML;
    }
}

// ===== RENDER BUDGET MONITORING =====
function renderBudgetMonitoring(selectedWarehouseId) {
    const tbody = document.getElementById("budgetTableBody");
    if (!tbody) return;

    let warehousesToShow = allWarehouses;
    if (selectedWarehouseId !== "All") {
        warehousesToShow = allWarehouses.filter(w => w.id == selectedWarehouseId);
    }

    let html = "";
    warehousesToShow.forEach(wh => {
        const whItems = allItems.filter(i => i.warehouse_id === wh.id);
        const totalValue = whItems.reduce((sum, i) => sum + (i.quantity * (parseFloat(i.unit_price) || 0)), 0);
        const budget = parseFloat(wh.allocated_budget) || 0;
        const remaining = budget - totalValue;
        
        const percentUsed = budget > 0 ? ((totalValue / budget) * 100).toFixed(1) : 0;
        let barColor = "#27ae60";
        if (percentUsed > 80) barColor = "#e74c3c";
        else if (percentUsed > 50) barColor = "#f39c12";

        html += `
            <tr>
                <td><strong>${wh.name}</strong><br><small>${wh.location}</small></td>
                <td>₱${budget.toLocaleString('en-US', {minimumFractionDigits: 2})}</td>
                <td style="font-weight:bold;">₱${totalValue.toLocaleString('en-US', {minimumFractionDigits: 2})}</td>
                <td style="font-weight:bold; color: ${remaining < 0 ? '#e74c3c' : '#27ae60'};">
                    ₱${remaining.toLocaleString('en-US', {minimumFractionDigits: 2})}
                </td>
                <td>
                    <div style="width: 100%; background: #eee; border-radius: 10px; height: 10px;">
                        <div style="width: ${Math.min(percentUsed, 100)}%; background: ${barColor}; height: 100%; border-radius: 10px;"></div>
                    </div>
                    <small style="font-size: 11px;">${percentUsed}%</small>
                </td>
            </tr>
        `;
    });

    tbody.innerHTML = html || `<tr><td colspan="5" style="text-align:center;">No data found.</td></tr>`;
}

// ===== LOAD VERIFICATIONS (Recent) =====
async function loadVerifications() {
    const tbody = document.getElementById("verificationsTable");
    try {
        const response = await fetch(API_VERIFICATIONS, { headers: authHeaders() });
        const result = await response.json();

        if (!result.success || result.data.length === 0) {
            tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;padding:20px;color:#999;">📭 No verifications yet.</td></tr>`;
            return;
        }

        const recent = result.data.slice(0, 5);
        tbody.innerHTML = recent.map(v => {
            const date = new Date(v.created_at).toLocaleString();
            const statusColor = v.status === "Matched" ? "#2e7d32" : "#c62828";
            const statusBg = v.status === "Matched" ? "#e8f5e9" : "#ffebee";
            const statusIcon = v.status === "Matched" ? "✅" : "⚠️";

            return `
                <tr>
                    <td style="font-size: 13px; color: #666;">${date}</td>
                    <td><strong>${v.code}</strong></td>
                    <td>${v.name}</td>
                    <td>${v.expected_qty}</td>
                    <td>${v.actual_qty}</td>
                    <td>
                        <span style="padding: 4px 10px; border-radius: 12px; font-size: 12px; font-weight: 600; color: ${statusColor}; background: ${statusBg};">
                            ${statusIcon} ${v.status}
                        </span>
                    </td>
                </tr>
            `;
        }).join("");
    } catch (error) {
        console.error("Error loading verifications:", error);
    }
}

// ===== DISCREPANCY COUNTER =====
async function loadDiscrepancyCount() {
    try {
        const vResponse = await fetch(API_VERIFICATIONS, { headers: authHeaders() });
        const vResult = await vResponse.json();
        if (vResult.success) {
            const discrepancies = vResult.data.filter(v => v.status === "Discrepancy").length;
            document.getElementById("discrepancies").textContent = discrepancies;
        }
    } catch (error) {
        console.error("Error:", error);
    }
}

// ===== INITIALIZE =====
document.addEventListener("DOMContentLoaded", () => {
    if (!isLoggedIn()) {
        window.location.href = "login.html";
        return;
    }

    if (typeof updateUserInfo === "function") updateUserInfo();

    loadAllDashboardData();
    loadDiscrepancyCount();

    console.log("✅ Dashboard with filter and smart insights loaded!");
});