const API_ITEMS = `${window.API_BASE_URL}/api/items`;
const API_MOVEMENTS = `${window.API_BASE_URL}/api/movements`;

document.addEventListener("DOMContentLoaded", () => {
    if (!isLoggedIn()) { window.location.href = "login.html"; return; }
    loadItemsDropdown();
    loadMovements();

    document.getElementById("movementForm").addEventListener("submit", async (e) => {
        e.preventDefault();
        const data = {
            item_id: parseInt(document.getElementById("movItem").value),
            movement_type: document.getElementById("movType").value,
            quantity: parseInt(document.getElementById("movQty").value),
            reference: document.getElementById("movRef").value,
            remarks: document.getElementById("movRemarks").value
        };

        const res = await fetch(API_MOVEMENTS, {
            method: "POST",
            headers: authHeaders(),
            body: JSON.stringify(data)
        });
        const result = await res.json();
        alert(result.message);
        if (result.success) {
            e.target.reset();
            loadMovements();
            loadItemsDropdown();
        }
    });
});

async function loadItemsDropdown() {
    const res = await fetch(API_ITEMS, { headers: authHeaders() });
    const result = await res.json();
    if (!result.success) return;
    const select = document.getElementById("movItem");
    select.innerHTML = '<option value="">-- Select Item --</option>';
    result.data.forEach(item => {
        const opt = document.createElement("option");
        opt.value = item.id;
        opt.textContent = `${item.code} — ${item.name} (${item.quantity} available)`;
        select.appendChild(opt);
    });
}

async function loadMovements() {
    const tbody = document.getElementById("movementsTableBody");
    try {
        const res = await fetch(API_MOVEMENTS, { headers: authHeaders() });
        const result = await res.json();
        if (!result.success || result.data.length === 0) {
            tbody.innerHTML = `<tr><td colspan="7" style="text-align:center;padding:20px;">📭 No movements yet.</td></tr>`;
            return;
        }
        tbody.innerHTML = result.data.map(m => {
            const date = new Date(m.created_at).toLocaleString();
            const typeColor = m.movement_type === "IN" ? "#2e7d32" : "#c62828";
            const typeBg = m.movement_type === "IN" ? "#e8f5e9" : "#ffebee";
            const typeLabel = m.movement_type === "IN" ? "📥 IN" : "📤 OUT";
            return `
                <tr>
                    <td style="font-size:13px;color:#666;">${date}</td>
                    <td><strong>${m.code}</strong><br><small>${m.item_name}</small></td>
                    <td><span style="padding:4px 10px;border-radius:12px;font-size:12px;font-weight:600;color:${typeColor};background:${typeBg};">${typeLabel}</span></td>
                    <td>${m.quantity}</td>
                    <td>${m.reference || '-'}</td>
                    <td>${m.remarks || '-'}</td>
                    <td>${m.recorded_by || '-'}</td>
                </tr>
            `;
        }).join("");
    } catch (error) {
        console.error(error);
        tbody.innerHTML = `<tr><td colspan="7" style="text-align:center;color:red;">⚠️ Error loading movements</td></tr>`;
    }
}