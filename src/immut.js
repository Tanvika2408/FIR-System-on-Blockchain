import {collection,addDoc,query,where,orderBy,limit,getDocs, getDoc,doc,serverTimestamp
} from "firebase/firestore";
import { db } from "./firebase.js";
import CryptoJS from "crypto-js";

/* =====================
   HASH
===================== */
function sha256(message) {
  return CryptoJS.SHA256(message).toString(CryptoJS.enc.Hex);
}
export { sha256 };

/* =====================
   STABLE STRINGIFY
===================== */
function stableStringify(obj) {
  if (obj === null || typeof obj !== "object") {
    return JSON.stringify(obj);
  }

  if (Array.isArray(obj)) {
    return `[${obj.map(stableStringify).join(",")}]`;
  }

  return `{${Object.keys(obj)
    .sort()
    .map(k => `"${k}":${stableStringify(obj[k])}`)
    .join(",")}}`;
}
export { stableStringify };

/* =====================
   GET LAST HASH (PER FIR)
===================== */
async function getLastHash(firId) {
  const q = query(
    collection(db, "immutableLogs"),
    where("firId", "==", firId),
    orderBy("timestamp", "desc"),
    limit(1)
  );

  const snap = await getDocs(q);
  return snap.empty ? "GENESIS_HASH" : snap.docs[0].data().hash;
}

/* =====================
   ADD IMMUTABLE BLOCK
===================== */
export async function addImmutableRecord( firId, action, data ) {
  const prevHash = await getLastHash(firId);
  const timestamp = Date.now();
  const dataHash = sha256(stableStringify(data));

  const hash = sha256(
    stableStringify({ prevHash, timestamp, dataHash })
  );

  await addDoc(collection(db, "immutableLogs"), {
    firId,
    action,
    dataHash,
    prevHash,
    hash,
    timestamp,
    createdAt: serverTimestamp()
  });

  console.log("✅ Immutable block added:", firId, action);
}

/* =====================
   VERIFY FIR CHAIN
===================== */
export async function verifyChain(firId)  
{
  const q = query(
    collection(db, "immutableLogs"),
    where("firId", "==", firId),
    orderBy("timestamp", "asc")
  );

  const snap = await getDocs(q);

  // 🟡 No logs → original FIR, untouched
  if (snap.empty) {
    return { ok: true, status: "NO_LOGS" };
  }

  const blocks = snap.docs.map(d => d.data());
  let prevHash = "GENESIS_HASH";

  // 1️⃣ Verify blockchain
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];

    const expectedHash = sha256(
      prevHash + b.timestamp + b.dataHash
    );

    if (expectedHash !== b.hash) {
      return { ok: false, status: "CHAIN_TAMPERED", block: i };
    }

    prevHash = b.hash;
  }

  // 2️⃣ Verify FIR content
  const firSnap = await getDoc(doc(db, "FIRs", firId));
  if (!firSnap.exists()) {
    return { ok: false, status: "FIR_MISSING" };
  }

  const fir = firSnap.data();

  delete fir.status;
  delete fir.officerRemarks;
  delete fir.lastUpdated;
  delete fir.lastEditedAt;

  const lastBlock = blocks[blocks.length - 1];

  const recalculatedDataHash = sha256(
    stableStringify({
      action: lastBlock.action,
      data: fir
    })
  );

  if (recalculatedDataHash !== lastBlock.dataHash) {
    return { ok: false, status: "FIR_TAMPERED" };
  }

  return { ok: true, status: "VERIFIED" };
}
