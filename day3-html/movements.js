const API_ITEMS = `${window.API_BASE_URL}/api/items`;
const API_MOVEMENTS = `${window.API_BASE_URL}/api/movements`;
const API_WAREHOUSES = `${window.API_BASE_URL}/api/warehouses`;

let allItemsList = [];

document.addEventListener("DOMContentLoaded", () => {
    if (!isLoggedIn()) { window.location.href = "login.html"; return; }
    
    loadItems();
    loadMovements();
    loadWarehousesForTransfer();

    document.getElementById("movementForm").addEventListener("submit", async (e) => {
        e.preventDefault();
        
        const inputVal = document.getElementById("movItemInput").value;
        const selectedItem = allItemsList.find(i => {
            const displayStr = `${i.code} — ${i.name} (${i.quantity} available)`;
            return displayStr === inputVal;
        });

        if (!selectedItem) { alert("⚠️ Please select a valid item."); return; }

        const type = document.getElementById("movType").value;
        const expected = document.getElementById("movExpected").value;
        const actual = document.getElementById("movActual").value;

        // Validation
        if (type === "IN" && !expected && !actual) {
            alert("⚠️ For Incoming, please set an Expected Date.");
            return;
        }
        if (type === "IN" && !actual) {
            const confirmMsg = `This is an INCOMING order expected on ${expected}.\n\nNo stock will be added until the Actual Date is set.\n\nProceed?`;
            if (!confirm(confirmMsg)) return;
        }

        const data = {
            item_id: selectedItem.id,
            movement_type: type,
            quantity: parseInt(document.getElementById("movQty").value),
            reference: document.getElementById("movRef").value,
            remarks: document.getElementById("movRemarks").value,
            expected_date: expected || null,
            actual_date: actual || null
        };

        // Kung TRANSFER, kunin ang from/to
        if (type === "TRANSFER") {
            const fromWh = document.getElementById("fromWarehouse").value;
            const toWh = document.getElementById("toWarehouse").value;
            if (!fromWh || !toWh) { alert("⚠️ Please select both Source and Destination warehouses."); return; }
            if (fromWh === toWh) { alert("⚠️ Source and Destination cannot be the same."); return; }
            data.from_warehouse_id = fromWh;
            data.to_warehouse_id = toWh;
        }

        try {
            const res = await fetch(API_MOVEMENTS, {
                method: "POST",
                headers: authHeaders(),
                body: JSON.stringify(data)
            });
            const result = await res.json();
            alert(result.message);
            
            if (result.success) {
                e.target.reset();
                toggleTransferFields();
                loadMovements();
                loadItems(); 
            }
        } catch (error) { alert("❌ Error submitting movement"); }
    });
});

// ===== TOGGLE TRANSFER FIELDS =====
function toggleTransferFields() {
    const type = document.getElementById("movType").value;
    const fields = document.getElementById("transferFields");
    if (type === "TRANSFER") {
        fields.style.display = "block";
    } else {
        fields.style.display = "none";
    }
}

// ===== LOAD WAREHOUSES PARA SA TRANSFER =====
async function loadWarehousesForTransfer() {
    try {
        const res = await fetch(API_WAREHOUSES, { headers: authHeaders() });
        const result = await res.json();
        if (!result.success) return;
        
        const fromSelect = document.getElementById("fromWarehouse");
        const toSelect = document.getElementById("toWarehouse");
        
        // Clear existing options except the first one
        fromSelect.innerHTML = '<option value="">-- Select Source --</option>';
        toSelect.innerHTML = '<option value="">-- Select Destination --</option>';
        
        result.data.forEach(w => {
            fromSelect.add(new Option(w.name, w.id));
            toSelect.add(new Option(w.name, w.id));
        });
    } catch (error) { console.error(error); }
}

async function loadItems() {
    try {
        const res = await fetch(API_ITEMS, { headers: authHeaders() });
        const result = await res.json();
        if (!result.success) return;
        
        allItemsList = result.data;
        
        const datalist = document.getElementById("itemsList");
        datalist.innerHTML = "";
        
        allItemsList.forEach(item => {
            const opt = document.createElement("option");
            opt.value = `${item.code} — ${item.name} (${item.quantity} available)`;
            datalist.appendChild(opt);
        });
    } catch (error) { console.error("Error loading items:", error); }
}

async function loadMovements() {
    const tbody = document.getElementById("movementsTableBody");
    try {
        const res = await fetch(API_MOVEMENTS, { headers: authHeaders() });
        const result = await res.json();
        
        if (!result.success || result.data.length === 0) {
            tbody.innerHTML = `<tr><td colspan="8" style="text-align:center;padding:20px;">📭 No movements yet.</td></tr>`;
            return;
        }
        
        tbody.innerHTML = result.data.map(m => {
            const recordedDate = new Date(m.created_at).toLocaleString();
            
            const expectedStr = m.expected_date ? new Date(m.expected_date).toLocaleDateString() : "-";
            const actualStr = m.actual_date ? new Date(m.actual_date).toLocaleDateString() : "-";

            // Iba-ibang kulay depende sa type
            let typeColor, typeBg, typeLabel;
            if (m.movement_type === "IN") {
                typeColor = "#2e7d32"; typeBg = "#e8f5e9"; typeLabel = "📥 IN";
            } else if (m.movement_type === "OUT") {
                typeColor = "#c62828"; typeBg = "#ffebee"; typeLabel = "📤 OUT";
            } else {
                typeColor = "#1976d2"; typeBg = "#e3f2fd"; typeLabel = "🔄 TRANSFER";
            }

            // 🔥 Ipakita kung saan galing at saan dinala (para sa TRANSFER)
            let transferDetails = "";
            if (m.movement_type === "TRANSFER") {
                transferDetails = `<br><small style="color:#1976d2; font-weight:bold;">${m.from_warehouse || '?'} → ${m.to_warehouse || '?'}</small>`;
            }

            let statusLabel = "";
            if (m.movement_type === "IN") {
                if (m.actual_date) {
                    statusLabel = `<span style="font-size:11px;color:#27ae60;">✅ Received</span>`;
                } else {
                    statusLabel = `<span style="font-size:11px;color:#f39c12;">⏳ Pending Arrival</span>`;
                }
            }

            return `
                <tr>
                    <td style="font-size:12px; color:#666;">${recordedDate}</td>
                    <td style="font-size:12px;">
                        <strong style="color:#1976d2;">Exp: ${expectedStr}</strong><br>
                        <strong style="color:#2e7d32;">Act: ${actualStr}</strong><br>
                        ${statusLabel}
                    </td>
                    <td><strong>${m.code}</strong><br><small>${m.item_name}</small></td>
                    <td>
                        <span style="padding:4px 10px;border-radius:12px;font-size:12px;font-weight:600;color:${typeColor};background:${typeBg};">${typeLabel}</span>
                        ${transferDetails}
                    </td>
                    <td>${m.quantity}</td>
                    <td>${m.reference || '-'}</td>
                    <td>${m.remarks || '-'}</td>
                    <td>${m.recorded_by || '-'}</td>
                </tr>
            `;
        }).join("");
    } catch (error) {
        console.error(error);
        tbody.innerHTML = `<tr><td colspan="8" style="text-align:center;color:red;">⚠️ Error loading movements</td></tr>`;
    }
}