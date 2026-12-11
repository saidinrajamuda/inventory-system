// ===== SCAN QR CODE - MULTI-PHOTO VERSION WITH MANUAL ENTRY =====

const API_URL = `${window.API_BASE_URL}/api/items`;
let html5QrCode = null;
let isScanning = false;
let currentItem = null;

// ===== UPDATE STATUS MESSAGE =====
function updateStatus(message, type = "info") {
    const statusEl = document.getElementById("statusMsg");
    statusEl.textContent = message;
    statusEl.className = "status-msg status-" + type;
}

// ===== LOAD ITEMS SA DATALIST PARA SA MANUAL SEARCH =====
async function loadScanItemsDropdown() {
    try {
        const res = await fetch(API_URL, { headers: authHeaders() });
        const result = await res.json();
        if (!result.success) return;

        const datalist = document.getElementById("scanItemsList");
        datalist.innerHTML = "";

        // I-sort base sa code
        const sortedItems = result.data.sort((a, b) => a.code.localeCompare(b.code));

        sortedItems.forEach(item => {
            const opt = document.createElement("option");
            opt.value = item.code; 
            opt.label = `${item.code} — ${item.name}`;
            datalist.appendChild(opt);
        });
    } catch (error) {
        console.error("Error loading items for dropdown:", error);
    }
}

// ===== START SCANNING =====
async function startScanning() {
    if (isScanning) return;

    try {
        html5QrCode = new Html5Qrcode("reader");
        const config = { fps: 10, qrbox: { width: 250, height: 250 }, aspectRatio: 1.0 };

        updateStatus("📷 Starting camera...", "info");
        await html5QrCode.start({ facingMode: "environment" }, config, onScanSuccess, onScanError);

        isScanning = true;
        document.getElementById("startBtn").style.display = "none";
        document.getElementById("stopBtn").style.display = "block";
        updateStatus("🔍 Scanning... Point your camera at a QR code", "success");
    } catch (error) {
        console.error("Camera error:", error);
        updateStatus("❌ Cannot access camera.", "error");
    }
}

// ===== STOP SCANNING =====
async function stopScanning() {
    if (!isScanning) return;
    try {
        await html5QrCode.stop();
        html5QrCode.clear();
        isScanning = false;
        document.getElementById("startBtn").style.display = "block";
        document.getElementById("stopBtn").style.display = "none";
        updateStatus("⏹️ Scanning stopped", "info");
    } catch (error) { console.error("Stop error:", error); }
}

// ===== ON SCAN SUCCESS =====
async function onScanSuccess(decodedText) {
    await stopScanning();
    updateStatus("✅ QR code detected! Loading item...", "success");

    try {
        let scannedData;
        try { scannedData = JSON.parse(decodedText); } catch (e) { scannedData = { code: decodedText }; }

        const response = await fetch(API_URL, { headers: authHeaders() });
        const result = await response.json();

        if (!result.success) { updateStatus("❌ Cannot load items", "error"); return; }

        const item = result.data.find(i => i.code.toLowerCase() === scannedData.code?.toLowerCase());
        if (item) { displayItem(item); } 
        else {
            updateStatus(`❌ Item "${scannedData.code}" not found`, "error");
            setTimeout(() => { document.getElementById("startBtn").style.display = "block"; }, 2000);
        }
    } catch (error) { console.error("Error:", error); }
}

function onScanError(errorMessage) { /* ignore */ }

// ===== MANUAL SEARCH (Updated) =====
async function manualSearch() {
    const inputVal = document.getElementById("manualCodeInput").value.trim();
    if (!inputVal) {
        alert("⚠️ Please enter an Item Code.");
        return;
    }

    // Kunin lang yung code part (kung sakaling "CODE — Name" ang nai-type)
    const code = inputVal.split(" — ")[0].trim();

    updateStatus("🔍 Searching for item...", "info");

    try {
        const response = await fetch(API_URL, { headers: authHeaders() });
        const result = await response.json();

        if (!result.success) {
            updateStatus("❌ Cannot load items from server", "error");
            return;
        }

        const item = result.data.find(i => i.code.toLowerCase() === code.toLowerCase());

        if (item) {
            displayItem(item);
            document.getElementById("manualCodeInput").value = "";
        } else {
            updateStatus(`❌ Item Code "${code}" not found`, "error");
        }
    } catch (error) {
        console.error("Search error:", error);
        updateStatus("❌ Error searching for item", "error");
    }
}

// ===== DISPLAY ITEM DETAILS =====
function displayItem(item) {
    const resultEl = document.getElementById("scanResult");
    const detailsEl = document.getElementById("itemDetails");
    currentItem = item;
    detailsEl.innerHTML = `
        <div class="item-detail"><span class="item-label">Unique Code:</span><span class="item-value">${item.code}</span></div>
        <div class="item-detail"><span class="item-label">Item Name:</span><span class="item-value">${item.name}</span></div>
        <div class="item-detail"><span class="item-label">Category:</span><span class="item-value">${item.category}</span></div>
        <div class="item-detail"><span class="item-label">Quantity:</span><span class="item-value">${item.quantity}</span></div>
        <div class="item-detail"><span class="item-label">Location:</span><span class="item-value">${item.location || "N/A"}</span></div>
        <div class="item-detail"><span class="item-label">Condition:</span><span class="item-value">${item.condition}</span></div>
    `;
    resultEl.classList.add("active");
    updateStatus("✅ Item found!", "success");
    resultEl.scrollIntoView({ behavior: "smooth" });
    const expectedInput = document.getElementById("expectedQty");
    if (expectedInput) expectedInput.value = item.quantity;
}

// ===== SCAN ANOTHER =====
function scanAnother() {
    document.getElementById("scanResult").classList.remove("active");
    document.getElementById("startBtn").style.display = "block";
    updateStatus("Click 'Start Scanning' to begin", "info");
}

window.addEventListener("beforeunload", () => { if (isScanning) html5QrCode.stop().catch(() => {}); });

// ===== SUBMIT VERIFICATION (MULTI-PHOTO) =====
async function submitVerification() {
    if (!currentItem) { alert("⚠️ No item selected."); return; }

    const actualQtyInput = document.getElementById("actualQty");
    const actualQty = actualQtyInput.value.trim();
    const remarks = document.getElementById("remarks").value.trim();

    if (actualQty === "" || isNaN(parseInt(actualQty))) { alert("⚠️ Enter actual count."); return; }
    if (parseInt(actualQty) < 0) { alert("⚠️ Quantity cannot be negative."); return; }

    const expectedQty = currentItem.quantity;
    const statusEl = document.getElementById("verificationStatus");
    const isMatched = parseInt(actualQty) === parseInt(expectedQty);

    try {
        const photos = [];
        for (let i = 1; i <= 5; i++) {
            const photoInput = document.getElementById(`photoInput${i}`);
            if (photoInput && photoInput.files.length > 0) {
                statusEl.style.display = "block";
                statusEl.style.background = "#e3f2fd";
                statusEl.style.color = "#1976d2";
                statusEl.textContent = `⏳ Compressing photo ${i}...`;

                const file = photoInput.files[0];
                const photoData = await new Promise((resolve) => {
                    const reader = new FileReader();
                    reader.onload = function(e) {
                        const img = new Image();
                        img.onload = function() {
                            const canvas = document.createElement("canvas");
                            const MAX_WIDTH = 800;
                            const scaleSize = MAX_WIDTH / img.width;
                            canvas.width = MAX_WIDTH;
                            canvas.height = img.height * scaleSize;
                            const ctx = canvas.getContext("2d");
                            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                            resolve(canvas.toDataURL("image/jpeg", 0.7)); 
                        };
                        img.src = e.target.result;
                    };
                    reader.readAsDataURL(file);
                });
                photos.push(photoData);
            } else { photos.push(null); }
        }

        statusEl.style.display = "block";
        statusEl.style.background = "#e3f2fd";
        statusEl.style.color = "#1976d2";
        statusEl.textContent = "⏳ Saving to database...";

        const response = await fetch(`${API_URL.replace("/items", "/verifications")}`, {
            method: "POST",
            headers: authHeaders(),
            body: JSON.stringify({
                item_id: currentItem.id,
                expected_qty: parseInt(expectedQty),
                actual_qty: parseInt(actualQty),
                remarks: remarks,
                verified_by: "Warehouse Personnel",
                photo_data: photos[0] || null,
                photo_data_2: photos[1] || null,
                photo_data_3: photos[2] || null,
                photo_data_4: photos[3] || null,
                photo_data_5: photos[4] || null
            })
        });

        const result = await response.json();
        if (result.success) {
            statusEl.style.display = "block";
            if (isMatched) {
                statusEl.style.background = "#e8f5e9"; statusEl.style.color = "#2e7d32";
                statusEl.textContent = "✅ MATCHED — Record saved.";
            } else {
                statusEl.style.background = "#ffebee"; statusEl.style.color = "#c62828";
                statusEl.textContent = `⚠️ DISCREPANCY — Expected: ${expectedQty}, Actual: ${actualQty}.`;
            }
            document.getElementById("actualQty").value = "";
            document.getElementById("remarks").value = "";
            for (let i = 1; i <= 5; i++) {
                const el = document.getElementById(`photoInput${i}`);
                if (el) el.value = "";
            }
            setTimeout(() => { statusEl.style.display = "none"; }, 5000);
        } else {
            alert("❌ " + result.message); statusEl.style.display = "none";
        }
    } catch (error) {
        console.error("Verification error:", error);
        alert("⚠️ Cannot save verification."); statusEl.style.display = "none";
    }
}

// ===== INITIALIZE =====
document.addEventListener("DOMContentLoaded", () => {
    // Load items sa datalist
    loadScanItemsDropdown();

    // Enter key support
    const input = document.getElementById("manualCodeInput");
    if (input) {
        input.addEventListener("keypress", function(e) {
            if (e.key === "Enter") {
                e.preventDefault();
                manualSearch();
            }
        });
    }
});