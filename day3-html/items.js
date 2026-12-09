// ===== ITEM LIST - FIXED VERSION (With Pagination) =====
const API_URL = `${window.API_BASE_URL}/api/items`;
const API_WAREHOUSES = `${window.API_BASE_URL}/api/warehouses`;

let allItems = []; 
let filteredItemsGlobal = []; 
let currentPage = 1;
const itemsPerPage = 10;

// ===== LOAD ITEMS =====
async function loadItems() {
    const tbody = document.getElementById("itemsTableBody");
    
    if (!getToken()) {
        window.location.href = "login.html";
        return;
    }

    try {
        const response = await fetch(API_URL, { headers: authHeaders() });
        const result = await response.json();

        if (result.success) {
            allItems = result.data;
            filteredItemsGlobal = allItems; 
            renderTable(); 
        } else {
            tbody.innerHTML = `<tr><td colspan="12" style="text-align:center;padding:20px;color:red;">⚠️ ${result.message}</td></tr>`;
        }
    } catch (error) {
        console.error("Error:", error);
        tbody.innerHTML = `<tr><td colspan="12" style="text-align:center;padding:20px;color:red;">⚠️ Cannot connect to server</td></tr>`;
    }
}

// ===== LOAD WAREHOUSES =====
async function loadWarehousesForFilter() {
    try {
        const response = await fetch(API_WAREHOUSES, { headers: authHeaders() });
        const result = await response.json();

        if (result.success) {
            const select = document.getElementById("filterSite");
            select.innerHTML = '<option value="All">🌐 All Sites</option>';
            
            result.data.forEach(w => {
                const opt = document.createElement("option");
                opt.value = w.id; 
                opt.textContent = w.name; 
                select.appendChild(opt);
            });
        }
    } catch (error) {
        console.error("Error loading warehouses:", error);
    }
}

// ===== RENDER TABLE =====
function renderTable() {
    const tbody = document.getElementById("itemsTableBody");
    const items = filteredItemsGlobal;

    if (!items || items.length === 0) {
        tbody.innerHTML = `<tr><td colspan="12" style="text-align:center; padding:20px;">📭 No items found.</td></tr>`;
        document.getElementById("paginationInfo").textContent = "Showing 0 of 0 items";
        document.getElementById("prevBtn").disabled = true;
        document.getElementById("nextBtn").disabled = true;
        document.getElementById("grandTotalValue").textContent = "₱0.00";
        return;
    }

    const totalItems = items.length;
    const totalPages = Math.ceil(totalItems / itemsPerPage);
    
    if (currentPage > totalPages) currentPage = totalPages;
    if (currentPage < 1) currentPage = 1;

    const startIndex = (currentPage - 1) * itemsPerPage;
    const endIndex = Math.min(startIndex + itemsPerPage, totalItems);
    const paginatedItems = items.slice(startIndex, endIndex);

    tbody.innerHTML = paginatedItems.map(item => {
        let qtyColor = "#333";
        let qtyBg = "transparent";
        let statusLabel = "";

        if (item.quantity === 0) {
            qtyColor = "#c62828";
            qtyBg = "#ffebee";
            statusLabel = " (Out)";
        } else if (item.quantity <= item.reorder_level) {
            qtyColor = "#d35400";
            qtyBg = "#fff3e0";
            statusLabel = " (Low)";
        }

        const brandDisplay = item.brand || "-";
        const typeDisplay = item.item_type || "-";
        const deptDisplay = item.department || "-";
        
        // COMPUTE PRICE & TOTAL VALUE
        const price = parseFloat(item.unit_price) || 0;
        const priceDisplay = price > 0 ? `₱${price.toLocaleString('en-US', {minimumFractionDigits: 2})}` : "-";
        const totalValue = (item.quantity * price).toLocaleString('en-US', {minimumFractionDigits: 2});

        return `
        <tr>
            <td data-label="ID">${item.id}</td>
            <td data-label="Code">${item.code}</td>
            <td data-label="Name">${item.name}</td>
            <td data-label="Category">${item.category}</td>
            <td data-label="Brand">${brandDisplay}</td>
            <td data-label="Type">${typeDisplay}</td>
            <td data-label="Dept">${deptDisplay}</td>
            <td data-label="Price">${priceDisplay}</td>
            <td data-label="Total Value" style="font-weight: bold; color: #2e7d32;">₱${totalValue}</td>
            <td data-label="Qty" style="color: ${qtyColor}; font-weight: bold; background: ${qtyBg};">
                ${item.quantity} ${item.unit || ''} ${statusLabel}
            </td>
            <td data-label="Condition">${item.condition}</td>
            <td data-label="Actions">
                <button onclick="showQRCode('${item.id}')" style="background-color: #27ae60; color: white; padding: 5px 10px; border: none; border-radius: 4px; cursor: pointer; margin-right: 2px;">QR</button>
                <button onclick="showBarcode('${item.id}')" style="background-color: #8e44ad; color: white; padding: 5px 10px; border: none; border-radius: 4px; cursor: pointer;">Barcode</button>
            </td>
        </tr>
        `;
    }).join(""); 

    // COMPUTE GRAND TOTAL
    const grandTotal = items.reduce((sum, item) => {
        const qty = parseFloat(item.quantity) || 0;
        const prc = parseFloat(item.unit_price) || 0;
        return sum + (qty * prc);
    }, 0);
    
    const grandTotalElement = document.getElementById("grandTotalValue");
    if (grandTotalElement) {
        grandTotalElement.textContent = `₱${grandTotal.toLocaleString('en-US', {minimumFractionDigits: 2})}`;
    }

    document.getElementById("paginationInfo").textContent = `Showing ${startIndex + 1} to ${endIndex} of ${totalItems} items`;
    document.getElementById("prevBtn").disabled = (currentPage === 1);
    document.getElementById("nextBtn").disabled = (currentPage === totalPages);
}

function changePage(direction) {
    currentPage += direction;
    renderTable();
}

// ===== FILTER =====
function filterItems() {
    currentPage = 1; 
    
    const searchQuery = document.getElementById("searchItem").value.toLowerCase();
    const selectedSiteId = document.getElementById("filterSite").value;
    const selectedCategory = document.getElementById("filterCategory").value;
    const selectedType = document.getElementById("filterType").value;
    const selectedDept = document.getElementById("filterDept").value;
    
    filteredItemsGlobal = allItems;

    if (selectedSiteId !== "All") {
        filteredItemsGlobal = filteredItemsGlobal.filter(item => item.warehouse_id == selectedSiteId);
    }

    if (selectedCategory !== "All") {
        filteredItemsGlobal = filteredItemsGlobal.filter(item => item.category === selectedCategory);
    }

    if (selectedType !== "All") {
        filteredItemsGlobal = filteredItemsGlobal.filter(item => item.item_type === selectedType);
    }

    if (selectedDept !== "All") {
        filteredItemsGlobal = filteredItemsGlobal.filter(item => item.department === selectedDept);
    }

    if (searchQuery.trim() !== "") {
        filteredItemsGlobal = filteredItemsGlobal.filter(item => 
            item.name.toLowerCase().includes(searchQuery) || 
            item.code.toLowerCase().includes(searchQuery)
        );
    }

    renderTable(); 
}

// ===== SHOW QR =====
async function showQRCode(id) {
    try {
        const response = await fetch(`${API_URL}/${id}/qrcode`, { headers: authHeaders() });
        const result = await response.json();
        if (result.success) {
            const { item, qrCode } = result.data;
            let modal = document.createElement("div");
            modal.style.cssText = `position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0,0,0,0.7); display: flex; align-items: center; justify-content: center; z-index: 9999;`;
            modal.innerHTML = `<div style="background: white; padding: 30px; border-radius: 12px; text-align: center; max-width: 400px;"><h2>${item.name}</h2><img src="${qrCode}" style="width: 300px; height: 300px;" /><br><button onclick="this.closest('div[style*=fixed]').remove()" style="margin-top: 20px; padding: 10px 30px; background: #1e3a5f; color: white; border: none; border-radius: 6px; cursor: pointer;">Close</button></div>`;
            document.body.appendChild(modal);
        }
    } catch (error) {
        console.error("QR error:", error);
    }
}

// ===== SHOW BARCODE =====
async function showBarcode(id) {
    try {
        const response = await fetch(`${API_URL}/${id}/barcode`, { headers: authHeaders() });
        const result = await response.json();
        if (result.success) {
            const { item, barcode } = result.data;
            let modal = document.createElement("div");
            modal.style.cssText = `position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0,0,0,0.7); display: flex; align-items: center; justify-content: center; z-index: 9999;`;
            modal.innerHTML = `<div style="background: white; padding: 30px; border-radius: 12px; text-align: center; max-width: 500px;"><h2>${item.name}</h2><img src="${barcode}" style="max-width: 100%; height: auto;" /><br><button onclick="this.closest('div[style*=fixed]').remove()" style="margin-top: 20px; padding: 10px 30px; background: #8e44ad; color: white; border: none; border-radius: 6px; cursor: pointer;">Close</button></div>`;
            document.body.appendChild(modal);
        }
    } catch (error) {
        console.error("Barcode error:", error);
    }
}

// ===== PRINT (BAGONG AYOS) =====
function printItemList() {
    const itemsToPrint = filteredItemsGlobal;
    if (itemsToPrint.length === 0) {
        alert("⚠️ No data to print.");
        return;
    }

    const currentUser = getCurrentUser();
    const preparedBy = currentUser && currentUser.full_name ? currentUser.full_name : "Authorized Personnel";

    const printWindow = window.open('', '_blank');
    let tableHTML = "";
    
    itemsToPrint.forEach((item, index) => {
        const price = parseFloat(item.unit_price) || 0;
        const totalValue = (item.quantity * price).toFixed(2);
        
        tableHTML += `
            <tr>
                <td style="text-align: center;">${index + 1}</td>
                <td>${item.code}</td>
                <td>${item.name}</td>
                <td>${item.category}</td>
                <td>${item.quantity} ${item.unit || ''}</td>
                <td>₱${price.toFixed(2)}</td>
                <td>₱${totalValue}</td>
            </tr>
        `;
    });

    printWindow.document.write(`
        <html>
        <head>
            <title>Inventory Master List - Compact II</title>
            <style>
                body { font-family: Arial, sans-serif; padding: 20px; color: #333; font-size: 12px; }
                .header-image-container { text-align: center; margin-bottom: 20px; }
                .letterhead { width: 100%; max-width: 400px; height: auto; }
                .report-title { text-align: center; font-size: 18px; font-weight: bold; margin-top: 10px; margin-bottom: 5px; text-transform: uppercase; }
                .report-date { text-align: center; font-size: 12px; margin-bottom: 20px; color: #555; }
                table { width: 100%; border-collapse: collapse; margin-bottom: 30px; font-size: 12px; }
                th { background-color: #1e3a5f; color: white; padding: 8px; border: 1px solid #000; text-align: left; }
                td { padding: 6px 8px; border: 1px solid #000; }
                .signatures { display: flex; justify-content: space-between; margin-top: 40px; page-break-inside: avoid; }
                .signature-box { text-align: center; width: 250px; }
                .signature-title { font-size: 11px; margin-bottom: 30px; }
                .signature-line { border-bottom: 1px solid #000; margin-bottom: 5px; height: 20px; }
                .signature-name { font-weight: bold; font-size: 12px; margin: 0; text-transform: uppercase; }
                .signature-role { font-size: 11px; margin: 0; }
                @media print { body { padding: 0; } .header-image-container { margin-bottom: 10px; } @page { margin: 15mm; } }
            </style>
        </head>
        <body>
            <div class="header-image-container">
                <img src="sidebar-logo.png" class="letterhead" onerror="this.style.display='none'">
            </div>
            
            <div class="report-title">INVENTORY MASTER LIST</div>
            <div class="report-date">AS OF ${new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}</div>
            
            <table>
                <thead>
                    <tr>
                        <th style="width: 5%; text-align: center;">NO.</th>
                        <th style="width: 15%;">PRODUCT CODE</th>
                        <th style="width: 25%;">NAME / DESCRIPTION</th>
                        <th style="width: 15%;">CLASSIFICATION</th>
                        <th style="width: 10%;">QTY</th>
                        <th style="width: 15%;">UNIT PRICE</th>
                        <th style="width: 15%;">TOTAL VALUE</th>
                    </tr>
                </thead>
                <tbody>${tableHTML}</tbody>
            </table>
            
            <div class="signatures">
                <div class="signature-box">
                    <p class="signature-title">Prepared by:</p>
                    <div class="signature-line"></div>
                    <p class="signature-name">${preparedBy}</p>
                    <p class="signature-role">Inventory Staff</p>
                </div>
                <div class="signature-box">
                    <p class="signature-title">Noted by:</p>
                    <div class="signature-line"></div>
                    <p class="signature-name">RAUL S. LLANO</p>
                    <p class="signature-role">VP for Operations</p>
                </div>
            </div>

            <div class="signatures" style="margin-top: 30px;">
                <div class="signature-box">
                    <p class="signature-title">Checked by:</p>
                    <div class="signature-line"></div>
                    <p class="signature-name">JAIME O. BUENBRAZO</p>
                    <p class="signature-role">President</p>
                </div>
                <div class="signature-box">
                    <p class="signature-title">Noted by:</p>
                    <div class="signature-line"></div>
                    <p class="signature-name">JEFFREY O. NACIONAL</p>
                    <p class="signature-role">Treasurer</p>
                </div>
            </div>
        </body>
        </html>
    `);
    
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => { printWindow.print(); printWindow.close(); }, 500);
}

// ===== INITIALIZE =====
document.addEventListener("DOMContentLoaded", () => {
    if (!isLoggedIn()) {
        window.location.href = "login.html";
        return;
    }
    loadItems();
    loadWarehousesForFilter();
});