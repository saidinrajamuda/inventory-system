// ===== USER MANAGEMENT - PROFESSIONAL VERSION =====
const API_USERS = `${window.API_BASE_URL}/api/users`;
const API_REGISTER = `${window.API_BASE_URL}/api/auth/register`;

// ===== LOAD USERS =====
async function loadUsers() {
    const tbody = document.getElementById("usersTableBody");

    try {
        const response = await fetch(API_USERS, {
            headers: authHeaders()
        });
        const result = await response.json();

        if (!result.success) {
            tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;padding:20px;color:#c62828;">⚠️ ${result.message}</td></tr>`;
            return;
        }

        if (result.data.length === 0) {
            tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;padding:20px;color:#666;">📭 No users found.</td></tr>`;
            return;
        }

        tbody.innerHTML = result.data.map(u => {
            // Colors per role
            let badgeColor = "#1976d2"; // Default Personnel (Blue)
            if (u.role === "Admin") badgeColor = "#e74c3c"; // Red
            if (u.role === "Management") badgeColor = "#8e44ad"; // Purple

            const currentUser = getCurrentUser();
            const isSelf = currentUser && currentUser.id === u.id;

            return `
                <tr>
                    <td>${u.id}</td>
                    <td><strong>${u.username}</strong></td>
                    <td>${u.full_name || "-"}</td>
                    <td>${u.email || "-"}</td>
                    <td>
                        <span class="role-badge" style="color:${badgeColor}; background:${badgeColor}15; border: 1px solid ${badgeColor}40;">
                            ${u.role}
                        </span>
                    </td>
                    <td style="text-align: right;">
                        <button onclick="openEditRoleModal(${u.id}, '${u.username}', '${u.role}')" 
                            style="background-color:#f39c12; display:${isSelf ? 'none' : 'inline-block'}; padding: 6px 12px; font-size: 12px; margin-right: 5px;">
                            Edit Role
                        </button>
                        <button onclick="deleteUser(${u.id})" 
                            style="background-color:#e74c3c; display:${isSelf ? 'none' : 'inline-block'}; padding: 6px 12px; font-size: 12px;">
                            Delete
                        </button>
                        ${isSelf ? '<span style="color:#999;font-size:12px;font-style:italic;">(You)</span>' : ''}
                    </td>
                </tr>
            `;
        }).join("");

    } catch (error) {
        console.error("Error loading users:", error);
        tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;padding:20px;color:#c62828;">⚠️ Cannot connect to server</td></tr>`;
    }
}

// ===== DELETE USER =====
async function deleteUser(id) {
    if (!confirm("Are you sure you want to delete this user? This action cannot be undone.")) return;

    try {
        const response = await fetch(`${API_USERS}/${id}`, {
            method: "DELETE",
            headers: authHeaders()
        });
        const result = await response.json();

        if (result.success) {
            // Optional: Gumamit ng custom toast notification imbes na alert
            alert("✅ " + result.message);
            loadUsers();
        } else {
            alert("❌ " + result.message);
        }
    } catch (error) {
        console.error("Delete error:", error);
        alert("⚠️ Cannot delete user. Server error.");
    }
}

// ===== MODAL LOGIC =====
function openAddUserModal() {
    document.getElementById("addUserForm").reset();
    document.getElementById("modalError").style.display = "none";
    document.getElementById("addUserModal").style.display = "flex";
}

function closeAddUserModal() {
    document.getElementById("addUserModal").style.display = "none";
}

function openEditRoleModal(id, username, currentRole) {
    document.getElementById("editUserId").value = id;
    document.getElementById("editUsername").value = username;
    document.getElementById("editRole").value = currentRole;
    document.getElementById("roleError").style.display = "none";
    document.getElementById("editRoleModal").style.display = "flex";
}

function closeEditRoleModal() {
    document.getElementById("editRoleModal").style.display = "none";
}

// ===== INITIALIZATION & FORM SUBMISSIONS =====
document.addEventListener("DOMContentLoaded", () => {
    // 1. Security Check
    if (!isLoggedIn() || !isAdmin()) {
        alert("❌ Access Denied. Admins only.");
        window.location.href = "dashboard.html";
        return;
    }

    // 2. Role-Based UI Fix (Para lumabas ang My Profile at iba pang menus)
    if (typeof updateUserInfo === "function") updateUserInfo();
    if (typeof applyRoleBasedUI === "function") applyRoleBasedUI();

    // 3. Load Data
    loadUsers();
    console.log("✅ Users page loaded!");

    // 4. Handle Add User Form
    const addUserForm = document.getElementById("addUserForm");
    if (addUserForm) {
        addUserForm.addEventListener("submit", async (e) => {
            e.preventDefault();
            const btn = document.getElementById("saveUserBtn");
            const errorEl = document.getElementById("modalError");
            
            errorEl.style.display = "none";
            btn.textContent = "Creating...";
            btn.disabled = true;

            const payload = {
                full_name: document.getElementById("newFullName").value.trim(),
                email: document.getElementById("newEmail").value.trim(),
                username: document.getElementById("newUsername").value.trim(),
                password: document.getElementById("newPassword").value,
                role: document.getElementById("newRole").value
            };

            try {
                const response = await fetch(API_REGISTER, {
                    method: "POST",
                    headers: authHeaders(),
                    body: JSON.stringify(payload)
                });
                const result = await response.json();

                if (result.success) {
                    alert("✅ User created successfully!");
                    closeAddUserModal();
                    loadUsers();
                } else {
                    errorEl.textContent = result.message;
                    errorEl.style.display = "block";
                }
            } catch (error) {
                errorEl.textContent = "⚠️ Cannot connect to server.";
                errorEl.style.display = "block";
            } finally {
                btn.textContent = "Create User";
                btn.disabled = false;
            }
        });
    }

    // 5. Handle Edit Role Form
    const editRoleForm = document.getElementById("editRoleForm");
    if (editRoleForm) {
        editRoleForm.addEventListener("submit", async (e) => {
            e.preventDefault();
            const btn = document.getElementById("saveRoleBtn");
            const errorEl = document.getElementById("roleError");
            
            errorEl.style.display = "none";
            btn.textContent = "Updating...";
            btn.disabled = true;

            const id = document.getElementById("editUserId").value;
            const newRole = document.getElementById("editRole").value;

            try {
                const response = await fetch(`${API_USERS}/${id}`, {
                    method: "PUT",
                    headers: authHeaders(),
                    body: JSON.stringify({ role: newRole })
                });
                const result = await response.json();

                if (result.success) {
                    alert("✅ " + result.message);
                    closeEditRoleModal();
                    loadUsers();
                } else {
                    errorEl.textContent = result.message;
                    errorEl.style.display = "block";
                }
            } catch (error) {
                errorEl.textContent = "⚠️ Cannot connect to server.";
                errorEl.style.display = "block";
            } finally {
                btn.textContent = "Update Role";
                btn.disabled = false;
            }
        });
    }
});