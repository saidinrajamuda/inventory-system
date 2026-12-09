// ===== REQUEST PAGE - UPDATED =====
const API_ITEMS = `${window.API_BASE_URL}/api/items`;
const API_REQUESTS = `${window.API_BASE_URL}/api/requests`;

// ===== LOAD ITEMS DROPDOWN =====
async function loadItemsDropdown() {
    try {
        const res = await fetch(API_ITEMS, { headers: authHeaders() });
        const result = await res.json();
        if (!result.success) return;

        const select = document.getElementById("reqItem");
        select.innerHTML = '<option value="">-- Select Item --</option>';
        
        const sortedItems = result.data.sort((a, b) => a.name.localeCompare(b.name));
        
        sortedItems.forEach(item => {
            const opt = document.createElement("option");
            opt.value = item.id;
            opt.textContent = `${item.code} — ${item.name} (${item.quantity} ${item.unit || 'pcs'} available)`;
            select.appendChild(opt);
        });
    } catch (error) {
        console.error("Error loading items:", error);
    }
}

// ===== LOAD REQUESTS =====
async function loadRequests() {
    const tbody = document.getElementById("requestsTableBody");
    try {
        const res = await fetch(API_REQUESTS, { headers: authHeaders() });
        const result = await res.json();

        if (!result.success || result.data.length === 0) {
            tbody.innerHTML = `<tr><td colspan="7" style="text-align:center;padding:20px;color:#999;">📭 No requests yet.</td></tr>`;
            return;
        }

        tbody.innerHTML = result.data.map(r => {
            const date = new Date(r.created_at).toLocaleString();
            const statusColors = {
                "Pending": "#f39c12",
                "Approved": "#3498db",
                "Released": "#27ae60",
                "Rejected": "#e74c3c"
            };
            const color = statusColors[r.status] || "#666";

            let actions = "—";
            if (r.status === "Pending" && isAdmin()) {
                actions = `
                    <button onclick="approveRequest(${r.id}, ${r.item_id}, ${r.quantity})" style="background:#27ae60; color: white; border: none; padding: 5px 10px; border-radius: 4px; cursor: pointer;">Approve</button>
                    <button onclick="rejectRequest(${r.id})" style="background:#e74c3c; color: white; border: none; padding: 5px 10px; border-radius: 4px; cursor: pointer; margin-left: 5px;">Reject</button>
                `;
            } else if (r.status === "Approved" && isAdmin()) {
                actions = `<button onclick="releaseRequest(${r.id})" style="background:#2980b9; color: white; border: none; padding: 5px 10px; border-radius: 4px; cursor: pointer;">Release</button>`;
            } else if (r.status === "Released" || r.status === "Rejected") {
                // Auto-delete/Remove button
                actions = `<button onclick="deleteRequest(${r.id})" style="background:#e74c3c; color: white; border: none; padding: 5px 10px; border-radius: 4px; cursor: pointer; font-size: 12px;">🗑️ Remove</button>`;
            }

            return `
                <tr>
                    <td style="font-size:13px;color:#666;">${date}</td>
                    <td><strong>${r.code}</strong><br><small>${r.item_name}</small></td>
                    <td>${r.quantity}</td>
                    <td>${r.requested_by}</td>
                    <td style="font-size:13px;">${r.purpose || "-"}<br><small>${r.project_site || ""}</small></td>
                    <td><span style="padding:4px 10px;border-radius:12px;font-size:12px;font-weight:600;background:${color}22;color:${color};">${r.status}</span></td>
                    <td>${actions}</td>
                </tr>
            `;
        }).join("");
    } catch (error) {
        console.error(error);
        tbody.innerHTML = `<tr><td colspan="7" style="text-align:center;padding:20px;color:red;">⚠️ Cannot load requests</td></tr>`;
    }
}

// ===== SUBMIT REQUEST =====
document.addEventListener("DOMContentLoaded", () => {
    if (!isLoggedIn()) {
        window.location.href = "login.html";
        return;
    }

    loadItemsDropdown();
    loadRequests();

    const form = document.getElementById("requestForm");
    if (form) {
        form.addEventListener("submit", async (e) => {
            e.preventDefault();
            const data = {
                item_id: parseInt(document.getElementById("reqItem").value),
                quantity: parseInt(document.getElementById("reqQty").value),
                purpose: document.getElementById("reqPurpose").value,
                project_site: document.getElementById("reqSite").value,
                requested_by: document.getElementById("reqBy").value,
                notes: document.getElementById("reqNotes").value
            };

            if (!data.item_id || !data.quantity || !data.requested_by) {
                alert("⚠️ Please fill all required fields");
                return;
            }

            try {
                const res = await fetch(API_REQUESTS, {
                    method: "POST",
                    headers: authHeaders(),
                    body: JSON.stringify(data)
                });
                const result = await res.json();
                alert(result.message);
                if (result.success) {
                    form.reset();
                    loadRequests();
                    loadItemsDropdown();
                }
            } catch (err) {
                alert("❌ Error submitting request");
            }
        });
    }
});

// ===== APPROVE (May Note Kapag Kulang Stock) =====
async function approveRequest(id, item_id, req_quantity) {
    if (!confirm("Approve this request?")) return;
    
    try {
        const itemRes = await fetch(`${API_ITEMS}/${item_id}`, { headers: authHeaders() });
        const itemResult = await itemRes.json();

        if (!itemResult.success) {
            alert("⚠️ Cannot check item stock. Please try again.");
            return;
        }

        const currentStock = itemResult.data.quantity;

        if (currentStock < req_quantity) {
            // Iba-ibang option kapag kulang stock
            const msg = `⚠️ Insufficient stock!\nAvailable: ${currentStock}\nRequested: ${req_quantity}\n\nWhat do you want to do?`;
            const editNote = confirm(msg + "\n\nClick OK to EDIT the note, or CANCEL to do nothing.");
            
            if (editNote) {
                const newNote = prompt("Add a note to this request (e.g., 'For reorder', 'Pending delivery'):");
                if (newNote) {
                    // Update the request notes sa backend
                    await fetch(`${API_REQUESTS}/${id}/notes`, {
                        method: "PUT",
                        headers: authHeaders(),
                        body: JSON.stringify({ notes: newNote })
                    });
                    alert("✅ Note updated!");
                    loadRequests();
                }
            }
            return;
        }

        // Kung sapat ang stock, ituloy ang approve
        const res = await fetch(`${API_REQUESTS}/${id}/approve`, { method: "PUT", headers: authHeaders() });
        const result = await res.json();
        
        alert(result.success ? "✅ " + result.message : "⚠️ " + result.message);
        loadRequests();
        loadItemsDropdown();

    } catch (error) {
        console.error("Approve error:", error);
        alert("❌ Cannot connect to server.");
    }
}

// ===== REJECT (May Note na) =====
async function rejectRequest(id) {
    // 1. Mag-prompt muna para sa note
    const reason = prompt("Reason for rejection (e.g., 'Out of stock', 'Not approved by manager'):");
    
    // 2. Kung clinick ang Cancel o walang nilagay, itigil
    if (!reason) return;

    try {
        // 3. I-send sa backend yung note kasama ng reject status
        const res = await fetch(`${API_REQUESTS}/${id}/reject`, {
            method: "PUT",
            headers: authHeaders(),
            body: JSON.stringify({ reason: reason }) // <-- Ipinapasa ang reason
        });
        
        const result = await res.json();
        
        if (result.success) {
            alert("✅ " + result.message);
            loadRequests(); // I-refresh ang table
        } else {
            alert("⚠️ " + result.message);
        }
    } catch (error) {
        console.error("Reject error:", error);
        alert("❌ Cannot connect to server.");
    }
}

// ===== RELEASE =====
async function releaseRequest(id) {
    const released_to = prompt("Released to (person/name):");
    if (!released_to) return;

    try {
        const res = await fetch(`${API_REQUESTS}/${id}/release`, {
            method: "PUT",
            headers: authHeaders(),
            body: JSON.stringify({ released_to })
        });
        const result = await res.json();
        
        if (result.success) {
            alert("✅ " + result.message);
            loadRequests();
            loadItemsDropdown();
        } else {
            alert("⚠️ " + result.message);
        }
    } catch (error) {
        console.error("Release error:", error);
        alert("❌ Cannot connect to server.");
    }
}

// ===== DELETE / REMOVE REQUEST =====
async function deleteRequest(id) {
    if (!confirm("Are you sure you want to remove this record from history?")) return;

    try {
        const res = await fetch(`${API_REQUESTS}/${id}`, {
            method: "DELETE",
            headers: authHeaders()
        });
        const result = await res.json();

        if (result.success) {
            alert("✅ Record removed.");
            loadRequests();
        } else {
            alert("⚠️ " + result.message);
        }
    } catch (error) {
        console.error("Delete error:", error);
        alert("❌ Cannot connect to server.");
    }
}