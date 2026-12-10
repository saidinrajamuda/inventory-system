const API_ITEMS = `${window.API_BASE_URL}/api/items`;
const API_REQUESTS = `${window.API_BASE_URL}/api/requests`;

let allItemsList = [];
let cart = [];

document.addEventListener("DOMContentLoaded", () => {
    if (!isLoggedIn()) { window.location.href = "login.html"; return; }
    
    loadItems();
    loadRequests();
});

// ===== LOAD ITEMS DROPDOWN =====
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
    } catch (error) { console.error(error); }
}

// ===== ADD TO CART =====
function addToCart() {
    const inputVal = document.getElementById("reqItemInput").value;
    const qty = parseInt(document.getElementById("reqQty").value);

    const selectedItem = allItemsList.find(i => {
        const displayStr = `${i.code} — ${i.name} (${i.quantity} available)`;
        return displayStr === inputVal;
    });

    if (!selectedItem) { alert("⚠️ Please select a valid item from the list."); return; }
    if (!qty || qty <= 0) { alert("⚠️ Please enter a valid quantity."); return; }

    const existing = cart.find(c => c.item_id === selectedItem.id);
    if (existing) {
        existing.quantity += qty;
    } else {
        cart.push({
            item_id: selectedItem.id,
            code: selectedItem.code,
            name: selectedItem.name,
            quantity: qty,
            available: selectedItem.quantity
        });
    }

    document.getElementById("reqItemInput").value = "";
    document.getElementById("reqQty").value = "";
    renderCart();
}

// ===== RENDER CART =====
function renderCart() {
    const tbody = document.getElementById("cartTableBody");
    if (cart.length === 0) {
        tbody.innerHTML = `<tr><td colspan="5" style="text-align:center;padding:20px;color:#999;">No items added yet.</td></tr>`;
        return;
    }
    tbody.innerHTML = cart.map((c, index) => `
        <tr>
            <td><strong>${c.code}</strong></td>
            <td>${c.name}</td>
            <td>${c.quantity}</td>
            <td>${c.available}</td>
            <td><button onclick="removeFromCart(${index})" style="background:#e74c3c; color:white; border:none; padding:4px 8px; border-radius:4px; cursor:pointer;">❌ Remove</button></td>
        </tr>
    `).join("");
}

function removeFromCart(index) {
    cart.splice(index, 1);
    renderCart();
}

// ===== SUBMIT BULK REQUEST =====
async function submitBulkRequest() {
    if (cart.length === 0) { alert("⚠️ Please add items to the request first."); return; }

    const requestedBy = document.getElementById("reqBy").value.trim();
    if (!requestedBy) { alert("⚠️ Please fill in 'Requested By'."); return; }

    const data = {
        items: cart,
        purpose: document.getElementById("reqPurpose").value,
        project_site: document.getElementById("reqSite").value,
        requested_by: requestedBy,
        notes: document.getElementById("reqNotes").value
    };

    try {
        const res = await fetch(`${API_REQUESTS}/bulk`, {
            method: "POST",
            headers: authHeaders(),
            body: JSON.stringify(data)
        });
        const result = await res.json();
        alert(result.message);
        
        if (result.success) {
            cart = [];
            renderCart();
            document.getElementById("reqBy").value = "";
            loadRequests();
        }
    } catch (error) { alert("❌ Error submitting request"); }
}

// ===== LOAD REQUESTS (History) - GROUPED BY BATCH =====
async function loadRequests() {
    const tbody = document.getElementById("requestsTableBody");
    try {
        const res = await fetch(API_REQUESTS, { headers: authHeaders() });
        const result = await res.json();

        if (!result.success || result.data.length === 0) {
            tbody.innerHTML = `<tr><td colspan="7" style="text-align:center;padding:20px;color:#999;">📭 No requests yet.</td></tr>`;
            return;
        }

        // 🔥 I-GROUP ANG MGA REQUESTS BASE SA BATCH_ID
        const grouped = {};
        result.data.forEach(r => {
            const key = r.batch_id || `SOLO-${r.id}`;
            if (!grouped[key]) {
                grouped[key] = { ...r, items: [], totalQty: 0 };
            }
            grouped[key].items.push(r);
            grouped[key].totalQty += r.quantity;
        });

        tbody.innerHTML = Object.values(grouped).map(batch => {
            const date = new Date(batch.created_at).toLocaleString();
            const statusColors = {
                "Pending": "#f39c12", "Approved": "#3498db", "Released": "#27ae60", "Rejected": "#e74c3c"
            };
            const color = statusColors[batch.status] || "#666";

            // Ipapakita lahat ng items sa isang cell
            const itemsList = batch.items.map(i => `<strong>${i.code}</strong> — ${i.item_name} (Qty: ${i.quantity})`).join("<br>");

            let actions = "—";
            if (batch.status === "Pending" && isAdmin()) {
                actions = `
                    <button onclick="approveBatch('${batch.batch_id || batch.id}')" style="background:#27ae60; color:white; border:none; padding:4px 8px; border-radius:4px; cursor:pointer;">Approve</button>
                    <button onclick="rejectBatch('${batch.batch_id || batch.id}')" style="background:#e74c3c; color:white; border:none; padding:4px 8px; border-radius:4px; cursor:pointer; margin-left:5px;">Reject</button>
                `;
            } else if (batch.status === "Approved" && isAdmin()) {
                actions = `<button onclick="releaseBatch('${batch.batch_id || batch.id}')" style="background:#2980b9; color:white; border:none; padding:4px 8px; border-radius:4px; cursor:pointer;">Release</button>`;
            } else if (batch.status === "Released" || batch.status === "Rejected") {
                actions = `<button onclick="deleteBatch('${batch.batch_id || batch.id}')" style="background:#e74c3c; color:white; border:none; padding:4px 8px; border-radius:4px; cursor:pointer; font-size:12px;">🗑️ Remove</button>`;
            }

            return `
                <tr>
                    <td style="font-size:13px;color:#666;">${date}</td>
                    <td>${itemsList}</td>
                    <td>${batch.totalQty}</td>
                    <td>${batch.requested_by}</td>
                    <td style="font-size:13px;">${batch.purpose || "-"}<br><small>${batch.project_site || ""}</small></td>
                    <td><span style="padding:4px 10px;border-radius:12px;font-size:12px;font-weight:600;background:${color}22;color:${color};">${batch.status}</span></td>
                    <td>${actions}</td>
                </tr>
            `;
        }).join("");
    } catch (error) { console.error(error); }
}

// ===== BATCH APPROVE/REJECT/RELEASE/DELETE =====
// (Kailangan natin ito para ma-update lahat ng items sa isang batch)

async function approveBatch(batchId) {
    if (!confirm("Approve this request?")) return;
    try {
        const res = await fetch(`${API_REQUESTS}/batch/${batchId}/approve`, {
            method: "PUT",
            headers: authHeaders()
        });
        const result = await res.json();
        alert(result.success ? "✅ " + result.message : "⚠️ " + result.message);
        loadRequests();
    } catch (error) { alert("❌ Cannot connect to server."); }
}

async function rejectBatch(batchId) {
    const reason = prompt("Reason for rejection:");
    if (!reason) return;
    try {
        const res = await fetch(`${API_REQUESTS}/batch/${batchId}/reject`, {
            method: "PUT",
            headers: authHeaders(),
            body: JSON.stringify({ reason })
        });
        const result = await res.json();
        alert(result.success ? "✅ " + result.message : "⚠️ " + result.message);
        loadRequests();
    } catch (error) { alert("❌ Cannot connect to server."); }
}

async function releaseBatch(batchId) {
    const released_to = prompt("Released to (person/name):");
    if (!released_to) return;
    try {
        const res = await fetch(`${API_REQUESTS}/batch/${batchId}/release`, {
            method: "PUT",
            headers: authHeaders(),
            body: JSON.stringify({ released_to })
        });
        const result = await res.json();
        if (result.success) {
            alert("✅ " + result.message);
            loadRequests();
        } else {
            alert("⚠️ " + result.message);
        }
    } catch (error) { alert("❌ Cannot connect to server."); }
}

async function deleteBatch(batchId) {
    if (!confirm("Remove this record from history?")) return;
    try {
        const res = await fetch(`${API_REQUESTS}/batch/${batchId}`, { method: "DELETE", headers: authHeaders() });
        const result = await res.json();
        alert(result.success ? "✅ Record removed." : "⚠️ " + result.message);
        loadRequests();
    } catch (error) { alert("❌ Cannot connect to server."); }
}