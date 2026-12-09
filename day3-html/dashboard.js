// ===== DASHBOARD - ULTIMATE STABLE VERSION =====

const API_ITEMS = `${window.API_BASE_URL}/api/items`;
const API_VERIFICATIONS = `${window.API_BASE_URL}/api/verifications`;
const API_WAREHOUSES = `${window.API_BASE_URL}/api/warehouses`;

let alertsDismissed = false;

function dismissAlerts() {
    alertsDismissed = true;
    const alertsContainer = document.getElementById("alertsContainer");
    if (alertsContainer) alertsContainer.innerHTML = "";
}

// ===== LOAD STATS =====
async function loadStats() {
    try {
        const response = await fetch(API_ITEMS, { headers: authHeaders() });
        const result = await response.json();

        if (!result.success) return;

        const items = result.data;

        document.getElementById("totalItems").textContent = items.length;
        const available = items.filter(i => i.condition === "Available").length;
        document.getElementById("availableItems").textContent = available;
        const lowStockCount = items.filter(i => i.quantity > 0 && i.quantity <= i.reorder_level).length;
        document.getElementById("lowStock").textContent = lowStockCount;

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

        const vResponse = await fetch(API_VERIFICATIONS, { headers: authHeaders() });
        const vResult = await vResponse.json();
        if (vResult.success) {
            const discrepancies = vResult.data.filter(v => v.status === "Discrepancy").length;
            document.getElementById("discrepancies").textContent = discrepancies;
        }

        document.getElementById("lastUpdated").textContent = `Updated: ${new Date().toLocaleTimeString()}`;

    } catch (error) {
        console.error("Error loading stats:", error);
        document.getElementById("totalItems").textContent = "0";
        document.getElementById("availableItems").textContent = "0";
        document.getElementById("lowStock").textContent = "0";
        document.getElementById("discrepancies").textContent = "0";
    }
}

// ===== LOAD VERIFICATIONS =====
async function loadVerifications() {
    const tbody = document.getElementById("verificationsTable");

    try {
        const response = await fetch(API_VERIFICATIONS, { headers: authHeaders() });
        const result = await response.json();

        if (!result.success || result.data.length === 0) {
            tbody.innerHTML = `
                <tr>
                    <td colspan="6" style="text-align: center; padding: 20px; color: #999;">
                        📭 No verifications yet. Scan a QR code to start.
                    </td>
                </tr>
            `;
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
        tbody.innerHTML = `
            <tr>
                <td colspan="6" style="text-align: center; padding: 20px; color: #999;">
                    ⚠️ Cannot connect to server. Refresh the page.
                </td>
            </tr>
        `;
    }
}

// ===== LOAD BUDGET MONITORING =====
async function loadBudgetMonitoring() {
    const tbody = document.getElementById("budgetTableBody");
    if (!tbody) return;

    try {
        const [itemsRes, whRes] = await Promise.all([
            fetch(API_ITEMS, { headers: authHeaders() }),
            fetch(API_WAREHOUSES, { headers: authHeaders() })
        ]);

        const itemsResult = await itemsRes.json();
        const whResult = await whRes.json();

        if (!itemsResult.success || !whResult.success) {
            tbody.innerHTML = `<tr><td colspan="5" style="text-align:center;color:red;">Error loading budget data</td></tr>`;
            return;
        }

        const items = itemsResult.data;
        const warehouses = whResult.data;

        let html = "";
        warehouses.forEach(wh => {
            const whItems = items.filter(i => i.warehouse_id === wh.id);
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

        tbody.innerHTML = html || `<tr><td colspan="5" style="text-align:center;">No warehouses found.</td></tr>`;
    } catch (error) {
        console.error("Budget error:", error);
        tbody.innerHTML = `<tr><td colspan="5" style="text-align:center;color:red;">Cannot connect to server</td></tr>`;
    }
}

// ===== INITIALIZE =====
document.addEventListener("DOMContentLoaded", () => {
    if (!isLoggedIn()) {
        window.location.href = "login.html";
        return;
    }

    if (typeof updateUserInfo === "function") updateUserInfo();

    loadStats();
    loadVerifications();
    loadBudgetMonitoring(); // <-- BAGONG DAGDAG

    console.log("✅ Dashboard loaded successfully!");
});