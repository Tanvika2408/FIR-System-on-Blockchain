//Imports
import { auth, db } from "./firebase.js";
import { requireAuth } from "./guard.js";
import {
  collection, query, where, getDocs, doc, updateDoc, getDoc,
  serverTimestamp, orderBy, limit
} from "firebase/firestore";
import {
  signOut, EmailAuthProvider, linkWithCredential, fetchSignInMethodsForEmail
} from "firebase/auth";
import { sha256, stableStringify } from "./immut.js";


// ==========================
// Officer-only access
// ==========================
requireAuth(async (authUser) => {
  const userDoc = await getDoc(doc(db, "User", authUser.uid));

  if (!userDoc.exists()) {
    alert("User record not found");
    window.location.href = "index1.html";
    return;
  }

  const userData = userDoc.data();

  if (userData.role !== "officer") {
    alert("Unauthorized access");
    window.location.href = "index1.html";
    return;
  }

  loadOfficerInfo(userData);
  loadAssignedFIRs(authUser.uid);
});


// ==========================
// LOAD OFFICER INFO
// ==========================
async function loadOfficerInfo(userData) {
  document.getElementById("officerName").textContent = userData.name;
  document.getElementById("officerEmail").textContent = userData.email;
}


// ==========================
// LOAD ASSIGNED FIRs
// ==========================
async function loadAssignedFIRs(officerUid) {
  const firList = document.getElementById("firList");
  firList.innerHTML = "";

  const firQuery = query(
    collection(db, "FIRs"),
    where("assignedOfficerId", "==", officerUid)
  );

  const firSnapshot = await getDocs(firQuery);

  if (firSnapshot.empty) {
    firList.innerHTML = "<p>No FIRs assigned.</p>";
    return;
  }

  for (const firDoc of firSnapshot.docs) {
    const fir = firDoc.data();
    const firId = firDoc.id;

    const div = document.createElement("div");
    div.className = "fir-card";

    div.innerHTML = `
      <h4>FIR ID: ${firId}</h4>

      <p><strong>Date:</strong>
        ${fir.createdAt?.toDate ? fir.createdAt.toDate().toLocaleString() : "N/A"}
      </p>

      <hr>

      <p><strong>Complainant Name:</strong> ${fir.complainant?.name || "N/A"}</p>
      <p><strong>Phone:</strong> ${fir.complainant?.phone || "N/A"}</p>
      <p><strong>Email:</strong> ${fir.complainant?.email || "N/A"}</p>

      <hr>

      <p><strong>Crime Type:</strong> ${fir.incident?.crimeType || "N/A"}</p>
      <p><strong>Location:</strong> ${fir.incident?.place || "N/A"}</p>

      <p><strong>Description:</strong></p>
      <p style="background:#f9fafb;padding:10px;border-radius:6px;">
        ${fir.incident?.description || "No description provided"}
      </p>

      <hr>

      <label><strong>Status</strong></label>
      <select class="status-select">
        <option value="Filed">Filed</option>
        <option value="Under Investigation">Under Investigation</option>
        <option value="Closed">Closed</option>
      </select>

      <label><strong>Officer Remarks</strong></label>
      <textarea class="remark-box"
        placeholder="Enter investigation remarks...">${fir.officerRemarks || ""}</textarea>

      <hr>

      <button class="update-btn">Update Status / Remarks</button>
      <button class="verify-btn">🔍 Verify Integrity</button>
      <button class="edit-btn">✏️ Edit FIR</button>
      <p class="verify-result"></p>
    `;

    // ==========================
    // EDIT FIR
    // ==========================
    div.querySelector(".edit-btn").addEventListener("click", () => {
      window.location.href = `/dist/edit_fir.html?firId=${firId}`;
    });

    // ==========================
    // UPDATE STATUS (mutable)
    // ==========================
    const statusSelect = div.querySelector(".status-select");
    statusSelect.value = fir.status || "Filed";

    const remarksBox = div.querySelector(".remark-box");
    const updateBtn = div.querySelector(".update-btn");

    updateBtn.addEventListener("click", async () => {
      try {
        updateBtn.disabled = true;

        await updateDoc(doc(db, "FIRs", firId), {
          status: statusSelect.value,
          officerRemarks: remarksBox.value,
          lastUpdated: serverTimestamp()
        });

        alert("✅ Status / remarks updated");
      } catch (err) {
        console.error(err);
        alert("❌ Update failed");
      } finally {
        updateBtn.disabled = false;
      }
    });

    // ==========================
    // VERIFY BLOCKCHAIN INTEGRITY
    // ==========================
    const verifyBtn = div.querySelector(".verify-btn");
    const resultEl = div.querySelector(".verify-result");

    verifyBtn.addEventListener("click", async () => {
      try {
        verifyBtn.disabled = true;
        resultEl.textContent = "Verifying...";
        resultEl.style.color = "black";

        // 1️⃣ Load blockchain
        const logSnap = await getDocs(
          query(
            collection(db, "immutableLogs"),
            where("firId", "==", firId),
            orderBy("timestamp", "asc")
          )
        );

        let prevHash = "GENESIS_HASH";
        let lastBlock = null;

        for (const log of logSnap.docs) {
          const block = log.data();

          const recalculated = sha256(
            prevHash + Number(block.timestamp) + block.dataHash
          );

          if (recalculated !== block.hash) {
            resultEl.textContent = "❌ FAILED: Blockchain tampered";
            resultEl.style.color = "red";
            return;
          }

          prevHash = block.hash;
          lastBlock = block;
        }

        if (!lastBlock) {
          resultEl.textContent =
            "✅ VERIFIED: Original FIR (no modifications)";
          resultEl.style.color = "green";
          return;
        }

        // 2️⃣ Load FIR
        const firSnap = await getDoc(doc(db, "FIRs", firId));
        const currentFir = firSnap.data();

        // remove volatile fields
        delete currentFir.lastUpdated;
        delete currentFir.lastEditedAt;

        // 3️⃣ Recalculate FIR hash (MATCHES creation)
        const currentHash = sha256(
          stableStringify({ action: lastBlock.action, data: currentFir })
        );

        if (currentHash !== lastBlock.dataHash) {
          resultEl.textContent =
            "❌ FAILED: FIR modified outside blockchain";
          resultEl.style.color = "red";
          return;
        }

        resultEl.textContent = "✅ VERIFIED: FIR is untampered";
        resultEl.style.color = "green";

      } catch (err) {
        console.error(err);
        resultEl.textContent = "❌ Verification error";
        resultEl.style.color = "red";
      } finally {
        verifyBtn.disabled = false;
      }
    });

    firList.appendChild(div);
  }
}


// ==========================
// LOGOUT
// ==========================
window.logoutOfficer = async function () {
  await signOut(auth);
  window.location.href = "index.html";
};

// ==========================
// SETTINGS TOGGLE
// ==========================
document.getElementById("settingsBtn")?.addEventListener("click", () => {
  const panel = document.getElementById("settingsPanel");
  if (!panel) return;

  panel.style.display =
    panel.style.display === "none" || panel.style.display === ""
      ? "block"
      : "none";
});
