// ===== REPORTS - MULTI-TYPE VERSION =====

const API_VERIFICATIONS = `${window.API_BASE_URL}/api/verifications`;
const API_MOVEMENTS = `${window.API_BASE_URL}/api/movements`;
const API_REQUESTS = `${window.API_BASE_URL}/api/requests`;

let allData = [];
let filteredData = [];
let currentType = "Verification";

// ===== CHANGE REPORT TYPE =====
function changeReportType() {
    currentType = document.getElementById("filterReportType").value;
    
    // I-adjust ang Title at Filter visibility
    const title = document.getElementById("reportTitle");
    const statusFilter = document.getElementById("statusFilterContainer");
    
    if (currentType === "Verification") {
        title.textContent = "📋 Verification Records";
        statusFilter.style.display = "block";
    } else if (currentType === "Movement") {
        title.textContent = "📥 Stock Movements Record";
        statusFilter.style.display = "none";
    } else if (currentType === "Request") {
        title.textContent = "📤 Requests Record";
        statusFilter.style.display = "none";
    }

    // I-load ang tamang data
    document.getElementById("reportsTableBody").innerHTML = `<tr><td colspan="10" style="text-align:center;padding:20px;">Loading...</td></tr>`;
    if (currentType === "Verification") {
        loadVerifications();
    } else if (currentType === "Movement") {
        loadMovementsReport();
    } else if (currentType === "Request") {
        loadRequestsReport();
    }
}

// ===== RENDER HEADERS =====
function renderHeaders(type) {
    const thead = document.getElementById("dynamicThead");
    if (type === "Verification") {
        thead.innerHTML = `
            <tr>
                <th>Date & Time</th>
                <th>Item Code</th>
                <th>Item Name</th>
                <th>Brand</th>
                <th>Location</th>
                <th>Expected</th>
                <th>Actual</th>
                <th>Status</th>
                <th>Verified By</th>
                <th>Photo</th>
            </tr>
        `;
    } else if (type === "Movement") {
        thead.innerHTML = `
            <tr>
                <th>Date Recorded</th>
                <th>Item Code</th>
                <th>Item Name</th>
                <th>Type</th>
                <th>Qty</th>
                <th>Reference</th>
                <th>Expected Date</th>
                <th>Actual Date</th>
                <th>Recorded By</th>
            </tr>
        `;
    } else if (type === "Request") {
        thead.innerHTML = `
            <tr>
                <th>Date</th>
                <th>Item Code</th>
                <th>Item Name</th>
                <th>Qty</th>
                <th>Requested By</th>
                <th>Purpose/Site</th>
                <th>Status</th>
                <th>Processed By</th>
            </tr>
        `;
    }
}

// ===== LOAD DATA FUNCTIONS =====
async function loadVerifications() {
    renderHeaders("Verification");
    try {
        const res = await fetch(API_VERIFICATIONS, { headers: authHeaders() });
        const result = await res.json();
        if (result.success) {
            allData = result.data;
            filteredData = [...allData];
            renderVerificationTable();
        }
    } catch (error) { console.error(error); }
}

async function loadMovementsReport() {
    renderHeaders("Movement");
    try {
        const res = await fetch(API_MOVEMENTS, { headers: authHeaders() });
        const result = await res.json();
        if (result.success) {
            allData = result.data;
            filteredData = [...allData];
            renderMovementTable();
        }
    } catch (error) { console.error(error); }
}

async function loadRequestsReport() {
    renderHeaders("Request");
    try {
        const res = await fetch(API_REQUESTS, { headers: authHeaders() });
        const result = await res.json();
        if (result.success) {
            allData = result.data;
            filteredData = [...allData];
            renderRequestTable();
        }
    } catch (error) { console.error(error); }
}

// ===== RENDER TABLES =====
function renderVerificationTable() {
    const tbody = document.getElementById("reportsTableBody");
    if (filteredData.length === 0) {
        tbody.innerHTML = `<tr><td colspan="10" style="text-align:center;padding:20px;">📭 No records found.</td></tr>`;
        updateSummary();
        return;
    }
    tbody.innerHTML = filteredData.map(v => {
        const date = new Date(v.created_at);
        const dateStr = date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
        const timeStr = date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
        const statusColor = v.status === "Matched" ? "#2e7d32" : (v.status === "Resolved" ? "#0288d1" : "#c62828");
        const statusBg = v.status === "Matched" ? "#e8f5e9" : (v.status === "Resolved" ? "#e1f5fe" : "#ffebee");
        const statusIcon = v.status === "Matched" ? "✅" : (v.status === "Resolved" ? "🛠️" : "⚠️");
        
        const photoBtn = v.photo_data 
            ? `<button onclick="viewPhoto('${v.photo_data}')" style="background:#3498db; color:white; border:none; padding:4px 8px; border-radius:4px; cursor:pointer;">📸 View</button>` 
            : '—';

        return `
            <tr>
                <td><strong>${dateStr}</strong><br><small>${timeStr}</small></td>
                <td><strong>${v.code}</strong></td>
                <td>${v.name}</td>
                <td>${v.brand || '-'}</td>
                <td>${v.location || '-'}</td>
                <td>${v.expected_qty}</td>
                <td>${v.actual_qty}</td>
                <td><span style="padding:4px 10px;border-radius:12px;font-size:12px;font-weight:600;color:${statusColor};background:${statusBg};">${statusIcon} ${v.status}</span></td>
                <td>${v.verified_by}</td>
                <td>${photoBtn}</td>
            </tr>
        `;
    }).join("");
    updateSummary();
}

function renderMovementTable() {
    const tbody = document.getElementById("reportsTableBody");
    if (filteredData.length === 0) {
        tbody.innerHTML = `<tr><td colspan="9" style="text-align:center;padding:20px;">📭 No records found.</td></tr>`;
        updateSummary();
        return;
    }
    tbody.innerHTML = filteredData.map(m => {
        const expStr = m.expected_date ? new Date(m.expected_date).toLocaleDateString() : "-";
        const actStr = m.actual_date ? new Date(m.actual_date).toLocaleDateString() : "-";
        const typeLabel = m.movement_type === "IN" ? "📥 IN" : "📤 OUT";
        const typeColor = m.movement_type === "IN" ? "#2e7d32" : "#c62828";
        const typeBg = m.movement_type === "IN" ? "#e8f5e9" : "#ffebee";
        
        return `
            <tr>
                <td>${new Date(m.created_at).toLocaleString()}</td>
                <td><strong>${m.code}</strong></td>
                <td>${m.item_name}</td>
                <td><span style="padding:4px 10px;border-radius:12px;font-size:12px;font-weight:600;color:${typeColor};background:${typeBg};">${typeLabel}</span></td>
                <td>${m.quantity}</td>
                <td>${m.reference || '-'}</td>
                <td>${expStr}</td>
                <td>${actStr}</td>
                <td>${m.recorded_by}</td>
            </tr>
        `;
    }).join("");
    updateSummary();
}

function renderRequestTable() {
    const tbody = document.getElementById("reportsTableBody");
    if (filteredData.length === 0) {
        tbody.innerHTML = `<tr><td colspan="8" style="text-align:center;padding:20px;">📭 No records found.</td></tr>`;
        updateSummary();
        return;
    }
    tbody.innerHTML = filteredData.map(r => {
        const statusColor = r.status === "Pending" ? "#f39c12" : (r.status === "Approved" ? "#3498db" : "#27ae60");
        const statusBg = r.status === "Pending" ? "#fff3e0" : (r.status === "Approved" ? "#e3f2fd" : "#e8f5e9");
        const processedBy = r.released_by || r.approved_by || "-";
        
        return `
            <tr>
                <td>${new Date(r.created_at).toLocaleDateString()}</td>
                <td><strong>${r.code}</strong></td>
                <td>${r.item_name}</td>
                <td>${r.quantity}</td>
                <td>${r.requested_by}</td>
                <td>${r.purpose || '-'} / ${r.project_site || '-'}</td>
                <td><span style="padding:4px 10px;border-radius:12px;font-size:12px;font-weight:600;color:${statusColor};background:${statusBg};">${r.status}</span></td>
                <td>${processedBy}</td>
            </tr>
        `;
    }).join("");
    updateSummary();
}

// ===== UPDATE SUMMARY =====
function updateSummary() {
    const total = filteredData.length;
    document.getElementById("reportSummary").textContent = `Showing ${total} ${currentType} record(s)`;
    window.currentReportData = filteredData;
}

// ===== FILTERS & RESET =====
function applyFilters() {
    const statusFilter = document.getElementById("filterStatus").value;
    const dateFrom = document.getElementById("filterDateFrom").value;
    const dateTo = document.getElementById("filterDateTo").value;

    filteredData = allData.filter(v => {
        if (currentType === "Verification" && statusFilter !== "All" && v.status !== statusFilter) return false;

        const vDate = new Date(v.created_at);
        if (dateFrom) {
            const from = new Date(dateFrom);
            from.setHours(0, 0, 0, 0);
            if (vDate < from) return false;
        }
        if (dateTo) {
            const to = new Date(dateTo);
            to.setHours(23, 59, 59, 999);
            if (vDate > to) return false;
        }
        return true;
    });

    if (currentType === "Verification") renderVerificationTable();
    else if (currentType === "Movement") renderMovementTable();
    else renderRequestTable();
}

function resetFilters() {
    document.getElementById("filterStatus").value = "All";
    document.getElementById("filterDateFrom").value = "";
    document.getElementById("filterDateTo").value = "";
    filteredData = [...allData];
    if (currentType === "Verification") renderVerificationTable();
    else if (currentType === "Movement") renderMovementTable();
    else renderRequestTable();
}

// ===== EXPORT TO CSV =====
function exportToCSV() {
    const data = window.currentReportData || [];
    if (data.length === 0) { alert("⚠️ No data to export."); return; }

    let headers, rows;
    if (currentType === "Verification") {
        headers = ["Date", "Item Code", "Item Name", "Brand", "Location", "Expected", "Actual", "Status", "Verified By"];
        rows = data.map(v => [new Date(v.created_at).toLocaleString(), v.code, v.name, v.brand||"-", v.location||"-", v.expected_qty, v.actual_qty, v.status, v.verified_by]);
    } else if (currentType === "Movement") {
        headers = ["Date Recorded", "Item Code", "Item Name", "Type", "Qty", "Reference", "Expected Date", "Actual Date", "Recorded By"];
        rows = data.map(m => [new Date(m.created_at).toLocaleString(), m.code, m.item_name, m.movement_type, m.quantity, m.reference||"-", m.expected_date||"-", m.actual_date||"-", m.recorded_by]);
    } else {
        headers = ["Date", "Item Code", "Item Name", "Qty", "Requested By", "Purpose", "Site", "Status"];
        rows = data.map(r => [new Date(r.created_at).toLocaleDateString(), r.code, r.item_name, r.quantity, r.requested_by, r.purpose||"-", r.project_site||"-", r.status]);
    }

    const csvContent = [headers, ...rows].map(row => row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    link.setAttribute("download", `${currentType}-Report-${new Date().toISOString().split("T")[0]}.csv`);
    link.style.visibility = "hidden";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
}

// ===== PRINT REPORT =====
function printReport() {
    const data = window.currentReportData || [];
    if (data.length === 0) { alert("⚠️ No data to print."); return; }

    const currentUser = getCurrentUser();
    const printedBy = currentUser && currentUser.full_name ? currentUser.full_name : "Authorized Personnel";
    const printWindow = window.open('', '_blank');
    
    // Ito yung header na laging nasa print
    let printContent = `
        <html>
        <head>
            <title>${currentType} Report</title>
            <style>
                body { font-family: 'Segoe UI', Arial, sans-serif; padding: 40px; }
                .header-container { display: flex; align-items: center; border-bottom: 3px double #1e3a5f; padding-bottom: 15px; margin-bottom: 25px; }
                .logo { width: 80px; height: 80px; margin-right: 20px; }
                .company-info h1 { margin: 0; font-size: 24px; color: #1e3a5f; }
                .company-info p { margin: 3px 0; font-size: 13px; }
                .report-title { text-align: center; font-size: 20px; font-weight: bold; margin-bottom: 25px; text-transform: uppercase; }
                table { width: 100%; border-collapse: collapse; font-size: 12px; }
                th { background-color: #1e3a5f; color: white; padding: 10px; text-align: left; }
                td { padding: 8px 10px; border-bottom: 1px solid #ddd; }
                .signatures { display: flex; justify-content: space-between; margin-top: 60px; }
                .signature-box { text-align: center; width: 220px; }
                .signature-line { border-bottom: 1px solid #333; margin-bottom: 5px; height: 30px; }
                .signature-name { font-weight: bold; font-size: 14px; margin: 0; }
                .signature-title { font-size: 12px; margin: 0; }
            </style>
        </head>
        <body>
            <div class="header-container">
                <img src="logo.png" class="logo" onerror="this.style.display='none'">
                <div class="company-info">
                    <h1>COMPACT II GENCON INC.</h1>
                    <p>1st Street, Don E. Sero, Rosary Heights 5, Cotabato City</p>
                </div>
            </div>
            <div class="report-title">${currentType} Report</div>
    `;

    // Dynamic table content
    if (currentType === "Verification") {
        printContent += `
            <table>
                <thead><tr><th>Date</th><th>Item Code</th><th>Name</th><th>Brand</th><th>Location</th><th>Expected</th><th>Actual</th><th>Status</th></tr></thead>
                <tbody>${data.map(v => `<tr><td>${new Date(v.created_at).toLocaleDateString()}</td><td>${v.code}</td><td>${v.name}</td><td>${v.brand||'-'}</td><td>${v.location||'-'}</td><td>${v.expected_qty}</td><td>${v.actual_qty}</td><td>${v.status}</td></tr>`).join("")}</tbody>
            </table>
        `;
    } else if (currentType === "Movement") {
        printContent += `
            <table>
                <thead><tr><th>Date</th><th>Item Code</th><th>Name</th><th>Type</th><th>Qty</th><th>Ref</th><th>Expected</th><th>Actual</th></tr></thead>
                <tbody>${data.map(m => `<tr><td>${new Date(m.created_at).toLocaleDateString()}</td><td>${m.code}</td><td>${m.item_name}</td><td>${m.movement_type}</td><td>${m.quantity}</td><td>${m.reference||'-'}</td><td>${m.expected_date||'-'}</td><td>${m.actual_date||'-'}</td></tr>`).join("")}</tbody>
            </table>
        `;
    } else {
        printContent += `
            <table>
                <thead><tr><th>Date</th><th>Item Code</th><th>Name</th><th>Qty</th><th>Requested By</th><th>Status</th></tr></thead>
                <tbody>${data.map(r => `<tr><td>${new Date(r.created_at).toLocaleDateString()}</td><td>${r.code}</td><td>${r.item_name}</td><td>${r.quantity}</td><td>${r.requested_by}</td><td>${r.status}</td></tr>`).join("")}</tbody>
            </table>
        `;
    }

    printContent += `
            <div class="signatures">
                <div class="signature-box">
                    <div class="signature-line"></div>
                    <p class="signature-name">${printedBy}</p>
                    <p class="signature-title">Prepared By</p>
                </div>
                <div class="signature-box">
                    <div class="signature-line"></div>
                    <p class="signature-name">RAUL S. LLANO</p>
                    <p class="signature-title">Noted By</p>
                </div>
            </div>
        </body>
        </html>
    `;
    
    printWindow.document.write(printContent);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => { printWindow.print(); printWindow.close(); }, 500);
}

function viewPhoto(base64String) {
    const modal = document.getElementById("photoModal");
    const img = document.getElementById("modalImage");
    img.src = base64String;
    modal.style.display = "flex";
}
function closePhoto() { document.getElementById("photoModal").style.display = "none"; }

// ===== INITIALIZE =====
document.addEventListener("DOMContentLoaded", () => {
    if (!isLoggedIn()) {
        window.location.href = "login.html";
        return;
    }
    changeReportType(); // Default load Verification
});